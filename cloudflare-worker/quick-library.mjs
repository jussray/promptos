import {limitedJson} from './private-library.mjs';
export async function handleQuickLibrary(request,env,pathname,reply){
  if(env.PROMPTOS_PAID_CATALOG_ENABLED!=='true')return reply({error:'quick library unavailable'},503);
  try{
    const {quickLibrary}=await import('../dist/promptos-quick-library.mjs');
    if(pathname==='/prompts/quick'){
      const params=new URL(request.url).searchParams;
      if([...params.keys()].some(k=>!['q','offset','limit'].includes(k)||params.getAll(k).length!==1))return reply({error:'invalid filters'},400);
      const q=(params.get('q')||'').trim().toLowerCase(),limitRaw=params.get('limit')||'24',offsetRaw=params.get('offset')||'0';
      const limit=Number(limitRaw),offset=Number(offsetRaw);
      if(q.length>120||!(/^\d+$/).test(limitRaw)||!(/^\d+$/).test(offsetRaw)||!Number.isSafeInteger(offset)||offset>quickLibrary.length||!Number.isSafeInteger(limit)||limit<1||limit>50)return reply({error:'invalid filters'},400);
      const matching=quickLibrary.filter(p=>!q||[p.title,p.description,p.pack].join(' ').toLowerCase().includes(q));
      return reply({version:'quick-library-v1',total:matching.length,offset,limit,recipes:matching.slice(offset,offset+limit).map(({id,title,description,pack,platforms})=>({id,title,description,pack,platforms}))},200);
    }
    let body;try{body=await limitedJson(request);}catch{return reply({error:'invalid quick request'},400);}
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||!Object.hasOwn(body,'id')||!Object.hasOwn(body,'platform')||typeof body.id!=='string'||!/^quick:\d+$/.test(body.id)||typeof body.platform!=='string'||!(/^[a-z][a-z0-9_-]{0,39}$/).test(body.platform)||['__proto__','constructor','prototype'].includes(body.platform))return reply({error:'invalid quick request'},400);
    const selected=quickLibrary.find(p=>p.id===body.id);
    if(!selected)return reply({error:'quick prompt not found'},404);
    if(!Object.hasOwn(selected.versions,body.platform))return reply({error:'invalid platform'},400);
    return reply({title:selected.title,sub:selected.description,cat:selected.pack,platforms:[body.platform],versions:{[body.platform]:selected.versions[body.platform]}},200);
  }catch{return reply({error:'quick library unavailable'},503);}
}
