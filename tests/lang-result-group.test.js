/** No shipped string says "result group": the UI word for a task's results is "result set". */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const lang = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
const RETIRED = /\bresult groups?\b/i;

function* strings(node, prefix = '') {
  if (typeof node === 'string') {
    yield [prefix, node];
    return;
  }
  for (const [key, value] of Object.entries(node ?? {})) {
    yield* strings(value, prefix ? `${prefix}.${key}` : key);
  }
}

describe('lang: the retired "result group" wording', () => {
  it('appears in no en.json value', () => {
    const all = [...strings(lang)];
    assert.ok(all.length > 5000, `the walk found only ${all.length} strings`);
    const offenders = all.filter(([, value]) => RETIRED.test(value)).map(([key]) => key);
    assert.deepEqual(offenders, [], 'say "result set" instead');
  });

  it('would catch either number', () => {
    assert.ok(RETIRED.test('No Result group yet') && RETIRED.test('two result groups'));
  });
});
