// Candidate server-only advanced prompt engine. Legacy formatting preserved.
import {limitedJson} from './private-library.mjs';
var BUILDER_TEMPLATES = {
  coding: {
    chatgpt: function(r,task,constraints,fmt){ return 'You are a senior software engineer working in '+r+'\n\nTask: '+task+'\n\nConstraints: '+constraints+'\n\nReturn: '+fmt; },
    claude: function(r,task,constraints,fmt){ return '<role>\nSenior engineer in '+r+'\n</role>\n\n<objective>'+task+'</objective>\n\n<constraints>\n'+constraints+'\n</constraints>\n\n<output_format>\n'+fmt+'\n</output_format>'; }
  },
  research: {
    chatgpt: function(r,task,constraints,fmt){ return 'You are a founder-grade research analyst.\n\nScope: '+r+'\nResearch goal: '+task+'\nConstraints: '+constraints+'\nReturn: '+fmt; },
    claude: function(r,task,constraints,fmt){ return '<role>\nFounder-grade research analyst\n</role>\n\n<objective>'+task+'</objective>\n\n<context>\nScope: '+r+'\n</context>\n\n<constraints>'+constraints+'</constraints>\n\n<output_format>'+fmt+'</output_format>'; }
  },
  redteam: {
    chatgpt: function(r,task,constraints,fmt){ return 'You are a red-team security auditor.\n\nTarget system: '+r+'\nTask: '+task+'\nConstraints: '+constraints+'\nOutput: '+fmt; },
    claude: function(r,task,constraints,fmt){ return '<role>\nRed-team security auditor\n</role>\n\n<objective>'+task+'</objective>\n\n<context>\nTarget: '+r+'\n</context>\n\n<constraints>'+constraints+'</constraints>\n\n<output_format>'+fmt+'</output_format>'; }
  },
  system: {
    chatgpt: function(r,task,constraints,fmt){ return 'You are a platform architect.\n\nSystem: '+r+'\nTask: '+task+'\nConstraints: '+constraints+'\nOutput: '+fmt; },
    claude: function(r,task,constraints,fmt){ return '<role>\nPlatform architect\n</role>\n\n<objective>'+task+'</objective>\n\n<context>\nSystem: '+r+'\n</context>\n\n<constraints>'+constraints+'</constraints>\n\n<output_format>'+fmt+'</output_format>'; }
  },
  design: {
    chatgpt: function(r,task,constraints,fmt){ return 'You are a product designer.\n\nProject: '+r+'\nTask: '+task+'\nConstraints: '+constraints+'\nOutput: '+fmt; },
    claude: function(r,task,constraints,fmt){ return '<role>\nProduct designer\n</role>\n\n<objective>'+task+'</objective>\n\n<context>\nProject: '+r+'\n</context>\n\n<constraints>'+constraints+'</constraints>\n\n<output_format>'+fmt+'</output_format>'; }
  }
};

/* Council + tool platforms. Each entry shapes the same four builder fields
   (context, task, constraints, output) the way that surface reads best.
   Granola and Obsidian are context surfaces, not general chat models: Granola
   only knows what was said in a meeting, Obsidian only knows the vault. */
var PACK_ROLES = { coding:['senior software engineer','Repo'], research:['founder-grade research analyst','Scope'], redteam:['red-team security auditor','Target'], system:['platform architect','System'], design:['product designer','Project'] };
var PLATFORM_FORMATS = {
  gemini: function(role,label,r,task,con,fmt){ return '## Role\n'+role+'\n\n## '+label+'\n'+r+'\n\n## Task\n'+task+'\n\n## Constraints\n'+con+'\n\n## Output format\n'+fmt; },
  muse: function(role,label,r,task,con,fmt){ return 'You are a '+role+'. Work in short, checkable steps.\n\n'+label+': '+r+'\nTask: '+task+'\nConstraints: '+con+'\n\nReturn: '+fmt+'\nFlag anything you could not verify.'; },
  meta: function(role,label,r,task,con,fmt){ return 'Act as a '+role+'.\n\n'+label+': '+r+'\nWhat I need: '+task+'\nKeep to: '+con+'\nAnswer as: '+fmt; },
  deepseek: function(role,label,r,task,con,fmt){ return 'Role: '+role+'.\n'+label+': '+r+'\nTask: '+task+'\nConstraints: '+con+'\nShow the key reasoning steps, then give the final answer as: '+fmt; },
  granola: function(role,label,r,task,con,fmt){ return 'Using only what was said in this meeting (notes and transcript), act as a '+role+'.\n\n'+label+': '+r+'\nTask: '+task+'\nConstraints: '+con+'\nIf something was not discussed, write "not discussed" rather than guessing. Quote the speaker where it matters.\nReturn: '+fmt; },
  obsidian: function(role,label,r,task,con,fmt){ return 'Act as a '+role+' and return one ready-to-save Obsidian note.\n\n'+label+': '+r+'\nTask: '+task+'\nConstraints: '+con+'\n\nNote requirements:\n- YAML frontmatter with title, date, tags and status\n- [[wikilinks]] to related notes, only where the vault would plausibly have them\n- Body in markdown, sections as: '+fmt+'\n- Put open questions in a final "## Open" list'; }
};


var FS_CATS = {
  debug:    ['debug','fix','error','crash','broken','bug','exception','fail'],
  security: ['auth','security','token','permission','role','trust','vuln','xss','injection'],
  review:   ['review','audit','check','inspect','assess','evaluate'],
  plan:     ['plan','architect','design','structure','roadmap','strategy','migrate'],
  research: ['research','market','competitor','analyse','analyze','investigate','compare'],
  copy:     ['write','copy','landing','email','headline','content','post','message'],
  data:     ['data','sql','query','schema','database','analytics'],
  ops:      ['ops','deploy','ci','pipeline','monitor','infra','cost','spend'],
  growth:   ['growth','funnel','conversion','retention','onboard','acquisition','experiment']
};

function inferCat(q){
  q = q.toLowerCase();
  var scores = {};
  Object.keys(FS_CATS).forEach(function(cat){
    FS_CATS[cat].forEach(function(kw){ if (q.indexOf(kw)>-1) scores[cat]=(scores[cat]||0)+1; });
  });
  var best = Object.keys(scores).sort(function(a,b){ return scores[b]-scores[a]; })[0];
  return best || 'coding';
}

var FS_EMOJIS = { debug:'🐛', security:'🔐', review:'🔍', plan:'🗺️', research:'🔬', copy:'✏️', data:'📊', ops:'⚙️', growth:'📈', coding:'💻' };

function generateFreestyle(ask, plats){
  var cat = inferCat(ask);
  var emoji = FS_EMOJIS[cat] || '✨';
  var title = ask.length > 55 ? ask.slice(0,52)+'…' : ask;
  var sub = cat + ' · freestyle';
  var notes = 'Generated from: "' + ask + '"';
  var versions = {};
  var catLabel = cat.charAt(0).toUpperCase()+cat.slice(1);

  if (plats.indexOf('chatgpt')>-1 || plats.indexOf('claude')>-1 || plats.indexOf('perplexity')>-1) {
    var base = 'Task: ' + ask + '\n\nInstructions:\n1. Understand the full scope before acting.\n2. Ask one clarifying question if the task is ambiguous.\n3. Provide diagnosis before any fix or output.\n4. Be specific — no generic advice.\n5. Flag risks or assumptions clearly.';
    if (plats.indexOf('chatgpt')>-1) versions.chatgpt = base;
    if (plats.indexOf('claude')>-1)  versions.claude  = '<role>\nExpert '+catLabel+' advisor\n</role>\n\n<objective>\n'+ask+'\n</objective>\n\n<instructions>\n1. Understand full scope before acting.\n2. Ask one clarifying question if ambiguous.\n3. Diagnose before fixing.\n4. Be specific — no generic advice.\n5. Flag risks and assumptions.\n</instructions>';
    if (plats.indexOf('perplexity')>-1) versions.perplexity = 'Research this and return current, sourced answers:\n\n' + ask + '\n\nRequirements:\n- Cite sources\n- Prioritise 2024-2026 data\n- Flag any conflicting findings';
  }
  if (plats.indexOf('gemini')>-1)   versions.gemini   = '## Role\nExpert '+catLabel+' advisor\n\n## Task\n'+ask+'\n\n## Instructions\n1. Understand the full scope before acting.\n2. Diagnose before fixing.\n3. Be specific; no generic advice.\n4. Separate verified facts from assumptions.\n\n## Output format\nDiagnosis, then the smallest correct action, then risks.';
  if (plats.indexOf('muse')>-1)     versions.muse     = 'You are an expert '+catLabel+' advisor. Work in short, checkable steps.\n\nTask: '+ask+'\n\n1. State what you understand the task to be.\n2. Diagnose before any fix.\n3. Give the smallest correct action.\n4. Flag anything you could not verify.';
  if (plats.indexOf('meta')>-1)     versions.meta     = 'Act as an expert '+catLabel+' advisor.\n\nWhat I need: '+ask+'\n\nGive me the diagnosis first, then the smallest fix, then what could still go wrong. Keep it specific.';
  if (plats.indexOf('deepseek')>-1) versions.deepseek = 'Task: '+ask+'\n\nWork through the problem step by step, showing the key reasoning. Then give a final answer with: the diagnosis, the smallest correct action, and the main risk. State any assumption you had to make.';
  if (plats.indexOf('granola')>-1)  versions.granola  = 'Using only what was said in this meeting (notes and transcript):\n\n'+ask+'\n\nQuote the speaker where it matters. If something was not discussed, write "not discussed" instead of guessing. End with decisions made, open questions and owners.';
  if (plats.indexOf('obsidian')>-1) versions.obsidian = 'Return one ready-to-save Obsidian note for this:\n\n'+ask+'\n\nRequirements:\n- YAML frontmatter: title, date, tags, status\n- [[wikilinks]] to related notes only where the vault would plausibly have them\n- Sections: Context, Findings, Next actions\n- A final "## Open" list of unanswered questions';
  if (plats.indexOf('figma')>-1)   versions.figma   = '<role>\nFigma design assistant\n</role>\n\n<connector>Requires Figma connector in Claude.</connector>\n\n<objective>\n'+ask+'\n</objective>\n\n<instructions>\n1. Read the relevant frames first.\n2. Diagnose the issue.\n3. Propose changes with layer names.\n</instructions>';
  if (plats.indexOf('canva')>-1)   versions.canva   = '<role>\nCanva brand designer\n</role>\n\n<connector>Requires Canva connector in Claude.</connector>\n\n<objective>\n'+ask+'\n</objective>\n\n<instructions>\n1. Confirm brand kit.\n2. Draft the asset.\n3. Describe before creating.\n</instructions>';
  if (plats.indexOf('shopify')>-1) versions.shopify = '<role>\nShopify commerce assistant\n</role>\n\n<connector>Requires Shopify connector in Claude.</connector>\n\n<objective>\n'+ask+'\n</objective>\n\n<instructions>\n1. Check current store state first.\n2. Propose change.\n3. Confirm before applying.\n</instructions>';

  return { emoji: emoji, title: title, sub: sub, cat: cat, notes: notes, platforms: plats, versions: versions };
}


const PLATFORMS=Object.freeze(['chatgpt','claude','perplexity','gemini','muse','meta','deepseek','granola','obsidian','figma','canva','shopify']);
const PACKS=Object.keys(BUILDER_TEMPLATES);
const bounded=(v,n,required=false)=>typeof v==='string'&&v.length<=n&&(!required||v.trim().length>0);
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function compileBuilder({pack,platform,project,task,constraints,format}){
  const tpls=BUILDER_TEMPLATES[pack],fmtFn=PLATFORM_FORMATS[platform];
  const text=fmtFn&&PACK_ROLES[pack]?fmtFn(...PACK_ROLES[pack],project,task,constraints,format):(tpls[platform]||tpls.chatgpt)(project,task,constraints,format);
  return {title:task.slice(0,100),sub:'Advanced builder',cat:pack,platforms:[platform],versions:{[platform]:text}};
}
export async function handleAdvancedPrompt(request,env,pathname,reply){
  if(env.PROMPTOS_PAID_CATALOG_ENABLED!=='true')return reply({error:'advanced prompts unavailable'},503);
  let data;try{data=await limitedJson(request);}catch{return reply({error:'invalid request'},400);}
  if(pathname==='/prompts/builder'){
    if(!exact(data,['pack','platform','project','task','constraints','format'])||!PACKS.includes(data.pack)||!PLATFORMS.includes(data.platform)||!bounded(data.project,500)||!bounded(data.task,10000,true)||!bounded(data.constraints,5000)||!bounded(data.format,500,true))return reply({error:'invalid builder inputs'},400);
    return reply(compileBuilder(data),200);
  }
  if(!exact(data,['ask','platforms'])||!bounded(data.ask,10000,true)||!Array.isArray(data.platforms)||data.platforms.length<1||data.platforms.length>PLATFORMS.length||new Set(data.platforms).size!==data.platforms.length||!data.platforms.every(p=>PLATFORMS.includes(p)))return reply({error:'invalid freestyle inputs'},400);
  return reply(generateFreestyle(data.ask,data.platforms),200);
}
