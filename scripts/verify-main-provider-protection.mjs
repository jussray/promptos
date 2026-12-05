#!/usr/bin/env node

import { pathToFileURL } from 'node:url';

const defaultRepository = process.env.GITHUB_REPOSITORY || 'jussray/promptos';
const defaultToken = process.env.GITHUB_TOKEN || '';
const reportOnly = process.env.PROMPTOS_AUTHORITY_REPORT_ONLY === '1';
const apiVersion = '2026-03-10';

function validateRepository(repository) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    throw new Error(`Invalid GITHUB_REPOSITORY: ${repository}`);
  }
}

function requestHeaders(token = defaultToken) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': apiVersion,
    'User-Agent': 'promptos-main-authority-check',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function retryableStatus(status) {
  return status === 429 || (status >= 500 && status <= 599);
}

export async function readJsonWithRetry(path, {
  fetchImpl = fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  maxAttempts = 3,
  repository = defaultRepository,
  token = defaultToken,
} = {}) {
  validateRepository(repository);
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 5) {
    throw new Error('maxAttempts must be an integer from 1 to 5');
  }

  const url = `https://api.github.com/repos/${repository}${path}`;
  const headers = requestHeaders(token);

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await fetchImpl(url, { headers });
    if (response.ok) return response.json();

    if (!retryableStatus(response.status) || attempt === maxAttempts) {
      const suffix = retryableStatus(response.status) && maxAttempts > 1
        ? ` after ${attempt} attempts`
        : '';
      throw new Error(`GitHub authority readback failed for ${path}: HTTP ${response.status}${suffix}`);
    }

    await sleep(250 * attempt);
  }

  throw new Error(`GitHub authority readback failed for ${path}: retry state exhausted`);
}

function appliesToMain(ruleset) {
  if (ruleset.target !== 'branch' || ruleset.enforcement !== 'active') return false;
  const refName = ruleset.conditions?.ref_name;
  if (!refName) return true;
  const include = Array.isArray(refName.include) ? refName.include : [];
  const exclude = Array.isArray(refName.exclude) ? refName.exclude : [];
  const mainTokens = new Set(['~ALL', '~DEFAULT_BRANCH', 'main', 'refs/heads/main']);
  const included = include.length === 0 || include.some((value) => mainTokens.has(value));
  const excluded = exclude.some((value) => mainTokens.has(value));
  return included && !excluded;
}

export async function verifyMainProviderProtection({
  repository = defaultRepository,
  token = defaultToken,
  readJson = (path) => readJsonWithRetry(path, { repository, token }),
  report = reportOnly,
} = {}) {
  validateRepository(repository);

  const branch = await readJson('/branches/main');
  const rulesetSummaries = await readJson('/rulesets');
  const detailedRulesets = [];
  for (const summary of Array.isArray(rulesetSummaries) ? rulesetSummaries : []) {
    if (!summary?.id) continue;
    detailedRulesets.push(await readJson(`/rulesets/${summary.id}`));
  }

  const classicContexts = branch.protection?.required_status_checks?.contexts ?? [];
  const classicChecks = branch.protection?.required_status_checks?.checks ?? [];
  const classicRequiredChecks = Boolean(branch.protected) && (classicContexts.length > 0 || classicChecks.length > 0);

  const activeMainRulesets = detailedRulesets.filter(appliesToMain);
  const rulesetRequiredChecks = activeMainRulesets.some((ruleset) =>
    Array.isArray(ruleset.rules) && ruleset.rules.some((rule) => rule?.type === 'required_status_checks')
  );

  const protectedByRequiredChecks = classicRequiredChecks || rulesetRequiredChecks;
  const receipt = {
    repository,
    branchProtected: Boolean(branch.protected),
    classicRequiredChecks,
    activeMainRulesets: activeMainRulesets.map((ruleset) => ({
      id: ruleset.id,
      name: ruleset.name,
      enforcement: ruleset.enforcement,
      requiredStatusChecks: Array.isArray(ruleset.rules) && ruleset.rules.some((rule) => rule?.type === 'required_status_checks'),
    })),
    protectedByRequiredChecks,
    reportOnly: report,
  };

  console.log(JSON.stringify(receipt));

  if (!protectedByRequiredChecks && !report) {
    throw new Error(
      'PromptOS main is not protected by provider-enforced required status checks. ' +
      'Repository-side CI can detect drift after a push, but cannot prevent an unverified main mutation without GitHub branch protection or an active main-applicable ruleset.'
    );
  }

  return receipt;
}

async function main() {
  await verifyMainProviderProtection();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
