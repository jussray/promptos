// Local, advisory command routing. No provider, scheduler or mutation calls.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

export function resolvePortableCommand(input,grammar){
 const fail=code=>Object.freeze({ok:false,code,authority:'advisory-only',executed:false,mutationAuthorized:false,scheduled:false});
 const routing=grammar?.osRouting;
 if(grammar?.contract!=='promptos/portable-grammar@v1'||grammar.authority!=='advisory-only'||grammar.providerNeutral!==true||routing?.contract!=='promptos/juss-os-native-routing@v1'||routing.authority!=='advisory-only'||routing.runtimeAvailability!=='declared-not-executed'||routing.defaultOperator!=='Juss & Co OSs'||!Array.isArray(grammar.commands)||!Array.isArray(routing.roleAssignments)||!routing.commandRoutes||typeof routing.commandRoutes!=='object'||Array.isArray(routing.commandRoutes))return fail('invalid-contract');
 const roles=routing.roleAssignments.map(r=>r?.product),ids=grammar.commands.map(c=>c?.id);
 if(roles.some(r=>typeof r!=='string'||!r.trim())||new Set(roles).size!==roles.length||ids.some(id=>typeof id!=='string'||!/^[a-z][a-z0-9-]*$/.test(id))||new Set(ids).size!==ids.length||Object.keys(routing.commandRoutes).length!==ids.length)return fail('invalid-contract');
 for(const c of grammar.commands){
  const route=Object.hasOwn(routing.commandRoutes,c.id)?routing.commandRoutes[c.id]:null;
  if(typeof c.semantics!=='string'||!c.semantics.trim()||!Array.isArray(route)||!route.length||new Set(route).size!==route.length||route.some(role=>!roles.includes(role)))return fail('invalid-contract');
 }
 if(typeof input!=='string'||input.length>2048||/[\x00-\x1f\x7f]/.test(input))return fail('invalid-command');
 const match=input.trim().match(/^\/([a-z][a-z0-9-]*)(?: +([\s\S]*))?$/i);
 if(!match)return fail('invalid-command');
 const command=match[1].toLowerCase(),spec=grammar.commands.find(c=>c.id===command);
 if(!spec)return fail('unknown-command');
 return Object.freeze({ok:true,command,arguments:(match[2]??'').trim(),semantics:spec.semantics,proposedRoles:Object.freeze([...routing.commandRoutes[command]]),authority:'advisory-only',availability:'declared-not-executed',executed:false,mutationAuthorized:false,scheduled:false,schedulerRequired:command==='loop',preservesActiveGoal:command==='btw'});
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [input,...extra]=process.argv.slice(2);
 const grammar=JSON.parse(await readFile(new URL('../.control-room/product-boundary.json',import.meta.url),'utf8')).portableGrammar;
 const result=extra.length?resolvePortableCommand(null,grammar):resolvePortableCommand(input,grammar);
 console.log(JSON.stringify(result));
 if(!result.ok)process.exitCode=1;
}
