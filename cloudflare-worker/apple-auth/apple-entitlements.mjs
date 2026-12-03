import {boundedText} from './bounded-text.mjs';
// Read-only, private billing status. This result is not a paid-route authorization.
export async function readAppleEntitlement(token,env,clock=()=>Math.floor(Date.now()/1000)){
  if(env?.PROMPTOS_APPLE_ENTITLEMENTS_ENABLED!=='true')return 'disabled';
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||typeof env.PROMPTOS_APPLE_JUSSPAY?.fetch!=='function')return 'unavailable';
  let timer;
  try{
    const controller=new AbortController();
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('billing_timeout'));},3000);});
    const r=await Promise.race([env.PROMPTOS_APPLE_JUSSPAY.fetch(new Request('https://jusspay.internal/entitlements/promptos/apple',{method:'GET',headers:{authorization:'Bearer '+token},redirect:'manual',signal:controller.signal})),deadline]);
    if(r.redirected||!r.ok)return 'unavailable';
    const result=JSON.parse(await Promise.race([boundedText(r,8192,3000),deadline]));
    if(!result||Object.keys(result).length!==1||!Array.isArray(result.entitlements)||result.entitlements.length>64)return 'unavailable';
    const now=clock();if(!Number.isSafeInteger(now))return 'unavailable';
    if(result.entitlements.some(row=>!row||row.product!=='promptos'||!Number.isSafeInteger(row.until)||!Array.isArray(row.entitlements)||row.entitlements.some(x=>typeof x!=='string')))return 'unavailable';
    return result.entitlements.some(row=>row.until>now&&row.entitlements.includes('promptos.personal_prompts'))?'active':'inactive';
  }catch{return 'unavailable';}finally{clearTimeout(timer);}
}
