// Explicit account-memory candidate. No automatic capture, migration, or deletion.
import {inferLane,resolveNorthStar,recommendedRoute,LANE_REGISTRY} from '../src/prompt-memory.js';
import {limitedJson} from './private-library.mjs';
const STORE_URL='https://promptos-library.internal/v1/memory';
const ACCOUNT_URL='https://promptos-library-account.internal/v1/memory';
const KEY='prompt-memory-v1';
const MAX_RECORDS=50,MAX_OUTCOMES=20,MAX_SNAPSHOT_BYTES=512*1024;
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const text=(v,n,required=false)=>typeof v==='string'&&v.length<=n&&(!required||!!v.trim());
const revision=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const clean=(...fields)=>fields.every(v=>globalThis.PromptOSState.scanText(v).length===0);
const id=v=>typeof v==='string'&&/^pm_[a-f0-9-]{36}$/.test(v);
const safeToken=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9._-]{0,79}$/.test(v);
const jsonBytes=v=>new TextEncoder().encode(JSON.stringify(v)).length;
const outcomeFields=['founderIntentSatisfied','note','evidenceRef'];
function validOutcome(v){
  return exact(v,outcomeFields)&&[true,false,null].includes(v.founderIntentSatisfied)&&text(v.note,2000)&&text(v.evidenceRef,500)&&clean(v.note,v.evidenceRef);
}
export function validMemoryAction(v){
  if(!plain(v)||!revision(v.revision))return false;
  if(v.action==='record')return exact(v,['revision','action','prompt'])&&exact(v.prompt,['title','promptText','pack','platform'])&&text(v.prompt.title,200,true)&&text(v.prompt.promptText,20000,true)&&safeToken(v.prompt.pack)&&safeToken(v.prompt.platform)&&clean(v.prompt.title,v.prompt.promptText);
  if(v.action==='outcome')return exact(v,['revision','action','promptId','outcome'])&&id(v.promptId)&&validOutcome(v.outcome);
  return false;
}
function recordValid(p,subject){
  return exact(p,['id','ownerScope','title','promptText','pack','platform','laneId','northStar','route','status','libraryVisibility','outcomes','createdAt','updatedAt'])&&
    id(p.id)&&p.ownerScope===subject&&text(p.title,200,true)&&text(p.promptText,20000,true)&&safeToken(p.pack)&&safeToken(p.platform)&&Object.hasOwn(LANE_REGISTRY,p.laneId)&&
    exact(p.northStar,['metric'])&&p.northStar.metric===resolveNorthStar(p.laneId)&&JSON.stringify(p.route)===JSON.stringify(recommendedRoute(p.laneId))&&
    ['generated','outcome_pending','revision_required'].includes(p.status)&&p.libraryVisibility==='revision'&&
    text(p.createdAt,30,true)&&text(p.updatedAt,30,true)&&Array.isArray(p.outcomes)&&p.outcomes.length<=MAX_OUTCOMES&&p.outcomes.every(o=>exact(o,[...outcomeFields,'provenance','at'])&&o.provenance==='user-reported'&&text(o.at,30,true)&&validOutcome({founderIntentSatisfied:o.founderIntentSatisfied,note:o.note,evidenceRef:o.evidenceRef}))&&clean(p.title,p.promptText);
}
export function validMemorySnapshot(row,subject){
  return exact(row,['subject','revision','prompts'])&&row.subject===subject&&revision(row.revision)&&Array.isArray(row.prompts)&&row.prompts.length<=MAX_RECORDS&&row.prompts.every(p=>recordValid(p,subject))&&new Set(row.prompts.map(p=>p.id)).size===row.prompts.length&&jsonBytes(row)<=MAX_SNAPSHOT_BYTES;
}
export async function handlePrivateMemory(request,env,subject,reply){
  if(!env.PROMPTOS_LIBRARY_STORE?.fetch)return reply({error:'account storage unavailable'},503);
  let input;
  if(request.method==='POST'){
    try{input=await limitedJson(request);}catch{return reply({error:'invalid memory action'},400);}
    if(!validMemoryAction(input))return reply({error:'invalid memory action'},400);
  }
  try{
    const upstream=await env.PROMPTOS_LIBRARY_STORE.fetch(new Request(STORE_URL,{method:request.method,headers:{Authorization:request.headers.get('Authorization'),'X-PromptOS-Subject':subject,...(input?{'Content-Type':'application/json'}:{})},...(input?{body:JSON.stringify(input)}:{}),redirect:'error'}));
    if(input&&[400,404,409,413].includes(upstream.status))return reply({error:upstream.status===409?'memory revision conflict':'memory action rejected'},upstream.status);
    if(!upstream.ok)return reply({error:'account storage unavailable'},503);
    const row=await limitedJson(upstream);
    if(!validMemorySnapshot(row,subject)||(input&&row.revision!==input.revision+1))return reply({error:'account storage unavailable'},503);
    return reply({revision:row.revision,prompts:row.prompts},200);
  }catch{return reply({error:'account storage unavailable'},503);}
}
export async function accountMemory(request,storage,subject,reply){
  let input;
  if(request.method==='POST'){
    try{input=await limitedJson(request);}catch{return reply({error:'invalid memory action'},400);}
    if(!validMemoryAction(input))return reply({error:'invalid memory action'},400);
  }
  const read=async tx=>{
    const row=await tx.get(KEY)??{subject,revision:0,prompts:[]};
    if(!validMemorySnapshot(row,subject))throw Error('invalid stored memory');
    return row;
  };
  try{
    if(request.method==='GET')return reply(await read(storage));
    return await storage.transaction(async tx=>{
      const row=await read(tx);
      if(input.revision!==row.revision)return reply({error:'memory revision conflict'},409);
      const now=new Date().toISOString(),prompts=row.prompts.slice();
      if(input.action==='record'){
        if(prompts.length>=MAX_RECORDS)return reply({error:'memory limit reached'},413);
        const p=input.prompt,laneId=inferLane({pack:p.pack});
        prompts.push({id:'pm_'+crypto.randomUUID(),ownerScope:subject,...p,laneId,northStar:{metric:resolveNorthStar(laneId)},route:recommendedRoute(laneId),status:'generated',libraryVisibility:'revision',outcomes:[],createdAt:now,updatedAt:now});
      }else{
        const index=prompts.findIndex(p=>p.id===input.promptId);
        if(index<0)return reply({error:'memory record not found'},404);
        const p=prompts[index];
        if(p.outcomes.length>=MAX_OUTCOMES)return reply({error:'outcome limit reached'},413);
        prompts[index]={...p,updatedAt:now,status:input.outcome.founderIntentSatisfied===false?'revision_required':'outcome_pending',outcomes:[...p.outcomes,{...input.outcome,provenance:'user-reported',at:now}]};
      }
      const next={subject,revision:row.revision+1,prompts};
      if(!validMemorySnapshot(next,subject))return reply({error:'memory capacity or validation limit'},413);
      await tx.put(KEY,next);return reply(next);
    });
  }catch{return reply({error:'account storage unavailable'},503);}
}
export {STORE_URL as MEMORY_STORE_URL,ACCOUNT_URL as MEMORY_ACCOUNT_URL};
