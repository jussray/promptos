import { createHash } from 'node:crypto';
const match = (v, re) => typeof v === 'string' && re.test(v);
const steps = Object.freeze(['Inspect exact repository and revision.', 'Separate source, local tests, CI, deployment and runtime observations.', 'Hold failed, missing or stale evidence.', 'Return a scoped review packet; obtain independent review and separate approval.']);
/** Server/CLI draft compiler; never registers or invokes a workflow. */
export function compilePortfolioReview(registry, requests) {
  if (!registry || !Array.isArray(requests) || requests.length < 1 || requests.length > 10) throw new Error('Invalid review batch');
  const tasks = requests.map(request => {
    if (!request || typeof request !== 'object' || Object.keys(request).sort().join(',') !== 'artifact,head,project' || !match(request.project, /^[a-z0-9][a-z0-9-]{0,119}$/) || !Object.hasOwn(registry, request.project) || !match(request.head, /^[a-f0-9]{40}$/) || !match(request.artifact, /^[a-f0-9]{64}$/)) throw new Error('Invalid review identity');
    const repo = registry[request.project];
    if (!match(repo, /^[\w.-]+\/[\w.-]+$/)) throw new Error('Invalid configured repository');
    return Object.freeze({ project: request.project, repo, head: request.head, artifact: request.artifact });
  });
  if (new Set(tasks.map(t => t.repo.toLowerCase())).size !== tasks.length) throw new Error('Duplicate repository');
  const draft = { contract: 'portfolio-release-review@1', authority: 'advisory-only', activation: false, maxParallel: 4, steps, tasks: Object.freeze(tasks) };
  return Object.freeze({ ...draft, fingerprint: createHash('sha256').update(JSON.stringify(draft)).digest('hex') });
}
