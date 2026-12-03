import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleSessionStore} from './session.mjs';
const now=1800000000, subject='https://appleid.apple.com#fixture';
function fixture(){
  const rows=new Map();let chain=Promise.resolve(),clock=now;
  const storage={transaction(fn){const work=chain.then(()=>fn({get:async k=>structuredClone(rows.get(k)),put:async(k,v)=>rows.set(k,structuredClone(v))}));chain=work.catch(()=>{});return work;}};
  const sessions=createAppleSessionStore(storage,{now:()=>clock});
  return {rows,sessions,advance:n=>clock+=n};
}
const identity={product:'promptos',subject,expiresAt:now+300};
test('server-issued session stores only token digest and returns identity, never entitlement',async()=>{const {rows,sessions}=fixture();const session=await sessions.issue(identity);assert.match(session.token,/^[a-f0-9]{64}$/);assert.equal(session.expiresAt,now+300);assert.equal([...rows.keys()].some(k=>k.includes(session.token)),false);assert.equal(JSON.stringify([...rows.values()]).includes(session.token),false);assert.deepEqual(await sessions.verify(session.token),{subject,audience:'jusspay',expiresAt:now+300});});
test('untrusted provider, other product or malformed subject cannot issue a session',async()=>{const {sessions,rows}=fixture();for(const i of [{...identity,subject:'https://accounts.google.com#fixture'},{...identity,product:'chief'},{...identity,subject:subject+' '.repeat(200)},{...identity,expiresAt:now}])await assert.rejects(sessions.issue(i));assert.equal(rows.size,0);});
test('expiry cannot exceed original identity expiration or 15 minutes',async()=>{const {sessions,advance}=fixture();const a=await sessions.issue({...identity,expiresAt:now+3600});assert.equal(a.expiresAt,now+900);advance(900);assert.equal(await sessions.verify(a.token),null);});
test('revoked token cannot be reused; other session survives',async()=>{const {sessions}=fixture();const a=await sessions.issue(identity),b=await sessions.issue(identity);assert.notEqual(a.token,b.token);await sessions.revoke(a.token);assert.equal(await sessions.verify(a.token),null);assert.ok(await sessions.verify(b.token));});
test('unknown token, malformed token and clock rollback fail closed',async()=>{const {sessions,advance}=fixture();assert.equal(await sessions.verify('a'.repeat(64)),null);assert.equal(await sessions.verify('bad'),null);const a=await sessions.issue(identity);advance(-1);assert.equal(await sessions.verify(a.token),null);});
test('storage errors never yield identity',async()=>{const sessions=createAppleSessionStore({transaction:async()=>{throw Error('storage failure')}},{now:()=>now});assert.equal(await sessions.verify('a'.repeat(64)),null);await assert.rejects(sessions.issue(identity));});
