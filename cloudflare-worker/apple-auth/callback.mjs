// Candidate server-side exchange. No client-side secrets, account linking, sessions or entitlements.
import {claimAppleTransaction} from './transaction.mjs';
import {verifyAppleIdentity} from './apple-identity.mjs';
const validAudience=v=>typeof v==='string'&&/^[-.A-Za-z0-9]{1,255}$/.test(v);
const validSecret=v=>typeof v==='string'&&v.length<=8192&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v);
const validCode=v=>typeof v==='string'&&v.length<=4096&&/^[A-Za-z0-9._-]+$/.test(v);
async function readBoundedJson(response,max){
 if(!response.ok||response.redirected||!response.body)return null;
 const reader=response.body.getReader();let bytes=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>max){await reader.cancel();return null;}chunks.push(value);}const buffer=new Uint8Array(bytes);let offset=0;for(const c of chunks){buffer.set(c,offset);offset+=c.byteLength;}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer));}finally{reader.releaseLock();}
}
export async function completeAppleCallback({storage,state,browserBinding,code,audience,clientSecret,now=Math.floor(Date.now()/1000),fetchImpl=fetch,verify=verifyAppleIdentity}={}){
 if(!validAudience(audience)||!validSecret(clientSecret)||!validCode(code))return null;
 try{
  const tx=await claimAppleTransaction(storage,{state,browserBinding,now});
  if(!tx||tx.audience!==audience||tx.product!=='promptos')return null;
  const form=new URLSearchParams({grant_type:'authorization_code',code,client_id:tx.audience,client_secret:clientSecret,redirect_uri:tx.redirectUri});
  const response=await fetchImpl('https://appleid.apple.com/auth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:form.toString(),redirect:'error',signal:AbortSignal.timeout(10000)});
  const tokens=await readBoundedJson(response,65536);
  if(typeof tokens?.id_token!=='string'||!tokens.id_token||tokens.id_token.length>8192)return null;
  const keyResponse=await fetchImpl('https://appleid.apple.com/auth/keys',{method:'GET',headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(5000)});
  const keys=await readBoundedJson(keyResponse,65536);
  if(!Array.isArray(keys?.keys))return null;
  const identity=await verify(tokens.id_token,{audience:tx.audience,nonce:tx.nonce,keys:keys.keys,now});
  if(!identity||typeof identity.subject!=='string'||!/^https:\/\/appleid\.apple\.com#[A-Za-z0-9._-]{1,255}$/.test(identity.subject)||!Number.isSafeInteger(identity.expiresAt)||identity.expiresAt<=now)return null;
  return {product:tx.product,subject:identity.subject,expiresAt:identity.expiresAt};
 }catch{return null;}
}
