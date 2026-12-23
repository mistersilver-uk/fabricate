/**
 * `PickerRow`'s signed amount, a standing awarded: `amount.format: 'signed'` reads `quantity`
 * verbatim, draws a gain after a `+`, steps through zero into a loss, bounds itself to −999…999,
 * and draws 0 invalid, with the caller's own message where given. Asserted by hook and key.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { PICKER_ROW_MODULES, R, click, rowMounter, unnamed } from '../helpers/pickerRowFixtures.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-row-signed-',
  ...PICKER_ROW_MODULES,
});
const mountRow = rowMounter(harness);
let restoreI18n;

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const CATALOGUE = Object.freeze({
  standing: [{ id: 'f-guild', label: 'Guild', icon: 'fa-solid fa-handshake' }],
});
const REWARD = { kinds: ['standing'] };
const SIGNED = { format: 'signed' };
const standing = (quantity) => ({ ...unnamed('standing'), id: 'f-guild', quantity });
const mountSigned = (quantity, extra = {}) =>
  mountRow(REWARD, standing(quantity), { catalogue: CATALOGUE, amount: SIGNED, ...extra });
const input = (target) => target.querySelector('[data-stepper-input]');
const invalidNote = (target) => target.querySelector('[data-recipe-option-invalid]');

describe('PickerRow: a signed amount', () => {
  it('draws a gain after a plus and a loss as it is', async () => {
    const gain = await mountSigned(3);
    assert.equal(input(gain.target).value, '+3');
    assert.ok(!invalidNote(gain.target), 'a gain is valid');
    harness.remount();
    const loss = await mountSigned(-2);
    assert.equal(input(loss.target).value.replace('−', '-'), '-2');
    assert.ok(!invalidNote(loss.target), 'a loss is valid');
  });

  it('steps through zero into a loss, writing each number verbatim', async () => {
    const { target, applied } = await mountSigned(1);
    await click(target.querySelector('[data-stepper-decrement]'));
    assert.deepEqual(await applied('to zero'), standing(0));
    await click(target.querySelector('[data-stepper-decrement]'));
    assert.deepEqual(await applied('to a loss'), standing(-1));
  });

  it('draws zero invalid, described by the message', async () => {
    const { target } = await mountSigned(0);
    const field = input(target);
    assert.equal(field.getAttribute('aria-invalid'), 'true');
    const note = invalidNote(target);
    assert.equal(field.getAttribute('aria-describedby'), note.id);
    assert.equal(note.textContent, rendered(`${R}.SignedAmountZero`));
  });

  it('says so in the caller’s zeroLabel where given', async () => {
    const { target } = await mountSigned(0, { amountLabels: { zeroLabel: 'Pick a change' } });
    assert.equal(invalidNote(target).textContent, 'Pick a change');
  });

  it('stops at its default bounds, and a caller’s bounds win', async () => {
    const top = await mountSigned(999);
    assert.ok(top.target.querySelector('[data-stepper-increment]').disabled, 'no step past 999');
    harness.remount();
    const bottom = await mountSigned(-999);
    assert.ok(bottom.target.querySelector('[data-stepper-decrement]').disabled, 'nor past −999');
    harness.remount();
    const narrow = await mountSigned(5, { amount: { ...SIGNED, max: 5 } });
    assert.ok(narrow.target.querySelector('[data-stepper-increment]').disabled, 'the caller’s 5');
  });

  it('draws no Fixed | Rolled toggle, even when rollable', async () => {
    const { target } = await mountSigned(2, { rollable: true });
    assert.ok(!target.querySelector('[data-recipe-option-amount-mode]'));
  });
});
