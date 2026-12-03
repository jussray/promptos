// Private service-binding candidate only. Never expose this handler on a public route.
const URL_PATH='https://promptos-apple-auth.internal/verify';
const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function verifyAppleSessionRequest(request,env,sessions){
  if(request.url!==URL_PATH)return json({error:'not_found'},404);
  if(request.method!=='POST')return json({error:'method_not_allowed'},405);
  if(env?.PROMPTOS_APPLE_SESSION_VERIFY_ENABLED!=='true')return json({error:'identity_unavailable'},503);
  const token=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization')||'')?.[1];
  if(!token)return json({error:'invalid_identity'},401);
  try{
    if(!request.body)return json({error:'invalid_request'},400);
    const reader=request.body.getReader();let body='',size=0;const decoder=new TextDecoder('utf-8',{fatal:true});
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>256){await reader.cancel();return json({error:'request_too_large'},413);}body+=decoder.decode(value,{stream:true});}body+=decoder.decode();}finally{reader.releaseLock();}
    let context;try{context=JSON.parse(body);}catch{return json({error:'invalid_request'},400);}
    if(!context||Object.keys(context).length!==2||context.audience!=='jusspay'||context.product!=='promptos')return json({error:'invalid_identity'},401);
    const identity=await sessions.verify(token);
    if(!identity||identity.audience!=='jusspay'||typeof identity.subject!=='string'||identity.subject.length>200||!/^https:\/\/appleid\.apple\.com#[A-Za-z0-9._-]+$/.test(identity.subject)||!Number.isSafeInteger(identity.expiresAt))return json({error:'invalid_identity'},401);
    return json({subject:identity.subject,audience:'jusspay',product:'promptos',expiresAt:identity.expiresAt});
  }catch{return json({error:'identity_unavailable'},503);}
}
