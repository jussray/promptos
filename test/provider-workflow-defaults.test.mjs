import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

const publicFallback = "${{ vars.PROMPTOS_PUBLIC_URL || 'https://promptos.jussco.company' }}";
const providerFallback = "${{ vars.PROMPTOS_PROVIDER_URL || 'https://promptos-provider.mcgill-raylene.workers.dev' }}";

for (const path of [
  '.github/workflows/provider-config-readiness.yml',
  '.github/workflows/runtime-provider-proof.yml',
]) {
  test(path + ' uses verified canonical URL fallbacks without touching secrets', () => {
    const workflow = read(path);
    assert.match(workflow, new RegExp('PROMPTOS_PUBLIC_URL: .*promptos\\.jussco\\.company'));
    assert.match(workflow, new RegExp('PROMPTOS_PROVIDER_URL: .*promptos-provider\\.mcgill-raylene\\.workers\\.dev'));
    assert.ok(workflow.includes(publicFallback));
    assert.ok(workflow.includes(providerFallback));
    assert.match(workflow, /PROMPTOS_AI_OPERATOR_KEY: \$\{\{ secrets\.PROMPTOS_AI_OPERATOR_KEY \}\}/);
    assert.match(workflow, /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}/);
  });
}


test('runtime provider proof preserves the shell newline escape used for fixture generation', () => {
  const workflow = read('.github/workflows/runtime-provider-proof.yml');
  assert.ok(
    workflow.includes("printf '%s\\n' 'OPENAI_API_KEY=synthetic-provider-fixture' 'PROMPTOS_AI_OPERATOR_KEY=synthetic-operator-fixture'"),
    'fixture printf must keep the literal \\n escape on one workflow line'
  );
});
