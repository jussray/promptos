import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolvePortableLens } from './resolve-portable-lens.mjs';

const entrypoint = await readFile('AGENTS_FOUNDER_INTELLIGENCE.md', 'utf8');
const rootAgents = await readFile('AGENTS.md', 'utf8');
const externalAgentContract = await readFile('docs/EXTERNAL_AGENT_EXECUTION_SUBSTRATE.md', 'utf8');
const constitution = await readFile('docs/FOUNDER_INTELLIGENCE_CONSTITUTION.md', 'utf8');
const ultrathinkWorkflow = JSON.parse(await readFile('workflows/ultrathink.workflow.json', 'utf8'));
const productBoundary = JSON.parse(await readFile('.control-room/product-boundary.json', 'utf8'));
const founderOsSkills = await Promise.all(['superthink','superspeed','makeover'].map((id) => readFile(`systems/skills/local-${id}/SKILL.md`, 'utf8')));
const founderOsMetadata = await Promise.all(['superthink','superspeed','makeover'].map((id) => readFile(`systems/skills/local-${id}/skill.yaml`, 'utf8')));

const commands = [
  '/goalfix',
  '/ultrathink',
  '/truthmode',
  '/confess',
  '/redteam',
  '/lindymode',
  '/ooda',
  '/visualize',
  '/superthink',
  '/superspeed',
  '/makeover',
  '/plan',
  '/goal',
  '/make',
  '/loop',
  '/resume',
  '/compact',
  '/btw',
  '/effort',
  '/lens',
  '/pack',
];

const requiredPortableContracts = [
  {
    id: 'plan',
    semantics: 'Produce a bounded plan with dependencies, proof, rollback, stop conditions, and next gate without executing it.',
    documentation: '- `/plan`: produce a bounded plan with dependencies, proof, rollback, stop conditions, and a next gate. Planning is not execution.',
  },
  {
    id: 'goal',
    semantics: 'Normalize intent into a goal, constraints, definition of done, evidence requirements, and authority ceiling.',
    documentation: '- `/goal`: normalize intent into a goal, constraints, definition of done, evidence requirements, and an authority ceiling.',
  },
  {
    id: 'make',
    semantics: 'Compile a current founder intent or repeated approved pattern into a reusable versioned workflow draft using the current mission contract; preserve the intent and authority ceiling, preview before registration, and require explicit founder approval before registry promotion.',
    documentation: '- `/make`: compile a current founder intent or repeated approved pattern into a reusable versioned workflow draft using the current mission contract; preserve the intent and authority ceiling, preview before registration, and require explicit founder approval before registry promotion.',
  },
  {
    id: 'loop',
    semantics: 'Re-observe current state, compare it with the expected state, adapt the next bounded move, and invalidate stale evidence after state movement.',
    documentation: '- `/loop`: re-observe current state, compare expected and observed state, adapt the next bounded move, and invalidate stale evidence after state movement.',
  },
  {
    id: 'resume',
    semantics: 'Reacquire current fingerprints and continuity evidence before continuing prior work; prior proof never carries across changed state.',
    documentation: '- `/resume`: reacquire current fingerprints and continuity evidence before continuing prior work. Prior proof never carries across changed state.',
  },
  {
    id: 'compact',
    semantics: 'Compress working context while preserving decisions, exact fingerprints, evidence, blockers, authority boundaries, rollback, and unresolved unknowns.',
    documentation: '- `/compact`: compress working context while preserving decisions, exact fingerprints, evidence, blockers, authority boundaries, rollback, and unresolved unknowns.',
  },
  {
    id: 'btw',
    semantics: 'Answer a side question in isolation without silently changing the active goal, plan, authority, or continuity state.',
    documentation: '- `/btw`: answer a side question in isolation. It cannot silently change the active goal, plan, authority, or continuity state.',
  },
  {
    id: 'effort',
    semantics: 'Declare requested reasoning depth, time, or cost budget as planning metadata; effort may change analysis depth but never authority.',
    documentation: '- `/effort`: declare requested reasoning depth, time, or cost budget as planning metadata. More effort may deepen analysis but cannot widen authority.',
  },
  {
    id: 'lens',
    semantics: 'Request a named reasoning lens as advisory metadata and return conclusions, evidence, tradeoffs, and decisions without requiring private chain-of-thought or impersonating a named person.',
    documentation: '- `/lens`: request a named reasoning lens as advisory metadata. Return conclusions, evidence, tradeoffs, and decisions; do not require private chain-of-thought and do not impersonate a named person.',
  },
  {
    id: 'pack',
    semantics: 'Invoke a declared versioned prompt pack by identifier; a pack cannot widen authority and cannot be claimed as installed or executed until its runtime availability is observed.',
    documentation: '- `/pack`: invoke a declared, versioned prompt pack by identifier. A pack cannot widen authority and cannot be described as installed or executed until runtime availability is observed.',
  },
  {
    id: 'superthink',
    semantics: 'Expand strategic options, expose assumptions, compare durable alternatives, and select an evidence-backed decision without requiring private chain-of-thought or widening authority.',
    documentation: '- `/superthink`: expand strategic options, expose assumptions, compare durable alternatives, and select an evidence-backed decision without requiring private chain-of-thought or widening authority.',
  },
  {
    id: 'superspeed',
    semantics: 'Accelerate bounded source work through independent read-only inspection, one reversible change, and exact-head proof without skipping tests or founder gates.',
    documentation: '- `/superspeed`: accelerate bounded source work through independent read-only inspection, one reversible change, and exact-head proof without skipping tests or founder gates.',
  },
  {
    id: 'makeover',
    semantics: 'Modernize the existing prompt discovery and catalog experience using canonical source modules, current visual assets, accessible interaction patterns, and rendered proof without editing generated artifacts or widening authority.',
    documentation: '- `/makeover`: modernize the existing prompt discovery and catalog experience using canonical source modules, current visual assets, accessible interaction patterns, and rendered proof without editing generated artifacts or widening authority.',
  },
];\n\nconst grammar = productBoundary?.portableGrammar;
const grammarCommands = Array.isArray(grammar?.commands) ? grammar.commands : [];
const grammarIds = grammarCommands.map((command) => command?.id);
const requiredPortableIds = requiredPortableContracts.map(({id}) => id);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasExactCommandToken(text, command) {
  return new RegExp(`(^|[^A-Za-z0-9_-])${escapeRegex(command)}(?![A-Za-z0-9_-])`, 'm').test(text);
}

const checks = [
  ...commands.map((command) => [`canonical command ${command} is documented as a complete token`, hasExactCommandToken(entrypoint, command)]),
  ['portable grammar contract is v1', grammar?.contract === 'promptos/portable-grammar@v1'],
  ['portable grammar is advisory only', grammar?.authority === 'advisory-only'],
  ['portable grammar is provider neutral', grammar?.providerNeutral === true],
  ['portable grammar has exactly the required workflow semantics',
    grammarIds.length === requiredPortableIds.length
      && new Set(grammarIds).size === grammarIds.length
      && grammarIds.every((id, index) => id === requiredPortableIds[index])],
  ['machine-readable portable semantics match the canonical definitions',
    requiredPortableContracts.every(({id, semantics}) => grammarCommands.find((command) => command?.id === id)?.semantics === semantics)],
  ['documented portable semantics match the canonical definitions',
    requiredPortableContracts.every(({documentation}) => entrypoint.includes(documentation))],
  ['reasoning lenses are declared as examples',
    Array.isArray(grammar?.reasoningLensExamples) && grammar.reasoningLensExamples.includes('ultrathink') && grammar.reasoningLensExamples.includes('ooda')],
  ['protected lens contract remains advisory and unexecuted', grammar?.lensContract?.classification === 'advisory-reasoning-lens' && grammar.lensContract.authority === 'advisory-only' && grammar.lensContract.availability === 'declared-not-executed'],
  ['protected lens tiers retain one canonical intent', JSON.stringify(grammar?.lensContract?.tiers) === JSON.stringify(['beginner','intermediate','advanced','expert'])],
  ['protected lens aliases resolve only to declared canonical lenses', Object.values(grammar?.lensContract?.aliases ?? {}).every(id => grammar.reasoningLensExamples.includes(id)) && ['80/20','firstprinciples','antiadvice','socrates','truthmode','humanize'].every(alias => Object.hasOwn(grammar?.lensContract?.aliases ?? {},alias))],
  ['new lens profiles are declared exactly once and documented', ['hormozi','ycombinator','caveman','v10','insights'].every(id => grammar.reasoningLensExamples.filter(x => x === id).length === 1 && typeof grammar?.lensContract?.profiles?.[id] === 'string' && entrypoint.includes('/'+id))],
  ['career and dashboard pack classes are declared', ['technical-portfolio','data-dashboard'].every(id => grammar.promptPackClasses.includes(id))],
  ['prompt pack classes are data declarations',
    Array.isArray(grammar?.promptPackClasses) && grammar.promptPackClasses.includes('social-strategy') && grammar.promptPackClasses.includes('website-workflow')],
  ['portable commands are reasoning/planning/routing only', /reasoning, planning, and routing modes only/.test(entrypoint)],
  ['portable commands cannot grant privileged execution', /do not grant authority to execute, merge, deploy, publish, send externally/.test(entrypoint)],
  ['provider-neutral semantics do not claim vendor-native slash commands', /do not claim that Anthropic, OpenAI, or another provider implements a native slash command/.test(entrypoint)],
  ['visualize remains non-mutating', /\/visualize[\s\S]+does not mutate PromptOS, providers, infrastructure, or production state/.test(entrypoint)],
  ['make preserves founder intent and approval gate', /\/make[\s\S]+preserve the intent and authority ceiling[\s\S]+explicit founder approval before registry promotion/.test(entrypoint)],
  ['make cannot self-register', /newly compiled workflow remains `draft`, cannot self-register/.test(entrypoint)],
  ['machine-readable grammar blocks workflow self-registration',
    Array.isArray(grammar?.rules) && grammar.rules.some((rule) => /cannot self-register/.test(rule) && /explicit founder approval/.test(rule))],
  ['btw preserves the active goal and authority', /\/btw[\s\S]+cannot silently change the active goal, plan, authority, or continuity state/.test(entrypoint)],
  ['effort cannot widen authority', /\/effort[\s\S]+cannot widen authority/.test(entrypoint)],
  ['resume requires current fingerprints', /\/resume[\s\S]+reacquire current fingerprints/.test(entrypoint)],
  ['lens forbids private chain-of-thought requirements', /\/lens[\s\S]+do not require private chain-of-thought/.test(entrypoint)],
  ['pack requires observed runtime availability', /\/pack[\s\S]+until runtime availability is observed/.test(entrypoint)],
  ['state movement invalidates predecessor proof', /changed repository head, provider state, proposal fingerprint[\s\S]+invalidates predecessor proof/.test(entrypoint)],
  ['PromptOS does not persist private chain-of-thought', /does not persist or require private chain-of-thought/.test(entrypoint)],
  ['human voice audit is density based', entrypoint.includes('Use a density-based voice audit:')],
  ['human voice audit does not infer authorship from style', entrypoint.includes('density signal, never as proof of AI authorship')],
  ['human voice audit forbids blacklist heuristics', entrypoint.includes('Do not use banned-word or banned-punctuation lists.')],
  ['human voice audit requires epistemic cleanup', entrypoint.includes('Vague authority must receive a real source, be explicitly qualified, or be removed.')],
  ['human voice audit forbids fabricated humanity', entrypoint.includes('Do not invent personal experience, personal opinion, certainty, or emotional texture')],
  ['human voice audit preserves unaffected voice', entrypoint.includes('rewrite only the spans that create a synthetic cluster or weaken truth')],
  ['human voice audit is explicitly not a detector', entrypoint.includes('This audit is a writing-quality control, not an AI detector.')],
  ['infrastructure filter is consequence only', entrypoint.includes('## Infrastructure consequence filter') && entrypoint.includes('do not turn vendor changelogs into a founder backlog')],
  ['infrastructure filter uses materiality classes', ['MATERIAL', 'WATCH', 'NOISE', 'UNKNOWN'].every((classification) => entrypoint.includes(`\`${classification}\``))],
  ['infrastructure filter rejects routine changelog work', entrypoint.includes('Routine changelog activity with no material product effect is `NOISE`, not a task.')],
  ['infrastructure filter separates provider truth from app truth', entrypoint.includes('A provider incident is provider-state evidence, not proof of an application defect.')],
  ['infrastructure filter caps founder review gates', entrypoint.includes('one or two highest-value founder review gates')],
  ['infrastructure filter cannot widen mutation authority', entrypoint.includes('It does not grant permission to upgrade dependencies, migrate data, alter provider configuration, change billing, deploy, or widen execution authority.')],
  ['infrastructure filter keeps FCR as OS authority', entrypoint.includes('Founder Control Room remains the single operating-system authority')],
  ['quantum consequence gate is documented', entrypoint.includes('## Quantum consequence and evidence gate')],
  ['quantum evidence classes are explicit', ['STANDARDIZED', 'PEER_REVIEWED', 'REPLICATED', 'VENDOR_TECHNICAL', 'SIMULATION_ONLY', 'CONTESTED'].every((classification) => entrypoint.includes(`\`${classification}\``))],
  ['quantum gate rejects false binary safety claims', entrypoint.includes('Do not collapse these classes into a generic `quantum-safe`, `quantum-ready`, or `quantum-advantage` boolean.')],
  ['quantum security separates migration from cryptanalytic break', entrypoint.includes('A quantum-computing announcement alone is never proof that current public-key cryptography has been broken.')],
  ['quantum optimization requires equal classical challenge', entrypoint.includes('quantum solvers are challengers, not privileged baselines') && entrypoint.includes('same problem definition, instance distribution, objective, constraints, resource accounting, stopping rule, and success metric')],
  ['quantum findings stay inside existing FCR carriers', entrypoint.includes('Do not create a new quantum subsystem, dashboard, PR, framework, or runtime dependency when an existing carrier can express the requirement.')],
  ['quantum gate cannot widen mutation authority', entrypoint.includes('This quantum gate routes evidence and attention only.') && entrypoint.includes('It does not grant authority to change cryptography, provider settings, production dependencies, deployments, security policy, or optimization routing.')],
  ['managed agent runtime contract is loaded from root instructions', rootAgents.includes('docs/EXTERNAL_AGENT_EXECUTION_SUBSTRATE.md')],
  ['managed agent runtimes remain underneath FCR', externalAgentContract.includes('bounded execution infrastructure underneath Founder Control Room') && externalAgentContract.includes('They do not become a second operating system')],
  ['external execution evidence cannot self-promote into outcome truth', externalAgentContract.includes('They do not by themselves prove that the founder\'s intended external outcome exists.') && externalAgentContract.includes('the executor never promotes its own receipt into final outcome truth')],
  ['ambiguous consequential writes reconcile before retry', externalAgentContract.includes('classify the execution state as `UNKNOWN` / `RECONCILE_REQUIRED`') && externalAgentContract.includes('Do not automatically retry an ambiguous mutation.')],
  ['external runtime cannot widen its own authority', externalAgentContract.includes('widen its own permissions') && externalAgentContract.includes('reuse stale authority or evidence after the bound target/fingerprint changes')],
  ['Frontier capabilities must be observed, not assumed', externalAgentContract.includes('Until those capabilities are directly observed in the authorized environment, classify them as `UNKNOWN`, not assumed product behavior.')],
  ['Supabase stays provider neutral by default', externalAgentContract.includes('Do not create a Frontier-specific database silo by default.') && externalAgentContract.includes('A schema migration is justified only when current storage cannot durably bind a required field or invariant.')],
  ['grammar rules forbid authority widening',
    Array.isArray(grammar?.rules) && grammar.rules.some((rule) => /No command, lens, or prompt pack grants execution/.test(rule))],
  ['grammar rules require observed runtime availability',
    Array.isArray(grammar?.rules) && grammar.rules.some((rule) => /availability must be observed before execution is claimed/.test(rule))],
  ['red-team 1 premise gate is documented', entrypoint.includes('Red-team 1 attacks the premise') && constitution.includes('## Red-team pass one — premise')],
  ['Lindy mode selects durable existing carriers', entrypoint.includes('prefer existing verified carriers') && constitution.includes('## /lindymode')],
  ['red-team 2 implementation gate is documented', entrypoint.includes('Red-team 2 attacks the selected implementation') && constitution.includes('## Red-team pass two — implementation')],
  ['workflow encodes red-team 1, Lindy, and red-team 2', ultrathinkWorkflow.operatingPrinciples.some((principle) => principle.startsWith('Red-team 1 — premise:')) && ultrathinkWorkflow.operatingPrinciples.some((principle) => principle.startsWith('Lindy mode:')) && ultrathinkWorkflow.operatingPrinciples.some((principle) => principle.startsWith('Red-team 2 — implementation:'))],
  ['stricter PromptOS authority wins', /If a portable command conflicts with a stricter PromptOS rule, the stricter rule wins/.test(entrypoint)],
  ['remembrance loop remains intact', /\/human[\s\S]+\/futureyou[\s\S]+\/truthmode[\s\S]+\/confess[\s\S]+\/billgates[\s\S]+\/elonmusk/.test(entrypoint)],
  ['root agent entrypoint still requires Founder Intelligence', /AGENTS_FOUNDER_INTELLIGENCE\.md/.test(rootAgents)],
  ['root merge authority remains exact-head gated', /exact head SHA/.test(rootAgents)],
  ['separate privileged gates remain explicit', /Do not deploy, roll back production, run destructive migrations, alter auth\/RLS, rotate or expose secrets/.test(rootAgents)],
];

// Exercise the actual local resolver against the canonical, non-published grammar.
const lensCases = [['/Hormozi','hormozi'],['/lens 80/20','80-20'],['/lens First Principles','first-principles'],['/truthmode','truth'],['/Socrates','socratic-challenge'],['/FutureYOU','futureyou'],['/Caveman','caveman'],['/V10','v10'],['/Insights','insights'],['/YCOMBINATOR','ycombinator']];
for (const [input, expected] of lensCases) for (const tier of grammar.lensContract.tiers) {
  const result = resolvePortableLens(input, grammar, tier);
  checks.push([`local lens ${input} / ${tier} resolves without authority`, result.ok && result.canonicalLens === expected && result.tier === tier && result.executed === false && result.mutationAuthorized === false]);
}
for (const input of ['__proto__','constructor','/deploy','/lens','/lens truthmode extra','/truth\nmode','//truth',null]) {
  checks.push(['reject malformed or undeclared lens '+String(input), resolvePortableLens(input,grammar).ok === false]);
}
// Reconcile source-bound original overlays without invoking a provider.
const recoveredAliases = [['/truthmode','truth'],['/hormozi','hormozi'],['/80-20','80-20'],['/80/20','80-20'],['/futureyou','futureyou'],['/first-principles','first-principles'],['/antiadvice','anti-advice'],['/humanize','human'],['/human','human'],['/socrates','socratic-challenge']];
const toGitBlob = content => createHash('sha1').update(Buffer.concat([Buffer.from('blob '+Buffer.byteLength(content)),Buffer.from([0]),Buffer.from(content)])).digest('hex');
const originalBindings = grammar.lensContract.sourceBindings;
checks.push(['all eight original overlay bindings are declared', Object.keys(originalBindings).length === 8]);
for (const [input, expected] of recoveredAliases) for (const tier of grammar.lensContract.tiers) {
  const result = resolvePortableLens(input, grammar, tier);
  checks.push([`original alias ${input} / ${tier} has source-bound advisory profile`, result.ok && result.canonicalLens === expected && !!result.profile && result.sourceBinding?.skillId === originalBindings[expected].skillId && result.executed === false && result.mutationAuthorized === false && result.availability === 'declared-not-executed']);
}
const composition = grammar.lensContract.compositionContract;
checks.push(['prompts remains a separate original composition orchestrator, never a reasoning lens', !resolvePortableLens('/prompts',grammar).ok && composition.orchestrator.skillId === 'local-prompts' && composition.execution === 'declared-not-executed' && composition.scope === 'repository-operator-only']);
checks.push(['composition retains original overlay order and constants', JSON.stringify(composition.stageOrder) === JSON.stringify([['first-principles','socratic-challenge'],['80-20','futureyou'],['hormozi','human']]) && JSON.stringify(composition.constantOverlays) === JSON.stringify(['truth','anti-advice'])]);
for (const source of [...Object.values(originalBindings), composition.orchestrator]) {
  const skill = await readFile(source.skillPath, 'utf8');
  const metadata = await readFile(source.metadataPath, 'utf8');
  checks.push([`original source and metadata match pinned Git blobs: ${source.skillId}`, toGitBlob(skill) === source.skillBlobSha && toGitBlob(metadata) === source.metadataBlobSha && /^[0-9a-f]{40}$/.test(source.sourceRevision)]);
}

checks.push(['invalid tier rejected', !resolvePortableLens('/truthmode',grammar,'godmode').ok]);
checks.push(['invalid contract authority rejected', !resolvePortableLens('/truthmode',{...grammar,authority:'admin'}).ok]);

checks.push(['Superthink, Superspeed, and Makeover skills declare tiers, commands, authority, and stop controls', founderOsSkills.every((skill) => skill.includes('Public command identifier only') && skill.includes('executionAllowed: false') && skill.includes('private founder-controlled source') && !skill.includes('## Tiers') && !skill.includes('## Framework'))]);
checks.push(['Superthink, Superspeed, and Makeover metadata remains non-authorizing', founderOsMetadata.every((metadata) => metadata.includes('authority: non_authorizing') && metadata.includes('operation-stop'))]);
const failed = checks.filter(([, passed]) => !passed);
if (failed.length) {
  console.error('PromptOS Juss OS command contract verification failed:');
  for (const [name] of failed) console.error(`- ${name}`);
  process.exit(1);
}

console.log(`PromptOS Juss OS command contract verification passed (${checks.length} checks).`);
