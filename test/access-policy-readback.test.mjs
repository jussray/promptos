import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {assess, observe, summarize} from '../scripts/access-policy-readback.mjs';

const stamp=data=>{
  const receipt={...data,observedAt:'2026-12-04T21:00:00.000Z'};
  return {...receipt,digest:'sha256:'+createHash('sha256').update(JSON.stringify(receipt)).digest('hex')};
};
const policy=(id,decision,include,app_count=1)=>({id,decision,include,app_count});
const everyone={everyone:{}};
const app=(id,policies)=>({id,policies});
const snapshot=(apps=[],reusable=[])=>({apps,reusable});

test('public bypass remains review-required even with an Allow policy',()=>{
  const r=assess(snapshot([app('a',[
    policy('p','allow',[{email_domain:{domain:'example.org'}}]),
    policy('b','bypass',[everyone]),
  ])]));
  assert.equal(r.status,'review_required');
  assert.equal(r.findings[0].kind,'unrestricted_bypass');
  assert.equal(r.canClose,false);
  assert.equal(r.canAuthorizeMutation,false);
});

test('clean inventory is evidence only, never closure authorization',()=>{
  const r=assess(snapshot([app('a',[policy('p','allow',[{email:{email:'a@example.org'}}])])]));
  assert.equal(r.status,'no_listed_conditions');
  assert.equal(r.canClose,false);
  assert.equal(r.canAuthorizeMutation,false);
});

test('malformed selectors and repeated applications fail closed',()=>{
  assert.throws(()=>assess(snapshot([app('a',[policy('b','bypass',[null])])])),/INVALID_POLICY_RULES/);
  assert.throws(()=>assess(snapshot([app('a',[]),app('a',[])])),/INVALID_APPLICATION/);
});

const respond=(page,result,totalPages=1,totalCount=result.length)=>({
  ok:true,
  json:async()=>({
    success:true,
    result,
    result_info:{page,count:result.length,total_pages:totalPages,total_count:totalCount},
  }),
});
function providerFixture(pages){
  const seen=[];
  const fetcher=async(url,{method})=>{
    assert.equal(method,'GET');
    const parsed=new URL(url);
    assert.equal(parsed.origin,'https://api.cloudflare.com');
    const path=parsed.pathname.split('/access/')[1];
    const key=`${path}:${parsed.searchParams.get('page')}`;
    assert.ok(pages.has(key),`Unexpected readback: ${key}`);
    assert.ok(!seen.includes(key),`Duplicate readback: ${key}`);
    seen.push(key);
    return pages.get(key);
  };
  return {seen,fetcher};
}
const readbackOptions={account:'a'.repeat(32),token:'test-token'};

test('follows every page using GET only and rejects moving totals',async()=>{
  const pages=new Map([
    ['apps:1',respond(1,[{id:'a'}],2,2)],
    ['apps:2',respond(2,[{id:'b'}],2,2)],
    ['policies:1',respond(1,[])],
    ['apps/a/policies:1',respond(1,[])],
    ['apps/b/policies:1',respond(1,[policy('p1','deny',[everyone])],2,2)],
    ['apps/b/policies:2',respond(2,[policy('p2','bypass',[everyone])],2,2)],
  ]);
  const {seen,fetcher}=providerFixture(pages);
  const result=await observe({...readbackOptions,fetcher});
  assert.deepEqual(seen.slice().sort(),Array.from(pages.keys()).sort());
  assert.equal(result.status,'review_required');
  assert.deepEqual(result.findings,[{appId:'b',policyId:'p2',kind:'unrestricted_bypass'}]);

  const moving=providerFixture(new Map([
    ['apps:1',respond(1,[])],
    ['policies:1',respond(1,[policy('p1','deny',[everyone])],2,2)],
    ['policies:2',respond(2,[policy('p2','deny',[everyone])],2,3)],
  ]));
  await assert.rejects(observe({...readbackOptions,fetcher:moving.fetcher}),/READBACK_CHANGED/);
});

test('unavailable provider evidence never passes',async()=>{
  await assert.rejects(
    observe({account:'a'.repeat(32),token:'test-token',fetcher:async()=>({ok:false,status:403})}),
    /READBACK_HTTP_403/,
  );
});

const subject={repository:'jussray/promptos',sha:'a'.repeat(40),runId:'2',attempt:'1'};
const good=()=>stamp(assess({apps:[],reusable:[]}));

test('published receipt is exact-source-bound, sanitized and non-authorizing',()=>{
  const r=stamp(assess(snapshot([
    app('private-app-fixture',[policy('private-policy-fixture','bypass',[everyone])]),
  ])));
  const summary=summarize(r,subject);
  assert.equal(summary.findingCounts.unrestricted_bypass,1);
  assert.doesNotMatch(JSON.stringify(summary),/private-.+-fixture/);
  assert.equal(summary.canClose,false);
  assert.equal(summary.canAuthorizeMutation,false);
});

test('tampered receipts, zero SHA, arbitrary finding kinds and timestamps fail closed',()=>{
  assert.throws(()=>summarize({findings:[]},subject),/RECEIPT_INVALID/);
  assert.throws(()=>summarize({...good(),appCount:1},subject),/RECEIPT_INVALID/);
  assert.throws(()=>summarize(good(),{...subject,sha:'0'.repeat(40)}),/SUBJECT_INVALID/);
  assert.throws(()=>summarize(stamp({
    ...assess({apps:[],reusable:[]}),
    status:'review_required',
    findings:[{appId:null,policyId:'p',kind:'private-unapproved-value'}],
  }),subject),/RECEIPT_INVALID/);
  assert.throws(()=>summarize({...good(),observedAt:'not-a-date'},subject),/RECEIPT_INVALID/);
  assert.throws(()=>summarize({...good(),observedAt:'2026-12-04T22:00:00.000Z'},subject),/RECEIPT_INVALID/);
});
