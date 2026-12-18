/**
 * The Choose one band presenter over the engine's own report: one stage fixture feeds both, so a
 * frame reads short exactly when the craft refuses it. Also the rail slots a band routes, and Pick
 * for me leaving every band on its pick.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  NAMES,
  STAGE_GROUPS,
  STAGE_ITEMS,
  component,
  deps,
  matchesItem,
  tagged,
} from './helpers/choiceBandFixtures.js';
import { installKeyedI18n, localized } from './helpers/localizedCopy.js';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => crypto.randomUUID(), getProperty: () => undefined } },
  game: { user: { isGM: true }, fabricate: null },
});

const { IngredientSet } = await import('../src/models/IngredientSet.js');
const { buildIngredientChoices, buildIngredientStates } =
  await import('../src/systems/recipeDisplayStates.js');
const { choiceBandFrames, choiceBandReason, bandChoiceAnnouncement } =
  await import('../src/ui/presenters/choiceBandFrames.js');
const { buildRequirementSlots, resolveOpenSlotId, suggestChoiceOverrides } =
  await import('../src/ui/svelte/util/requirementSlots.js');

const BAND = 'FABRICATE.App.Crafting.Band';

let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n();
});
after(() => restoreI18n?.());

function craftabilityFor(groups, overrides = {}) {
  const ingredientSet = IngredientSet.fromJSON({ ingredientGroups: groups });
  const selection = ingredientSet.resolveIngredientSelection(
    STAGE_ITEMS,
    (option, item) => matchesItem(null, option, item),
    { optionOverrides: overrides }
  );
  return {
    canCraft: selection.success,
    ingredientStates: buildIngredientStates(null, deps, ingredientSet, selection, STAGE_ITEMS),
    ingredientChoices: buildIngredientChoices(
      null,
      deps,
      ingredientSet,
      selection,
      STAGE_ITEMS,
      overrides
    ),
  };
}

const choiceOf = (craftability, groupId) =>
  craftability.ingredientChoices.find((choice) => choice.groupId === groupId);
const feetOf = (band) =>
  band.frames.map(({ short, foot, footDetail }) => ({ short, foot, footDetail }));

describe('the band presenter over the engine report', () => {
  const craftability = craftabilityFor(STAGE_GROUPS);
  const first = choiceBandFrames(choiceOf(craftability, 'g-band-1'));
  const second = choiceBandFrames(choiceOf(craftability, 'g-band-2'));

  it('opens each band on the solver pick, read as chosen while it is ready', () => {
    assert.equal(first.chosenId, '0');
    assert.deepEqual(feetOf(first), [
      { short: false, foot: localized(`${BAND}.Chosen`), footDetail: '' },
      {
        short: true,
        foot: localized(`${BAND}.NeedMore`, { count: 2, name: NAMES.sinew }),
        footDetail: '',
      },
    ]);
  });

  it('names a frame short through claims above, and how many they took', () => {
    assert.deepEqual(feetOf(second), [
      {
        short: true,
        foot: localized(`${BAND}.NeedMore`, { count: 1, name: NAMES.steel }),
        footDetail: localized(`${BAND}.UsedAbove`, { count: 6 }),
      },
      {
        short: true,
        foot: localized(`${BAND}.NeedMore`, { count: 2, name: NAMES.bone }),
        footDetail: localized(`${BAND}.UsedAbove`, { count: 3 }),
      },
    ]);
    assert.deepEqual(
      second.frames[1].tiles.map((tile) => [tile.pip, tile.short]),
      [
        ['2/2', false],
        ['0/2', true],
      ]
    );
  });

  it('agrees with the craft: the refused stage carries the chosen short frame reason', () => {
    assert.equal(craftability.canCraft, false);
    assert.equal(
      choiceBandReason(craftability),
      localized(`${BAND}.Reason`, {
        group: choiceOf(craftability, 'g-band-2').groupName,
        need: 1,
        name: NAMES.steel,
        have: 0,
        unit: '',
      })
    );
  });

  it('gives no reason while every chosen frame is ready', () => {
    const ready = craftabilityFor(STAGE_GROUPS.slice(0, 3));
    assert.equal(ready.canCraft, true);
    assert.equal(choiceBandReason(ready), '');
  });

  it('keeps a chosen short frame chosen and names it in the reason', () => {
    const overridden = craftabilityFor(STAGE_GROUPS.slice(0, 3), {
      'g-band-1': { optionIndex: 1 },
    });
    const band = choiceBandFrames(choiceOf(overridden, 'g-band-1'));
    assert.equal(band.chosenId, '1');
    assert.equal(band.frames[1].short, true);
    assert.equal(overridden.canCraft, false);
    assert.ok(choiceBandReason(overridden), 'the craft refuses with a reason');
  });

  it('reads a locked band as chosen and not used', () => {
    const locked = choiceBandFrames(choiceOf(craftability, 'g-band-1'), { locked: true });
    assert.deepEqual(
      locked.frames.map((frame) => frame.foot),
      [localized(`${BAND}.Chosen`), localized(`${BAND}.NotUsed`)]
    );
  });

  it('announces a choice by its frame position and group', () => {
    const choice = choiceOf(craftability, 'g-band-1');
    assert.equal(
      bandChoiceAnnouncement(choice, '1'),
      localized(`${BAND}.Announce`, { n: 2, group: choice.groupName })
    );
  });
});

describe('the rail slots of a band', () => {
  const groups = [
    ...STAGE_GROUPS.slice(0, 3),
    { id: 'g-mixed', options: [component('oak'), tagged('bone')] },
  ];
  const craftability = craftabilityFor(groups);
  const slots = buildRequirementSlots(craftability);
  const slot = (groupId) => slots.find((entry) => entry.groupId === groupId);

  it('draws a band group as a slot that opens nothing and is never a to-do', () => {
    assert.equal(slot('g-band-1').band, true);
    assert.equal(slot('g-band-1').interactive, false);
    assert.equal(slot('g-band-1').slotId, null);
    assert.notEqual(slot('g-band-1').state, 'partial');
    assert.equal(slot('g-mixed').band, false);
  });

  it('never opens or advances onto a band', () => {
    assert.notEqual(resolveOpenSlotId({ slots, scopeKey: 'set' }), 'g-band-1');
  });

  it('leaves every band on its pick when Pick for me suggests', () => {
    const suggested = suggestChoiceOverrides(craftability);
    assert.ok(!Object.hasOwn(suggested, 'g-band-1'), 'the band keeps its current pick');
    assert.ok(Object.hasOwn(suggested, 'g-mixed'), 'a slot group is still filled');
  });
});
