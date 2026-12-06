import {boundedText} from './bounded-text.mjs';
// Status-only private admission service. It does not expose workspace or payment operations.
const endpoint='https://promptos-provider.internal/prompts/admit';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const deny=(status,error)=>reply({error},status);
const unavailable=()=>deny(503,'admission_unavailable');
const now=()=>Math.floor(Date.now()/1000);
export default {async fetch(request,env){
 if(request.url!==endpoint)return deny(404,'not_found');
 if(request.method!=='POST')return deny(405,'method_not_allowed');
 if(request.body!==null)return deny(400,'unexpected_body');
 if(env?.PROMPTOS_APPLE_PROVIDER_ADMISSION_ENABLED!=='true'||env.PROMPTOS_APPLE_ENTITLEMENTS_ENABLED!=='true'||typeof env.PROMPTOS_APPLE_AUTH?.fetch!=='function'||typeof env.PROMPTOS_APPLE_JUSSPAY?.fetch!=='function')return unavailable();
 const authorization=request.headers.get('authorization')||'';
 if(!/^Bearer [a-f0-9]{64}$/.test(authorization))return deny(401,'sign_in_required');
 const controller=new AbortController();let timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('admission_timeout'));},2500);});
 const call=(binding,url,init)=>Promise.race([binding.fetch(new Request(url,{...init,redirect:'manual',signal:controller.signal})),deadline]);
 const body=async(response,max)=>JSON.parse(await Promise.race([boundedText(response,max,2500),deadline]));
 try{
  const identity=await call(env.PROMPTOS_APPLE_AUTH,'https://promptos-apple-auth.internal/verify',{method:'POST',headers:{authorization,'content-type':'application/json'},body:JSON.stringify({audience:'jusspay',product:'promptos'})});
  if(identity.redirected)return unavailable();
  if(identity.status===401)return deny(401,'sign_in_required');
  if(identity.status!==200)return unavailable();
  const proof=await body(identity,1024);
  if(!proof||Object.keys(proof).length!==4||proof.product!=='promptos'||proof.audience!=='jusspay'||typeof proof.subject!=='string'||proof.subject.length>200||!/^https:\/\/appleid\.apple\.com#[A-Za-z0-9._-]+$/.test(proof.subject)||!Number.isSafeInteger(proof.expiresAt)||proof.expiresAt<=now()||proof.expiresAt>now()+900)return deny(401,'sign_in_required');
  const billing=await call(env.PROMPTOS_APPLE_JUSSPAY,'https://jusspay.internal/entitlements/promptos/apple',{method:'GET',headers:{authorization}});
  if(billing.redirected)return unavailable();
  if(billing.status===401)return deny(401,'sign_in_required');
  if(billing.status!==200)return unavailable();
  const data=await body(billing,8192);
  if(!data||Object.keys(data).length!==1||!Array.isArray(data.entitlements)||data.entitlements.length>64||data.entitlements.some(row=>!row||row.product!=='promptos'||!Number.isSafeInteger(row.until)||!Array.isArray(row.entitlements)||row.entitlements.some(x=>typeof x!=='string')))return unavailable();
  const time=now();
  if(proof.expiresAt<=time)return deny(401,'sign_in_required');
  if(!data.entitlements.some(row=>row.until>time&&row.entitlements.includes('promptos.personal_prompts')))return deny(402,'paid_account_required');
  return reply({admitted:true,persistence:'session-only',subject:proof.subject});
 }catch{return unavailable();}finally{clearTimeout(timer);}
}};
