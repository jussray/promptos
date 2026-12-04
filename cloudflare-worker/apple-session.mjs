// Apple-linked accounts use the dedicated Supabase issuer, never an unverified Apple JWT.
import {validOpaqueAppleSubject} from './opaque-apple-session.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function originFor(env){
  const url=env?.PROMPTOS_SUPABASE_URL;
  return env?.PROMPTOS_OPAQUE_APPLE_ENABLED!=='true' && env?.PROMPTOS_APPLE_SESSION_ENABLED==='true' && typeof url==='string' && /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) && typeof env.PROMPTOS_SUPABASE_ANON_KEY==='string' && env.PROMPTOS_SUPABASE_ANON_KEY.trim() ? url : null;
}
export function validLibrarySubject(subject,env){
  if(typeof subject!=='string')return false;
  if(/^https:\/\/accounts\.google\.com#[A-Za-z0-9_-]{1,128}$/.test(subject))return true;
  if(validOpaqueAppleSubject(subject,env))return true;
  const origin=originFor(env), prefix=origin+'/auth/v1#';
  return !!origin && subject.startsWith(prefix) && uuid.test(subject.slice(prefix.length));
}
export async function verifyAppleSession(request,claims,env,http=fetch){
  const origin=originFor(env), now=Date.now()/1000;
  if(!origin||claims?.iss!==origin+'/auth/v1'||claims.aud!=='authenticated'||claims.role!=='authenticated'||claims.is_anonymous===true||typeof claims.sub!=='string'||!uuid.test(claims.sub)||!Number.isSafeInteger(claims.exp)||claims.exp<=now||(claims.nbf!==undefined&&(!Number.isSafeInteger(claims.nbf)||claims.nbf>now)))return false;
  const authorization=request.headers.get('Authorization');
  if(!authorization||!/^Bearer\s+\S+$/i.test(authorization)||authorization.length>8192)return false;
  try{
    const response=await http(origin+'/auth/v1/user',{method:'GET',headers:{authorization,apikey:env.PROMPTOS_SUPABASE_ANON_KEY},redirect:'error',signal:AbortSignal.timeout(5000)});
    if(!response.ok)return false;
    const user=await response.json();
    const confirmed=typeof user?.email_confirmed_at==='string'?Date.parse(user.email_confirmed_at):NaN;
    if(user?.id!==claims.sub||user.aud!=='authenticated'||user.is_anonymous!==false||!Number.isFinite(confirmed)||confirmed>Date.now()||!Array.isArray(user.app_metadata?.providers)||!user.app_metadata.providers.includes('apple')||claims.exp<=Date.now()/1000)return false;
    return claims.iss+'#'+user.id;
  }catch{return false;}
}
