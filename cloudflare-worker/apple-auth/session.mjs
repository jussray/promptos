// Server-only candidate: issue only from an independently verified Apple callback result.
// The returned identity is NOT an entitlement, and this module exposes no HTTP route.
const validToken=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const validSubject=v=>typeof v==='string'&&v.length<=200&&/^https:\/\/appleid\.apple\.com#[A-Za-z0-9._-]+$/.test(v);
const validClock=v=>Number.isSafeInteger(v)&&v>0&&v<Number.MAX_SAFE_INTEGER-900;
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
const keyFor=async token=>'apple-session:'+hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));
export function createAppleSessionStore(storage,{now=()=>Math.floor(Date.now()/1000)}={}){
  return {
    async issue(identity){
      const createdAt=now();
      if(!validClock(createdAt)||identity?.product!=='promptos'||!validSubject(identity.subject)||!Number.isSafeInteger(identity.expiresAt)||identity.expiresAt<=createdAt)throw Error('APPLE_SESSION_IDENTITY_INVALID');
      const expiresAt=Math.min(identity.expiresAt,createdAt+900),token=hex(crypto.getRandomValues(new Uint8Array(32))),key=await keyFor(token);
      await storage.transaction(async tx=>{
        if(await tx.get(key)!==undefined)throw Error('APPLE_SESSION_COLLISION');
        await tx.put(key,{product:'promptos',subject:identity.subject,createdAt,expiresAt,revoked:false});
      });
      return {token,expiresAt};
    },
    async verify(token){
      if(!validToken(token))return null;
      try{
        const key=await keyFor(token);
        return await storage.transaction(async tx=>{
          const row=await tx.get(key),time=now();
          if(!validClock(time)||row?.revoked!==false||row.product!=='promptos'||!validSubject(row.subject)||!validClock(row.createdAt)||!Number.isSafeInteger(row.expiresAt)||row.expiresAt>row.createdAt+900||time<row.createdAt||time>=row.expiresAt)return null;
          return {subject:row.subject,audience:'jusspay',expiresAt:row.expiresAt};
        });
      }catch{return null;}
    },
    async revoke(token){
      if(!validToken(token))return;
      const key=await keyFor(token);
      await storage.transaction(async tx=>{
        const row=await tx.get(key);
        if(row?.revoked===false)await tx.put(key,{revoked:true,expiresAt:row.expiresAt});
      });
    }
  };
}
