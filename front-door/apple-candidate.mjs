import base from './worker.mjs';
import {handleAppleBrowserRequest,readAppleAccountEntitlement,readAppleAccountAdmission} from '../cloudflare-worker/apple-auth/browser.mjs';
const origin='https://promptos.jussco.company',account='/account/apple',logout=account+'/logout';
const headers={'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://appleid.apple.com; frame-ancestors 'none'; base-uri 'none'"};
const plain=status=>new Response(null,{status,headers});
const enabled=env=>env?.PROMPTOS_APPLE_BROWSER_ENABLED==='true'&&typeof env.APPLE_AUTH_STATE?.get==='function'&&typeof env.APPLE_AUTH_STATE?.idFromName==='function';
const sessionCookiePresent=request=>/(?:^|;\s*)__Host-promptos_apple_session=/.test(request.headers.get('cookie')||'');
function page(status,reset,billing='disabled',admission='disabled'){
 const signed=status===204,unavailable=status!==204&&status!==401;
 const message=signed?'Signed in with Apple':unavailable?'Apple sign-in is temporarily unavailable.':reset?'Your session has expired. Reset it to sign in again.':'Sign in to your PromptOS account.';
 const billingMessage=signed?({active:'PromptOS subscription access is active.',inactive:'No active PromptOS subscription was found for this account.',unavailable:'Subscription status is temporarily unavailable.'}[billing]||''):'';
 const admissionMessage=signed?({admitted:'Provider admission check passed. Workspace activation is not enabled here.',inactive:'Provider requires an active subscription.',unavailable:'Provider admission is temporarily unavailable.', 'signed-out':'Provider session verification failed. Reset your session.'}[admission]||''):'';
 const form=signed||reset?'<form method="post" action="/account/apple/logout"><button type="submit">Sign out / reset session</button></form>':unavailable?'':'<form method="post" action="/auth/apple/start"><button type="submit">Sign in with Apple</button></form>';
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Apple account | PromptOS</title><style>body{font:1rem system-ui;background:#0f0e0d;color:#ebe8e3;margin:0}main{max-width:36rem;margin:4rem auto;padding:1.5rem}button{font:inherit;padding:.8rem 1rem;border:1px solid #aaa;border-radius:.6rem;background:#fff;color:#111}a{color:#8ad4db}</style><main><a href="/">Back to PromptOS</a><h1>Apple account</h1><p>'+message+'</p>'+form+(billingMessage?'<p>'+billingMessage+'</p>':'')+(admissionMessage?'<p>'+admissionMessage+'</p>':'')+'<p>Sign-in does not grant paid access.</p></main></html>',{status:unavailable?503:200,headers});
}
export default {async fetch(request,env){
 const u=new URL(request.url);
 if(u.pathname===account||u.pathname===logout){
  if(!enabled(env)||u.href!==origin+u.pathname)return plain(404);
  if(u.pathname===account){
   if(request.method!=='GET')return plain(405);
   const hasCookie=sessionCookiePresent(request);
   if(!hasCookie)return page(401,false);
   const result=await handleAppleBrowserRequest(new Request(origin+'/auth/apple/session',{method:'POST',headers:{origin,cookie:request.headers.get('cookie')}}),env);
   const status=result?.status??503;
   const billing=status===204?await readAppleAccountEntitlement(request,env):'disabled';
   const admission=status===204&&billing==='active'?await readAppleAccountAdmission(request,env):'disabled';
   return page(status,true,billing,admission);
  }
  if(request.method!=='POST')return plain(405);
  if(request.headers.get('origin')!==origin)return plain(403);
  const response=await handleAppleBrowserRequest(new Request(origin+'/auth/apple/logout',{method:'POST',headers:{origin,cookie:request.headers.get('cookie')||''}}),env);
  if(response?.status!==204)return response||plain(503);
  const h=new Headers(response.headers);h.set('location',origin+account);
  return new Response(null,{status:303,headers:h});
 }
 const auth=await handleAppleBrowserRequest(request,env);
 if(auth)return auth;
 const response=await base.fetch(request,env);
 if(enabled(env)&&u.href===origin+'/'&&request.method==='GET'&&response.status===200){
  const html=await response.text();const h=new Headers(response.headers);h.delete('content-length');
  return new Response(html.replace('</main>','<p><a class="button" href="/account/apple">Apple account</a></p></main>'),{status:200,headers:h});
 }
 return response;
}};
