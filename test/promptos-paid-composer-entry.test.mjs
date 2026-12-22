import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../parts/app.js',import.meta.url),'utf8');
const section=source.match(/var paidComposerEntryHandled = false;[\s\S]*?window\.addEventListener\('promptos:paid-workspace', openPaidEntryComposer\);/)?.[0];
assert.ok(section,'actual paid-workspace listener exists');
function fixture({inert=false, page='library', hash='', search='', composer=true}={}){
  const shell={inert}, routes=[], handlers=new Map();
  vm.runInNewContext(section,{
    window:{location:{hash,search},addEventListener:(name,callback)=>handlers.set(name,callback)},
    qs:(selector)=>selector==='#appShell'?shell:composer?{}:null,
    STATE:{page},goTo:(next)=>routes.push(next),
  });
  return {shell,routes,enter:()=>handlers.get('promptos:paid-workspace')()};
}
test('first allowed default workspace shows the real Freestyle composer only once',()=>{
  const x=fixture(); x.enter(); x.enter();
  assert.deepEqual(x.routes,['freestyle']);
});
test('guest or gated app shell cannot be navigated by the presenter',()=>{
  const x=fixture({inert:true}); x.enter(); assert.deepEqual(x.routes,[]);
  x.shell.inert=false; x.enter(); assert.deepEqual(x.routes,['freestyle']);
});
test('hash, query and nondefault views keep their navigation',()=>{
  for(const context of [{hash:'#saved'},{search:'?tab=builder'},{page:'settings'}]){
    const x=fixture(context); x.enter(); assert.deepEqual(x.routes,[]);
  }
});
test('missing first-party composer never falls back to a placeholder',()=>{
  const x=fixture({composer:false}); x.enter(); assert.deepEqual(x.routes,[]);
});

test('Prism identifies the native prompt editor without promising a model call',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const freestyle=html.slice(html.indexOf('id="page-freestyle"'),html.indexOf('</section>',html.indexOf('id="page-freestyle"')));
  assert.match(freestyle,/id="prism-title">Prism/);
  assert.match(freestyle,/id="fsAsk"[^>]*aria-describedby="prism-cue"/);
  assert.doesNotMatch(freestyle,/Claude drafts|data-kael/);
  assert.match(source,/fsState = generateFreestyle\(ask, plats\)/);
});
