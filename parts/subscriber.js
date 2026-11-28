// Thin subscriber client: all recipe listing and compilation occur on the server.
(function(){
'use strict';
const q=id=>document.getElementById(id),api=window.PromptOSBilling;
let generation=0, paid=false, listSeq=0, compileSeq=0, selected=null, result=null, offset=0, query='', revision=null, library=[], saving=false;
const status=text=>{q('subscriberStatus').textContent=text;};
function clearEditor(){
  compileSeq++;selected=null;result=null;
  q('subscriberEditor').hidden=true;q('subscriberTitle').textContent='';q('subscriberDescription').textContent='';
  q('subscriberInputs').replaceChildren();q('subscriberOutput').textContent='';
  q('subscriberCopy').disabled=true;q('subscriberSave').disabled=true;
}
function lock(){
  generation++;listSeq++;paid=false;offset=0;query='';revision=null;library=[];saving=false;
  q('subscriberQuery').value='';q('subscriberRecipes').replaceChildren();q('subscriberCount').textContent='';
  q('subscriberPrev').disabled=true;q('subscriberNext').disabled=true;
  q('subscriberLibrary').replaceChildren();q('subscriberLibraryStatus').textContent='Account storage unavailable until verified.';
  clearEditor();status('');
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
    const page=await api.listCatalog(query,offset);
    if(!current(g)||seq!==listSeq)return;
    if(!Array.isArray(page.recipes)||page.recipes.length>24||!Number.isSafeInteger(page.total))throw Error('invalid catalog');
    page.recipes.forEach(recipe=>{
      const button=document.createElement('button'),detail=document.createElement('small');
      button.type='button';button.textContent=recipe.title;detail.textContent=recipe.description||'';button.append(detail);
      button.addEventListener('click',()=>choose(recipe));q('subscriberRecipes').append(button);
    });
    q('subscriberCount').textContent=page.total+' matching recipes';
    q('subscriberPrev').disabled=offset===0;q('subscriberNext').disabled=offset+24>=page.total;
  }catch(error){denied(error,g);}
}
function choose(recipe){
  if(!paid||saving)return;
  clearEditor();selected=recipe;
  q('subscriberTitle').textContent=recipe.title;q('subscriberDescription').textContent=recipe.description||'';
  for(const key of recipe.inputs||[]){
    const label=document.createElement('label'),input=document.createElement('textarea');
    input.id='subscriberInput-'+q('subscriberInputs').children.length;input.dataset.key=key;input.maxLength=10000;input.rows=3;
    label.htmlFor=input.id;label.textContent=key;
    input.addEventListener('input',()=>{compileSeq++;result=null;q('subscriberOutput').textContent='';q('subscriberCopy').disabled=true;q('subscriberSave').disabled=true;});
    q('subscriberInputs').append(label,input);
  }
  q('subscriberEditor').hidden=false;
}
function renderLibrary(){
  const list=q('subscriberLibrary');list.replaceChildren();
  for(const prompt of library){
    const item=document.createElement('li'),button=document.createElement('button');
    button.type='button';button.textContent=prompt.title;
    button.addEventListener('click',()=>{if(!paid||saving)return;clearEditor();q('subscriberTitle').textContent=prompt.title;q('subscriberOutput').textContent=prompt.body;q('subscriberEditor').hidden=false;q('subscriberCopy').disabled=false;});
    item.append(button);list.append(item);
  }
  q('subscriberLibraryStatus').textContent=revision===null?'Account storage unavailable.':'Account library loaded from server.';
}
async function loadLibrary(){
  const g=generation;
  if(!current(g)||!api.durableLibrary)return;
  try{const data=await api.readLibrary();if(!current(g))return;revision=data.revision;library=data.prompts;renderLibrary();q('subscriberSave').disabled=!result?.readyToCopy||saving;}
  catch(error){denied(error,g);}
}
async function activate(){
  if(paid)return;
  paid=true;await Promise.all([loadCatalog(),loadLibrary()]);
}
q('subscriberSearchForm').addEventListener('submit',e=>{e.preventDefault();if(!paid)return;query=q('subscriberQuery').value.trim();offset=0;loadCatalog();});
q('subscriberPrev').addEventListener('click',()=>{offset=Math.max(0,offset-24);loadCatalog();});
q('subscriberNext').addEventListener('click',()=>{offset+=24;loadCatalog();});
q('subscriberCompileForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!paid||!selected||saving)return;
  const g=generation,seq=++compileSeq,recipe=selected;
  const inputs=Object.fromEntries(Array.from(q('subscriberInputs').querySelectorAll('textarea'),el=>[el.dataset.key,el.value]));
  result=null;q('subscriberCopy').disabled=true;q('subscriberSave').disabled=true;q('subscriberOutput').textContent='';
  try{
    const output=await api.compileCatalog(recipe.id,inputs);
    if(!current(g)||seq!==compileSeq||recipe!==selected)return;
    if(output.ok!==true||typeof output.preview!=='string')throw Error('invalid compile response');
    result=output;q('subscriberOutput').textContent=output.preview;
    q('subscriberCopy').disabled=!output.readyToCopy;q('subscriberSave').disabled=!output.readyToCopy||revision===null;
    status(output.readyToCopy?'Compiled on server.':'Complete required context before saving.');
  }catch(error){denied(error,g);}
});
q('subscriberCopy').addEventListener('click',async()=>{if(!paid||q('subscriberCopy').disabled)return;try{await navigator.clipboard.writeText(q('subscriberOutput').textContent);}catch{status('Select and copy the output manually.');}});
q('subscriberSave').addEventListener('click',async()=>{
  if(!paid||saving||!selected||!result?.readyToCopy||revision===null)return;
  const g=generation,recipe=selected,output=result;
  saving=true;q('subscriberSave').disabled=true;
  const record={id:'c_'+crypto.randomUUID(),title:recipe.title,sub:String(recipe.description||'').slice(0,500),cat:String(recipe.pack||'custom').slice(0,80),platforms:[recipe.platform||'chatgpt'],body:output.preview,ts:Date.now(),emoji:'✨'};
  try{
    const data=await api.writeLibrary(revision,library.concat(record));
    if(!current(g))return;
    revision=data.revision;library=data.prompts;renderLibrary();status('Saved to account library.');
  }catch(error){
    if(current(g)&&error.message==='library revision conflict'){revision=null;library=[];renderLibrary();await loadLibrary();status('Library changed. Review and retry your save.');}
    else denied(error,g);
  }finally{if(current(g)){saving=false;q('subscriberSave').disabled=revision===null||!result?.readyToCopy;}}
});
for(const event of ['promptos:authed','promptos:guest','promptos:signedout','promptos:access-revoked'])window.addEventListener(event,lock);
window.addEventListener('promptos:paid-workspace',activate);
lock();
})();
