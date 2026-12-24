import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { loadTruthSurface, verifyTruthSurface } from '../scripts/verify-current-truth-surface.mjs';

const current = await loadTruthSurface();
const publicCopy = "# PromptOS\n\n**Build better prompts without losing the work that made them effective.**\n\nPromptOS is a prompt and AI workflow workspace for creators, founders and teams who want reusable work, clearer outcomes and ongoing improvement.\n\n## Designed to help you\n- Organize and refine prompts.\n- Work toward repeatable results.\n- Keep guest access and private workspaces distinct.\n\n## Availability\nHosted accounts, private persistence and paid access remain unverified. Pricing and access terms require separate confirmation.\n\nDiscuss a pilot or licensing through [Juss & Co](https://jussco.company).\n\nCopyright © 2026 Juss Ray. All rights reserved. First-party material is governed by [LICENSE](LICENSE); preserve applicable third-party terms, prior permissions and lawful exceptions. PromptOS is independent. Public founder attribution: Juss Rayy · Juss & Co.\n";
const change = patch => ({...current, ...patch});
const guardPatch = patch => ({...current.boundary, publicTruthSurface:{...current.boundary.publicTruthSurface,...patch}});

test('exact legacy transition is source evidence, never public clearance or publication authority',()=>{
  const receipt=verifyTruthSurface(current);
  assert.equal(receipt.readmeMode, current.readme===publicCopy ? 'approved-public-copy' : 'exact-legacy-transition');
  assert.equal(receipt.publicCopyBoundaryPassed,current.readme===publicCopy);
  assert.equal(receipt.publicationAuthorized,false);
});
test('reviewed concise product copy passes without internal details or provider claims',()=>{
  const receipt=verifyTruthSurface(change({readme:publicCopy}));
  assert.equal(receipt.readmeMode,'approved-public-copy');
  assert.equal(receipt.publicCopyBoundaryPassed,true);
  assert.equal(receipt.publicationAuthorized,false);
});
test('rejects unapproved disclosure and even rehashed known leak content',()=>{
  for (const leak of ['scripts/internal-tool.mjs','Current catalog: 42 curated prompts','api_key=fixture-placeholder','[internal](https://example.invalid/private)','<!-- private -->']) {
    const readme=publicCopy+'\n'+leak+'\n';
    assert.throws(()=>verifyTruthSurface(change({readme})),/README_UNAPPROVED_OR_DISCLOSURE_DRIFT/);
    const approvedReadmeSha256=createHash('sha256').update(readme).digest('hex');
    assert.throws(()=>verifyTruthSurface(change({readme,boundary:guardPatch({approvedReadmeSha256})})),/PUBLIC_(?:IMPLEMENTATION_DISCLOSURE|LINK_SCOPE)/);
  }
});
test('never accepts a changed legacy README merely because old wording remains',()=>{
  assert.throws(()=>verifyTruthSurface(change({readme:current.readme+'\nExtra text.\n'})),/README_UNAPPROVED_OR_DISCLOSURE_DRIFT/);
});
test('false selected/curated counts fail even when the public README omits counts',()=>{
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,built:{...current.built,curatedCount:current.built.curatedCount-1}})),/CATALOG_SOURCE/);
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,built:{...current.built,recipes:current.built.recipes.slice(1)}})),/CATALOG_SOURCE/);
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,catalogUi:current.catalogUi.replace('id="catalogCuratedTotal">','id="catalogCuratedTotal">0')})),/CATALOG_UI_COUNT/);
});
test('missing authoritative identity and continuity evidence fail closed',()=>{
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,council:null})),/STANDALONE_PEERS/);
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,boundary:guardPatch({commercialPackaging:{...current.boundary.publicTruthSurface.commercialPackaging,bundleChangesRuntimeIdentity:true}})})),/STANDALONE_PEERS/);
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,continuity:''})),/CONTINUITY_CONSENT/);
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,cookies:null})),/CONTINUITY_CONSENT/);
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,boundary:guardPatch({continuity:{...current.boundary.publicTruthSurface.continuity,userSuppliedKeywords:['cont']}})})),/CONTINUITY_CONSENT/);
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,boundary:guardPatch({continuity:{...current.boundary.publicTruthSurface.continuity,automaticCrossChatRecall:true}})})),/CONTINUITY_CONSENT/);
});
test('missing provider proof and weakened gate bindings fail closed',()=>{
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,pagesDeploy:''})),/PROVIDER_AUTHORITY/);
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,mainAuthority:''})),/PROVIDER_AUTHORITY/);
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,publicDeployProof:''})),/BROWSER_PROOF_SOURCE/);
  assert.throws(()=>verifyTruthSurface(change({readme:publicCopy,goalfix:''})),/DISCLOSURE_AUTHORITY/);
});
