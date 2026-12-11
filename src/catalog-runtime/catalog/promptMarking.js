// Tier variants share one canonical recipe, never separate cards or authority.
export const PROMPT_TIERS = Object.freeze(['beginner','intermediate','advanced','expert']);
const GUIDANCE = Object.freeze({
  beginner:'Explain unfamiliar terms briefly, guide one step at a time, and include a small example and clear next action.',
  intermediate:'Use a practical structured approach, explain key choices, and include checkpoints and a usable deliverable.',
  advanced:'Compare credible alternatives, explain trade-offs, specify edge cases, and include validation and failure handling.',
  expert:'Use domain-specific precision, explicit assumptions, constraints, acceptance criteria, regression checks, and appropriate evidence.'
});
export function recommendedTier(recipe) {
  if (recipe.workflowLineage?.length || recipe.modes?.includes('redteam') || ['security','compliance'].includes(recipe.riskLens)) return 'expert';
  if (['audit','debug','test','launch'].includes(recipe.stage) || recipe.modes?.includes('root-cause')) return 'advanced';
  if (['plan','research'].includes(recipe.stage)) return 'intermediate';
  return 'beginner';
}
export function markPrompt(recipe, tier = recommendedTier(recipe)) {
  if (!PROMPT_TIERS.includes(tier)) throw new Error('Invalid PromptOS tier: '+tier);
  return Object.freeze({schema:'promptos/prompt-mark@v1',canonicalId:recipe.id,familyId:recipe.familyId,tier,recommendedTier:recommendedTier(recipe),origin:recipe.status === 'curated' ? 'curated' : 'generated',authority:'prompt-only',...promptIdentity(recipe)});
}
export function tierGuidance(tier) {
  if (!PROMPT_TIERS.includes(tier)) throw new Error('Invalid PromptOS tier: '+tier);
  return GUIDANCE[tier];
}
// Exact normalized body collisions are blocked across all curated packs.
// Semantic near-duplicates still require human review.
export function assertUniqueCuratedBodies(recipes) {
  const seen = new Map();
  for (const recipe of recipes) {
    const key = String(recipe.instructions ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
    if (!key) throw new Error('Missing curated instructions: '+recipe.id);
    if (seen.has(key)) throw new Error('Duplicate curated body: '+seen.get(key)+' / '+recipe.id);
    seen.set(key, recipe.id);
  }
}

// Aliases are search metadata, not runtime commands. Grouping never deletes variants.
const ALIASES = {
  "Premium Image Enhancement": ["enhancementimage"],
  "Seamless Background Replacement": ["backgroundimage"],
  "Social Media Visual Redesign": ["socialimage"],
  "Studio-Quality Photography": ["studioimage"],
  "Precision Object Removal": ["removeimage"],
  "Aspect Ratio Expansion": ["expandimage"],
  "Professional Image Typography": ["typographyimage"],
  "Cinematic Color and Lighting": ["cinematicimage"],
  "Professional Infographic": ["infographicimage"],
  "Original Concept Redesign": ["originalimage"],
  "Universal Image Editing Brief": ["universalimage"],
  "Social Media Strategy Architect": [
    "socialstrategy"
  ],
  "Content Pillar Builder": [
    "contentpillars"
  ],
  "30-Day Content Calendar": [
    "content30"
  ],
  "Scroll-Stopping Post Creator": [
    "scrollstop"
  ],
  "60-Second Short-Form Video Script": [
    "viral60"
  ],
  "Community Growth System": [
    "communitygrowth"
  ],
  "Social Media Performance Analyzer": [
    "socialanalytics"
  ],
  "Technical Portfolio Project Builder": [
    "jobbuild"
  ],
  "Data Dashboard and Gradient Visualization Builder": [
    "dashboard"
  ],
  "110 · Offer Stack": [
    "hormozi"
  ],
  "Trace the decision to first principles": [
    "firstprinciples"
  ],
  "Find the leverage point": [
    "80/20",
    "80-20"
  ],
  "Challenge every important assumption": [
    "unlearn",
    "antiadvice",
    "devil"
  ],
  "110 · Voice Check": [
    "human"
  ],
  "110 · Vision Lock": [
    "futureyou"
  ],
  "110 · MVP Plan": [
    "ycombinator"
  ],
  "Turn ambiguity into a decision packet": [
    "socrates"
  ]
};
const GROUPS = [
  [
    "content-calendar",
    "30-Day Content Calendar",
    "110 · Content Week"
  ],
  [
    "social-post",
    "Scroll-Stopping Post Creator",
    "110 · Caption Craft"
  ],
  [
    "short-video",
    "60-Second Short-Form Video Script",
    "110 · Reel Script"
  ],
  [
    "community-growth",
    "Community Growth System",
    "110 · Community Build"
  ],
  [
    "social-metrics",
    "Social Media Performance Analyzer",
    "110 · Numbers Peek"
  ],
  [
    "dashboard",
    "Data Dashboard and Gradient Visualization Builder",
    "Builder · KPI dashboard"
  ],
  [
    "portfolio",
    "Technical Portfolio Project Builder",
    "Builder · Personal portfolio site"
  ]
];
function normalizeAlias(value){return String(value).normalize('NFKC').toLowerCase().trim().replace(/^\/+/,'').replace(/\s+/g,' ');}
function promptIdentity(recipe){
 const names=Object.hasOwn(ALIASES,recipe.title)?[...ALIASES[recipe.title]]:[];
 if(recipe.familyId==='founder.slash110'&&recipe.pack==='founder-110-pack'){
  const match=String(recipe.id).match(/^slash\.founder110\.[a-z0-9-]+\.\d{2}\.([a-z0-9-]+)\|catalog-v1$/);
  if(!match)throw Error('Invalid founder slash recipe id: '+recipe.id);
  if(!names.some(name=>normalizeAlias(name)===match[1]))names.push(match[1]);
 }
 const group=GROUPS.find(([, ...titles])=>titles.includes(recipe.title));
 return {searchAliases:Object.freeze([...names]),intentGroup:group?.[0]??recipe.id};
}
export function validatePromptIdentity(recipes){
 const titles=new Map(),used=new Set();
 for(const r of recipes)titles.set(r.title,(titles.get(r.title)??0)+1);
 for(const [title,names] of Object.entries(ALIASES)){
  if(titles.get(title)!==1)throw Error('Alias target must resolve once: '+title);
 }
 for(const recipe of recipes){
  for(const alias of promptIdentity(recipe).searchAliases){
   const key=normalizeAlias(alias);
   if(!key||used.has(key))throw Error('Duplicate alias: '+key);
   used.add(key);
  }
 }
 for(const [, ...names] of GROUPS)for(const title of names)if(titles.get(title)!==1)throw Error('Overlap target must resolve once: '+title);
}
function shingles(value){
 const words=String(value??'').normalize('NFKC').toLowerCase().replace(/\[[^\]]+\]/g,' variable ').match(/[\p{L}\p{N}]+/gu)??[];
 const grams=new Set();
 for(let i=0;i+4<words.length;i++)grams.add(words.slice(i,i+5).join(' '));
 return grams;
}
export function reviewNearDuplicates(recipes,{threshold=0.82}={}){
 if(!Number.isFinite(threshold)||threshold<=0||threshold>1)throw Error('Invalid duplicate review threshold');
 const entries=recipes.map(r=>({id:r.id,grams:shingles(r.instructions)})), candidates=[];
 for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){
  const a=entries[i],b=entries[j];
  if(!a.grams.size||!b.grams.size||Math.min(a.grams.size,b.grams.size)/Math.max(a.grams.size,b.grams.size)<threshold)continue;
  let overlap=0;for(const gram of a.grams)if(b.grams.has(gram))overlap++;
  const score=overlap/(a.grams.size+b.grams.size-overlap);
  if(score>=threshold)candidates.push({left:a.id,right:b.id,score:Number(score.toFixed(4))});
 }
 return candidates.sort((a,b)=>b.score-a.score||a.left.localeCompare(b.left)||a.right.localeCompare(b.right));
}
export function reviewKnownOverlaps(recipes){
 const index=new Map(recipes.map(r=>[r.title,r.id]));
 return GROUPS.map(([intentGroup,...titles])=>({intentGroup,ids:titles.map(t=>index.get(t)),status:'review-required'}));
}

// Resolve a prompt alias separately from the public capability registry; no tool authority.
export function resolvePromptAlias(recipes,input){
 const raw=String(input??'').trim().normalize('NFKC');
 const match=raw.match(/^\/?([a-z0-9][a-z0-9/-]*)(?=\s|:|$):?\s*([\s\S]*)$/i);
 if(!match)return {ok:false,error:'unknown-prompt-alias'};
 const key=normalizeAlias(match[1]);
 const candidates=recipes.filter(r=>(r.promptMark?.searchAliases??promptIdentity(r).searchAliases).some(a=>normalizeAlias(a)===key));
 if(candidates.length!==1)return {ok:false,error:candidates.length?'ambiguous-prompt-alias':'unknown-prompt-alias'};
 const recipe=candidates[0];
 return Object.freeze({ok:true,recipeId:recipe.id,title:recipe.title,alias:key,arguments:match[2].trim(),promptMark:markPrompt(recipe),authorityCeiling:'prompt-only',execution:Object.freeze({status:'not-executed',mutationAuthorized:false})});
}

// Group only the filtered presentation; preserve every recipe and its input contract.
export function groupPromptVariants(recipes){
 const groups=new Map();
 for(const r of recipes){
  const key=r.promptMark?.intentGroup??promptIdentity(r).intentGroup;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 return [...groups].map(([intentGroup,variants])=>{
  const preferred=GROUPS.find(g=>g[0]===intentGroup)?.[1];
  const primary=variants.find(r=>r.title===preferred)??variants[0];
  return {intentGroup,primary,variants:[primary,...variants.filter(r=>r!==primary)]};
 });
}
