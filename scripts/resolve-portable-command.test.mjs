import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {resolvePortableCommand} from './resolve-portable-command.mjs';
const grammar=JSON.parse(await readFile(new URL('../.control-room/product-boundary.json',import.meta.url),'utf8')).portableGrammar;

function routingCases(resolve,grammar){
 const ok=(value,message)=>{if(!value)throw Error(message);};
 const clone=v=>JSON.parse(JSON.stringify(v));
 return [
  ["each registered command returns its declared role sequence without execution",()=>{for(const c of grammar.commands){const x=resolve('/'+c.id,grammar);ok(x.ok&&x.command===c.id&&x.semantics===c.semantics&&JSON.stringify(x.proposedRoles)===JSON.stringify(grammar.osRouting.commandRoutes[c.id]),c.id);ok(x.authority==='advisory-only'&&x.executed===false&&x.mutationAuthorized===false&&x.availability==='declared-not-executed',c.id+' authority');}}],
  ["loop is a request, not a scheduled job",()=>{const x=resolve('/LOOP 5m check deployment',grammar);ok(x.ok&&x.arguments==='5m check deployment'&&x.schedulerRequired===true&&x.scheduled===false&&!x.executed,'loop');}],
  ["goal and plan cannot execute or self approve",()=>{for(const input of ['/goal all tests pass','/plan deploy after review']){const x=resolve(input,grammar);ok(x.ok&&x.mutationAuthorized===false&&x.executed===false&&x.scheduled===false,'goal/plan');}}],
  ["side question retains the argument without changing the active goal",()=>{const x=resolve('/btw Is API v2 supported?',grammar);ok(x.ok&&x.arguments==='Is API v2 supported?'&&x.preservesActiveGoal===true,'btw');}],
  ["effort requests depth, not provider or permission changes",()=>{const x=resolve('/effort max',grammar);ok(x.ok&&x.arguments==='max'&&x.proposedRoles.includes('UltraThink')&&!x.mutationAuthorized&&!x.executed,'effort');}],
  ["unknown, malformed and oversized requests fail closed",()=>{for(const v of ['/deploy','/__proto__','/constructor','//plan','plan','/plan\nunsafe','/goal\u0000foo','/loop'.padEnd(2050,'x'),null]){const x=resolve(v,grammar);ok(!x.ok&&x.mutationAuthorized===false&&x.executed===false,'invalid');}}],
  ["invalid authority, missing routes, duplicate roles and unregistered roles are rejected",()=>{const variants=[g=>g.authority='admin',g=>g.osRouting.authority='admin',g=>g.osRouting.runtimeAvailability='verified',g=>delete g.osRouting.commandRoutes.plan,g=>g.osRouting.commandRoutes.plan=['Unknown OS'],g=>g.osRouting.roleAssignments.push(g.osRouting.roleAssignments[0]),g=>g.osRouting.commandRoutes.plan=['PromptOS','PromptOS'],g=>g.osRouting.commandRoutes.deploy=['Chief']];for(const mutate of variants){const g=clone(grammar);mutate(g);const x=resolve('/plan',g);ok(!x.ok&&!x.mutationAuthorized&&!x.executed,'bad contract');}}],
  ["routing results cannot mutate the declared role sequence",()=>{const x=resolve('/plan',grammar);ok(x.ok&&Object.isFrozen(x)&&Object.isFrozen(x.proposedRoles)&&x.proposedRoles!==grammar.osRouting.commandRoutes.plan,'immutable result');}]
 ];
}

for(const [name,run] of routingCases(resolvePortableCommand,grammar))test(name,run);
