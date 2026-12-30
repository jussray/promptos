import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
const host='https://tpromptos.foundercontrolroom.org';
const valid={event_id:'12345678-1234-4123-8123-123456789abc',event_type:'test',prompt_id:'jp-001',variant:'original',rating:4,outcome:'success',consent:true};
const send=(body,env={},origin=host)=>worker.fetch(new Request(host+'/api/events',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),env);
test('public page and health expose starter catalog only',async()=>{const p=await worker.fetch(new Request(host),{});assert.equal(p.status,200);assert.match(p.headers.get('content-security-policy'),/nonce-/);const health=await worker.fetch(new Request(host+'/health'),{});assert.equal((await health.json()).catalog_count,84);});
test('consent, origin and raw-content rejection precede storage',async()=>{const env={PROMPTOS_INTELLIGENCE:{prepare(){throw Error('must not write')}}};for(const body of [{...valid,consent:false},{...valid,prompt_text:'private'},{...valid,prompt_id:'jp-999'},{...valid,rating:6}])assert.equal((await send(body,env)).status,400);assert.equal((await send(valid,env,'https://example.invalid')).status,403);});
test('accepted event binds metadata only, duplicate is rejected',async()=>{let params;let changes=1;const env={PROMPTOS_INTELLIGENCE:{prepare(sql){assert.match(sql,/INSERT OR IGNORE/);return {bind(...values){params=values;return {run:async()=>({meta:{changes}})}}}}}};assert.equal((await send(valid,env)).status,201);assert.deepEqual(params.slice(0,6),[valid.event_id,'test','jp-001','original',4,'success']);changes=0;assert.equal((await send(valid,env)).status,409);});
test('missing analytics does not break public entry',async()=>{assert.equal((await send(valid)).status,503);assert.equal((await worker.fetch(new Request(host),{})).status,200);});

import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import providerWorker from '../cloudflare-worker/analytics.js';

// Real in-memory SQLite executes the same SQL as the D1 binding; no production writes.
function isolatedDatabase() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const binding = { prepare(sql) {
    const statement = db.prepare(sql);
    const bind = (...values) => ({
      run: async () => ({ success: true, meta: statement.run(...values) }),
      all: async () => ({ success: true, results: statement.all(...values) })
    });
    return { ...bind(), bind };
  } };
  return { db, binding };
}

test('consented events round-trip from teaser through actual SQL to protected flagship aggregate', async () => {
  const { db, binding } = isolatedDatabase();
  try {
    const writer = { PROMPTOS_INTELLIGENCE: binding };
    const reader = { PROMPTOS_TEASER_INTELLIGENCE: binding, PROMPTOS_AI_OPERATOR_KEY: 'fixture-only' };
    const requestSummary = (headers = {}) => providerWorker.fetch(new Request('https://promptos.example/intelligence/teaser', { headers }), reader);
    const event = (overrides = {}) => ({ ...valid, event_id: randomUUID(), ...overrides });
    const first = event();
    assert.equal((await send(first, writer)).status, 201);
    assert.equal((await send(first, writer)).status, 409);
    for (let i = 0; i < 4; i++) assert.equal((await send(event(), writer)).status, 201);
    for (let i = 0; i < 4; i++) assert.equal((await send(event({ variant: 'remix' }), writer)).status, 201);
    for (let i = 0; i < 5; i++) assert.equal((await send(event({ event_type: 'copy', rating: null, outcome: null }), writer)).status, 201);
    assert.equal((await send(event({ consent: false }), writer)).status, 400);
    assert.equal((await send(event({ prompt_text: 'fixture private text' }), writer)).status, 400);
    assert.equal((await send(event(), writer, 'https://example.invalid')).status, 403);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM teaser_events').get().n, 14);
    // A historical and a future record cannot inflate the current 30-day result.
    const insert = db.prepare('INSERT INTO teaser_events VALUES (?,?,?,?,?,?,?)');
    for (const day of ['2000-01-01', '2999-01-01']) insert.run(randomUUID(), 'test', 'jp-001', 'original', 1, 'failed', day);
    assert.equal((await requestSummary()).status, 401);
    const response = await requestSummary({ Authorization: 'Bearer fixture-only' });
    assert.equal(response.status, 200);
    const report = await response.json();
    assert.equal(report.authority, 'none');
    assert.match(report.evidence, /not verified executions/);
    assert.deepEqual(report.rows, [
      { prompt_id: 'jp-001', variant: 'original', event_type: 'copy', samples: 5, average_rating: null, successes: null },
      { prompt_id: 'jp-001', variant: 'original', event_type: 'test', samples: 5, average_rating: 4, successes: 5 }
    ]);
    const serialized = JSON.stringify(report);
    for (const forbidden of [first.event_id, 'fixture private text', 'fixture-only']) assert.equal(serialized.includes(forbidden), false);
  } finally { db.close(); }
});

test('actual SQL daily cap prevents a new event after 10,000 records', async () => {
  const { db, binding } = isolatedDatabase();
  try {
    db.exec("WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<10000) INSERT INTO teaser_events SELECT 'synthetic-'||n,'view','jp-001','original',NULL,NULL,date('now') FROM seq");
    assert.equal((await send({ ...valid, event_id: randomUUID() }, { PROMPTOS_INTELLIGENCE: binding })).status, 409);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM teaser_events').get().n, 10000);
  } finally { db.close(); }
});

test('all starter prompts carry an expertise tier and retain existing identities',async()=>{
  const response=await worker.fetch(new Request(host),{});
  const html=await response.text();
  const seed=html.match(/<script id="seed" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(seed);
  const catalog=JSON.parse(seed[1]);
  assert.equal(catalog.length,84);
  assert.deepEqual(catalog.map(p=>p.id),Array.from({length:84},(_,i)=>'jp-'+String(i+1).padStart(3,'0')));
  assert.deepEqual([...new Set(catalog.map(p=>p.tier))].sort(),['Advanced','Beginner','Expert','Intermediate']);
  assert.ok(catalog.every(p=>typeof p.tier==='string'));
  assert.match(html,/jp-tier-filter/);
});

test('new platforms have exactly one starter in each expertise tier', async()=>{
  const html=await (await worker.fetch(new Request(host),{})).text();
  const catalog=JSON.parse(html.match(/<script id="seed" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(new Set(catalog.map(p=>p.platform)).size,12);
  for(const platform of ['Gemini','Microsoft Copilot','DeepSeek','Grok','Cursor','Lovable']){
    assert.deepEqual(catalog.filter(p=>p.platform===platform).map(p=>p.tier).sort(),['Advanced','Beginner','Expert','Intermediate']);
  }
});
test('expanded starter IDs reach protected aggregate without accepting unknown IDs',async()=>{
  const {db,binding}=isolatedDatabase();
  try{
    const writer={PROMPTOS_INTELLIGENCE:binding};
    for(let i=0;i<5;i++)assert.equal((await send({...valid,event_id:randomUUID(),prompt_id:'jp-084'},writer)).status,201);
    assert.equal((await send({...valid,event_id:randomUUID(),prompt_id:'jp-085'},writer)).status,400);
    const r=await providerWorker.fetch(new Request('https://promptos.example/intelligence/teaser',{headers:{Authorization:'Bearer fixture-only'}}),{PROMPTOS_AI_OPERATOR_KEY:'fixture-only',PROMPTOS_TEASER_INTELLIGENCE:binding});
    assert.equal(r.status,200);
    assert.deepEqual((await r.json()).rows,[{prompt_id:'jp-084',variant:'original',event_type:'test',samples:5,average_rating:4,successes:5}]);
  }finally{db.close();}
});


test('required-account mode fails closed when provider is disabled',async()=>{
 const env={JPROMPTOS_ACCOUNT_REQUIRED:'true',JPROMPTOS_ACCOUNT_ENABLED:'false'};
 assert.equal((await worker.fetch(new Request(host),env)).status,503);
 assert.equal((await worker.fetch(new Request(host+'/account'),env)).status,200);
 assert.equal((await send(valid,env)).status,503);
});
test('required-account mode redirects anonymous visitors and rejects anonymous events',async()=>{
 const env={JPROMPTOS_ACCOUNT_REQUIRED:'true',JPROMPTOS_ACCOUNT_ENABLED:'true',JPROMPTOS_ACCOUNTS:{}};
 const response=await worker.fetch(new Request(host),env);
 assert.equal(response.status,303);assert.equal(response.headers.get('location'),'/account');
 assert.equal((await send(valid,env)).status,401);
 assert.equal((await worker.fetch(new Request(host+'/health'),env)).status,200);
});
test('required-account mode rejects unavailable or revoked sessions',async()=>{
 const env={JPROMPTOS_ACCOUNT_REQUIRED:'true',JPROMPTOS_ACCOUNT_ENABLED:'true'};
 assert.equal((await worker.fetch(new Request(host),env)).status,503);
 let queried=false;
 const db={prepare(sql){assert.match(sql,/revoked_at IS NULL/);return {bind(hash){assert.match(hash,/^[a-f0-9]{64}$/);queried=true;return {first:async()=>null}}}}};
 const response=await worker.fetch(new Request(host,{headers:{Cookie:'__Host-jpromptos_session='+'a'.repeat(64)}}),{...env,JPROMPTOS_ACCOUNTS:db});
 assert.equal(response.status,303);assert.equal(queried,true);
});

// Deploy-wiring guard (2026-12-30): merged teaser source sat undeployed
// because a version upload is not a deployment. The committed config is the
// deploy contract: exact Worker, exact custom domain, account flags stay
// false (no flip rides a deploy), both D1 bindings and the auth limiter
// present. A deploy that changes any of these fails here first.
test('teaser deploy wiring contract stays fail-closed',()=>{
  const cfg=JSON.parse(readFileSync(new URL('./wrangler.jsonc',import.meta.url),'utf8'));
  assert.equal(cfg.name,'jpromptos-teaser');
  assert.equal(cfg.main,'worker.mjs');
  assert.deepEqual(cfg.routes,[{pattern:'tpromptos.foundercontrolroom.org',custom_domain:true}]);
  assert.equal(cfg.vars.JPROMPTOS_ACCOUNT_ENABLED,'false');
  assert.equal(cfg.vars.JPROMPTOS_ACCOUNT_REQUIRED,'false');
  assert.equal(cfg.vars.JPROMPTOS_EMAIL_CODE_ENABLED,'false');
  assert.deepEqual(cfg.d1_databases.map(d=>d.binding).sort(),['JPROMPTOS_ACCOUNTS','PROMPTOS_INTELLIGENCE']);
  assert.equal(cfg.ratelimits[0].name,'JPROMPTOS_AUTH_LIMITER');
});
