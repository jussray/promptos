import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const paths=['p05-new-prompts.js','p06-gap-prompts.js','p07-ship-ultrathink-skills.js','p08-cont-redteam.js','p09-cont-design.js','p10-cont-ops-growth.js'];
const context={PROMPTS:[],console:{log(){}}};
for(const name of paths){
  let source=await readFile(new URL('../parts/'+name,import.meta.url),'utf8');
  // The original browser patch files are authoritative. Omit only their DOM
  // installers and mission workspace runtime, after their prompt data mutations.
  if(name==='p09-cont-design.js'){
    const i=source.indexOf('/* Load browser-only PromptOS extensions');
    if(i<0)throw Error('p09 boundary drift');
    source=source.slice(0,i);
  }
  if(name==='p10-cont-ops-growth.js'){
    const i=source.indexOf('  function str(value)');
    if(i<0||!source.slice(0,i).includes('founderPrompts.forEach'))throw Error('p10 boundary drift');
    source=source.slice(0,i)+'\n})();';
  }
  runInNewContext(source,context,{filename:name,timeout:2000,contextCodeGeneration:{strings:false,wasm:false}});
}
const records=context.PROMPTS.map(p=>{
  if(!Number.isSafeInteger(p.id)||typeof p.title!=='string'||typeof p.cat!=='string'||!p.versions||typeof p.versions!=='object')throw Error('Malformed quick library record');
  const versions=Object.fromEntries(Object.entries(p.versions).filter(([k,v])=>typeof v==='string'&&v.trim()&&/^[a-z][a-z0-9_-]{0,39}$/.test(k)));
  const platforms=Object.keys(versions);
  if(!platforms.length)throw Error('Quick library record has no versions');
  return {id:'quick:'+p.id,title:p.title,description:p.sub||'',pack:p.cat,platforms,versions};
});
if(!records.length||new Set(records.map(p=>p.id)).size!==records.length)throw Error('Invalid quick library identities');
const output=new URL('../dist/',import.meta.url);
await mkdir(output,{recursive:true});
await writeFile(new URL('promptos-quick-library.mjs',output),'// Generated from canonical legacy quick library. Never stage as a public asset.\nexport const quickLibrary = '+JSON.stringify(records)+';\n','utf8');
console.log(JSON.stringify({quickLibraryRecords:records.length,generated:true,publicArtifact:false}));
