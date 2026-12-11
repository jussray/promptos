import './verify-portfolio-release-workflow.mjs';
import assert from 'node:assert/strict';
import { validatePromptIdentity, reviewNearDuplicates, reviewKnownOverlaps } from '../src/catalog-runtime/catalog/promptMarking.js';
import {
  adversarialChallengePrompts,
  buildCatalogRecipes,
  builderPrompts,
  canonicalFamilies,
  compilePrompt,
  PROMPT_TIERS,
  assertUniqueCuratedBodies,
  deepReasoningPrompts,
  openPromptCard,
  PUBLIC_COMMAND_CATEGORIES,
  publicCommands,
  resolvePublicCommand,
  resolvePromptAlias,
  groupPromptVariants,
  researchExpansionGroups,
  researchExpansionPrompts,
  slashCommandPackPrompts,
  practicalPromptPackPrompts,
  workflowPrompts,
} from '../src/catalog-runtime/index.js';

function inputsFor(recipe) { return Object.fromEntries(recipe.inputs.map((key) => [key, `sample-${key}`])); }
function normalized(value) { return value.toLowerCase().replace(/\s+/g, ' ').trim(); }

const commandIds = publicCommands.map((command) => command.id);
const commandAliases = publicCommands.flatMap((command) => [command.id, ...command.aliases]);
assert.deepEqual(PUBLIC_COMMAND_CATEGORIES, ['Build','Money','Sell','Create','Research','Legal','Operate','Communicate','Personal'], 'public command categories drifted');
assert.equal(publicCommands.length, 30, 'PromptOS public command registry must expose exactly 30 curated commands');
assert.equal(new Set(commandIds).size, commandIds.length, 'public command ids must be unique');
assert.equal(new Set(commandAliases).size, commandAliases.length, 'public command aliases must be globally unique');
for (const command of publicCommands) {
  assert.ok(PUBLIC_COMMAND_CATEGORIES.includes(command.category), `unknown public command category: ${command.id}`);
  assert.ok(command.capabilityId, `public command lacks capability: ${command.id}`);
  assert.ok(command.evidence, `public command lacks evidence contract: ${command.id}`);
}
const hiddenCommandSurfaceNames = ['ultrathink','attack-ten','redteam','l99','truthmode','confess'];
for (const command of publicCommands) {
  const visible = normalized(`${command.id} ${command.aliases.join(' ')} ${command.label} ${command.description}`);
  for (const hidden of hiddenCommandSurfaceNames) assert.ok(!visible.includes(hidden), `internal workflow name leaked through public command: ${command.id} -> ${hidden}`);
}
const fixRoute = resolvePublicCommand('/fix checkout', { project:'Se\'kret Bip' });
assert.equal(fixRoute.ok, true, 'fix command did not resolve');
assert.equal(fixRoute.capabilityId, 'repair', 'fix command routed to the wrong capability');
assert.equal(fixRoute.arguments, 'checkout', 'fix command lost arguments');
assert.equal(fixRoute.authorityCeiling, 'advisory-only', 'public command widened PromptOS authority');
assert.equal(fixRoute.execution.mutationAuthorized, false, 'public command self-authorized mutation');
assert.equal(fixRoute.route.authorityPlane, 'founder-control-room', 'public command bypassed FCR authority');
const legalCommands = publicCommands.filter(command => command.capabilityId === 'legal-navigation');
assert.deepEqual(legalCommands.map(command => command.id).sort(), ['contract', 'legal', 'privacy']);
for (const command of legalCommands) {
  assert.equal(command.promptMark, 'legal-research-advisory');
  assert.deepEqual(Object.keys(command.tiers), ['beginner', 'intermediate', 'advanced', 'expert']);
  assert.equal(Object.isFrozen(command.tiers), true);
  assert.equal(command.specialist, 'truth-weaver');
  assert.equal(command.requiresExplicitConsent, true);
  for (const token of [command.id, ...command.aliases]) {
    const route = resolvePublicCommand('/' + token + ' example', {});
    assert.equal(route.schema, 'promptos/public-command-intent@v1');
    assert.equal(route.command.id, command.id);
    assert.equal(route.capabilityId, 'legal-navigation');
    assert.equal(route.route.specialistProduct, 'truth-weaver');
    assert.equal(route.route.authorityPlane, 'founder-control-room');
    assert.equal(route.authorityCeiling, 'advisory-only');
    assert.deepEqual(route.execution, { status:'not-executed', mutationAuthorized:false });
  }
}
const bipWorld = resolvePublicCommand('/world Bip scene', { project:'Se\'kret Bip' });
assert.equal(bipWorld.command.id, 'worldbuilding', 'world alias did not resolve to worldbuilding');
assert.equal(bipWorld.route.specialistProduct, 'se-kret-bip', 'Bip creative command did not preserve product canon boundary');
const unknownCommand = resolvePublicCommand('/doesnotexist');
assert.equal(unknownCommand.ok, false, 'unknown public command must fail closed');

const built = buildCatalogRecipes();
const allCurated = [...builderPrompts, ...workflowPrompts, ...researchExpansionPrompts, ...slashCommandPackPrompts, ...practicalPromptPackPrompts];
assert.doesNotThrow(() => assertUniqueCuratedBodies(allCurated));
validatePromptIdentity(allCurated);
assert.equal(built.recipes.find(r=>r.promptMark.searchAliases.includes('content30')).title,'30-Day Content Calendar');
assert.equal(built.recipes.find(r=>r.promptMark.searchAliases.includes('viral60')).title,'60-Second Short-Form Video Script');
assert.equal(reviewKnownOverlaps(allCurated).length,7);
const aliasRoute = resolvePromptAlias(built.recipes, '/CONTENT30 launch campaign');
assert.equal(aliasRoute.ok,true);
assert.equal(aliasRoute.title,'30-Day Content Calendar');
assert.equal(aliasRoute.arguments,'launch campaign');
assert.equal(aliasRoute.execution.mutationAuthorized,false);
assert.equal(resolvePromptAlias(built.recipes,'/80/20 prioritize').ok,true);
for (const recipe of slashCommandPackPrompts) {
  const token = recipe.id.match(/\.([a-z0-9-]+)\|catalog-v1$/)[1];
  const route = resolvePromptAlias(built.recipes, '/'+token.toUpperCase()+' example');
  assert.equal(route.ok,true,token);
  assert.equal(route.recipeId,recipe.id,token);
  assert.equal(route.authorityCeiling,'prompt-only',token);
  assert.equal(route.execution.mutationAuthorized,false,token);
  assert.equal(route.arguments,'example',token);
}
assert.equal(resolvePromptAlias(built.recipes,'/unregistered').ok,false);
assert.equal(resolvePromptAlias(built.recipes,'/godmode').ok,false);
assert.equal(resolvePromptAlias(built.recipes,'/content3').ok,false);
const grouped=groupPromptVariants(built.recipes);
assert.equal(grouped.length,built.recipes.length-7);
assert.equal(new Set(grouped.flatMap(g=>g.variants.map(r=>r.id))).size,built.recipes.length);
const calendars=grouped.find(g=>g.intentGroup==='content-calendar');
assert.equal(calendars.primary.title,'30-Day Content Calendar');
assert.equal(calendars.variants.length,2);
assert.equal(groupPromptVariants(calendars.variants.filter(r=>r.title==='110 · Content Week'))[0].primary.title,'110 · Content Week');
assert.throws(()=>validatePromptIdentity([]),/Alias target/);
assert.deepEqual(reviewNearDuplicates([{id:'a',instructions:'one two three four five six seven eight nine ten'},{id:'b',instructions:'one two three four five six seven eight nine ten!'},{id:'c',instructions:'unrelated text only'}]),[{left:'a',right:'b',score:1}]);
assert.throws(() => assertUniqueCuratedBodies([{id:'a', instructions:' SAME  body '},{id:'b', instructions:'same body'}]), /Duplicate curated body/);
assert.deepEqual(PROMPT_TIERS, ['beginner','intermediate','advanced','expert']);
for (const tier of PROMPT_TIERS) {
  const recipe = built.recipes[0];
  const compiled = compilePrompt(recipe, inputsFor(recipe), {tier});
  assert.equal(compiled.ok, true);
  assert.equal(compiled.provenance.promptMark.tier, tier);
  assert.equal(compiled.provenance.promptMark.canonicalId, recipe.id);
  assert.match(compiled.prompt, new RegExp('PROMPTOS TIER: '+tier.toUpperCase()));
}
assert.equal(compilePrompt(built.recipes[0], inputsFor(built.recipes[0]), {tier:'invalid'}).ok, false);
assert.deepEqual(new Set(built.recipes.map(r => r.promptMark.tier)), new Set(PROMPT_TIERS));
assert.equal(built.recipes.length, 5000, 'PromptOS catalog must contain exactly 5,000 selected recipes');
assert.ok(built.candidateCount > 5000, 'catalog must select from a larger valid candidate pool');
assert.equal(built.rejected.length, 0, 'canonical catalog candidates must not be rejected');
assert.equal(new Set(built.recipes.map((r) => r.id)).size, 5000, 'catalog recipe ids must be unique');

assert.equal(builderPrompts.length, 200, 'PromptOS must expose exactly 200 curated builder prompts');
assert.equal(workflowPrompts.length, 48, 'PromptOS must expose exactly 48 implicit workflow prompts');
assert.equal(deepReasoningPrompts.length, 24, 'PromptOS must expose exactly 24 deep reasoning triggers');
assert.equal(adversarialChallengePrompts.length, 24, 'PromptOS must expose exactly 24 adversarial challenge triggers');
assert.equal(researchExpansionGroups.length, 15, 'PromptOS research expansion must contain exactly 15 research groups');
assert.equal(researchExpansionPrompts.length, 150, 'PromptOS research expansion must contain exactly 150 curated prompts');
assert.equal(slashCommandPackPrompts.length, 110, 'PromptOS must expose exactly 110 founder slash-pack prompts');
assert.equal(allCurated.length, 528, 'PromptOS must expose exactly 528 curated prompts after research expansion and founder packs');
assert.equal(built.curatedCount, 528, 'all curated prompts must be pinned into the selected catalog');
assert.equal(built.curatedBuilderCount, 200, 'builder curated count drifted');
assert.equal(built.curatedWorkflowCount, 48, 'workflow curated count drifted');
assert.equal(built.curatedResearchExpansionCount, 150, 'research expansion curated count drifted');
assert.equal(built.curatedSlash110Count, 110, 'slash-110 curated count drifted');
assert.equal(practicalPromptPackPrompts.length, 20, 'practical pack must have twenty distinct templates');
assert.equal(built.curatedPracticalCount, 20, 'practical pack count drifted');
const imageEditingRecipes = practicalPromptPackPrompts.filter(recipe => recipe.id.startsWith('founder.practical.image-editing-'));
assert.equal(imageEditingRecipes.length, 11, 'all image-editing templates must be present');
for (const recipe of imageEditingRecipes) {
  const route = resolvePromptAlias(built.recipes, '/' + recipe.id.match(/image-editing-([a-z]+)\|/)[1] + 'image');
  assert.equal(route.ok, true, recipe.id);
  assert.equal(route.recipeId, recipe.id);
  assert.equal(route.execution.mutationAuthorized, false);
  const inputs = inputsFor(recipe);
  const compiled = compilePrompt(recipe, inputs);
  assert.equal(compiled.readyToCopy, true);
  for (const value of Object.values(inputs)) assert.ok(compiled.prompt.includes(value));
  assert.match(compiled.prompt, /Do not publish/);
  assert.doesNotMatch(compiled.prompt, /\[(SOURCE_IMAGE|USE_CASE|PRESERVE|REQUESTED_CHANGES|STYLE|ASPECT_RATIO|ACCEPTANCE_CRITERIA)\]/);
}
for (const recipe of practicalPromptPackPrompts) {
  assert.equal(recipe.familyId, 'founder.practical');
  assert.equal(recipe.pack, 'founder-practical-pack');
  assert.equal(recipe.status, 'curated');
  assert.ok(recipe.instructions.length >= 300);
  assert.equal(compilePrompt(recipe, {}).readyToCopy, false, 'missing inputs must not compile as ready');
  const compiled = compilePrompt(recipe, inputsFor(recipe));
  assert.equal(compiled.ok, true);
  assert.equal(compiled.readyToCopy, true);
  assert.equal(compiled.provenance.promptMark.authority, 'prompt-only');
  assert.match(compiled.prompt, /RECIPE BUILD BRIEF/);
  if (recipe.requiresUiProof) assert.ok(compiled.provenance.appliedClauseIds.includes('verification.playwright-if-ui'));
}
assert.equal(new Set(allCurated.map((recipe) => recipe.id)).size, 528, 'curated prompt ids must be globally unique');
assert.equal(new Set(allCurated.map((recipe) => normalized(recipe.title))).size, 528, 'curated prompt titles must be globally unique');
assert.equal(new Set(builderPrompts.map((recipe) => normalized(recipe.instructions))).size, 200, 'builder prompt instructions must be semantically distinct at the normalized text level');
assert.equal(new Set(workflowPrompts.map((recipe) => normalized(recipe.instructions))).size, 48, 'workflow prompt instructions must be semantically distinct at the normalized text level');
assert.equal(new Set(researchExpansionPrompts.map((recipe) => normalized(recipe.instructions))).size, 150, 'research expansion instructions must be semantically distinct at the normalized text level');
assert.equal(new Set(slashCommandPackPrompts.map((recipe) => recipe.id)).size, 110, 'slash-110 prompt ids must be unique');
assert.equal(new Set(slashCommandPackPrompts.map((recipe) => normalized(recipe.instructions))).size, 110, 'slash-110 prompt instructions must be semantically distinct at the normalized text level');
for (const recipe of slashCommandPackPrompts) {
  assert.equal(recipe.familyId, 'founder.slash110', `slash-110 recipe in wrong family: ${recipe.id}`);
  assert.equal(recipe.pack, 'founder-110-pack', `slash-110 recipe in wrong pack: ${recipe.id}`);
  assert.equal(recipe.status, 'curated', `slash-110 recipe status drift: ${recipe.id}`);
  assert.ok(recipe.instructions.length >= 300, `slash-110 recipe is too thin: ${recipe.id}`);
}

for (const group of researchExpansionGroups) {
  assert.equal(group.promptCount, 10, `research group must contain exactly ten prompts: ${group.id}`);
  assert.ok(group.researchBasis.length >= 2, `research group must retain a research basis: ${group.id}`);
}
for (const recipe of researchExpansionPrompts) {
  assert.match(recipe.id, /^research\.curated\./, `research recipe id lacks curated namespace: ${recipe.id}`);
  assert.ok(recipe.instructions.length >= 1000, `research recipe is too thin: ${recipe.id}`);
  assert.ok(Array.isArray(recipe.researchBasis) && recipe.researchBasis.length >= 2, `research basis missing: ${recipe.id}`);
  assert.ok(recipe.researchGroup, `research group missing: ${recipe.id}`);
  assert.match(recipe.instructions, /VERIFIED, INFERRED, UNKNOWN, and BLOCKED/, `research recipe lacks evidence classification: ${recipe.id}`);
  assert.match(recipe.instructions, /smallest reversible next action/, `research recipe lacks reversible-action gate: ${recipe.id}`);
  assert.match(recipe.instructions, /REALITY \| ANALYSIS \| ACTION \| PROOF \| RISK \| ROLLBACK \| NEXT GATE/, `research recipe lacks decision output contract: ${recipe.id}`);
}

const bannedBuilderPhrases = [
  'disable auth',
  'skip tests',
  'ignore errors',
  'hardcode secret',
  'fake proof',
  'pretend it works',
];
for (const recipe of builderPrompts) {
  assert.ok(recipe.instructions.length >= 500, `builder recipe is too thin: ${recipe.id}`);
  assert.match(recipe.instructions, /Done when:/, `builder recipe lacks explicit done condition: ${recipe.id}`);
  assert.match(recipe.instructions, /local-first behavior/, `builder recipe lacks local-first default: ${recipe.id}`);
  for (const phrase of bannedBuilderPhrases) assert.ok(!normalized(recipe.instructions).includes(phrase), `unsafe builder phrase "${phrase}" in ${recipe.id}`);
}

const hiddenWorkflowNames = ['ultrathink','attack-ten','attack ten','attack6000','attack 6000'];
for (const recipe of workflowPrompts) {
  assert.ok(recipe.instructions.length >= 700, `workflow recipe is too thin: ${recipe.id}`);
  const publicSurface = normalized(`${recipe.title} ${recipe.description} ${recipe.instructions}`);
  for (const hiddenName of hiddenWorkflowNames) {
    assert.ok(!publicSurface.includes(hiddenName), `workflow nickname leaked into visible prompt surface: ${recipe.id} -> ${hiddenName}`);
  }
  assert.ok(Array.isArray(recipe.workflowLineage) && recipe.workflowLineage.length > 0, `workflow lineage missing: ${recipe.id}`);
}
for (const recipe of deepReasoningPrompts) assert.deepEqual(recipe.workflowLineage, ['ultrathink@1.6'], `deep lineage drift: ${recipe.id}`);
for (const recipe of adversarialChallengePrompts) assert.deepEqual(recipe.workflowLineage, ['attack-ten','attack6000'], `adversarial lineage drift: ${recipe.id}`);

const selectedIds = new Set(built.recipes.map((recipe) => recipe.id));
for (const recipe of allCurated) assert.ok(selectedIds.has(recipe.id), `curated recipe was dropped: ${recipe.id}`);

const familyCounts = new Map();
for (const recipe of built.recipes) {
  familyCounts.set(recipe.familyId, (familyCounts.get(recipe.familyId) ?? 0) + 1);
  const inputs = inputsFor(recipe);
  const compiled = compilePrompt(recipe, inputs);
  assert.equal(compiled.ok, true, `recipe failed compilation: ${recipe.id}`);
  assert.equal(compiled.readyToCopy, true, `recipe has missing inputs after complete input: ${recipe.id}`);
  assert.equal(compiled.provenance?.promptMark.canonicalId, recipe.id);
  assert.equal(compiled.provenance?.promptMark.tier, recipe.promptMark.tier);
  assert.equal(compiled.provenance?.canonicalFamilyId, recipe.familyId, `provenance drift: ${recipe.id}`);
  if (recipe.familyId === 'application.builder') {
    assert.match(compiled.prompt, /RECIPE BUILD BRIEF/, `builder instructions were not compiled: ${recipe.id}`);
    if (recipe.requiresUiProof) assert.ok(compiled.provenance.appliedClauseIds.includes('verification.playwright-if-ui'), `UI builder recipe lacks Playwright proof: ${recipe.id}`);
  }
  if (recipe.id.startsWith('research.curated.')) {
    assert.match(compiled.prompt, /RECIPE BUILD BRIEF/, `research instructions were not compiled: ${recipe.id}`);
    if (recipe.requiresUiProof) assert.ok(compiled.provenance.appliedClauseIds.includes('verification.playwright-if-ui'), `research UI recipe lacks Playwright proof: ${recipe.id}`);
  }
  if (recipe.workflowLineage?.length) {
    assert.deepEqual(compiled.provenance.workflowLineage, recipe.workflowLineage, `compiled workflow lineage drift: ${recipe.id}`);
    const compiledVisible = normalized(compiled.prompt);
    for (const hiddenName of hiddenWorkflowNames) assert.ok(!compiledVisible.includes(hiddenName), `workflow nickname leaked into compiled prompt: ${recipe.id} -> ${hiddenName}`);
  }
}
for (const [familyId, family] of Object.entries(canonicalFamilies)) {
  const count = familyCounts.get(familyId) ?? 0;
  if (family.seedOnly) assert.equal(count, family.seedCount, `seed-only family count drift: ${familyId}`);
  else assert.ok(count >= 400, `family starved: ${familyId}`);
}

const repoRecipe = built.recipes.find((r) => r.familyId === 'repo.audit.first');
assert.ok(repoRecipe, 'repo.audit.first recipe missing');
const invalid = compilePrompt({ ...repoRecipe, platform: 'shopify' }, inputsFor(repoRecipe));
assert.equal(invalid.ok, false, 'invalid family/platform combination must fail closed');

const card = openPromptCard(repoRecipe, inputsFor(repoRecipe), {});
assert.equal(card.ok, true);
assert.equal(card.readyToCopy, true);
assert.equal(card.provenance?.canonicalFamilyId, 'repo.audit.first');

const builderCard = openPromptCard(builderPrompts[0], inputsFor(builderPrompts[0]), {});
assert.equal(builderCard.ok, true);
assert.equal(builderCard.readyToCopy, true);
assert.match(builderCard.preview, /RECIPE BUILD BRIEF/);

const deepCard = openPromptCard(deepReasoningPrompts[0], inputsFor(deepReasoningPrompts[0]), {});
assert.equal(deepCard.ok, true);
assert.equal(deepCard.readyToCopy, true);
assert.deepEqual(deepCard.provenance?.workflowLineage, ['ultrathink@1.6']);

const challengeCard = openPromptCard(adversarialChallengePrompts[0], inputsFor(adversarialChallengePrompts[0]), {});
assert.equal(challengeCard.ok, true);
assert.equal(challengeCard.readyToCopy, true);
assert.deepEqual(challengeCard.provenance?.workflowLineage, ['attack-ten','attack6000']);

const researchCard = openPromptCard(researchExpansionPrompts[0], inputsFor(researchExpansionPrompts[0]), {});
assert.equal(researchCard.ok, true);
assert.equal(researchCard.readyToCopy, true);
assert.match(researchCard.preview, /RECIPE BUILD BRIEF/);

console.log(JSON.stringify({
  status:'passed',
  owner:'jussray/promptos',
  runtime:'src/catalog-runtime',
  selected:built.recipes.length,
  candidates:built.candidateCount,
  families:Object.keys(canonicalFamilies).length,
  curatedTotal:built.curatedCount,
  curatedBuilders:builderPrompts.length,
  curatedResearchExpansion:researchExpansionPrompts.length,
  curatedSlash110:slashCommandPackPrompts.length,
  curatedPractical:practicalPromptPackPrompts.length,
  researchExpansionGroups:researchExpansionGroups.length,
  implicitDeepReasoningTriggers:deepReasoningPrompts.length,
  implicitAdversarialTriggers:adversarialChallengePrompts.length,
  visibleWorkflowNameLeaks:0,
  chiefEmbeddedCopyRequired:false
}));
