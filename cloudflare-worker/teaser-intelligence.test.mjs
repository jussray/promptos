import test from 'node:test';
import assert from 'node:assert/strict';
import {teaserIntelligence} from './teaser-intelligence.mjs';
const fixture={"prompt_id":"jp-001","variant":"original","event_type":"test","samples":5,"average_rating":4,"successes":3,"event_id":"not returned","prompt_text":"not returned"};
const fake=rows=>({PROMPTOS_TEASER_INTELLIGENCE:{prepare:sql=>{assert.match(sql,/HAVING COUNT\(\*\) >= 5/);return {all:async()=>({success:true,results:rows})}}}});
test('suppresses small cells and strips raw content and identifiers',async()=>{const r=await teaserIntelligence(fake([fixture,{...fixture,samples:4},{...fixture,prompt_id:'secret'}]));assert.equal(r.status,200);assert.equal(r.body.rows.length,1);assert.equal(r.body.rows[0].successes,3);assert.equal(r.body.rows[0].event_id,undefined);assert.equal(r.body.rows[0].prompt_text,undefined);assert.equal(r.body.authority,'none');});
test('missing binding fails closed',async()=>assert.equal((await teaserIntelligence({})).status,503));
test('database failure fails closed',async()=>assert.equal((await teaserIntelligence({PROMPTOS_TEASER_INTELLIGENCE:{prepare:()=>{throw Error('failure')}}})).status,503));
