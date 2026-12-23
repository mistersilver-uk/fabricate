/**
 * `PickerRow`'s caller copy, member by member: a caller's non-empty string wins over the row's
 * localized words, filling `{name}` where the member names a subject, and an empty string falls back
 * to the localized key. Asserted by hook and key.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  KIND_TRIGGER,
  PICKER_ROW_MODULES,
  R,
  SURFACES,
  labelOf,
  rowMounter,
  unnamed,
} from '../helpers/pickerRowFixtures.js';
import { closeSelectPanel, selectOptionLabels } from '../helpers/select-control.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-row-caller-copy-',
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

const ingredient = SURFACES['recipe ingredient'];
const iron = { ...unnamed('component'), id: 'c-iron' };
const IRON = labelOf('component', 'c-iron');
const REMOVE = '[data-recipe-remove="alternative"]';
const STEPPER = '[data-recipe-option-quantity]';
const DECREMENT = '[data-stepper-decrement]';
const INCREMENT = '[data-stepper-increment]';
const label = (target, selector) => target.querySelector(selector).getAttribute('aria-label');

/** Mounts the row twice, with the member's caller string and with an empty one. */
async function bothWays(value, extraOf, read) {
  const own = read((await mountRow(ingredient, value, extraOf('Caller {name}'))).target);
  harness.remount();
  const fallback = read((await mountRow(ingredient, value, extraOf(''))).target);
  return { own, fallback };
}

describe('PickerRow: removeLabel', () => {
  it('names the remove, filling the subject, and empty reads the key', async () => {
    const { own, fallback } = await bothWays(
      iron,
      (text) => ({ removeLabel: text }),
      (target) => label(target, REMOVE)
    );
    assert.equal(own, `Caller ${IRON}`);
    assert.equal(fallback, rendered(`${R}.RemoveNamed`, { name: IRON }));
  });
});

describe('PickerRow: kindLabels', () => {
  it('words the kind select’s options, and empty reads the kind’s key', async () => {
    const read = (target) => {
      const labels = selectOptionLabels(target, KIND_TRIGGER);
      closeSelectPanel(target, KIND_TRIGGER);
      return labels[0];
    };
    const own = read(
      (await mountRow(ingredient, iron, { kindLabels: { component: 'Part' } })).target
    );
    harness.remount();
    const fallback = read(
      (await mountRow(ingredient, iron, { kindLabels: { component: '' } })).target
    );
    assert.equal(own, 'Part');
    assert.equal(fallback, rendered(`${R}.ComponentTypeLabel`));
  });

  it('names an unnamed row’s subject, and empty reads the kind’s key', async () => {
    const read = (target) => target.querySelector(KIND_TRIGGER).getAttribute('aria-label');
    const start = unnamed('component');
    const own = read(
      (await mountRow(ingredient, start, { kindLabels: { component: 'Part' } })).target
    );
    harness.remount();
    const fallback = read(
      (await mountRow(ingredient, start, { kindLabels: { component: '' } })).target
    );
    assert.equal(own, rendered(`${R}.KindFor`, { name: 'Part' }));
    assert.equal(fallback, rendered(`${R}.KindFor`, { name: rendered(`${R}.ComponentTypeLabel`) }));
  });
});

describe('PickerRow: amountLabels', () => {
  it('ariaLabel names the stepper, filling the subject, and empty reads the key', async () => {
    const { own, fallback } = await bothWays(
      iron,
      (text) => ({ amountLabels: { ariaLabel: text } }),
      (target) => label(target, STEPPER)
    );
    assert.equal(own, `Caller ${IRON}`);
    assert.equal(fallback, rendered(`${R}.QuantityFor`, { name: IRON }));
  });

  it('decrementLabel names the minus, and empty reads the key', async () => {
    const { own, fallback } = await bothWays(
      iron,
      (text) => ({ amountLabels: { decrementLabel: text } }),
      (target) => label(target, DECREMENT)
    );
    assert.equal(own, 'Caller {name}');
    assert.equal(fallback, rendered(`${R}.QuantityDecrement`));
  });

  it('incrementLabel names the plus, and empty reads the key', async () => {
    const { own, fallback } = await bothWays(
      iron,
      (text) => ({ amountLabels: { incrementLabel: text } }),
      (target) => label(target, INCREMENT)
    );
    assert.equal(own, 'Caller {name}');
    assert.equal(fallback, rendered(`${R}.QuantityIncrement`));
  });
});

describe('PickerRow: labels.anyLevel', () => {
  it('words the level cell’s no-level choice, and empty reads the key', async () => {
    const LEVEL = '[data-recipe-option-level]';
    const catalogue = {
      standing: [{ id: 'f-guild', label: 'Guild', levels: [{ id: 'r-1', label: 'Initiate' }] }],
    };
    const value = { ...unnamed('standing'), id: 'f-guild' };
    const read = async (anyLevel) => {
      const { target } = await mountRow({ kinds: ['standing'] }, value, {
        catalogue,
        labels: { anyLevel },
      });
      const [first] = selectOptionLabels(target, LEVEL);
      harness.remount();
      return first;
    };
    assert.equal(await read('No rank needed'), 'No rank needed');
    assert.equal(await read(''), rendered(`${R}.AnyLevel`));
  });
});
