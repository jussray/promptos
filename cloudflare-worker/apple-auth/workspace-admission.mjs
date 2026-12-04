import {boundedText} from './bounded-text.mjs';

// Status only: do not return upstream identifiers, credentials, or response headers.
export function classifyAdmission(status,value){
 if(status===401)return 'signed-out';
 if(status===402)return 'inactive';
 if(status!==200||!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==3)return 'unavailable';
 return value.admitted===true&&value.persistence==='session-only'&&typeof value.subject==='string'&&value.subject.length<=200&&/^https:\/\/appleid\.apple\.com#[A-Za-z0-9._-]+$/.test(value.subject)?'admitted':'unavailable';
}

export async function readAppleWorkspaceAdmission(token,env){
 if(env?.PROMPTOS_APPLE_WORKSPACE_ADMISSION_ENABLED!=='true'||env.PROMPTOS_APPLE_BROWSER_ENABLED!=='true'||env.PROMPTOS_APPLE_ENTITLEMENTS_ENABLED!=='true')return 'disabled';
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return 'signed-out';
 if(typeof env.PROMPTOS_APPLE_PROVIDER?.fetch!=='function')return 'unavailable';
 let timer;
 try{
  const controller=new AbortController();
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('admission_timeout'));},3000);});
  const req=new Request('https://promptos-provider.internal/prompts/admit',{method:'POST',headers:{authorization:'Bearer '+token},redirect:'manual',signal:controller.signal});
  const response=await Promise.race([env.PROMPTOS_APPLE_PROVIDER.fetch(req),deadline]);
  if(response.redirected)return 'unavailable';
  if(response.status!==200)return classifyAdmission(response.status,null);
  return classifyAdmission(200,JSON.parse(await Promise.race([boundedText(response,1024,3000),deadline])));
 }catch{return 'unavailable';}finally{clearTimeout(timer);}
}
