// Workflow proposal only; never invokes external services.
export function nextPartnerStep(evidence = {}) {
  const step = ['agreement', 'tenantIsolation', 'billing', 'support', 'recovery'].find(k => evidence?.[k] !== true) ?? 'founderReview';
  return { step, canExecute: false };
}
