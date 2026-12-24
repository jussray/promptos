import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { buildCatalogRecipes, CATALOG_TARGET, builderPrompts, workflowPrompts, researchExpansionPrompts, slashCommandPackPrompts, practicalPromptPackPrompts } from '../src/catalog-runtime/index.js';
import { classifyPagesReadback } from './verify-pages-publication-source.mjs';

const root = new URL('../', import.meta.url);
const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');
const requireTruth = (condition, code) => {
  if (!condition) throw new Error('PROMPTOS_TRUTH_SURFACE_' + code);
};
const includesAll = (source, claims) => typeof source === 'string' && claims.every(claim => source.includes(claim));
const requiredFiles = {
  readme: 'README.md',
  catalogUi: 'src/catalog-ui.js',
  publicDeployProof: 'e2e/public-deploy-proof.mjs',
  renderedProof: 'e2e/rendered-proof.mjs',
  boundary: '.control-room/product-boundary.json',
  council: '.control-room/council-residency.contract.json',
  policy: '.control-room/necessary-fix-policy.json',
  cookies: '.security/cookies.json',
  continuity: 'docs/CONTINUITY_FINGERPRINT_PROTOCOL.md',
  constitution: 'docs/FOUNDER_INTELLIGENCE_CONSTITUTION.md',
  founderEntry: 'AGENTS_FOUNDER_INTELLIGENCE.md',
  goalfix: '.claude/skills/goalfix/SKILL.md',
  actualFlow: 'workflows/actual-flow-v4.workflow.json',
  pagesDeploy: '.github/workflows/pages-deploy.yml',
  mainAuthority: '.github/workflows/main-authority-contract.yml',
  mainPush: 'scripts/verify-main-push-authority.mjs',
  providerProtection: 'scripts/verify-main-provider-protection.mjs',
  catalogVerifier: 'scripts/verify-catalog-runtime.mjs',
};
export async function loadTruthSurface() {
  const files = Object.fromEntries(await Promise.all(Object.entries(requiredFiles).map(async ([key, path]) => [key, await readFile(new URL(path, root), 'utf8')])));
  for (const key of ['boundary', 'council', 'policy', 'cookies', 'actualFlow']) files[key] = JSON.parse(files[key]);
  return {...files, built: buildCatalogRecipes(), expectedTarget: CATALOG_TARGET,
    curatedSourceCount: [builderPrompts, workflowPrompts, researchExpansionPrompts, slashCommandPackPrompts, practicalPromptPackPrompts].reduce((count, prompts) => count + prompts.length, 0)};
}

export function verifyTruthSurface(data) {
  const { readme, catalogUi, publicDeployProof, renderedProof, built, expectedTarget, curatedSourceCount,
    boundary, council, policy, cookies, continuity, constitution, founderEntry, goalfix, actualFlow, pagesDeploy, mainAuthority, mainPush, providerProtection, catalogVerifier } = data;
  const guard = boundary?.publicTruthSurface;
  requireTruth(guard?.contract === 'promptos/public-truth-surface@v1', 'PUBLIC_CONTRACT_MISSING');
  requireTruth(boundary.product === 'PromptOS' && boundary.repository === 'jussray/promptos' &&
    ['founder intent capture','context and constraint shaping','prompt and workflow composition','portable operating patterns','human-reviewed learning loops'].every(v=>boundary.owns?.includes(v)) &&
    ['agent execution authority','production mutation authority','provider authentication authority','deployment authority','publication authority'].every(v=>boundary.doesNotOwn?.includes(v)), 'PRODUCT_AUTHORITY');
  const peers = ['jussray/promptos','jussray/chief-ai-machine','jussray/founder-control-room','jussray/solcontinuity'];
  const systems = council?.topology?.coreSystems;
  requireTruth(Array.isArray(systems) && peers.every(repo=>systems.filter(s=>s.repository===repo && s.standalone===true && s.peer===true && s.coreFunctionSurvivesCouncilUnavailable===true).length===1) &&
    new Set(systems.map(s=>s.repository)).size === systems.length && council.topology.sharedCouncilLayer?.mustNotBecomeCoreDependencyForPeerOperation===true &&
    ['bundleChangesIdentity','bundleGrantsAuthority','bundleChangesPricingTruth','bundleChangesRuntimeIdentity','bundleChangesReceiptAuthority','bundleChangesEvidenceTruth'].every(k=>guard.commercialPackaging?.[k]===false), 'STANDALONE_PEERS');
  requireTruth(['currentPermissionRequired','bindExactContent','bindDestination','bindScope'].every(k=>guard.disclosure?.[k]===true) &&
    guard.disclosure?.protectedMaterialPublic===false && includesAll(goalfix, ['## Sauce Guard / stop conditions','private prompts','proprietary business logic','without an explicit public-safe contract']) &&
    policy?.founderRequiredWhen?.includes('external-publication-or-communication') && policy.truthBoundary?.requiresCurrentAuthority===true, 'DISCLOSURE_AUTHORITY');
  requireTruth(guard.continuity?.userSuppliedOnly===true && guard.continuity?.contextScope==='available-or-explicitly-supplied' &&
    guard.continuity?.automaticCrossChatRecall===false && guard.continuity?.privateTranscriptsInPublicRepository===false &&
    guard.continuity?.retentionAndTransferRequireConsent===true && guard.continuity?.markers==='non-secret-evidence-only' &&
    Array.isArray(guard.continuity?.userSuppliedKeywords) && guard.continuity.userSuppliedKeywords.length===4 && ['ultrathink godmode cont','cont','/resume','/compact'].every(k=>guard.continuity.userSuppliedKeywords.includes(k)) &&
    ['resume','compact'].every(id=>boundary.portableGrammar?.commands?.some(c=>c.id===id)) &&
    policy.truthBoundary?.continuityMarkersAuthorize===false &&
    includesAll(continuity, ['non-secret state/evidence markers only','not browser cookies','standing execution authority','PromptOS remains a standalone']) &&
    includesAll(constitution, ['non-secret state/evidence markers','tracking identifiers','consent substitutes, or authority tokens']) &&
    includesAll(founderEntry, ['browser-managed first-party session cookies','may never be inspected or exported','never identify people/devices']) &&
    cookies?.defaultPolicy==='deny-undeclared' && cookies.sessionAuthCookie===false &&
    cookies.prohibited?.includes('Browser or device entropy-based fingerprinting') &&
    cookies.prohibited?.includes('Treating audit proof cookies as browser cookies or approval authority') &&
    cookies.prohibited?.includes('Cross-product or cross-customer visitor correlation') &&
    ['requiresExactRepositoryHead','invalidatesOnStateMovement','nonSecret','notBrowserCookie','notDeviceFingerprint','neverAuthorizesExecution'].every(k=>actualFlow?.provenance?.[k]===true), 'CONTINUITY_CONSENT');
  requireTruth(guard.providerTruth?.repositoryInferenceSufficient===false && guard.providerTruth?.publicationRequiresSeparateApproval===true && guard.providerTruth?.mergeAuthorizesPublication===false &&
    policy.mergeCanon?.mergeApprovalRequired===true && policy.mergeCanon?.reviewOrGreenChecksDoNotAuthorizeMerge===true &&
    includesAll(pagesDeploy, ['workflow_dispatch:', 'Reverify GitHub Pages publication source immediately before Pages mutation','actions/deploy-pages@']) &&
    (pagesDeploy.match(/git show "refs\/remotes\/origin\/main:scripts\/verify-pages-publication-source\.mjs"/g)||[]).length>=2 &&
    classifyPagesReadback({ pagesStatus:200, pages:{build_type:'workflow'} }).ok===true &&
    classifyPagesReadback({ pagesStatus:200, pages:{build_type:'legacy'} }).ok===false &&
    classifyPagesReadback({ pagesStatus:403 }).ok===false &&
    includesAll(mainAuthority, ['node scripts/verify-main-push-authority.mjs','git merge-base --is-ancestor','node scripts/verify-main-provider-protection.mjs','Enforce provider-required checks on main']) &&
    includesAll(mainPush, ["const EXPECTED_REF = 'refs/heads/main'", "forced !== 'false'"]) &&
    includesAll(providerProtection, ["readJson('/branches/main')","readJson('/rulesets')","rule?.type === 'required_status_checks'","protectedByRequiredChecks"]), 'PROVIDER_AUTHORITY');
  requireTruth(Number.isSafeInteger(expectedTarget) && expectedTarget>0 && built?.recipes?.length===expectedTarget &&
    Number.isSafeInteger(curatedSourceCount) && curatedSourceCount>0 && built.curatedCount===curatedSourceCount &&
    Number.isSafeInteger(built.candidateCount) && built.candidateCount>expectedTarget && Array.isArray(built.rejected) && built.rejected.length===0 &&
    new Set(built.recipes.map(r=>r.id)).size===expectedTarget &&
    includesAll(catalogVerifier, ['assert.equal(built.recipes.length, 5000','assert.equal(built.curatedCount, 517']), 'CATALOG_SOURCE');
  const selected = built.recipes.length;
  const curated = built.curatedCount;
  const selectedLabel = selected.toLocaleString('en-US');
  const curatedLabel = curated.toLocaleString('en-US');
  const candidateLabel = built.candidateCount.toLocaleString('en-US');
  const digest = sha256(readme);
  const legacy = guard.legacyReadmeTransition;
  requireTruth(legacy?.scope==='exact-existing-readme-only' && legacy.publicSafe===false && legacy.removeAfterApprovedReadmeLands===true &&
    /^[a-f0-9]{64}$/.test(guard.approvedReadmeSha256) && /^[a-f0-9]{64}$/.test(legacy.sha256) && guard.approvedReadmeSha256!==legacy.sha256, 'README_REVIEW_CONTRACT');
  const readmeMode = digest===guard.approvedReadmeSha256 ? 'approved-public-copy' : digest===legacy.sha256 ? 'exact-legacy-transition' : 'unapproved';
  requireTruth(readmeMode!=='unapproved', 'README_UNAPPROVED_OR_DISCLOSURE_DRIFT');
  if (readmeMode==='approved-public-copy') {
    requireTruth(includesAll(readme,['# PromptOS','PromptOS is independent.','Hosted accounts, private persistence and paid access remain unverified.','Pricing and access terms require separate confirmation.']), 'PUBLIC_HIGH_LEVEL_TRUTH');
    requireTruth(!/\bcurrent\s+catalog\b|\b\d[\d,]*\s+(?:curated prompts|selected recipes)\b|\b(?:ultrathink godmode cont|proof cookie)\b|(?:scripts|workflows|src)\/|\b(?:api[_-]?key|access[_-]?token|password|secret)\s*[:=]|<!--|<script|\x60\x60\x60|BEGIN [A-Z ]*PRIVATE KEY/i.test(readme), 'PUBLIC_IMPLEMENTATION_DISCLOSURE');
    const destinations = [...readme.matchAll(/\]\(([^)]+)\)/g)].map(m=>m[1]);
    requireTruth(destinations.every(url=>['https://jussco.company','LICENSE'].includes(url)), 'PUBLIC_LINK_SCOPE');
  } else {
    const requiredClaims = [
      `**Current catalog:** ${curatedLabel} curated prompts inside ${selectedLabel} selected recipes.`,
      'PromptOS is Juss Ray\'s **standalone governed prompt, skill, instruction, and founder-intent system**.',
      'PromptOS, Chief AI Machine, SolContinuity, and Founder Control Room are complementary standalone peers',
      '**Permanent identity invariant:** PromptOS is one distinct, standalone product.',
      'PromptOS is not Chief AI Machine and is not Founder Control Room.',
      '**Independent operation:** PromptOS owns its own product name, source, catalog, instruction governance, workflow composition, interface, lifecycle, evidence, and failure state.',
      'Chief AI Machine and Founder Control Room are optional, contract-bound peers',
      '## Sauce Guard — public-safe by default',
      '**Current permission for the exact content, destination, and scope is required before sharing protected material.**',
      'Sauce Guard neither makes PromptOS a Chief subsystem nor places it inside FCR.',
      '## Conversation continuity — opt-in and non-tracking',
      '`ultrathink godmode cont` is a user-supplied continuity keyword',
      '**non-secret continuity fingerprint and proof cookie**',
      '**A proof cookie is a non-secret evidence marker, not a browser cookie, tracking identifier, authentication token, or permission grant.**',
      'Never inspect, export, implant, or reuse browser/session cookies or personal/device fingerprints to recall conversations.',
      'No automatic cross-chat recall is promised',
      'Store no private transcripts or sauce-bearing continuity data in this public repository.',
      'Neither the continuity keyword nor the marker gives Chief AI Machine or Founder Control Room ownership of PromptOS.',
      'Bundling with Founder Control Room does not collapse PromptOS product identity, runtime, authority, receipts, pricing truth, or evidence.',
      'Provider publication state is runtime truth, not repository inference.',
      'Provider branch-protection and ruleset state is runtime truth, not repository inference.',
      '`scripts/verify-pages-publication-source.mjs`',
      '`scripts/verify-main-push-authority.mjs`',
      '`scripts/verify-main-provider-protection.mjs`',
      'Merging `main` is not authorization to publish.',
    ];
    
    
    requireTruth(includesAll(readme, requiredClaims), 'LEGACY_TRUTH_DRIFT');
  }
  const forbiddenHierarchyClaims = [
    'PromptOS is Juss Ray\'s governed prompt, skill, instruction, and founder-intent layer inside Founder Control Room.',
    '**Founder Control Room is the single founder operating system and product shell.**',
    '**PromptOS is the human-AI instruction governance layer inside FCR.**',
    '**Chief AI Machine is the governed cognition and proposal layer inside FCR.**',
    'PromptOS must compound FCR by default',
    'included-in-fcr',
  ];
  
  const forbiddenIdentityPatterns = [
    /\bPromptOS\s+is\s+(?:a|an|the)\s+(?:Chief AI Machine|Founder Control Room|FCR)\s+(?:module|subsystem|feature|shell|layer)\b/i,
    /\b(?:Chief AI Machine|Founder Control Room|FCR)\s+(?:owns|contains|absorbs|hosts)\s+PromptOS\b/i,
    /\bPromptOS\s+(?:requires|depends on)\s+(?:Chief AI Machine|Founder Control Room|FCR)\s+(?:to|for)\s+(?:run|operate|function|its core capabilities)\b/i,
  ];
  
  requireTruth(!forbiddenHierarchyClaims.some(claim=>readme.includes(claim)) && !forbiddenIdentityPatterns.some(pattern=>pattern.test(readme)), 'SUBORDINATE_IDENTITY');
  requireTruth(!/\bcurrent\s+catalog\b[^\n]*(?:159|248)\b/i.test(readme), 'STALE_PUBLIC_COUNT');
  const requiredCatalogUiClaims = [
    `contains ${curatedLabel} curated prompts across ${selectedLabel} bounded recipes.`,
    `<p>${curatedLabel} curated prompts anchor the canonical recipe index.`,
    `id="catalogCuratedTotal">${curatedLabel}</div>`,
    `id="catalogCandidateTotal">${candidateLabel}</div>`,
  ];
  
  requireTruth(includesAll(catalogUi, requiredCatalogUiClaims), 'CATALOG_UI_COUNT');
  const proofContracts = [
    [publicDeployProof, ['const expectedCatalog = buildCatalogRecipes();','assert(selectedRecipes === expectedCatalog.recipes.length,','assert(curatedPrompts === expectedCatalog.curatedCount,','assert(candidateRecipes === expectedCatalog.candidateCount,']],
    [renderedProof, ['const expectedCatalog = buildCatalogRecipes();','const EXPECTED_CURATED_PROMPTS = expectedCatalog.curatedCount;','const EXPECTED_SELECTED_RECIPES = expectedCatalog.recipes.length;','assert(candidateRecipes === expectedCatalog.candidateCount,','truthPillText.includes(expectedCuratedLabel)','truthAfterQuickLibrary.includes(expectedCuratedLabel)']],
  ];
  
  for (const [source, required] of proofContracts) {
    requireTruth(includesAll(source, ["from '../src/catalog-runtime/index.js'", ...required]) && !/assert\(candidateRecipes\s*===\s*\d+/.test(source), 'BROWSER_PROOF_SOURCE');
  }
  return { status:'passed', owner:'jussray/promptos', selectedCatalog:selected, curatedCatalog:curated, readmeTruthBound:true,
    readmeMode, publicCopyBoundaryPassed:readmeMode==='approved-public-copy', publicationAuthorized:false, standaloneProductIdentityBound:true, independentIdentityAndSauceGuardBound:true,
    consentBasedContinuityBound:true, providerStateDeclaredRuntimeTruth:true, mainProtectionDeclaredProviderTruth:true };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  console.log(JSON.stringify(verifyTruthSurface(await loadTruthSurface())));
}
