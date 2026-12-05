import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const auth=readFileSync(new URL('../parts/auth.js',import.meta.url),'utf8');
const start=auth.indexOf('// BEGIN TESTABLE GOOGLE SDK LOADER');
const end=auth.indexOf('// END TESTABLE GOOGLE SDK LOADER');
assert(start>=0&&end>start,'missing loader source');
const source=auth.slice(start,end).replace(/^\/\/ BEGIN TESTABLE GOOGLE SDK LOADER\s*/, '').trim();
const create=runInNewContext('('+source+')');
function loaderFixture(create,{hostname='promptos.example',ready=false,throwInit=false,throwPrompt=false}={}){
 const elements=new Map(),counts={inserted:0,initialized:0,prompted:0,failures:0};const win={};let failInit=throwInit,failPrompt=throwPrompt;
 const api={initialize(){counts.initialized++;if(failInit){failInit=false;throw Error('fixture initialization');}},prompt(){counts.prompted++;if(failPrompt){failPrompt=false;throw Error('fixture prompt');}}};
 const doc={getElementById:id=>elements.get(id)||null,createElement:()=>({remove(){if(elements.get(this.id)===this)elements.delete(this.id);}}),head:{appendChild(el){counts.inserted++;elements.set(el.id,el);}}};
 if(ready)win.google={accounts:{id:api}};
 const loader=create({window:win,document:doc,location:{hostname},clientId:'fixture-client',onCredential(){},onFailure(){counts.failures++;}});
 return {counts,loader,script:()=>elements.get('gis-sdk'),finish(script=elements.get('gis-sdk')){win.google={accounts:{id:api}};script.onload();},fail(script=elements.get('gis-sdk')){script.onerror();}};
}
function regressionCases(create){
 const eq=(actual,expected)=>{if(actual!==expected)throw Error(`expected ${expected}, got ${actual}`);};
 return [
 ['coalesces clicks while SDK loads',()=>{const f=loaderFixture(create);eq(f.loader.load(true),true);eq(f.loader.load(true),true);eq(f.counts.inserted,1);f.finish();eq(f.counts.initialized,1);eq(f.counts.prompted,1);eq(f.loader.load(true),true);eq(f.counts.initialized,1);eq(f.counts.prompted,2);}],
 ['removes a failed SDK and accepts a later explicit retry',()=>{const f=loaderFixture(create);f.loader.load(true);f.fail();eq(f.script(),undefined);eq(f.counts.failures,1);eq(f.loader.load(true),true);f.finish();eq(f.counts.inserted,2);eq(f.counts.prompted,1);}],
 ['ignores stale callbacks after a failed script is replaced',()=>{const f=loaderFixture(create);f.loader.load(true);const old=f.script();f.fail();f.loader.load(true);const fresh=f.script();f.fail(old);eq(f.script(),fresh);f.finish(fresh);eq(f.counts.prompted,1);}],
 ['clears queued sign-in when the session signs out',()=>{const f=loaderFixture(create);f.loader.load(true);f.loader.clearPending();f.finish();eq(f.counts.initialized,1);eq(f.counts.prompted,0);}],
 ['local mode does not load a real Google SDK',()=>{const f=loaderFixture(create,{hostname:'localhost'});eq(f.loader.load(true),false);eq(f.counts.inserted,0);}],
 ['already available SDK initializes once before prompting',()=>{const f=loaderFixture(create,{ready:true});eq(f.loader.load(true),true);eq(f.counts.initialized,1);eq(f.counts.inserted,0);eq(f.loader.load(true),true);eq(f.counts.initialized,1);eq(f.counts.prompted,2);}],
 ['initialization exception remains explicitly retryable',()=>{const f=loaderFixture(create,{ready:true,throwInit:true});eq(f.loader.load(true),false);eq(f.counts.prompted,0);eq(f.loader.load(true),true);eq(f.counts.initialized,2);eq(f.counts.prompted,1);}],
 ['prompt exception does not manufacture successful authentication',()=>{const f=loaderFixture(create,{ready:true,throwPrompt:true});eq(f.loader.load(true),false);eq(f.counts.failures,1);eq(f.loader.load(true),true);eq(f.counts.initialized,1);eq(f.counts.prompted,2);}],
 ['background SDK load alone never requests sign-in',()=>{const f=loaderFixture(create);eq(f.loader.load(),true);f.finish();eq(f.counts.prompted,0);eq(f.loader.load(true),true);eq(f.counts.prompted,1);}]
 ];
}
for(const [name,run] of regressionCases(create))test(name,run);
test('actual auth integration retains paid gate and clears pending sign-in on signout',()=>{
  assert.match(auth,/function triggerGoogleSignIn\(\)\s*\{\s*return googleLoader\.load\(true\)/);
  assert.match(auth,/function signOut\(\)\s*\{\s*googleLoader\.clearPending\(\)/);
  assert.match(auth,/if \(currentAccess !== 'paid' \|\| !verifiedIdToken\) return;/);
  assert.match(auth,/credential !== verifiedIdToken/);
  assert.doesNotMatch(auth,/function bootAsGuest\(/);
});
