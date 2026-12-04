import { readFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const repo = 'jussray/promptos';
const source = '.github/workflows/control-room-tests.yml';
const paymentSteps = new Set([
  'Verify paid prompt server authority and Stripe webhook tests',
  'Prove private library store authority and transactional account isolation',
  'Verify guest preview and paid import restrictions',
]);
const sha = /^[a-f0-9]{40}$/;
const id = value => Number.isSafeInteger(value) && value > 0;

export function eligible(run, main) {
  return id(run?.id) && run.event === 'push' && run.head_branch === 'main' &&
    run.head_repository?.full_name === repo && run.repository?.full_name === repo &&
    run.path === source && run.status === 'completed' && run.conclusion === 'failure' &&
    run.run_attempt === 1 && sha.test(main ?? '') && run.head_sha === main;
}

export function inspectJobs(page) {
  const { total_count: count, jobs } = page ?? {};
  const known = new Set(['success','failure','cancelled','timed_out','action_required','stale','startup_failure','skipped','neutral']);
  if (!Array.isArray(jobs) || !id(count) || jobs.length !== count ||
      jobs.some(job => !id(job?.id) || job.status !== 'completed' || !Array.isArray(job.steps) || !known.has(job.conclusion)) ||
      new Set(jobs.map(job => job.id)).size !== jobs.length) {
    return 'evidence_missing';
  }
  const failed = jobs.filter(job => job.conclusion === 'failure');
  // An executed defect must not be hidden by another job's cancellation or skip.
  if (failed.some(job => job.steps.some(step => step?.conclusion === 'failure' && paymentSteps.has(step.name)))) {
    return 'payment_code_review';
  }
  if (failed.some(job => job.steps.length > 0)) return 'code_review';
  if (jobs.some(job => ['cancelled','timed_out','action_required','stale','startup_failure'].includes(job.conclusion))) {
    return 'interrupted_review';
  }
  if (jobs.some(job => ['skipped','neutral'].includes(job.conclusion))) return 'conditional_job_review';
  if (failed.length && failed.every(job => job.steps.length === 0)) return 'retry_startup_once';
  return 'evidence_missing';
}

export async function runLane(event, api) {
  const run = event?.workflow_run;
  if (event?.action !== 'completed' || !eligible(run, run?.head_sha)) return { state: 'out_of_scope' };
  const base = '/repos/' + repo;
  const route = base + '/actions/runs/' + run.id;
  const branch = base + '/git/ref/heads/main';
  const currentMain = async () => (await api(branch)).object?.sha;
  const latest = await api(route);
  if (latest.id !== run.id || latest.head_sha !== run.head_sha ||
      !eligible(latest, await currentMain())) return { state: 'stale_or_superseded' };
  const classification = inspectJobs(await api(route + '/attempts/1/jobs?per_page=100'));
  const receipt = { runId: run.id, exactHead: run.head_sha, attempt: 1 };
  if (classification !== 'retry_startup_once') return { ...receipt, state: classification };
  // Re-read after job inspection. Never act on an already retried or superseded run.
  const confirmed = await api(route);
  if (confirmed.id !== run.id || confirmed.head_sha !== run.head_sha ||
      !eligible(confirmed, await currentMain())) return { ...receipt, state: 'stale_or_superseded' };
  await api(route + '/rerun-failed-jobs', 'POST');
  return { ...receipt, state: 'retry_requested_awaiting_ci' };
}

async function main() {
  try {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    const result = await runLane(event, async (path, method = 'GET') => {
      const response = await fetch('https://api.github.com' + path, {
        method, redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { Authorization: 'Bearer ' + process.env.GH_TOKEN, Accept: 'application/vnd.github+json' }
      });
      if (method === 'POST') {
        if (response.status !== 201) throw Error('retry_not_accepted');
        return;
      }
      if (!response.ok) throw Error('metadata_unavailable');
      return response.json();
    });
    const next = {
      payment_code_review: 'Route exact head to the PromptOS catalog/billing repair owner. Reproduce with offline prompt-paywall and library-store tests; require same-account sandbox Checkout, signed event, and buyer-only entitlement proof before any live review.',
      code_review: 'Route exact head to the scoped PromptOS code repair owner. Do not retry an executed failure or alter release gates.',
      interrupted_review: 'Inspect exact cancellation, timeout, startup-failure or action-required evidence and current run attempt. No automatic retry is authorized for mixed outcomes.',
      conditional_job_review: 'Inspect the exact job condition and dependencies. Intentional skips are not execution proof; unexpected required skips remain blocked. No automatic retry is authorized for ambiguous outcomes.',
      evidence_missing: 'Reacquire complete exact-run job evidence; missing, duplicate or unknown results cannot establish success.',
    }[result.state] ?? '';
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, '## PromptOS GitHub autofix\n\n' +
      '\x60' + JSON.stringify(result) + '\x60\n\n' + next +
      '\nNo deployment, checkout, provider payment, fulfillment or merge was verified by this lane.\n');
  } catch {
    console.error('PROMPTOS_AUTOFIX_PROVIDER_EVIDENCE_OR_RETRY_UNCONFIRMED');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
