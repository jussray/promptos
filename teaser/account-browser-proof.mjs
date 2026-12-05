import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import worker from './worker.mjs';
import { handleAccount } from './account.mjs';

const host='https://tpromptos.foundercontrolroom.org';
const audience='fixture-browser.apps.googleusercontent.com';
const enc=new TextEncoder();
const {publicKey,privateKey}=await webcrypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await webcrypto.subtle.exportKey('jwk',publicKey),kid:'fixture',alg:'RS256'};
const b64=x=>Buffer.from(x).toString('base64url');
async function credential(nonce){
  const now=Math.floor(Date.now()/1000);
  const h=b64(JSON.stringify({alg:'RS256',kid:'fixture'}));
  const b=b64(JSON.stringify({iss:'https://accounts.google.com',aud:audience,sub:'browser-fixture',email_verified:true,nonce,iat:now,exp:now+300}));
  return h+'.'+b+'.'+b64(await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5',privateKey,enc.encode(h+'.'+b)));
}
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./account-schema.sql',import.meta.url),'utf8'));
const binding={prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {run:async()=>({meta:stmt.run(...args)}),first:async()=>stmt.get(...args)||null,execute:()=>({meta:stmt.run(...args)})};},first:async()=>stmt.get()||null};},
  async batch(statements){db.exec('BEGIN');try{const results=statements.map(s=>s.execute());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}};
const env={JPROMPTOS_ACCOUNTS:binding,JPROMPTOS_GOOGLE_CLIENT_ID:audience,JPROMPTOS_ACCOUNT_ENABLED:'true',JPROMPTOS_AUTH_LIMITER:{limit:async()=>({success:true})}};
const fakeGoogle=async url=>{assert.equal(String(url),'https://www.googleapis.com/oauth2/v3/certs');return Response.json({keys:[jwk]});};
const browser=await chromium.launch({headless:true});
try{
  for(const [index,viewport] of [{width:1440,height:960},{width:390,height:844}].entries()){
    const context=await browser.newContext({viewport,serviceWorkers:'block'});
    try{
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      let jwt=null;
      // All network is intercepted. The Google UI is a fixture, while the actual account handler,
      // cryptographic JWT verification and SQLite persistence execute for every account request.
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(req.url()==='https://accounts.google.com/gsi/client'){
          return route.fulfill({status:200,contentType:'application/javascript',body:'window.google={accounts:{id:{initialize(o){window.fixtureGoogle=o},renderButton(el){const b=document.createElement("button");b.textContent="Fixture Google account";b.onclick=async()=>{const r=await fetch("/fixture/google-token");window.fixtureGoogle.callback({credential:await r.text()})};el.appendChild(b)},disableAutoSelect(){}}}};'});
        }
        if(url.origin!==host)return route.abort();
        if(url.pathname==='/fixture/google-token')return route.fulfill({status:jwt?200:500,contentType:'text/plain',body:jwt||'fixture challenge unavailable'});
        const headers=new Headers(await req.allHeaders());
        headers.set('CF-Connecting-IP','192.0.2.1');
        const request=new Request(req.url(),{method:req.method(),headers,...(['GET','HEAD'].includes(req.method())?{}:{body:req.postData()||undefined})});
        const response=await handleAccount(request,env,fakeGoogle)||await worker.fetch(request,env);
        const body=await response.text();
        if(url.pathname==='/api/account/challenge'&&response.ok)jwt=await credential(JSON.parse(body).nonce);
        // Playwright's fulfilled response supports one Set-Cookie string. Forward the first
        // cookie (challenge, issued session, or cleared session). The server's replay checks
        // remain exercised; real multi-cookie delivery is reserved for deployed browser proof.
        const out=Object.fromEntries(response.headers.entries());
        delete out['set-cookie'];
        const cookies=response.headers.getSetCookie();
        if(cookies.length)out['set-cookie']=cookies[0];
        return route.fulfill({status:response.status,headers:out,body});
      });
      await page.goto(host+'/',{waitUntil:'domcontentloaded'});
      await page.getByRole('link',{name:'Sign in or create free account'}).click();
      await page.locator('#start').waitFor({state:'visible'});
      await page.locator('#start').click();
      await page.getByRole('button',{name:'Fixture Google account'}).click();
      await page.locator('#member').waitFor({state:'visible'});
      assert.match(await page.locator('#status').innerText(),index===0?/Free account created/:/Signed in/);
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('#member').waitFor({state:'visible'});
      await page.locator('#logout').click();
      await page.locator('#guest').waitFor({state:'visible'});
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('#guest').waitFor({state:'visible'});
      assert.equal(await page.locator('#member').isHidden(),true);
      assert.equal(await page.getByRole('link',{name:'Back to JPromptOS',exact:false}).isVisible(),true);
      assert.deepEqual(errors,[]);
      assert.equal(db.prepare('SELECT count(*) AS n FROM teaser_accounts').get().n,1);
      console.log('PASS JPromptOS fixture browser '+viewport.width+'x'+viewport.height+' signup/sign-in, reload, logout, guest access');
    }finally{await context.close();}
  }
}finally{await browser.close();db.close();}
