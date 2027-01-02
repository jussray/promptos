import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const entry = readFileSync(new URL('../AGENTS_FOUNDER_INTELLIGENCE.md', import.meta.url), 'utf8');
const constitution = readFileSync(new URL('../docs/FOUNDER_INTELLIGENCE_CONSTITUTION.md', import.meta.url), 'utf8');

test('PromptOS publishes only the safe high-level founder OS command semantics', () => {
  for (const command of ['/superthink', '/superspeed', '/makeover', '/heal']) {
    assert.ok(entry.includes(command), `missing command ${command}`);
  }
  assert.match(entry, /Project-specific tiers, native subcommands, frameworks and proprietary prompt packs must be tailored/);
  assert.match(entry, /kept in the private founder-controlled overlay/);
  assert.match(entry, /documentation entry is not proof of runtime registration or invocation/);
});

test('composed stewardship requests require both capabilities and adapter proof', () => {
  for (const command of ['/superthink/heal', '/superspeed/heal', '/makeover/heal']) {
    assert.ok(entry.includes(command), `missing composed route ${command}`);
  }
  assert.match(entry, /tests missing-companion denial/);
  assert.match(entry, /non-authorizing/);
});

test('the constitution binds human well-being to ecological health without inventing outcomes', () => {
  assert.match(constitution, /Human well-being and the health of the living systems people depend on are inseparable/);
  assert.match(constitution, /evidence boundary, baseline, provenance, uncertainty/);
  assert.match(constitution, /Do not invent sustainability, health, safety or social-impact claims/);
  assert.match(constitution, /Founder authority does not override another person's rights, consent or legal safeguards/);
  assert.match(constitution, /must not diagnose, prescribe/);
});
