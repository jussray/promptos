// Candidate only. The caller must supply a server-owned browser binding and durable transactional storage.
const RETURN_URI='https://promptos.jussco.company/auth/apple/callback';
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const validBinding=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{32,256}$/.test(v);
const validClock=v=>Number.isSafeInteger(v)&&v>0&&v<Number.MAX_SAFE_INTEGER-300;
const validState=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export async function startAppleTransaction(storage,{audience,redirectUri,browserBinding,now=Math.floor(Date.now()/1000)}={}){
  if(typeof audience!=='string'||!/^[-.A-Za-z0-9]{1,255}$/.test(audience)||redirectUri!==RETURN_URI||!validBinding(browserBinding)||!validClock(now))throw Error('APPLE_TRANSACTION_CONFIGURATION_INVALID');
  const state=random(),nonce=random(),bindingHash=await hash(browserBinding),key='apple-oauth:'+await hash(state);
  await storage.transaction(async tx=>{
    if(await tx.get(key)!==undefined)throw Error('APPLE_TRANSACTION_COLLISION');
    await tx.put(key,{product:'promptos',audience,redirectUri,nonce,bindingHash,createdAt:now,expiresAt:now+300,used:false});
  });
  return {state,nonce};
}
export async function claimAppleTransaction(storage,{state,browserBinding,now=Math.floor(Date.now()/1000)}={}){
  if(!validState(state)||!validBinding(browserBinding)||!validClock(now))return null;
  const key='apple-oauth:'+await hash(state),bindingHash=await hash(browserBinding);
  return storage.transaction(async tx=>{
    const row=await tx.get(key);
    if(!row||row.used!==false||row.bindingHash!==bindingHash||row.product!=='promptos'||row.redirectUri!==RETURN_URI||typeof row.audience!=='string'||!/^[-.A-Za-z0-9]{1,255}$/.test(row.audience)||!validState(row.nonce)||!validClock(row.createdAt)||row.expiresAt!==row.createdAt+300||now<row.createdAt||now>=row.expiresAt)return null;
    // Mark consumed atomically before an external code exchange. No retry can reuse this transaction.
    await tx.put(key,{used:true,expiresAt:row.expiresAt});
    return {nonce:row.nonce,audience:row.audience,redirectUri:row.redirectUri,product:row.product};
  });
}
