// Candidate: the service entry is read-only. Only a trusted server holding the
// separate Durable Object namespace can start, complete or revoke sessions.
import {verifyAppleSessionRequest} from './private-verifier.mjs';
import {createAppleSessionStore} from './session.mjs';
import {startAppleTransaction,claimAppleTransaction} from './transaction.mjs';
import {completeAppleCallback} from './callback.mjs';
const VERIFY='https://promptos-apple-auth.internal/verify';
const STATE='https://promptos-apple-state.internal';
const RETURN='https://promptos.jussco.company/auth/apple/callback';
const NAME='promptos-apple-auth-v1';
const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const missing=()=>json({error:'identity_unavailable'},503);
const tokenOf=req=>/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('authorization')||'')?.[1];
import {boundedText} from './bounded-text.mjs';
async function input(request,fields){
  if(!request.body||request.headers.get('content-type')!=='application/json')return null;
  try{const v=JSON.parse(await boundedText(request,8192));return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k)&&typeof v[k]==='string')?v:null;}catch{return null;}
}
export class PromptOSAppleAuthState {
  constructor(state,env,{fetchImpl=fetch}={}){this.storage=state.storage;this.env=env;this.fetchImpl=fetchImpl;this.sessions=createAppleSessionStore(state.storage);}
  async fetch(request){
    if(request.url===VERIFY)return verifyAppleSessionRequest(request,this.env,this.sessions);
    const path=request.url.slice(STATE.length);
    if(!['/start','/complete','/revoke','/session','/cancel'].includes(path)||request.url!==STATE+path)return json({error:'not_found'},404);
    if(request.method!=='POST')return json({error:'method_not_allowed'},405);
    try{
      if(path==='/session'){
        if(this.env.PROMPTOS_APPLE_SESSION_ISSUE_ENABLED!=='true')return missing();
        const token=tokenOf(request);if(!token)return json({error:'invalid_identity'},401);
        const identity=await this.sessions.verify(token);
        if(!identity)return json({error:'invalid_identity'},401);
        // Browser session presence only: never return subject, token, or entitlements.
        return new Response(null,{status:204,headers:{'cache-control':'no-store'}});
      }
      if(path==='/revoke'){
        const token=tokenOf(request);if(!token)return json({error:'invalid_identity'},401);
        await this.sessions.revoke(token);return new Response(null,{status:204,headers:{'cache-control':'no-store'}});
      }
      if(path==='/cancel'){
        if(this.env.PROMPTOS_APPLE_SESSION_ISSUE_ENABLED!=='true')return missing();
        const body=await input(request,['browserBinding','state']);if(!body)return json({error:'invalid_request'},400);
        const claimed=await claimAppleTransaction(this.storage,body);
        if(!claimed)return json({error:'invalid_identity'},401);
        return new Response(null,{status:204,headers:{'cache-control':'no-store'}});
      }
      const audience=this.env.PROMPTOS_APPLE_SERVICES_ID,clientSecret=this.env.PROMPTOS_APPLE_CLIENT_SECRET;
      if(this.env.PROMPTOS_APPLE_SESSION_ISSUE_ENABLED!=='true'||typeof audience!=='string'||!/^[-.A-Za-z0-9]{1,255}$/.test(audience)||typeof clientSecret!=='string'||clientSecret.length>8192||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(clientSecret))return missing();
      const fields=path==='/start'?['browserBinding']:['browserBinding','state','code'];
      const body=await input(request,fields);if(!body)return json({error:'invalid_request'},400);
      if(!/^[A-Za-z0-9_-]{32,256}$/.test(body.browserBinding))return json({error:'invalid_request'},400);
      if(path==='/start')return json({...await startAppleTransaction(this.storage,{audience,redirectUri:RETURN,browserBinding:body.browserBinding}),audience});
      const identity=await completeAppleCallback({storage:this.storage,audience,clientSecret,fetchImpl:this.fetchImpl,...body});
      if(!identity)return json({error:'invalid_identity'},401);
      return json(await this.sessions.issue(identity));
    }catch{return missing();}
  }
}
export default {async fetch(request,env){
  if(request.url!==VERIFY)return json({error:'not_found'},404);
  if(request.method!=='POST')return json({error:'method_not_allowed'},405);
  if(env?.PROMPTOS_APPLE_SESSION_VERIFY_ENABLED!=='true'||typeof env.APPLE_AUTH_STATE?.idFromName!=='function'||typeof env.APPLE_AUTH_STATE?.get!=='function')return missing();
  try{return await env.APPLE_AUTH_STATE.get(env.APPLE_AUTH_STATE.idFromName(NAME)).fetch(request);}catch{return missing();}
}};
