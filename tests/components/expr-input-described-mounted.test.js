/**
 * `<ExprInput>` (`RollDataExpressionInput.svelte`): its reading describes the field, ahead of the
 * description its caller passes, and only while a reading is drawn.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const RDE = 'src/ui/svelte/components/RollDataExpressionInput.svelte';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-expr-input-described-',
  rawModules: ['src/ui/svelte/util/announceAfterFocus.js'],
  compiledModules: [
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/Chip.svelte',
    RDE,
  ],
  componentPath: RDE,
});

/** A resolver over sums of numbers: `6 + 6` is 12, and anything else does not reduce. */
function sums(expression) {
  const total = expression
    .split('+')
    .reduce((held, term) => held + (term.trim() === '' ? NaN : Number(term)), 0);
  return Number.isFinite(total) ? total : null;
}

/** What a caller passes for a reading: the resolver and its statement. */
const READING = Object.freeze({ resolve: sums, unresolvedLabel: 'Unresolved' });

const readingOf = (target) => target.querySelector('[data-expr-input-reading]');

before(() => harness.setup());
afterEach(() => harness.remount());
after(() => harness.teardown());

describe('ExprInput: the reading describes the field', () => {
  const described = (target) => target.querySelector('input').getAttribute('aria-describedby');

  it("writes the reading's id ahead of the description its caller passes", async () => {
    const target = await harness.mount({
      value: '12',
      ...READING,
      'aria-describedby': 'hint-a hint-b',
    });
    const { id } = readingOf(target);
    assert.ok(id, 'the chip carries an id');
    assert.equal(described(target), `${id} hint-a hint-b`);
  });

  it("writes the reading's id alone where its caller passes none", async () => {
    const target = await harness.mount({ value: '@nope', ...READING });
    assert.equal(described(target), readingOf(target).id);
  });

  it("keeps the caller's description alone where no reading is drawn", async () => {
    for (const props of [{ value: '12' }, { value: '', ...READING }]) {
      harness.remount();
      const target = await harness.mount({ ...props, 'aria-describedby': 'hint-a' });
      assert.equal(described(target), 'hint-a');
    }
  });

  it('drops the id when the expression is cleared, and takes it back with the reading', async () => {
    const target = await harness.mount({ value: '12', ...READING, 'aria-describedby': 'hint-a' });
    const { id } = readingOf(target);
    await harness.setProps({ value: '' });
    assert.equal(described(target), 'hint-a');
    await harness.setProps({ 'aria-describedby': undefined });
    assert.ok(
      !target.querySelector('input').hasAttribute('aria-describedby'),
      'no attribute at all'
    );
    await harness.setProps({ value: '7' });
    assert.equal(described(target), id);
  });
});
