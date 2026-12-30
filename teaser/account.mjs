const ORIGIN='https://tpromptos.foundercontrolroom.org';
const GOOGLE_CLIENT='813638397474-6pibutsimcafimrcttq7idnmugsin01c.apps.googleusercontent.com';
const GOOGLE_KEYS='https://www.googleapis.com/oauth2/v3/certs';
const CHALLENGE='__Host-jpromptos_challenge',SESSION='__Host-jpromptos_session';
const CHALLENGE_TTL=300,SESSION_TTL=7*24*60*60;
const enc=new TextEncoder();
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hash=async value=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(value))));
const now=()=>Math.floor(Date.now()/1000);
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
function json(value,status=200,cookies=[]){
  const h=new Headers({...headers,'Content-Type':'application/json; charset=utf-8'});
  for(const cookie of cookies)h.append('Set-Cookie',cookie);
  return new Response(JSON.stringify(value),{status,headers:h});
}
function cookie(name,value,maxAge){return name+'='+value+'; Path=/; Max-Age='+maxAge+'; Secure; HttpOnly; SameSite=Lax';}
function readCookie(request,name){
  const found=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
  const value=found.length===1?found[0].slice(name.length+1):'';
  return /^[a-f0-9]{64}$/.test(value)?value:null;
}
function decode64(s){
  if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s))throw Error('invalid token');
  return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
}
async function googleSubject(token,aud,nonce,fetchKeys){
  if(!token||token.length>8192)return null;
  try{
    const parts=token.split('.');
    if(parts.length!==3)return null;
    const text=x=>JSON.parse(new TextDecoder().decode(decode64(x)));
    const h=text(parts[0]),c=text(parts[1]),t=now();
    if(h.alg!=='RS256'||typeof h.kid!=='string'||!h.kid||
      !['https://accounts.google.com','accounts.google.com'].includes(c.iss)||
      c.aud!==aud||(c.azp!==undefined&&c.azp!==aud)||
      typeof c.sub!=='string'||!c.sub||c.sub.length>255||
      (c.email_verified!==true&&c.email_verified!=='true')||c.nonce!==nonce||
      !Number.isInteger(c.iat)||c.iat<t-CHALLENGE_TTL||c.iat>t+60||
      !Number.isInteger(c.exp)||c.exp<=t||(c.nbf!==undefined&&(!Number.isInteger(c.nbf)||c.nbf>t)))return null;
    const response=await fetchKeys(GOOGLE_KEYS,{signal:AbortSignal.timeout(5000),redirect:'error'});
    if(!response.ok)throw Error('identity provider unavailable');
    const keys=await response.json();
    const jwk=Array.isArray(keys.keys)&&keys.keys.find(k=>k.kid===h.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256'));
    if(!jwk)return null;
    const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode64(parts[2]),enc.encode(parts[0]+'.'+parts[1]))?'https://accounts.google.com#'+c.sub:null;
  }catch{return null;}
}

function emailCodeConfig(env){
  if(env.JPROMPTOS_EMAIL_CODE_ENABLED!=='true')return null;
  const url=env.JPROMPTOS_SUPABASE_URL,key=env.JPROMPTOS_SUPABASE_ANON_KEY;
  if(typeof url!=='string'||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url))return null;
  if(typeof key!=='string'||key.length<20||/\s/.test(key))return null;
  return {url,key};
}
const validEmail=email=>typeof email==='string'&&email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
async function supabaseAuth(config,path,body,fetchImpl){
  return fetchImpl(config.url+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
    headers:{apikey:config.key,Authorization:'Bearer '+config.key,'Content-Type':'application/json'},
    body:JSON.stringify(body)});
}
async function readJson(request){
  try{const body=await request.json();return body&&typeof body==='object'?body:{};}catch{return {};}
}
function accountPage(method,env){
  const db=env.JPROMPTOS_ACCOUNTS,aud=env.JPROMPTOS_GOOGLE_CLIENT_ID||GOOGLE_CLIENT;
  const signInEnabled=env.JPROMPTOS_ACCOUNT_ENABLED==='true'&&Boolean(db)&&db!==env.PROMPTOS_INTELLIGENCE&&typeof env.JPROMPTOS_AUTH_LIMITER?.limit==='function'&&typeof aud==='string'&&/^[A-Za-z0-9.-]+\.apps\.googleusercontent\.com$/.test(aud);
  const emailEnabled=signInEnabled&&Boolean(emailCodeConfig(env));
  const googleDisabled=signInEnabled?'':' disabled',emailDisabled=emailEnabled?'':' disabled';
  const nonce=random();
  const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>JPromptOS · Account</title><style> *{box-sizing:border-box}body{margin:0;background:linear-gradient(160deg,#160b2e,#0f0e0d 55%,#0b1e2e);scroll-behavior:smooth;color:#e8e6e3;font:16px system-ui,sans-serif;min-height:100vh;display:grid;place-items:center;padding:24px}main{width:min(100%,440px);padding:28px;background:rgba(22,21,19,.72);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.14);border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.45)}input{display:block;width:100%;margin:10px 0;padding:12px;border:1px solid #4a4540;border-radius:8px;background:rgba(255,255,255,.06);color:#fff;font:inherit}@media (prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important;animation:none!important}}h1{font-size:28px;margin:16px 0}p{line-height:1.55;color:#c5bfba}a{color:#85c6cd}button,.action{display:inline-block;padding:12px 15px;border:1px solid #4f98a3;border-radius:8px;background:#20383a;color:#fff;font:inherit;cursor:pointer;text-decoration:none}#google-button{min-height:44px;margin:18px 0}#status{min-height:42px}small{display:block;color:#b9b1aa;line-height:1.5}button[hidden],section[hidden]{display:none}</style></head><body><main><a href="/">← Back to JPromptOS</a><h1>Free account</h1><section id="guest"><p>'+(signInEnabled?'Sign in or create your free JPromptOS account with Google. No payment or password required.':'Sign-in is not activated yet. You can still explore the free catalog.')+'</p><button id="start" type="button"'+googleDisabled+'>Continue with Google</button><div id="google-button"></div><p'+(emailEnabled?' hidden':'')+'>Email code sign-in is not activated.</p><section id="email-code-options"'+(emailEnabled?'':' hidden')+'><p>Or sign in with an email code.</p><label>Email<input id="email" type="email" autocomplete="email" inputmode="email"'+emailDisabled+'></label><button id="send-code" type="button"'+emailDisabled+'>Email me a code</button><label>Code<input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"'+emailDisabled+'></label><button id="verify-code" type="button"'+emailDisabled+'>Sign in with code</button></section><small>Google verifies your identity. JPromptOS stores a derived account identifier and session records, not your email, Google password or Google token. Optional preview analytics remain separate.</small></section><section id="member" hidden><p>Your free account is active. Continue exploring the starter catalog.</p><a class="action" href="/">Open free workspace</a> <button id="logout" type="button">Sign out</button><p>Paid access is separate. <a href="https://promptos.jussco.company/">About full PromptOS</a>.</p></section><p id="status" role="status" aria-live="polite"></p></main><script nonce="'+nonce+'">(function(){const signInEnabled='+JSON.stringify(signInEnabled)+',emailEnabled='+JSON.stringify(emailEnabled)+';const $=id=>document.getElementById(id),msg=t=>{$("status").textContent=t};function display(active){$("guest").hidden=active;$("member").hidden=!active}async function call(path,method="GET",headers={},payload){const r=await fetch("/api/account/"+path,{method,credentials:"same-origin",headers:payload?{"Content-Type":"application/json",...headers}:headers,body:payload?JSON.stringify(payload):undefined});const body=await r.json();if(!r.ok)throw Error(body.error||"Account service unavailable");return body}async function refresh(){try{const r=await call("session");display(r.signedIn);msg("")}catch{msg("Account service is temporarily unavailable. Try again before opening your workspace.")}}async function start(){const b=$("start");if(!signInEnabled||b.disabled)return;b.disabled=true;try{const c=await call("challenge","POST");if(!window.google?.accounts?.id){await new Promise((resolve,reject)=>{const script=document.createElement("script");script.src="https://accounts.google.com/gsi/client";script.async=true;script.onload=resolve;script.onerror=reject;document.head.appendChild(script)})}window.google.accounts.id.initialize({client_id:c.clientId,nonce:c.nonce,auto_select:false,callback:async response=>{try{const r=await call("sign-in","POST",{Authorization:"Bearer "+response.credential});display(true);msg(r.newAccount?"Free account created.":"Signed in.")}catch{msg("Sign-in failed. Select Continue with Google to retry.");b.disabled=false}}});$("google-button").replaceChildren();window.google.accounts.id.renderButton($("google-button"),{theme:"outline",size:"large",text:"continue_with",shape:"rectangular"});msg("Choose your Google account.");}catch{msg("Could not start Google sign-in. Try again in your browser.");}finally{b.disabled=false}}$("start").addEventListener("click",start);$("send-code").addEventListener("click",async()=>{if(!emailEnabled)return;try{await call("request-code","POST",{},{email:$("email").value});msg("If that email has an account, a code is on its way.")}catch{msg("Email code sign-in is not available yet.")}});$("verify-code").addEventListener("click",async()=>{if(!emailEnabled)return;try{const r=await call("verify-code","POST",{},{email:$("email").value,code:$("code").value});display(true);msg(r.newAccount?"Free account created.":"Signed in.")}catch{msg("That code did not work. Request a new one and try again.")}});$("logout").addEventListener("click",async()=>{try{await call("sign-out","POST");window.google?.accounts?.id?.disableAutoSelect();display(false);msg("Signed out.")}catch{msg("Sign-out could not be confirmed. Try again.")}});refresh()})();</script></body></html>';
  return new Response(method==='HEAD'?null:page,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Cross-Origin-Opener-Policy':'same-origin-allow-popups','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"' https://accounts.google.com/gsi/client; style-src 'unsafe-inline' https://accounts.google.com/gsi/style; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; img-src 'self' https://accounts.google.com https://lh3.googleusercontent.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
/** Independent free account boundary. No flagship entitlement, analytics join or provider write. */
export async function handleAccount(request,env={},fetchKeys=fetch){
  const url=new URL(request.url),path=url.pathname,method=request.method;
  if(path!=='/account'&&!path.startsWith('/api/account/'))return null;
  if(url.origin!==ORIGIN)return json({error:'origin denied'},403);
  if(path==='/account')return ['GET','HEAD'].includes(method)?accountPage(method,env):json({error:'method not allowed'},405);
  const routes={'/api/account/session':'GET','/api/account/challenge':'POST','/api/account/sign-in':'POST','/api/account/sign-out':'POST','/api/account/request-code':'POST','/api/account/verify-code':'POST'};
  if(!Object.hasOwn(routes,path))return json({error:'not found'},404);
  if(method!==routes[path])return json({error:'method not allowed'},405);
  if(method==='POST'&&request.headers.get('Origin')!==ORIGIN)return json({error:'origin denied'},403);
  const db=env.JPROMPTOS_ACCOUNTS;
  if(!db||db===env.PROMPTOS_INTELLIGENCE)return json({error:'account service unavailable'},503);
  const aud=env.JPROMPTOS_GOOGLE_CLIENT_ID||GOOGLE_CLIENT;
  if(typeof aud!=='string'||!/^[A-Za-z0-9.-]+\.apps\.googleusercontent\.com$/.test(aud))return json({error:'account service unavailable'},503);
  const session=readCookie(request,SESSION);
  try{
    // Keep logout available even if new sign-ins are temporarily disabled.
    if(path!=='/api/account/sign-out'&&path!=='/api/account/session'&&env.JPROMPTOS_ACCOUNT_ENABLED!=='true')return json({error:'account sign-in not activated'},503);
    if(['/api/account/challenge','/api/account/sign-in','/api/account/request-code','/api/account/verify-code'].includes(path)){
      const ip=request.headers.get('CF-Connecting-IP');
      if(!ip||ip.length>64||typeof env.JPROMPTOS_AUTH_LIMITER?.limit!=='function')return json({error:'account protection unavailable'},503);
      // Use only a transient edge counter; never persist the address in account or analytics records.
      const decision=await env.JPROMPTOS_AUTH_LIMITER.limit({key:'jpromptos:auth:'+await hash(ip)});
      if(decision?.success!==true)return json({error:'Please wait before trying again'},429);
    }

    if(path==='/api/account/request-code'||path==='/api/account/verify-code'){
      const config=emailCodeConfig(env);
      if(!config)return json({error:'email code sign-in not activated'},503);
      const body=await readJson(request),email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
      if(path==='/api/account/request-code'){
        // Chief pattern: login never enrolls (create_user:false) and the
        // response never reveals whether the email has an account.
        if(validEmail(email)){try{await supabaseAuth(config,'/auth/v1/otp',{email,create_user:false},fetchKeys);}catch{}}
        return json({sent:true},202);
      }
      const code=typeof body.code==='string'?body.code.trim():'';
      if(!validEmail(email)||!/^\d{6}$/.test(code))return json({error:'code could not be verified'},401);
      let verified;
      try{
        const response=await supabaseAuth(config,'/auth/v1/verify',{type:'email',email,token:code},fetchKeys);
        if(!response.ok)return json({error:'code could not be verified'},401);
        verified=await response.json();
      }catch{return json({error:'account service unavailable'},503);}
      const user=verified?.user;
      if(!user||typeof user.id!=='string'||!user.id||user.is_anonymous===true||
        typeof user.email!=='string'||user.email.toLowerCase()!==email||
        !(user.email_confirmed_at||user.confirmed_at))return json({error:'code could not be verified'},401);
      const account=await hash('supabase#'+user.id),token=random(),t=now();
      const statements=[
        db.prepare('INSERT OR IGNORE INTO teaser_accounts(account_key,created_at) VALUES(?,?)').bind(account,t),
        db.prepare('INSERT INTO teaser_account_sessions(session_hash,account_key,expires_at) VALUES(?,?,?)').bind(await hash(token),account,t+SESSION_TTL)
      ];
      if(session)statements.push(db.prepare('UPDATE teaser_account_sessions SET revoked_at=? WHERE session_hash=? AND revoked_at IS NULL').bind(t,await hash(session)));
      const result=await db.batch(statements);
      if(Number(result[1]?.meta?.changes)!==1)return json({error:'account service unavailable'},503);
      const newAccount=Number(result[0]?.meta?.changes)===1;
      return json({signedIn:true,plan:'free',newAccount},newAccount?201:200,[cookie(SESSION,token,SESSION_TTL)]);
    }
    if(path==='/api/account/challenge'){
      await db.prepare('SELECT 1 FROM teaser_accounts LIMIT 1').first();
      const nonce=random();
      return json({nonce,clientId:aud},200,[cookie(CHALLENGE,nonce,CHALLENGE_TTL)]);
    }
    if(path==='/api/account/session'){
      if(!session)return json({signedIn:false});
      const row=await db.prepare('SELECT 1 FROM teaser_account_sessions WHERE session_hash=? AND expires_at>? AND revoked_at IS NULL').bind(await hash(session),now()).first();
      return json(row?{signedIn:true,plan:'free'}:{signedIn:false});
    }
    if(path==='/api/account/sign-out'){
      if(session)await db.prepare('UPDATE teaser_account_sessions SET revoked_at=? WHERE session_hash=? AND revoked_at IS NULL').bind(now(),await hash(session)).run();
      return json({signedIn:false},200,[cookie(SESSION,'',0),cookie(CHALLENGE,'',0)]);
    }
    const nonce=readCookie(request,CHALLENGE);
    const bearer=(request.headers.get('Authorization')||'').match(/^Bearer (\S+)$/);
    if(!nonce||!bearer)return json({error:'sign-in required'},401);
    const subject=await googleSubject(bearer[1],aud,nonce,fetchKeys);
    if(!subject)return json({error:'Google identity could not be verified'},401);
    const account=await hash(subject),token=random(),sessionHash=await hash(token),nonceHash=await hash(nonce),t=now();
    const statements=[
      db.prepare('INSERT OR IGNORE INTO teaser_account_challenges(nonce_hash,session_hash,used_at) VALUES(?,?,?)').bind(nonceHash,sessionHash,t),
      db.prepare('INSERT OR IGNORE INTO teaser_accounts(account_key,created_at) SELECT ?,? WHERE EXISTS (SELECT 1 FROM teaser_account_challenges WHERE nonce_hash=? AND session_hash=?)').bind(account,t,nonceHash,sessionHash),
      db.prepare('INSERT INTO teaser_account_sessions(session_hash,account_key,expires_at) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM teaser_account_challenges WHERE nonce_hash=? AND session_hash=?)').bind(sessionHash,account,t+SESSION_TTL,nonceHash,sessionHash)
    ];
    if(session)statements.push(db.prepare('UPDATE teaser_account_sessions SET revoked_at=? WHERE session_hash=? AND revoked_at IS NULL AND EXISTS (SELECT 1 FROM teaser_account_challenges WHERE nonce_hash=? AND session_hash=?)').bind(t,await hash(session),nonceHash,sessionHash));
    const result=await db.batch(statements);
    if(Number(result[0]?.meta?.changes)!==1)return json({error:'sign-in challenge already used'},409,[cookie(CHALLENGE,'',0)]);
    if(Number(result[2]?.meta?.changes)!==1)return json({error:'account service unavailable'},503);
    const newAccount=Number(result[1]?.meta?.changes)===1;
    return json({signedIn:true,plan:'free',newAccount},newAccount?201:200,[cookie(SESSION,token,SESSION_TTL),cookie(CHALLENGE,'',0)]);
  }catch{return json({error:'account service unavailable'},503);}
}
