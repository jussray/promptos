// Candidate subscriber-only catalog API. This is not a publication or payment enablement.
import {buildCatalogRecipes,CATALOG_VERSION} from '../src/catalog-runtime/catalog/buildCatalog.js';
import {openPromptCard} from '../src/catalog-runtime/openPromptCard.js';
import {limitedJson} from './private-library.mjs';

const MAX_PAGE=50;
let catalog;
function getCatalog(){
  if(!catalog){
    const built=buildCatalogRecipes();
    catalog={recipes:built.recipes,curatedCount:built.curatedCount,byId:new Map(built.recipes.map(recipe=>[recipe.id,recipe]))};
  }
  return catalog;
}
function summary(recipe){
  const {id,title,description,pack,familyId,platform,stage,modes,riskLens,inputs,status,version}=recipe;
  return {id,title,description,pack,familyId,platform,stage,modes,riskLens,inputs,status,version};
}
function integer(value,fallback,min,max){
  if(value===null)return fallback;
  if(!/^\d+$/.test(value))return null;
  const n=Number(value);
  return Number.isSafeInteger(n)&&n>=min&&n<=max?n:null;
}
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const badKey=key=>['__proto__','constructor','prototype'].includes(key);

export async function handlePaidCatalog(request,env,pathname,reply){
  if(env.PROMPTOS_PAID_CATALOG_ENABLED!=='true')return reply({error:'paid catalog unavailable'},503);
  try{
    const data=getCatalog();
    if(pathname==='/prompts/catalog'){
      const params=new URL(request.url).searchParams;
      const supported=new Set(['limit','offset','q','family','platform','stage']);
      if([...params.keys()].some(key=>!supported.has(key)||params.getAll(key).length!==1))return reply({error:'invalid catalog filters'},400);
      const limit=integer(params.get('limit'),24,1,MAX_PAGE);
      const offset=integer(params.get('offset'),0,0,data.recipes.length);
      const q=(params.get('q')||'').trim().toLowerCase();
      const family=params.get('family'),platform=params.get('platform'),stage=params.get('stage');
      if(limit===null||offset===null||q.length>120||[family,platform,stage].some(v=>v!==null&&v.length>120))return reply({error:'invalid catalog filters'},400);
      const matches=data.recipes.filter(recipe=>(!family||recipe.familyId===family)&&(!platform||recipe.platform===platform)&&(!stage||recipe.stage===stage)&&(!q||[recipe.title,recipe.description,recipe.pack,recipe.familyId].join(' ').toLowerCase().includes(q)));
      return reply({version:CATALOG_VERSION,total:matches.length,offset,limit,recipes:matches.slice(offset,offset+limit).map(summary)},200);
    }
    let body;
    try{body=await limitedJson(request);}catch{return reply({error:'invalid compile request'},400);}
    if(!plain(body)||Object.keys(body).length!==2||typeof body.recipeId!=='string'||body.recipeId.length>512||!plain(body.inputs)||Object.keys(body).some(key=>!['recipeId','inputs'].includes(key)))return reply({error:'invalid compile request'},400);
    const recipe=data.byId.get(body.recipeId);
    if(!recipe)return reply({error:'recipe not found'},404);
    const entries=Object.entries(body.inputs), allowed=new Set(recipe.inputs);
    if(entries.some(([key,value])=>badKey(key)||!allowed.has(key)||typeof value!=='string'||value.length>10000)||entries.reduce((n,[,value])=>n+value.length,0)>60000)return reply({error:'invalid recipe inputs'},400);
    const result=openPromptCard(recipe,Object.fromEntries(entries),{});
    return reply(result,result.ok?200:422);
  }catch{return reply({error:'paid catalog unavailable'},503);}
}
