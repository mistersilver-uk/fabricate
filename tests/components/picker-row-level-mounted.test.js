/**
 * `PickerRow`'s companion kinds on their consuming side: a `standing` row names a faction and draws
 * its level cell over the faction's ordered `levels`, writing `value.level`, and no amount; an
 * `activity` row names an activity and draws neither. Asserted by hook and key.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { assertClassSet } from '../helpers/classSet.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  KIND_TRIGGER,
  PICKER_ROW_MODULES,
  R,
  click,
  rowMounter,
  type,
  unnamed,
} from '../helpers/pickerRowFixtures.js';
import {
  chooseSelectOption,
  closeSelectPanel,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-row-level-',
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

const LEVELS = [
  { id: 'r-initiate', label: 'Initiate' },
  { id: 'r-master', label: 'Master' },
];
const CATALOGUE = Object.freeze({
  standing: [
    { id: 'f-guild', label: 'Guild', icon: 'fa-solid fa-handshake', levels: LEVELS },
    { id: 'f-crown', label: 'Crown', icon: 'fa-solid fa-handshake' },
  ],
  activity: [{ id: 'a-hunt', label: 'The hunt', icon: 'fa-solid fa-flag-checkered' }],
});
const CONTRACT = { kinds: ['standing', 'activity'] };
const LEVEL = '[data-recipe-option-level]';
const NONE = '__unchanged__';
const guild = { ...unnamed('standing'), id: 'f-guild' };
const mountContract = (value, extra = {}) =>
  mountRow(CONTRACT, value, { catalogue: CATALOGUE, ...extra });

describe('PickerRow: a consumed standing carries an optional level and no amount', () => {
  it('lists the two companion kinds last, and draws the faction’s levels after no level', async () => {
    const { target } = await mountContract(guild);
    assert.deepEqual(selectOptionValues(target, KIND_TRIGGER), ['standing', 'activity']);
    closeSelectPanel(target, KIND_TRIGGER);
    assert.ok(!target.querySelector('[data-stepper-input]'), 'a consumed standing counts nothing');
    assert.deepEqual(selectOptionValues(target, LEVEL), [NONE, ...LEVELS.map(({ id }) => id)]);
    const trigger = target.querySelector(LEVEL);
    assert.equal(trigger.getAttribute('aria-label'), rendered(`${R}.LevelFor`, { name: 'Guild' }));
    assertClassSet(
      trigger.closest('.manager-recipe-option-level'),
      'fabricate-picker fabricate-select manager-recipe-option-level manager-travel-picker'
    );
  });

  it('writes the chosen level, and none takes it off', async () => {
    const { target, applied } = await mountContract(guild);
    chooseSelectOption(target, LEVEL, 'r-master');
    assert.deepEqual(await applied('level'), { ...guild, level: 'r-master' });
    chooseSelectOption(target, LEVEL, NONE);
    assert.deepEqual(await applied('none'), { ...guild, level: undefined });
  });

  it('drops a held level with its faction, and draws none for a faction without levels', async () => {
    const start = { ...guild, level: 'r-initiate' };
    const { target, applied } = await mountContract(start);
    await click(target.querySelector('[data-recipe-option-clear]'));
    assert.deepEqual(await applied('clear'), { ...start, id: '', level: undefined });
    assert.ok(!target.querySelector(LEVEL), 'an unnamed row has no level to rank');
    await type(target.querySelector('[data-recipe-option-search]'), 'cro');
    await click(target.ownerDocument.querySelector('[data-recipe-option-suggestion="f-crown"]'));
    assert.equal((await applied('crown')).id, 'f-crown');
    assert.ok(!target.querySelector(LEVEL), 'a faction without levels draws no cell');
  });

  it('names the cell from the caller’s levelLabel, filling the faction', async () => {
    const { target } = await mountContract(guild, { levelLabel: 'Rank in {name}' });
    assert.equal(target.querySelector(LEVEL).getAttribute('aria-label'), 'Rank in Guild');
  });

  it('a signed standing is the awarding side, so it draws its amount and no level', async () => {
    const { target } = await mountContract(guild, { amount: { format: 'signed' } });
    assert.ok(!target.querySelector(LEVEL));
    assert.ok(Boolean(target.querySelector('[data-stepper-input]')));
  });
});

describe('PickerRow: an activity names its subject and nothing more', () => {
  it('draws no amount and no level, tinted in its own tone once named', async () => {
    const { target } = await mountContract({ ...unnamed('activity'), id: 'a-hunt' });
    assert.ok(!target.querySelector('[data-stepper-input]'));
    assert.ok(!target.querySelector(LEVEL));
    assertClassSet(
      target.querySelector('.manager-recipe-option-lead'),
      'manager-recipe-option-lead is-activity'
    );
  });

  it('searches activities in their own words', async () => {
    const { target } = await mountContract(unnamed('activity'));
    const search = target.querySelector('[data-recipe-option-search]');
    assert.equal(search.getAttribute('aria-label'), rendered(`${R}.ActivitySearchPlaceholder`));
  });
});

describe('PickerRow: a level leaves with its kind, and keeps a numeric id', () => {
  it('drops a held level when the row takes another kind', async () => {
    const start = { ...guild, level: 'r-master' };
    const { target, applied } = await mountContract(start);
    chooseSelectOption(target, KIND_TRIGGER, 'activity');
    const next = await applied('retype');
    assert.equal(next.kind, 'activity');
    assert.ok(Object.hasOwn(next, 'level'), 'the level key is written, so a merge drops it');
    assert.equal(next.level, undefined);
  });

  it('holds a numeric level id and writes a chosen one back as a number', async () => {
    const numbered = {
      standing: [
        {
          id: 'f-guild',
          label: 'Guild',
          levels: [
            { id: 1, label: 'One' },
            { id: 2, label: 'Two' },
          ],
        },
      ],
    };
    const start = { ...guild, level: 1 };
    const { target, applied } = await mountRow(CONTRACT, start, { catalogue: numbered });
    assert.equal(selectTriggerText(target, LEVEL), 'One', 'the held numeric level shows');
    chooseSelectOption(target, LEVEL, '2');
    assert.deepEqual(await applied('numeric'), { ...start, level: 2 });
  });
});

describe('PickerRow: a faction or activity no longer held draws the missing face', () => {
  for (const [kind, key] of [
    ['standing', 'MissingFaction'],
    ['activity', 'MissingActivity'],
  ]) {
    it(`a ${kind} id the catalogue lacks reads ${key}, described by its hint`, async () => {
      const { target } = await mountContract({ ...unnamed(kind), id: 'gone' });
      const face = target.querySelector('[data-recipe-option-missing="gone"]');
      assert.ok(face, 'the missing face, not an empty search');
      const tag = face.querySelector('.manager-recipe-req-tag');
      assert.equal(tag.textContent, rendered(`${R}.${key}`));
      assert.equal(tag.title, rendered(`${R}.${key}Hint`));
      assert.ok(!target.querySelector('[data-recipe-option-search]'));
    });
  }
});
