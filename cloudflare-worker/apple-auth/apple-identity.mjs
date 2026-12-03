// Pure token verification component. Not an authorization-code exchange or a session endpoint.
const ISSUER='https://appleid.apple.com';
const decoder=new TextDecoder('utf-8',{fatal:true});
const encoder=new TextEncoder();
function decode(value){
  if(typeof value!=='string'||!value||!/^[-_A-Za-z0-9]+$/.test(value)||value.length%4===1)throw Error('INVALID_ENCODING');
  return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));
}
const parse=value=>JSON.parse(decoder.decode(decode(value)));
export async function verifyAppleIdentity(token,{audience,nonce,keys,now=Math.floor(Date.now()/1000)}={}){
  try{
    if(typeof audience!=='string'||!/^[-.a-zA-Z0-9]{1,255}$/.test(audience)||typeof nonce!=='string'||!/^[-_a-zA-Z0-9]{32,128}$/.test(nonce)||!Number.isSafeInteger(now)||!Array.isArray(keys)||keys.length>32||typeof token!=='string'||token.length>8192)return null;
    const parts=token.split('.');if(parts.length!==3)return null;
    const h=parse(parts[0]),c=parse(parts[1]);
    if(h.alg!=='RS256'||h.crit!==undefined||typeof h.kid!=='string'||!/^[-_.a-zA-Z0-9]{1,128}$/.test(h.kid))return null;
    if(c.iss!==ISSUER||c.aud!==audience||typeof c.sub!=='string'||!/^[-._a-zA-Z0-9]{1,255}$/.test(c.sub)||c.nonce!==nonce||!Number.isSafeInteger(c.iat)||!Number.isSafeInteger(c.exp)||c.iat>now+60||c.exp<=now||c.exp<=c.iat||(c.nbf!==undefined&&(!Number.isSafeInteger(c.nbf)||c.nbf>now)))return null;
    const matching=keys.filter(k=>k&&k.kid===h.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig')&&!Object.hasOwn(k,'d'));
    if(matching.length!==1)return null;
    const key=await crypto.subtle.importKey('jwk',matching[0],{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
    if(key.algorithm.modulusLength<2048)return null;
    const valid=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),encoder.encode(parts[0]+'.'+parts[1]));
    return valid?{subject:ISSUER+'#'+c.sub,expiresAt:c.exp}:null;
  }catch{return null;}
}
