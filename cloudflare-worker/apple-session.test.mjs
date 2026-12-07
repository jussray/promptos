import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyAppleSession, validLibrarySubject } from './apple-session.mjs';
const origin='https://abcdefghijklmnopqrst.supabase.co';
const sub='01234567-89ab-4def-8123-456789abcdef';
const issuer=origin+'/auth/v1';
const now=Math.floor(Date.now()/1000);
const claims={iss:issuer,sub,aud:'authenticated',role:'authenticated',exp:now+300};
const user={id:sub,aud:'authenticated',is_anonymous:false,email_confirmed_at:new Date(Date.now()-1000).toISOString(),app_metadata:{providers:['apple']}};
const env={PROMPTOS_APPLE_SESSION_ENABLED:'true',PROMPTOS_SUPABASE_URL:origin,PROMPTOS_SUPABASE_ANON_KEY:'fixture-public-key'};
const req=new Request('https://promptos.jussco.company/',{headers:{Authorization:'Bearer fixture-token'}});
const provider=(overrides={})=>async (url,options)=>{assert.equal(url,issuer+'/user');assert.equal(options.redirect,'error');assert.equal(options.headers.authorization,'Bearer fixture-token');return Response.json({...user,...overrides});};
test('requires explicit enablement and provider-confirmed Apple-linked identity',async()=>{
  assert.equal(await verifyAppleSession(req,claims,env,provider()),issuer+'#'+sub);
  assert.equal(await verifyAppleSession(req,claims,{...env,PROMPTOS_APPLE_SESSION_ENABLED:'false'},()=>assert.fail('provider called')),false);
  assert.equal(await verifyAppleSession(req,claims,env,provider({app_metadata:{providers:['google']}})),false);
});
test('rejects wrong issuer, audience, expiry and anonymous claims before provider',async()=>{
  for(const bad of [{iss:'https://other.supabase.co/auth/v1'},{aud:'other'},{exp:now-1},{is_anonymous:true}]) assert.equal(await verifyAppleSession(req,{...claims,...bad},env,()=>assert.fail('provider called')),false);
});
test('rejects mismatched provider user and outage',async()=>{
  assert.equal(await verifyAppleSession(req,claims,env,provider({id:'other'})),false);
  assert.equal(await verifyAppleSession(req,claims,env,provider({is_anonymous:true})),false);
  assert.equal(await verifyAppleSession(req,claims,env,async()=>{throw Error('unavailable')}),false);
});
test('storage namespace preserves Google and rejects cross-project identities',()=>{
  assert.equal(validLibrarySubject('https://accounts.google.com#user-1',{}),true);
  assert.equal(validLibrarySubject(issuer+'#'+sub,env),true);
  assert.equal(validLibrarySubject('https://other.supabase.co/auth/v1#'+sub,env),false);
  assert.equal(validLibrarySubject(issuer+'#'+sub,{}),false);
});
