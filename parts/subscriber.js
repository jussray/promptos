// Thin subscriber client: all recipe listing and compilation occur on the server.
(function(){
'use strict';
const q=id=>document.getElementById(id),api=window.PromptOSBilling;
let generation=0, paid=false, listSeq=0, compileSeq=0, selected=null, result=null, offset=0, query='', revision=null, library=[], saving=false, variants=null;
const status=text=>{q('subscriberStatus').textContent=text;};
let memoryRevision=null,memoryRows=[],memoryBusy=false,memoryTarget=null;
const memoryMessage=text=>{q('subscriberMemoryStatus').textContent=text;};
function syncMemoryControls(){
  q('subscriberRecordMemory').disabled=!paid||memoryBusy||memoryRevision===null||!selected||!result?.readyToCopy;
  q('subscriberMemoryRefresh').disabled=!paid||memoryBusy||!api.durableLibrary;
  q('subscriberMemoryOutcome').querySelector('button[type=submit]').disabled=!paid||memoryBusy||memoryRevision===null||!memoryTarget;
}
function closeMemoryOutcome(){
  memoryTarget=null;q('subscriberMemoryOutcome').reset();q('subscriberMemoryOutcome').hidden=true;q('subscriberMemoryTitle').textContent='';
}
function clearMemory(){
  memoryRevision=null;memoryRows=[];memoryBusy=false;closeMemoryOutcome();
  q('subscriberMemoryList').replaceChildren();memoryMessage('Account memory unavailable.');syncMemoryControls();
}
function renderMemory(){
  const list=q('subscriberMemoryList');list.replaceChildren();
  for(const row of memoryRows){
    const li=document.createElement('li'),button=document.createElement('button'),detail=document.createElement('p');
    button.type='button';button.textContent=row.title;button.disabled=memoryBusy;
    const latest=row.outcomes?.at(-1);
    detail.textContent=row.status+' · '+(row.northStar?.metric||'')+(latest?' · user-reported: '+latest.note:'');
    button.addEventListener('click',()=>{
      if(!paid||memoryBusy||memoryRevision===null)return;
      closeMemoryOutcome();memoryTarget=row.id;q('subscriberMemoryTitle').textContent=row.title;
      q('subscriberMemoryOutcome').hidden=false;syncMemoryControls();
    });
    li.append(button,detail);list.append(li);
  }
  memoryMessage(memoryRevision===null?'Account memory unavailable.':memoryRows.length+' records · account memory loaded.');
  syncMemoryControls();
}
async function loadMemory(){
  if(!paid||!api.durableLibrary||memoryBusy)return;
  const g=generation;memoryBusy=true;syncMemoryControls();
  try{
    const data=await api.readMemory();if(!current(g))return;
    memoryRevision=data.revision;memoryRows=data.prompts;
    if(memoryTarget&&!memoryRows.some(p=>p.id===memoryTarget))closeMemoryOutcome();
    renderMemory();
  }catch(error){
    if(!current(g))return;
    memoryRevision=null;memoryRows=[];renderMemory();
    denied(error,g);
  }finally{if(current(g)){memoryBusy=false;renderMemory();}}
}
async function mutateMemory(action){
  if(!paid||memoryBusy||memoryRevision===null)return false;
  const g=generation;memoryBusy=true;syncMemoryControls();
  let ok=false,conflict=false;
  try{
    const data=await api.writeMemory({revision:memoryRevision,...action});
    if(!current(g))return false;
    memoryRevision=data.revision;memoryRows=data.prompts;
    if(action.action==='outcome')closeMemoryOutcome();
    ok=true;
  }catch(error){
    if(!current(g))return false;
    conflict=error.message==='memory revision conflict'||error.message==='library revision conflict';
    memoryRevision=null;memoryRows=[];renderMemory();
    if(!conflict)denied(error,g);
  }finally{if(current(g)){memoryBusy=false;renderMemory();}}
  if(!current(g))return false;
  if(conflict){await loadMemory();if(current(g))memoryMessage('Memory changed. Review the latest records and retry explicitly.');}
  else if(ok)memoryMessage(memoryRows.length+' records · acknowledged by account storage.');
  else memoryMessage('Write not confirmed. Refresh before retrying.');
  return ok;
}
q('subscriberMemoryRefresh').addEventListener('click',loadMemory);
q('subscriberMemoryCancel').addEventListener('click',()=>{closeMemoryOutcome();syncMemoryControls();});
q('subscriberRecordMemory').addEventListener('click',()=>{
  if(q('subscriberRecordMemory').disabled||!selected||!result?.readyToCopy)return;
  const token=value=>{const v=String(value||'general').toLowerCase();return /^[a-z0-9][a-z0-9._-]{0,79}$/.test(v)?v:'general';};
  const prompt={title:String(selected.title||'Untitled prompt').slice(0,200),promptText:result.preview,pack:token(selected.pack),platform:token(selected.platform||'chatgpt')};
  if(prompt.promptText.length>20000||[prompt.title,prompt.promptText].some(v=>window.PromptOSState.scanText(v).length)){memoryMessage('Record rejected: content exceeds limits or contains sensitive-looking material.');return;}
  mutateMemory({action:'record',prompt});
});
q('subscriberMemoryOutcome').addEventListener('submit',event=>{
  event.preventDefault();
  if(!paid||memoryBusy||!memoryTarget||memoryRevision===null)return;
  const value=q('subscriberMemoryResult').value, note=q('subscriberMemoryNote').value,evidenceRef=q('subscriberMemoryEvidence').value;
  if([note,evidenceRef].some(v=>window.PromptOSState.scanText(v).length)){memoryMessage('Remove sensitive-looking material before reporting an outcome.');return;}
  mutateMemory({action:'outcome',promptId:memoryTarget,outcome:{founderIntentSatisfied:value==='true'?true:value==='false'?false:null,note,evidenceRef}});
});
function clearEditor(){
  compileSeq++;selected=null;result=null;variants=null;
  q('subscriberCompileForm').hidden=false;q('subscriberVariant').onchange=null;q('subscriberVariant').hidden=true;q('subscriberVariantLabel').hidden=true;q('subscriberVariant').replaceChildren();
  q('subscriberEditor').hidden=true;q('subscriberTitle').textContent='';q('subscriberDescription').textContent='';
  q('subscriberInputs').replaceChildren();q('subscriberOutput').textContent='';
  q('subscriberCopy').disabled=true;q('subscriberSave').disabled=true;syncMemoryControls();
}
function lock(){
  generation++;listSeq++;paid=false;offset=0;query='';revision=null;library=[];saving=false;
  q('subscriberCatalogMode').value='catalog';q('subscriberQuery').value='';q('subscriberRecipes').replaceChildren();q('subscriberCount').textContent='';
  q('subscriberPrev').disabled=true;q('subscriberNext').disabled=true;
  q('subscriberLibrary').replaceChildren();q('subscriberLibraryStatus').textContent='Account storage unavailable until verified.';
  q('subscriberBuilder').reset();q('subscriberFreestyle').reset();q('subscriberImport').value='';
  q('subscriberExport').disabled=true;q('subscriberImport').disabled=true;
  clearMemory();clearEditor();status('');
}
function current(g){return paid&&generation===g;}
function denied(error,g){
  if(!current(g))return;
  if(['sign in required','paid account required','account changed'].includes(error.message)){
    lock();window.PromptOSAuth.signOut();return;
  }
  status('Request unavailable. Try again.');
}
async function loadCatalog(){
  const g=generation,seq=++listSeq;
  if(!current(g))return;
  q('subscriberRecipes').replaceChildren();q('subscriberPrev').disabled=true;q('subscriberNext').disabled=true;
  try{
    const quick=q('subscriberCatalogMode').value==='quick';
    const page=await (quick?api.listQuick:api.listCatalog)(query,offset);
    if(!current(g)||seq!==listSeq)return;
    if(!Array.isArray(page.recipes)||page.recipes.length>24||!Number.isSafeInteger(page.total))throw Error('invalid catalog');
    page.recipes.forEach(recipe=>{
      const button=document.createElement('button'),detail=document.createElement('small');
      button.type='button';button.textContent=recipe.title;detail.textContent=recipe.description||'';button.append(detail);
      button.addEventListener('click',()=>quick?chooseQuick(recipe):choose(recipe));q('subscriberRecipes').append(button);
    });
    q('subscriberCount').textContent=page.total+' matching recipes';
    q('subscriberPrev').disabled=offset===0;q('subscriberNext').disabled=offset+24>=page.total;
  }catch(error){denied(error,g);}
}
function chooseQuick(recipe){
  if(!paid||saving||!Array.isArray(recipe.platforms)||!recipe.platforms.length)return;
  clearEditor();q('subscriberTitle').textContent=recipe.title;q('subscriberDescription').textContent=recipe.description||'';
  q('subscriberEditor').hidden=false;q('subscriberCompileForm').hidden=true;
  const control=q('subscriberVariant');
  for(const platform of recipe.platforms){const option=document.createElement('option');option.value=platform;option.textContent=platform;control.append(option);}
  control.hidden=false;q('subscriberVariantLabel').hidden=false;
  const load=async()=>{
    const g=generation,seq=++compileSeq,platform=control.value;
    result=null;q('subscriberCopy').disabled=true;q('subscriberSave').disabled=true;q('subscriberOutput').textContent='';syncMemoryControls();
    try{
      const output=await api.openQuick({id:recipe.id,platform});
      if(!current(g)||seq!==compileSeq)return;
      const body=output.versions?.[platform];
      if(typeof body!=='string'||!body.trim())throw Error('invalid quick response');
      selected={title:recipe.title,description:recipe.description||'',pack:recipe.pack,platform};
      result={ok:true,readyToCopy:true,preview:body};
      q('subscriberOutput').textContent=body;q('subscriberCopy').disabled=false;q('subscriberSave').disabled=revision===null||saving;syncMemoryControls();
    }catch(error){if(seq===compileSeq)denied(error,g);}
  };
  control.onchange=()=>{if(!saving)load();};load();
}
function choose(recipe){
  if(!paid||saving)return;
  clearEditor();selected=recipe;
  q('subscriberTitle').textContent=recipe.title;q('subscriberDescription').textContent=recipe.description||'';
  for(const key of recipe.inputs||[]){
    const label=document.createElement('label'),input=document.createElement('textarea');
    input.id='subscriberInput-'+q('subscriberInputs').children.length;input.dataset.key=key;input.maxLength=10000;input.rows=3;
    label.htmlFor=input.id;label.textContent=key;
    input.addEventListener('input',()=>{compileSeq++;result=null;q('subscriberOutput').textContent='';q('subscriberCopy').disabled=true;q('subscriberSave').disabled=true;syncMemoryControls();});
    q('subscriberInputs').append(label,input);
  }
  q('subscriberEditor').hidden=false;
}
function renderLibrary(){
  const list=q('subscriberLibrary');list.replaceChildren();
  for(const prompt of library){
    const item=document.createElement('li'),button=document.createElement('button');
    button.type='button';button.textContent=prompt.title;
    button.addEventListener('click',()=>{if(!paid||saving)return;clearEditor();q('subscriberTitle').textContent=prompt.title;q('subscriberOutput').textContent=prompt.body;q('subscriberEditor').hidden=false;q('subscriberCompileForm').hidden=true;q('subscriberCopy').disabled=false;});
    item.append(button);list.append(item);
  }
  q('subscriberLibraryStatus').textContent=revision===null?'Account storage unavailable.':'Account library loaded from server.';
  q('subscriberExport').disabled=revision===null||saving;q('subscriberImport').disabled=revision===null||saving;
}
async function loadLibrary(){
  const g=generation;
  if(!current(g)||!api.durableLibrary)return;
  try{const data=await api.readLibrary();if(!current(g))return;revision=data.revision;library=data.prompts;renderLibrary();q('subscriberSave').disabled=!result?.readyToCopy||saving;}
  catch(error){denied(error,g);}
}
async function activate(){
  if(paid)return;
  paid=true;await Promise.all([loadCatalog(),loadLibrary(),loadMemory()]);
}
q('subscriberCatalogMode').addEventListener('change',()=>{if(!paid)return;clearEditor();offset=0;loadCatalog();});
q('subscriberSearchForm').addEventListener('submit',e=>{e.preventDefault();if(!paid)return;query=q('subscriberQuery').value.trim();offset=0;loadCatalog();});
q('subscriberPrev').addEventListener('click',()=>{offset=Math.max(0,offset-24);loadCatalog();});
q('subscriberNext').addEventListener('click',()=>{offset+=24;loadCatalog();});
q('subscriberCompileForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!paid||!selected||saving)return;
  const g=generation,seq=++compileSeq,recipe=selected;
  const inputs=Object.fromEntries(Array.from(q('subscriberInputs').querySelectorAll('textarea'),el=>[el.dataset.key,el.value]));
  result=null;q('subscriberCopy').disabled=true;q('subscriberSave').disabled=true;q('subscriberOutput').textContent='';syncMemoryControls();
  try{
    const output=await api.compileCatalog(recipe.id,inputs);
    if(!current(g)||seq!==compileSeq||recipe!==selected)return;
    if(output.ok!==true||typeof output.preview!=='string')throw Error('invalid compile response');
    result=output;q('subscriberOutput').textContent=output.preview;
    q('subscriberCopy').disabled=!output.readyToCopy;q('subscriberSave').disabled=!output.readyToCopy||revision===null;
    syncMemoryControls();status(output.readyToCopy?'Compiled on server.':'Complete required context before saving.');
  }catch(error){denied(error,g);}
});
function selectVariant(platform){
  if(!paid||!variants||!Object.hasOwn(variants.versions,platform))return;
  const body=variants.versions[platform];
  if(typeof body!=='string'||!body.trim())return;
  selected={title:variants.title,description:variants.sub||'',pack:variants.cat||'custom',platform};
  result={ok:true,readyToCopy:true,preview:body};
  q('subscriberOutput').textContent=body;q('subscriberCopy').disabled=false;
  q('subscriberSave').disabled=revision===null||saving;syncMemoryControls();
}
async function generateAdvanced(method,data){
  if(!paid||saving)return;
  clearEditor();const g=generation,seq=compileSeq;
  try{
    const output=await method(data);
    if(!current(g)||seq!==compileSeq)return;
    if(typeof output.title!=='string'||!output.versions||typeof output.versions!=='object'||Array.isArray(output.versions))throw Error('invalid advanced response');
    const platforms=Object.keys(output.versions).filter(p=>typeof output.versions[p]==='string'&&output.versions[p].trim());
    if(!platforms.length||platforms.length>12)throw Error('invalid advanced response');
    variants=output;q('subscriberTitle').textContent=output.title;q('subscriberDescription').textContent=output.sub||'';
    q('subscriberCompileForm').hidden=true;q('subscriberEditor').hidden=false;
    const control=q('subscriberVariant');
    for(const platform of platforms){const option=document.createElement('option');option.value=platform;option.textContent=platform;control.append(option);}
    control.hidden=platforms.length===1;q('subscriberVariantLabel').hidden=control.hidden;
    selectVariant(platforms[0]);status('Generated on server.');
  }catch(error){if(seq===compileSeq)denied(error,g);}
}
q('subscriberBuilder').addEventListener('submit',e=>{
  e.preventDefault();
  generateAdvanced(api.buildAdvanced,{pack:q('subscriberBuilderPack').value,platform:q('subscriberBuilderPlatform').value,project:q('subscriberBuilderProject').value,task:q('subscriberBuilderTask').value,constraints:q('subscriberBuilderConstraints').value,format:q('subscriberBuilderFormat').value});
});
q('subscriberFreestyle').addEventListener('submit',e=>{
  e.preventDefault();generateAdvanced(api.generateFreestyle,{ask:q('subscriberFreestyleAsk').value,platforms:Array.from(q('subscriberFreestylePlatforms').selectedOptions,o=>o.value)});
});
for(const form of [q('subscriberBuilder'),q('subscriberFreestyle')])form.addEventListener('input',()=>{if(!saving)clearEditor();});
q('subscriberVariant').addEventListener('change',e=>{if(!saving)selectVariant(e.target.value);});
function validBackup(record){
  const fields=['id','title','sub','cat','platforms','body','ts','emoji'];
  const bounded=(v,n,required=false)=>typeof v==='string'&&v.length<=n&&(!required||!!v.trim());
  return record&&typeof record==='object'&&!Array.isArray(record)&&Object.keys(record).length===fields.length&&fields.every(k=>Object.hasOwn(record,k))&&
    /^c_[A-Za-z0-9_-]{1,80}$/.test(record.id)&&typeof record.id==='string'&&bounded(record.title,200,true)&&bounded(record.sub,500)&&bounded(record.cat,80,true)&&bounded(record.body,20000,true)&&bounded(record.emoji,32)&&
    Array.isArray(record.platforms)&&record.platforms.length<=20&&record.platforms.every(p=>bounded(p,40,true))&&Number.isSafeInteger(record.ts)&&record.ts>=0;
}
q('subscriberImport').addEventListener('change',async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file||!paid||saving||revision===null)return;
  const g=generation;saving=true;renderLibrary();q('subscriberSave').disabled=true;
  try{
    if(file.size>1024*1024)throw Error('invalid backup');
    const data=JSON.parse(await file.text());
    if(!current(g))return;
    if(!data||!Array.isArray(data.custom)||data.custom.length>200||!data.custom.every(validBackup)||new Set(data.custom.map(p=>p.id)).size!==data.custom.length||window.PromptOSState.scanState({custom:data.custom}).length)throw Error('invalid backup');
    const fresh=await api.readLibrary();
    if(!current(g))return;
    const known=new Set(fresh.prompts.map(p=>p.id)), additions=data.custom.filter(p=>!known.has(p.id));
    if(fresh.prompts.length+additions.length>200)throw Error('library limit');
    const saved=additions.length?await api.writeLibrary(fresh.revision,fresh.prompts.concat(additions)):fresh;
    if(!current(g))return;
    revision=saved.revision;library=saved.prompts;
    status('Imported '+additions.length+' prompts; '+(data.custom.length-additions.length)+' existing IDs preserved. Only prompts imported.');
  }catch(error){
    if(current(g)){
      if(error.message==='library revision conflict'){revision=null;library=[];await loadLibrary();if(current(g))status('Library changed. Retry import.');}
      else if(['invalid backup','library limit'].includes(error.message)||error instanceof SyntaxError)status('Import rejected: invalid backup or library limit. Existing records unchanged.');
      else denied(error,g);
    }
  }finally{if(current(g)){saving=false;renderLibrary();q('subscriberSave').disabled=revision===null||!result?.readyToCopy;}}
});
q('subscriberExport').addEventListener('click',async()=>{
  if(!paid||saving||revision===null)return;
  const g=generation;saving=true;renderLibrary();q('subscriberSave').disabled=true;
  try{
    const fresh=await api.readLibrary();if(!current(g))return;
    revision=fresh.revision;library=fresh.prompts;
    if(window.PromptOSState.scanState({custom:library}).length){status('Export blocked by sensitive material validation.');return;}
    const blob=new Blob([JSON.stringify({version:1,custom:library},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='promptos-library.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    status('Exported current account prompts.');
  }catch(error){denied(error,g);}
  finally{if(current(g)){saving=false;renderLibrary();q('subscriberSave').disabled=revision===null||!result?.readyToCopy;}}
});
q('subscriberCopy').addEventListener('click',async()=>{if(!paid||q('subscriberCopy').disabled)return;try{await navigator.clipboard.writeText(q('subscriberOutput').textContent);}catch{status('Select and copy the output manually.');}});
q('subscriberSave').addEventListener('click',async()=>{
  if(!paid||saving||!selected||!result?.readyToCopy||revision===null)return;
  const g=generation,recipe=selected,output=result;
  saving=true;q('subscriberSave').disabled=true;renderLibrary();
  const record={id:'c_'+crypto.randomUUID(),title:recipe.title,sub:String(recipe.description||'').slice(0,500),cat:String(recipe.pack||'custom').slice(0,80),platforms:[recipe.platform||'chatgpt'],body:output.preview,ts:Date.now(),emoji:'✨'};
  try{
    if(window.PromptOSState.scanState({custom:[record]}).length){status('Prompt contains sensitive-looking material; remove it before saving.');return;}
    const data=await api.writeLibrary(revision,library.concat(record));
    if(!current(g))return;
    revision=data.revision;library=data.prompts;renderLibrary();status('Saved to account library.');
  }catch(error){
    if(current(g)&&error.message==='library revision conflict'){revision=null;library=[];renderLibrary();await loadLibrary();status('Library changed. Review and retry your save.');}
    else denied(error,g);
  }finally{if(current(g)){saving=false;renderLibrary();q('subscriberSave').disabled=revision===null||!result?.readyToCopy;}}
});
for(const event of ['promptos:authed','promptos:guest','promptos:signedout','promptos:access-revoked'])window.addEventListener(event,lock);
window.addEventListener('promptos:paid-workspace',activate);
lock();
})();
