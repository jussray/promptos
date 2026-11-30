const fixedFields = ['id', 'title', 'schedule', 'is_enabled'];

function validSnapshot(value) {
  return value !== null && typeof value === 'object' &&
    ['id', 'title', 'schedule', 'prompt'].every((field) =>
      typeof value[field] === 'string' && value[field].trim().length > 0) &&
    typeof value.is_enabled === 'boolean';
}

// Read-only evidence check; it does not execute, approve or persist a task update.
export function evaluateTaskUpdate(before, after) {
  if (!validSnapshot(before) || !validSnapshot(after)) {
    return { state: 'unknown', reasons: ['snapshot_invalid'], authorizing: false };
  }
  const reasons = fixedFields.filter((field) => before[field] !== after[field])
    .map((field) => `${field}_changed`);
  if (after.prompt !== before.prompt && !after.prompt.startsWith(`${before.prompt}\n`)) {
    reasons.push('prompt_not_additive');
  }
  return { state: reasons.length ? 'blocked' : 'preserved', reasons, authorizing: false };
}
