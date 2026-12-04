// Local-only workerd fixture. Exercises the production Durable Object class,
// never actual Google credentials, JussPay, or a deployed account.
import {PromptLibraryAccount} from '../cloudflare-worker/library-store.mjs';
export {PromptLibraryAccount};
const identities=new Map([['fixture-a','https://accounts.google.com#runtime-fixture-a'],['fixture-b','https://accounts.google.com#runtime-fixture-b']]);
export default {
  async fetch(request,env){
    if(env.LOCAL_LIBRARY_PROOF!=='enabled')return new Response(null,{status:404});
    const url=new URL(request.url);
    if(!['127.0.0.1','localhost'].includes(url.hostname)||url.pathname!=='/fixture-library')return new Response(null,{status:404});
    if(!['GET','POST'].includes(request.method))return new Response(null,{status:405});
    const subject=identities.get(request.headers.get('Authorization')?.replace(/^Bearer /,''));
    if(!subject)return new Response(null,{status:401});
    const id=env.LIBRARY_ACCOUNTS.idFromName('promptos-library-v1:'+subject);
    return env.LIBRARY_ACCOUNTS.get(id).fetch(new Request('https://promptos-library-account.internal/v1/library',{
      method:request.method,headers:{'X-PromptOS-Subject':subject,...(request.method==='POST'?{'Content-Type':'application/json'}:{})},
      ...(request.method==='POST'?{body:await request.text()}:{})
    }));
  }
};
