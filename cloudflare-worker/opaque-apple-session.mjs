// Server-to-server candidate; never expose the session bearer to browser JavaScript.
const verifierURL='https://promptos-apple-auth.internal/verify';
const entitlementURL='https://jusspay.internal/entitlements/promptos/apple';
const enabled=env=>env?.PROMPTOS_OPAQUE_APPLE_ENABLED==='true'&&env.PROMPTOS_APPLE_SESSION_ENABLED!=='true';
const appleSubject=subject=>typeof subject==='string'&&subject.length<=200&&/^https:\/\/appleid\.apple\.com#[A-Za-z0-9._-]+$/.test(subject);
export const isOpaqueAppleCredential=request=>/^Bearer [a-f0-9]{64}$/.test(request.headers.get('authorization')||'');
export const validOpaqueAppleSubject=(subject,env)=>enabled(env)&&appleSubject(subject);
async function scopedJson(binding,url,method,authorization,body,max){
 if(typeof binding?.fetch!=='function')throw Error('private service unavailable');
 const controller=new AbortController();let timer,reader,done=false;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('private service timeout'));},3000);});
 try{
  const response=await Promise.race([binding.fetch(new Request(url,{method,headers:{authorization,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual',signal:controller.signal})),deadline]);
  if(!response.ok||response.redirected||!response.body)throw Error('private service unavailable');
  reader=response.body.getReader();const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
  while(true){const item=await Promise.race([reader.read(),deadline]);if(item.done){done=true;break;}size+=item.value.byteLength;if(size>max)throw Error('private reply too large');text+=decoder.decode(item.value,{stream:true});}
  return JSON.parse(text+decoder.decode());
 }finally{clearTimeout(timer);if(reader){if(!done)void reader.cancel().catch(()=>{});reader.releaseLock();}}
}
export async function verifyOpaqueAppleIdentity(request,env){
 if(!enabled(env)||!isOpaqueAppleCredential(request))return false;
 try{
  const value=await scopedJson(env.PROMPTOS_APPLE_AUTH,verifierURL,'POST',request.headers.get('authorization'),{audience:'jusspay',product:'promptos'},1024);
  const now=Math.floor(Date.now()/1000);
  return value&&Object.keys(value).length===4&&value.audience==='jusspay'&&value.product==='promptos'&&appleSubject(value.subject)&&Number.isSafeInteger(value.expiresAt)&&value.expiresAt>now&&value.expiresAt<=now+900?value.subject:false;
 }catch{return false;}
}
export async function eligibleOpaqueApple(request,env){
 if(!enabled(env)||!isOpaqueAppleCredential(request))throw Error('Apple entitlement disabled');
 const value=await scopedJson(env.PROMPTOS_APPLE_JUSSPAY,entitlementURL,'GET',request.headers.get('authorization'),null,8192);
 if(!value||Object.keys(value).length!==1||!Array.isArray(value.entitlements)||value.entitlements.length>64||value.entitlements.some(row=>!row||row.product!=='promptos'||!Number.isSafeInteger(row.until)||!Array.isArray(row.entitlements)||row.entitlements.some(x=>typeof x!=='string')))throw Error('invalid Apple entitlement response');
 const now=Math.floor(Date.now()/1000);
 return value.entitlements.some(row=>row.until>now&&row.entitlements.includes('promptos.personal_prompts'));
}
