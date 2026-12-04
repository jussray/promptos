import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eligible, inspectJobs, runLane } from '../scripts/promptos-ci-autofix.mjs';
const head = 'a'.repeat(40);
const repo = { full_name: 'jussray/promptos' };
const run = { id: 123, event: 'push', head_branch: 'main', head_repository: repo, repository: repo,
  path: '.github/workflows/control-room-tests.yml', status: 'completed', conclusion: 'failure',
  run_attempt: 1, head_sha: head };
const job = { id: 1, status: 'completed', conclusion: 'failure', steps: [] };
const page = jobs => ({ total_count: jobs.length, jobs });
const event = { action: 'completed', workflow_run: run };

test('rejects forks, preview PRs, wrong workflow, stale head and every repeat attempt', () => {
  assert.equal(eligible(run, head), true);
  for (const changes of [{ head_repository: {} }, { event: 'pull_request' }, { path: 'other' },
    { head_sha: 'b'.repeat(40) }, { run_attempt: 2 }, { status: 'queued' }]) {
    assert.equal(Boolean(eligible({ ...run, ...changes }, head)), false);
  }
});

test('only complete zero-step failures are eligible, never absent/paginated evidence or code failure', () => {
  assert.equal(inspectJobs(page([job])), 'retry_startup_once');
  assert.equal(inspectJobs(page([{ ...job, steps: [{ conclusion: 'failure' }] }])), 'code_review');
  assert.equal(inspectJobs({ ...page([job]), total_count: 101 }), 'evidence_missing');
  assert.equal(inspectJobs(page([])), 'evidence_missing');
});

function fake({ jobs = [job], laterHead = head, latestAttempt = 1 } = {}) {
  let reads = 0;
  const posts = [];
  return { posts, api: async (path, method) => {
    if (method === 'POST') { posts.push(path); return; }
    if (path.includes('/jobs?')) return page(jobs);
    if (path.includes('/git/ref/')) return { object: { sha: ++reads === 1 ? head : laterHead } };
    return { ...run, run_attempt: reads ? latestAttempt : 1 };
  } };
}
test('requests one same-run retry and reports awaiting CI rather than passed', async () => {
  const { api, posts } = fake();
  assert.equal((await runLane(event, api)).state, 'retry_requested_awaiting_ci');
  assert.deepEqual(posts, ['/repos/jussray/promptos/actions/runs/123/rerun-failed-jobs']);
});

test('stale main, concurrent manual rerun and executed failures never mutate', async () => {
  for (const [options, expected] of [[{laterHead:'b'.repeat(40)}, 'stale_or_superseded'],
    [{latestAttempt:2}, 'stale_or_superseded'], [{jobs:[{...job,steps:[{}]}]}, 'code_review']]) {
    const { api, posts } = fake(options);
    assert.equal((await runLane(event, api)).state, expected);
    assert.deepEqual(posts, []);
  }
});

test('payment failure is a distinct non-mutating handoff', async () => {
  const { api, posts } = fake({ jobs: [{ ...job, steps: [{
    name: 'Verify paid prompt server authority and Stripe webhook tests', conclusion: 'failure'
  }] }] });
  assert.equal((await runLane(event, api)).state, 'payment_code_review');
  assert.deepEqual(posts, []);
});

test('mixed job outcomes and missing evidence never authorize the startup retry', async () => {
  const fixtures = [
  [
    "startup-only failure",
    {
      "total_count": 1,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": []
        }
      ]
    },
    "retry_startup_once"
  ],
  [
    "startup-only with successful peer",
    {
      "total_count": 2,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": []
        },
        {
          "id": 2,
          "status": "completed",
          "conclusion": "success",
          "steps": []
        }
      ]
    },
    "retry_startup_once"
  ],
  [
    "cancelled peer",
    {
      "total_count": 2,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": []
        },
        {
          "id": 2,
          "status": "completed",
          "conclusion": "cancelled",
          "steps": []
        }
      ]
    },
    "interrupted_review"
  ],
  [
    "timed-out peer",
    {
      "total_count": 2,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": []
        },
        {
          "id": 2,
          "status": "completed",
          "conclusion": "timed_out",
          "steps": []
        }
      ]
    },
    "interrupted_review"
  ],
  [
    "action-required peer",
    {
      "total_count": 2,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": []
        },
        {
          "id": 2,
          "status": "completed",
          "conclusion": "action_required",
          "steps": []
        }
      ]
    },
    "interrupted_review"
  ],
  [
    "skipped peer",
    {
      "total_count": 2,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": []
        },
        {
          "id": 2,
          "status": "completed",
          "conclusion": "skipped",
          "steps": []
        }
      ]
    },
    "conditional_job_review"
  ],
  [
    "neutral peer",
    {
      "total_count": 2,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": []
        },
        {
          "id": 2,
          "status": "completed",
          "conclusion": "neutral",
          "steps": []
        }
      ]
    },
    "conditional_job_review"
  ],
  [
    "executed payment failure with cancelled peer",
    {
      "total_count": 2,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": [
            {
              "name": "Verify paid prompt server authority and Stripe webhook tests",
              "conclusion": "failure"
            }
          ]
        },
        {
          "id": 2,
          "status": "completed",
          "conclusion": "cancelled",
          "steps": []
        }
      ]
    },
    "payment_code_review"
  ],
  [
    "executed nonpayment failure with skipped peer",
    {
      "total_count": 2,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": [
            {
              "conclusion": "failure"
            }
          ]
        },
        {
          "id": 2,
          "status": "completed",
          "conclusion": "skipped",
          "steps": []
        }
      ]
    },
    "code_review"
  ],
  [
    "unknown conclusion",
    {
      "total_count": 2,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": []
        },
        {
          "id": 2,
          "status": "completed",
          "conclusion": null,
          "steps": []
        }
      ]
    },
    "evidence_missing"
  ],
  [
    "duplicate job identities",
    {
      "total_count": 2,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": []
        },
        {
          "id": 1,
          "status": "completed",
          "conclusion": "success",
          "steps": []
        }
      ]
    },
    "evidence_missing"
  ],
  [
    "missing jobs",
    {
      "total_count": 0,
      "jobs": []
    },
    "evidence_missing"
  ],
  [
    "cancelled-only",
    {
      "total_count": 1,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "cancelled",
          "steps": []
        }
      ]
    },
    "interrupted_review"
  ],
  [
    "skipped-only",
    {
      "total_count": 1,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "skipped",
          "steps": []
        }
      ]
    },
    "conditional_job_review"
  ],
  [
    "incomplete page",
    {
      "total_count": 2,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "failure",
          "steps": []
        }
      ]
    },
    "evidence_missing"
  ],
  [
    "all success is not failed-run evidence",
    {
      "total_count": 1,
      "jobs": [
        {
          "id": 1,
          "status": "completed",
          "conclusion": "success",
          "steps": []
        }
      ]
    },
    "evidence_missing"
  ]
];
  for (const [name, input, expected] of fixtures) {
    assert.equal(inspectJobs(input), expected, name);
    if (expected !== 'retry_startup_once' && input.total_count === input.jobs.length) {
      const { api, posts } = fake({ jobs: input.jobs });
      assert.equal((await runLane(event, api)).state, expected, name);
      assert.deepEqual(posts, [], name);
    }
  }
});
