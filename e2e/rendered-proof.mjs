import {enterGuestWorkspace} from './workspace-entry.mjs';
import {mkdir, writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {buildCatalogRecipes, PROMPT_TIERS} from '../src/catalog-runtime/index.js';

const BASE_URL = process.env.PROMPTOS_BASE_URL || 'http://127.0.0.1:4173';
const OUTPUT_DIR = process.env.PROMPTOS_PROOF_DIR || 'artifacts/promptos-rendered-proof';
const TARGET_PROMPT = 'Jailbreak Pack Review';
const TARGET_PROMPT_ID = 64;
const expectedCatalog = buildCatalogRecipes();
const EXPECTED_CURATED_PROMPTS = expectedCatalog.curatedCount;
const EXPECTED_SELECTED_RECIPES = expectedCatalog.recipes.length;
const expectedCuratedLabel = `${EXPECTED_CURATED_PROMPTS.toLocaleString('en-US')} curated`;
const expectedSelectedLabel = `${EXPECTED_SELECTED_RECIPES.toLocaleString('en-US')} recipes`;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function proveViewport(browser, {name, width, height}) {
  const context = await browser.newContext({viewport: {width, height}});
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const localFailures = [];
  const gistRequests = [];
  const origin = new URL(BASE_URL).origin;

  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin === 'https://api.github.com' && (url.pathname === '/gists' || url.pathname.startsWith('/gists/'))) {
      gistRequests.push(`${request.method()} ${url.pathname}`);
    }
  });
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (url.origin === origin && response.status() >= 400) localFailures.push(`${response.status()} ${url.pathname}`);
  });

  await page.goto(BASE_URL, {waitUntil: 'domcontentloaded'});
  await page.locator('#welcomeScreen').waitFor({state: 'visible'});
  assert(await page.locator('#onboarding').isHidden(), `${name}: onboarding skipped the welcome screen`);
  await page.locator('[data-start-onboarding]').click();
  await page.locator('#onboarding').waitFor({state: 'visible'});
  assert(await page.locator('#welcomeScreen').isHidden(), `${name}: welcome screen remained after onboarding started`);
  await enterGuestWorkspace(page);
  const stateBoundary = await page.evaluate(() => {
    const state = window.PromptOSState;
    const malformed = JSON.parse('{"custom":[],"theme":"dark","__proto__":{"polluted":true}}');
    const secret = state ? state.validateState({custom:[{id:'c_secret',title:'Token',sub:'',cat:'coding',platforms:['chatgpt'],body:'ghp_12345678901234567890'}],theme:'dark'}) : {findings:[]};
    return {loaded:Boolean(state), schemaVersion:state?.SCHEMA_VERSION ?? null, prototypeRejected:state ? !state.validateState(malformed).ok : false, secretFound:Boolean(secret?.findings?.length)};
  });
  assert(stateBoundary.loaded && stateBoundary.schemaVersion === 1, `${name}: versioned prompt state boundary did not load`);
  assert(stateBoundary.prototypeRejected, `${name}: prototype-bearing import was not rejected`);
  assert(stateBoundary.secretFound, `${name}: secret scanner did not flag a token-like prompt`);

  assert(await page.locator('#onboarding').isHidden(), `${name}: onboarding remained visible after paid admission`);

  // This fixture authenticates a paid workspace, even though the helper's
  // legacy name still says guest. Verify the new default before visiting Explore.
  await page.locator('#page-freestyle.on #fsAsk').waitFor({state: 'visible'});
  assert(await page.locator('#page-freestyle #prism-title').isVisible(),
    `${name}: the admitted workspace did not render its own Freestyle guide`);
  const directExplore = page.locator('.mobile-nav [data-page="catalog"]:visible, .sidebar [data-page="catalog"]:visible').first();
  await directExplore.click();
  await page.locator('#page-catalog.on').waitFor({state: 'visible'});
  await page.locator('#exploreRail').waitFor({state:'visible'});
  assert((await page.locator('.main').getAttribute('data-view')) === 'explore',`${name}: catalog presentation did not update`);
  assert((await page.locator('#exploreRail button').count()) === (await page.locator('#catalogFamily option').count()),`${name}: family rail drift`);
  const catalogSummary = await page.evaluate(() => window.__PROMPTOS_CATALOG_SUMMARY__);
  const commandSummary = await page.evaluate(() => window.__PROMPTOS_COMMAND_SUMMARY__);
  assert(commandSummary?.commandCount === 30, `${name}: public command count drifted: ${commandSummary?.commandCount}`);
  assert(commandSummary?.categories?.length === 9, `${name}: public command categories drifted`);
  assert(commandSummary?.authority === 'founder-control-room', `${name}: public command authority plane drifted`);
  assert(commandSummary?.executionAuthority === false, `${name}: public command palette incorrectly claims execution authority`);

  const commandInput = page.locator('#commandInput');
  const commandProject = page.locator('#commandProject');
  await commandProject.fill('Truth Weaver');
  await commandInput.fill('/contract vendor NDA');
  await commandInput.press('Enter');
  await page.locator('#commandRoute[data-state="resolved"]').waitFor({state:'visible'});
  assert((await page.locator('#commandRouteCapability').textContent())?.trim() === 'legal-navigation', `${name}: contract command capability did not resolve`);
  assert((await page.locator('#commandRouteSpecialist').textContent())?.trim() === 'truth-weaver', `${name}: contract command did not route to Truth Weaver`);
  assert((await page.locator('#commandRouteAuthority').textContent())?.trim() === 'founder-control-room', `${name}: command route bypassed FCR authority`);
  assert((await page.locator('#commandRouteArgs').textContent())?.trim() === 'vendor NDA', `${name}: command arguments were not preserved`);

  await commandProject.fill("Se'kret Bip");
  await commandInput.fill('/world Bip scene');
  await commandInput.press('Enter');
  assert((await page.locator('#commandRouteCapability').textContent())?.trim() === 'creative-canon', `${name}: world command capability did not resolve`);
  assert((await page.locator('#commandRouteSpecialist').textContent())?.trim() === 'se-kret-bip', `${name}: Bip creative command crossed the canon boundary`);
  assert(catalogSummary?.curatedCount === EXPECTED_CURATED_PROMPTS, `${name}: canonical curated prompt count drifted: ${catalogSummary?.curatedCount}`);
  assert(catalogSummary?.selectedCount === EXPECTED_SELECTED_RECIPES, `${name}: canonical selected recipe count drifted: ${catalogSummary?.selectedCount}`);

  const truthPill = page.locator('#countPill');
  const truthPillText = (await truthPill.textContent())?.trim() || '';
  assert(truthPillText.includes(expectedCuratedLabel), `${name}: global truth badge omitted curated count: ${truthPillText}`);
  assert(truthPillText.includes(expectedSelectedLabel), `${name}: global truth badge omitted selected recipe count: ${truthPillText}`);
  assert(await truthPill.getAttribute('data-catalog-truth') === 'canonical', `${name}: global count badge is not bound to canonical catalog truth`);

  const initialCatalogNav = page.locator('.mobile-nav [data-page="catalog"]:visible, .sidebar [data-page="catalog"]:visible').first();
  const initialQuickLibraryNav = page.locator('.mobile-nav [data-page="library"]:visible, .sidebar [data-page="library"]:visible').first();
  assert(await initialCatalogNav.getAttribute('class').then((value) => value?.includes('active')), `${name}: canonical catalog is not active after opening Explore`);
  const quickLibraryLabel = (await initialQuickLibraryNav.textContent())?.trim() || '';
  assert(quickLibraryLabel.includes('Quick'), `${name}: legacy prompt subset is not labeled Quick Library: ${quickLibraryLabel}`);

  const persistenceSelector = width <= 900 ? '#persistenceAuthorityMobileStatus' : '#persistenceAuthorityStatus';
  const persistenceStatus = page.locator(persistenceSelector);
  if (width > 900) await persistenceStatus.scrollIntoViewIfNeeded();
  await persistenceStatus.waitFor({state: 'visible'});
  const persistenceText = (await persistenceStatus.textContent())?.trim() || '';
  assert(persistenceText.includes('Session only'), `${name}: persistence status did not disclose session-only state`);
  assert(persistenceText.includes('FCR') && persistenceText.includes('not connected'), `${name}: persistence status overstated FCR runtime persistence`);

  for (const selector of ['#syncToken', '#syncConnect', '#syncPush', '#syncPull']) {
    assert(await page.locator(selector).count() === 0, `${name}: legacy browser Gist control remains: ${selector}`);
  }
  const bodyText = await page.locator('body').innerText();
  assert(!bodyText.includes('Token needs gist scope'), `${name}: legacy Gist credential guidance is still visible`);
  assert(!bodyText.includes('GitHub Token'), `${name}: browser GitHub token collection copy is still visible`);
  assert(!bodyText.includes('persist across sessions'), `${name}: stale cross-session persistence claim is still visible`);

  const persistenceAuthority = await page.evaluate(() => window.__PROMPTOS_PERSISTENCE_AUTHORITY__);
  assert(persistenceAuthority?.canonicalAuthority === 'Founder Control Room', `${name}: FCR is not declared as canonical persistence authority`);
  assert(persistenceAuthority?.runtimePersistence === 'not-connected', `${name}: runtime persistence should remain not-connected until a real FCR path exists`);
  assert(persistenceAuthority?.browserState === 'session-only', `${name}: browser state is not truthfully marked session-only`);
  assert(persistenceAuthority?.browserGitHubTokenAccepted === false, `${name}: browser GitHub token acceptance is not explicitly disabled`);
  assert(Array.isArray(persistenceAuthority?.recovery) && persistenceAuthority.recovery.join(',') === 'export,import', `${name}: explicit export/import recovery contract is missing`);

  const initialTheme = await page.locator('html').getAttribute('data-theme');
  assert(initialTheme === 'dark', `${name}: expected dark initial theme, got ${initialTheme}`);

  const registry = await page.evaluate(({targetId, targetTitle}) => {
    const prompts = typeof PROMPTS !== 'undefined' && Array.isArray(PROMPTS) ? PROMPTS : [];
    const ids = prompts.map((prompt) => prompt?.id);
    const target = prompts.find((prompt) => prompt?.id === targetId);
    return {count: prompts.length, uniqueIds: new Set(ids).size, targetTitle: target?.title ?? null, targetPresent: target?.title === targetTitle};
  }, {targetId: TARGET_PROMPT_ID, targetTitle: TARGET_PROMPT});
  assert(registry.count > 0, `${name}: quick-library prompt registry is empty`);
  assert(registry.uniqueIds === registry.count, `${name}: quick-library registry contains duplicate IDs`);
  assert(registry.targetPresent, `${name}: canonical p08 quick prompt is absent from the runtime registry`);
  assert(catalogSummary?.quickLibraryCount === registry.count, `${name}: quick-library count is not represented honestly in catalog summary`);

  const totalPrompts = Number(await page.locator('#statTotal').textContent());
  assert(Number.isFinite(totalPrompts) && totalPrompts === registry.count, `${name}: rendered quick prompt count does not match quick-library registry`);
  assert((await page.locator('#page-library .stat-row .stat .l').first().textContent())?.trim() === 'Quick prompts', `${name}: quick-library stat is mislabeled as whole-product prompts`);

  const scriptPaths = await page.evaluate(() => Array.from(document.scripts).map((script) => script.src).filter(Boolean).map((src) => new URL(src).pathname).filter((pathname) => pathname.startsWith('/parts/')));
  for (const required of ['/parts/auth.js','/parts/p05-new-prompts.js','/parts/p06-gap-prompts.js','/parts/p07-ship-ultrathink-skills.js','/parts/p08-cont-redteam.js','/parts/p09-cont-design.js','/parts/p10-cont-ops-growth.js','/parts/app.js']) {
    assert(scriptPaths.includes(required), `${name}: missing rendered script ${required}`);
  }

  await initialQuickLibraryNav.click();
  await page.locator('#page-library.on').waitFor({state: 'visible'});
  assert((await page.locator('#page-library .page-head h2').textContent())?.trim() === 'Quick Library', `${name}: legacy subset page is not explicitly labeled Quick Library`);

  const search = page.locator('#search');
  await search.fill(TARGET_PROMPT);
  const matchingCards = page.locator('.pcard');
  await matchingCards.first().waitFor({state: 'visible'});
  assert(await matchingCards.count() === 1, `${name}: quick-library search did not narrow to exactly one prompt`);
  assert((await matchingCards.locator('h3').textContent())?.trim() === TARGET_PROMPT, `${name}: p08 quick prompt did not render`);
  await page.locator(`[data-open="${TARGET_PROMPT_ID}"]`).click();
  await page.locator('#modalWrap.open').waitFor({state: 'visible'});
  assert((await page.locator('#modalWrap h3').textContent())?.includes(TARGET_PROMPT), `${name}: quick prompt modal did not open the searched item`);
  await page.keyboard.press('Escape');

  const truthAfterQuickLibrary = (await truthPill.textContent())?.trim() || '';
  assert(truthAfterQuickLibrary.includes(expectedCuratedLabel) && truthAfterQuickLibrary.includes(expectedSelectedLabel), `${name}: visiting Quick Library overwrote global catalog truth: ${truthAfterQuickLibrary}`);

  await page.locator('#themeBtn').click();
  assert(await page.locator('html').getAttribute('data-theme') === 'light', `${name}: theme toggle did not switch to light`);
  await page.locator('#themeBtn').click();
  assert(await page.locator('html').getAttribute('data-theme') === 'dark', `${name}: theme toggle did not return to dark`);

  const catalogNav = page.locator('.mobile-nav [data-page="catalog"]:visible, .sidebar [data-page="catalog"]:visible').first();
  await catalogNav.waitFor({state: 'visible'});
  await catalogNav.click();
  await page.locator('#page-catalog.on').waitFor({state: 'visible'});
  const selectedRecipes = Number((await page.locator('#catalogTotal').textContent())?.replace(/,/g, ''));
  const curatedPrompts = Number((await page.locator('#catalogCuratedTotal').textContent())?.replace(/,/g, ''));
  const candidateRecipes = Number((await page.locator('#catalogCandidateTotal').textContent())?.replace(/,/g, ''));
  const renderedFamilyTotal = Number((await page.locator('#catalogFamilyTotal').textContent())?.replace(/,/g, ''));
  const familyOptionCount = await page.locator('#catalogFamily option').count() - 1;
  assert(selectedRecipes === EXPECTED_SELECTED_RECIPES, `${name}: catalog selected recipe count drifted: ${selectedRecipes}`);
  assert(curatedPrompts === EXPECTED_CURATED_PROMPTS, `${name}: catalog curated prompt count drifted: ${curatedPrompts}`);
  assert(candidateRecipes === expectedCatalog.candidateCount, `${name}: catalog candidate count drifted: ${candidateRecipes}`);
  assert(candidateRecipes > selectedRecipes, `${name}: catalog candidate pool must exceed selected recipes: ${candidateRecipes}`);
  assert(renderedFamilyTotal === familyOptionCount, `${name}: rendered canonical family count drifted: ${renderedFamilyTotal} vs ${familyOptionCount}`);

  await page.locator('#exploreRail button[data-value="repo.audit.first"]').click();
  assert((await page.locator('#catalogFamily').inputValue()) === 'repo.audit.first',`${name}: family rail did not select canonical filter`);
  assert((await page.locator('#exploreRail button[data-value="repo.audit.first"]').getAttribute('aria-pressed')) === 'true',`${name}: family rail selection missing`);
  await page.locator('#catalogPlatform').selectOption('chatgpt');
  await page.locator('#catalogStage').selectOption('audit');
  const catalogCards = page.locator('#catalogGrid .promptos-card');
  await catalogCards.first().waitFor({state: 'visible'});
  assert(await catalogCards.count() > 0, `${name}: canonical repo audit filter returned no recipes`);
  await catalogCards.first().click();
  await page.locator('#catalogDialog').waitFor({state: 'visible'});
  const familyId = (await page.locator('#catalogDialogFamily').textContent())?.trim();
  assert(familyId === 'repo.audit.first', `${name}: wrong catalog family opened: ${familyId}`);

  const controls = page.locator('#catalogInputs [data-catalog-input]');
  const controlCount = await controls.count();
  assert(controlCount > 0, `${name}: catalog recipe rendered no concrete inputs`);
  for (let i = 0; i < controlCount; i += 1) {
    const control = controls.nth(i);
    const key = await control.getAttribute('data-catalog-input');
    await control.fill(`proof-${key}`);
  }
  await page.locator('#catalogCompile').click();
  await page.locator('#catalogReadiness[data-state="ready"]').waitFor({state: 'visible'});
  const compiledOutput = (await page.locator('#catalogOutput').textContent()) || '';
  assert(compiledOutput.includes('FOUNDER INPUT CONTEXT'), `${name}: compiled catalog output omitted founder input context`);
  assert(compiledOutput.includes('proof-repoName'), `${name}: compiled catalog output did not bind supplied context`);
  const tierReceipts = [];
  for (const tier of PROMPT_TIERS) {
    await page.locator('#catalogCompileTier').selectOption(tier);
    await page.locator('#catalogCompile').click();
    await page.locator('#catalogReadiness[data-state="ready"]').waitFor({state:'visible'});
    const output = (await page.locator('#catalogOutput').textContent()) || '';
    const mark = (await page.locator('#catalogProvenance').textContent()) || '';
    assert(output.includes(`PROMPTOS TIER: ${tier.toUpperCase()}`), `${name}: ${tier} compilation missing tier`);
    assert(mark.includes(` · ${tier} · `), `${name}: ${tier} provenance missing tier`);
    tierReceipts.push({tier,canonicalId:mark.split(' · ').at(-1)});
  }
  assert(new Set(tierReceipts.map(r=>r.canonicalId)).size===1, `${name}: tiers created different canonical IDs`);
  await page.keyboard.press('Escape');

  await page.locator('#catalogReset').click();
  assert((await page.locator('#exploreRail button[data-value=""]').getAttribute('aria-pressed')) === 'true',`${name}: reset did not synchronize family rail`);
  await page.locator('#catalogSearch').fill('/content30 launch campaign');
  assert(await catalogCards.count()===1, `${name}: exact prompt alias did not resolve one card`);
  assert((await catalogCards.first().locator('h3').textContent())==='30-Day Content Calendar', `${name}: wrong alias card`);
  for (const [query, title] of [['/moneymap','110 · Money Map'],['/pricethis','110 · Price This'],['/budgetboss','110 · Budget Boss']]) {
    await page.locator('#catalogSearch').fill(query);
    assert(await catalogCards.count()===1, `${name}: slash-pack alias did not resolve one card: ${query}`);
    assert((await catalogCards.first().locator('h3').textContent())===title, `${name}: wrong slash-pack alias card: ${query}`);
  }
  // Alias palette is a preview-only route, distinct from public capability dispatch.
  await page.evaluate(() => { window.__promptAliasCapabilityEvents = 0; window.addEventListener('promptos:command', () => { window.__promptAliasCapabilityEvents += 1; }); });
  await commandInput.fill('/content30 launch campaign');
  await commandInput.press('Enter');
  assert((await page.locator('#commandRouteAuthority').textContent())==='prompt-only', `${name}: alias gained capability authority`);
  assert((await page.locator('#commandRouteArgs').textContent())==='launch campaign', `${name}: alias lost arguments`);
  assert(await page.evaluate(() => window.__promptAliasCapabilityEvents)===0, `${name}: prompt alias dispatched capability event`);
  await page.locator('#commandBrowse').click();
  assert(await catalogCards.count()===1, `${name}: palette alias browse did not resolve one card`);
  await commandInput.fill('/unknown-prompt-alias');
  assert(await page.locator('#commandBrowse').isDisabled(), `${name}: edited command retained stale route`);
  await page.locator('#catalogReset').click();
  await page.locator('#catalogSearch').fill('content-calendar');
  const calendarCard = page.locator('#catalogGrid [data-intent-group="content-calendar"]');
  assert(await calendarCard.count()===1, `${name}: calendar group rendered duplicate cards`);
  await calendarCard.click();
  const variantPicker = page.locator('#catalogVariant');
  assert(await variantPicker.locator('option').count()===2, `${name}: calendar variants not preserved`);
  const variantIds = await variantPicker.locator('option').evaluateAll(options=>options.map(o=>o.value));
  assert(new Set(variantIds).size===2, `${name}: variant IDs collided`);
  const calendarControls = page.locator('#catalogInputs [data-catalog-input]');
  for(const control of await calendarControls.all()) await control.fill('variant proof');
  await page.locator('#catalogCompile').click();
  assert(await page.locator('#catalogCopy').isEnabled(), `${name}: calendar did not compile`);
  await calendarControls.first().fill('updated variant proof');
  assert(await page.locator('#catalogCopy').isDisabled(), `${name}: stale preview remained copyable`);
  await variantPicker.selectOption(variantIds[1]);
  assert((await page.locator('#catalogDialogTitle').textContent())==='110 · Content Week', `${name}: wrong variant opened`);
  assert(await page.locator('#catalogCopy').isDisabled(), `${name}: variant switch retained old output`);
  for(const control of await calendarControls.all()) await control.fill('weekly proof');
  await page.locator('#catalogCompile').click();
  assert((await page.locator('#catalogProvenance').textContent())?.endsWith(variantIds[1]), `${name}: variant provenance drifted`);
  await page.keyboard.press('Escape');
  await page.locator('#catalogReset').click();
  await page.locator('#catalogFamily').selectOption('application.builder');
  const builderResultText = (await page.locator('#catalogResultCount').textContent()) || '';
  const builderRecipeCount = Number(builderResultText.replace(/[^0-9]/g, ''));
  assert(builderRecipeCount === 200, `${name}: curated builder family count drifted: ${builderRecipeCount}`);
  await catalogCards.first().waitFor({state: 'visible'});
  assert((await catalogCards.first().locator('h3').textContent())?.startsWith('Builder · '), `${name}: builder family did not render builder-titled cards`);
  await catalogCards.first().click();
  await page.locator('#catalogDialog').waitFor({state: 'visible'});
  const builderFamilyId = (await page.locator('#catalogDialogFamily').textContent())?.trim();
  assert(builderFamilyId === 'application.builder', `${name}: wrong builder family opened: ${builderFamilyId}`);
  const builderControls = page.locator('#catalogInputs [data-catalog-input]');
  const builderControlCount = await builderControls.count();
  assert(builderControlCount === 4, `${name}: builder recipe should request four concrete inputs, got ${builderControlCount}`);
  for (let i = 0; i < builderControlCount; i += 1) {
    const control = builderControls.nth(i);
    const key = await control.getAttribute('data-catalog-input');
    await control.fill(`builder-proof-${key}`);
  }
  await page.locator('#catalogCompile').click();
  await page.locator('#catalogReadiness[data-state="ready"]').waitFor({state: 'visible'});
  const builderCompiledOutput = (await page.locator('#catalogOutput').textContent()) || '';
  assert(builderCompiledOutput.includes('RECIPE BUILD BRIEF'), `${name}: builder compilation omitted recipe build brief`);
  assert(builderCompiledOutput.includes('local-first behavior'), `${name}: builder compilation omitted local-first default`);
  assert(builderCompiledOutput.includes('Playwright'), `${name}: UI builder compilation omitted Playwright proof requirement`);
  await page.keyboard.press('Escape');

  await mkdir(OUTPUT_DIR, {recursive: true});
  const screenshot = `${OUTPUT_DIR}/${name}.png`;
  await page.screenshot({path: screenshot, fullPage: true});

  assert(gistRequests.length === 0, `${name}: browser emitted forbidden Gist requests: ${gistRequests.join(' | ')}`);
  assert(pageErrors.length === 0, `${name}: page errors: ${pageErrors.join(' | ')}`);
  assert(consoleErrors.length === 0, `${name}: console errors: ${consoleErrors.join(' | ')}`);
  assert(localFailures.length === 0, `${name}: local resource failures: ${localFailures.join(' | ')}`);

  const result = {
    name,
    viewport: {width, height},
    quickLibraryPrompts: totalPrompts,
    registryUniqueIds: registry.uniqueIds,
    searchedPrompt: TARGET_PROMPT,
    searchedPromptId: TARGET_PROMPT_ID,
    modalOpened: true,
    themeRoundTrip: true,
    catalog: {
      selectedRecipes,
      curatedPrompts,
      candidateRecipes,
      renderedFamilyTotal,
      familyId,
      concreteInputCount: controlCount,
      compiledReady: true,
      tierReceipts,
      promptAliasResolved: true,
      promptAliasAuthority: 'prompt-only',
      groupedCalendarVariantIds: variantIds,
      stalePreviewInvalidated: true,
      builderFamilyId,
      builderRecipeCount,
      builderControlCount,
      builderCompiledReady: true,
      defaultSurface: true,
      globalTruthBadge: truthPillText,
    },
    persistenceAuthority,
    persistenceText,
    gistRequests,
    localFailures,
    pageErrors,
    consoleErrors,
    screenshot,
  };
  await context.close();
  return result;
}

await mkdir(OUTPUT_DIR, {recursive: true});
const browser = await chromium.launch({headless: true});
try {
  const results = [];
  results.push(await proveViewport(browser, {name: 'desktop', width: 1440, height: 1000}));
  results.push(await proveViewport(browser, {name: 'mobile', width: 390, height: 844}));
  const receipt = {schemaVersion: 1, baseUrl: BASE_URL, generatedAt: new Date().toISOString(), result: 'passed', viewports: results};
  await writeFile(`${OUTPUT_DIR}/receipt.json`, `${JSON.stringify(receipt, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(receipt));
} finally {
  await browser.close();
}
