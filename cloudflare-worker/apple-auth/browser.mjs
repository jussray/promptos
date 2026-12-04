// Server-only candidate. No client token or payment operation is exposed.
const ORIGIN='https://promptos.jussco.company';
const APPLE='https://appleid.apple.com';
const STATE='https://promptos-apple-state.internal';
const TX='__Host-promptos_apple_tx',SESSION='__Host-promptos_apple_session';
const validHex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const headers=()=>new Headers({'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; frame-ancestors 'none'"});
function result(status,location,cookies=[]){const h=headers();if(location)h.set('location',location);for(const cookie of cookies)h.append('set-cookie',cookie);return new Response(null,{status,headers:h});}
const cookie=(name,value,age)=>name+'='+value+'; Path=/; Secure; HttpOnly; SameSite='+(name===TX?'None':'Lax')+'; Max-Age='+age;
function readCookie(request,name){const raw=request.headers.get('cookie')||'';if(raw.length>8192)return null;const matches=raw.split(';').map(s=>s.trim()).filter(s=>s.startsWith(name+'='));if(matches.length!==1)return null;const value=matches[0].slice(name.length+1);return validHex(value)?value:null;}
import {boundedText} from './bounded-text.mjs';
import {readAppleEntitlement} from './apple-entitlements.mjs';
import {readAppleWorkspaceAdmission} from './workspace-admission.mjs';
export async function readAppleAccountAdmission(request,env){
 if(request.url!==ORIGIN+'/account/apple'||request.method!=='GET')return 'disabled';
 return readAppleWorkspaceAdmission(readCookie(request,SESSION),env);
}
export async function readAppleAccountEntitlement(request,env){
 if(request.url!==ORIGIN+'/account/apple'||request.method!=='GET'||env?.PROMPTOS_APPLE_BROWSER_ENABLED!=='true')return 'disabled';
 return readAppleEntitlement(readCookie(request,SESSION),env);
}
export {boundedText} from './bounded-text.mjs';
async function stateFetch(env,path,body,token){const req=new Request(STATE+path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(20000)});return env.APPLE_AUTH_STATE.get(env.APPLE_AUTH_STATE.idFromName('promptos-apple-auth-v1')).fetch(req);}
export async function handleAppleBrowserRequest(request,env){
 const u=new URL(request.url),p=u.pathname;
 if(!['/auth/apple/start','/auth/apple/callback','/auth/apple/logout','/auth/apple/session'].includes(p))return null;
 if(u.href!==ORIGIN+p)return result(404);
 if(request.method!=='POST')return result(405);
 if(env?.PROMPTOS_APPLE_BROWSER_ENABLED!=='true'||typeof env.APPLE_AUTH_STATE?.get!=='function'||typeof env.APPLE_AUTH_STATE?.idFromName!=='function')return result(503);
 if(request.headers.get('origin')!==(p.endsWith('/callback')?APPLE:ORIGIN))return result(403);
 try{
  if(p.endsWith('/start')){
   if(readCookie(request,SESSION))return result(409);
   const browserBinding=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
   const r=await stateFetch(env,'/start',{browserBinding});if(r.redirected||r.status!==200)return result(503);
   const v=JSON.parse(await boundedText(r,1024));
   if(!validHex(v.state)||!validHex(v.nonce)||typeof v.audience!=='string'||!/^[-.A-Za-z0-9]{1,255}$/.test(v.audience))return result(503);
   const a=new URL(APPLE+'/auth/authorize');a.search=new URLSearchParams({client_id:v.audience,redirect_uri:ORIGIN+'/auth/apple/callback',response_type:'code',response_mode:'form_post',state:v.state,nonce:v.nonce}).toString();
   return result(303,a.href,[cookie(TX,browserBinding,300)]);
  }
  if(p.endsWith('/session')){
   const session=readCookie(request,SESSION);
   if(!session)return result(401);
   const r=await stateFetch(env,'/session',{},session);
   if(r.redirected)return result(503);
   return result(r.status===204?204:r.status===401?401:503);
  }
  if(p.endsWith('/logout')){
   const session=readCookie(request,SESSION);
   if(session){const r=await stateFetch(env,'/revoke',{},session);if(r.redirected||r.status!==204)return result(503);}
   return result(204,null,[cookie(SESSION,'',0),cookie(TX,'',0)]);
  }
  const browserBinding=readCookie(request,TX);
  if(!browserBinding||request.headers.get('content-type')?.split(';')[0].trim()!=='application/x-www-form-urlencoded')return result(400);
  const data=new URLSearchParams(await boundedText(request,8192));
  if(data.has('error')){
   if(data.getAll('state').length!==1||data.getAll('error').length!==1||[...data.keys()].some(k=>!['state','error'].includes(k))||data.get('error')!=='user_cancelled_authorize'||!validHex(data.get('state')))return result(400);
   const cancelled=await stateFetch(env,'/cancel',{browserBinding,state:data.get('state')});
   if(cancelled.redirected||cancelled.status!==204)return result(cancelled.status===401?401:503);
   return result(303,ORIGIN+'/account/apple',[cookie(TX,'',0)]);
  }
  if(data.getAll('state').length!==1||data.getAll('code').length!==1||[...data.keys()].some(k=>!['state','code'].includes(k)))return result(400);
  const state=data.get('state'),code=data.get('code');if(!validHex(state)||!code||code.length>4096||!/^[-_.A-Za-z0-9]+$/.test(code))return result(400);
  const r=await stateFetch(env,'/complete',{browserBinding,state,code});if(r.redirected||r.status!==200)return result(r.status===401?401:503);
  const v=JSON.parse(await boundedText(r,1024)),age=v.expiresAt-Math.floor(Date.now()/1000);
  if(!validHex(v.token)||!Number.isSafeInteger(v.expiresAt)||age<=0||age>900)return result(503);
  return result(303,ORIGIN+'/',[cookie(SESSION,v.token,age),cookie(TX,'',0)]);
 }catch{return result(503);}
}
