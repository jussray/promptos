// Local operator utility. Not part of the staged public artifact; no provider calls or execution.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function resolvePortableLens(input, grammar, tier = 'intermediate') {
  const fail = code => Object.freeze({ok:false,code,authority:'advisory-only',mutationAuthorized:false,executed:false});
  const c=grammar?.lensContract;
  if(grammar?.contract!=='promptos/portable-grammar@v1'||grammar.authority!=='advisory-only'||c?.authority!=='advisory-only'||c.classification!=='advisory-reasoning-lens'||c.availability!=='declared-not-executed'||!Array.isArray(grammar.reasoningLensExamples)||!Array.isArray(c.tiers))return fail('invalid-contract');
  if(!c.tiers.includes(tier))return fail('invalid-tier');
  if(typeof input!=='string'||input.length>128||/[\x00-\x1f\x7f]/.test(input))return fail('invalid-lens');
  let label=input.normalize('NFKC').trim().toLowerCase().replace(/^\/lens\s+/,'').replace(/^\//,'').replace(/ +/g,' ');
  if(!label)return fail('invalid-lens');
  const id=Object.hasOwn(c.aliases??{},label)?c.aliases[label]:label;
  if(!grammar.reasoningLensExamples.includes(id))return fail('unknown-lens');
  const profile=Object.hasOwn(c.profiles??{},id)?c.profiles[id]:null;
  const binding=Object.hasOwn(c.sourceBindings??{},id)?c.sourceBindings[id]:null;
  const sourceBinding=binding?Object.freeze({...binding}):null;
  return Object.freeze({ok:true,canonicalLens:id,tier,classification:c.classification,authority:'advisory-only',mutationAuthorized:false,executed:false,availability:'declared-not-executed',profile,profileSource:profile?'declared-profile':'existing-canonical-lens',...(sourceBinding ? {sourceBinding} : {})});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, tier = 'intermediate', ...extra] = process.argv.slice(2);
  const grammar = JSON.parse(await readFile(new URL('../.control-room/product-boundary.json', import.meta.url), 'utf8')).portableGrammar;
  const result = extra.length ? {ok:false,code:'invalid-arguments',authority:'advisory-only',mutationAuthorized:false,executed:false} : resolvePortableLens(input, grammar, tier);
  console.log(JSON.stringify(result));
  if (!result.ok) process.exitCode = 1;
}
