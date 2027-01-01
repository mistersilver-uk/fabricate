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
  VERDICT_CASES,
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

/** `reshape` stands in for a resolver whose selection differs from this one's. */
function craftabilityFor(
  groups,
  overrides = {},
  { items = STAGE_ITEMS, reshape = (selection) => selection, ...currency } = {}
) {
  const ingredientSet = IngredientSet.fromJSON({ ingredientGroups: groups });
  const resolve = (optionOverrides) =>
    reshape(
      ingredientSet.resolveIngredientSelection(
        items,
        (option, item) => matchesItem(null, option, item),
        { optionOverrides, affordCurrency: currency.affordCurrency }
      )
    );
  const selection = resolve(overrides);
  const choices = buildIngredientChoices(null, deps, ingredientSet, selection, items, overrides, {
    affordCurrency: currency.affordCurrency,
    currencyBalance: currency.balance ?? null,
    probe: (groupId, override) => resolve({ ...overrides, [groupId]: override }),
  });
  // Tagged as the manager tags them, so a group offering a choice reads as a choice slot.
  const states = buildIngredientStates(null, deps, ingredientSet, selection, items).map(
    (state) => ({ ...state, hasChoice: choices.some((choice) => choice.groupId === state.groupId) })
  );
  return {
    canCraft: selection.success,
    ingredientStates: states,
    ingredientChoices: choices,
    selection,
  };
}

const choiceOf = (craftability, groupId) =>
  craftability.ingredientChoices.find((choice) => choice.groupId === groupId);
const feetOf = (band) =>
  band.frames.map(({ short, foot, footDetail }) => ({ short, foot, footDetail }));

describe('the band presenter over the engine report', () => {
  // One band the author named, and one with no name of its own.
  const craftability = craftabilityFor(
    STAGE_GROUPS.map((group) => (group.id === 'g-band-1' ? { ...group, name: 'Grip' } : group))
  );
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
      localized(`${BAND}.ReasonUnnamed`, {
        group: '',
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

  it('keeps a locked chosen short frame shortage in words, not colour alone', () => {
    const locked = choiceBandFrames(choiceOf(craftability, 'g-band-2'), { locked: true });
    const shortage = localized(`${BAND}.NeedMore`, { count: 1, name: NAMES.steel });
    assert.equal(locked.frames[0].foot, localized(`${BAND}.Chosen`));
    assert.equal(locked.frames[0].footDetail, shortage);
    assert.equal(locked.frames[0].label, second.frames[0].label, 'the label reads the shortage');
  });

  it('titles a band by the name its author gave it, never by its first option', () => {
    assert.equal(first.title, localized(`${BAND}.TitleNamed`, { group: 'Grip' }));
    assert.equal(second.title, localized(`${BAND}.Title`));
  });

  it('announces a choice by its frame position, and its group when it has a name', () => {
    assert.equal(
      bandChoiceAnnouncement(choiceOf(craftability, 'g-band-1'), '1'),
      localized(`${BAND}.Announce`, { n: 2, group: 'Grip' })
    );
    assert.equal(
      bandChoiceAnnouncement(choiceOf(craftability, 'g-band-2'), '0'),
      localized(`${BAND}.AnnounceUnnamed`, { n: 1 })
    );
  });
});

describe('the rail slots of a band', () => {
  const groups = [...STAGE_GROUPS, { id: 'g-mixed', options: [component('oak'), tagged('bone')] }];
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

  it('reads a short band group short, never partial', () => {
    assert.equal(slot('g-band-2').state, 'short');
    assert.equal(slot('g-band-2').slotId, null);
  });

  it('never opens or advances onto a band, even the first short group', () => {
    const bandsFirst = buildRequirementSlots(
      craftabilityFor([
        STAGE_GROUPS[3],
        { id: 'g-mixed', options: [component('oak'), tagged('bone')] },
      ])
    );
    const opened = resolveOpenSlotId({ slots: bandsFirst, scopeKey: 'set' });
    assert.ok(!['g-band-1', 'g-band-2'].includes(opened), 'no band opens');
    assert.ok(!['g-band-1', 'g-band-2'].includes(resolveOpenSlotId({ slots, scopeKey: 'set' })));
  });

  it('leaves every band on its pick when Pick for me suggests', () => {
    const suggested = suggestChoiceOverrides(craftability);
    assert.ok(!Object.hasOwn(suggested, 'g-band-1'), 'the band keeps its current pick');
    assert.ok(Object.hasOwn(suggested, 'g-mixed'), 'a slot group is still filled');
  });
});

describe('the band presenter agrees with the solver', () => {
  const caseBand = (name, overrides = VERDICT_CASES[name].overrides) => {
    const { groups, items, affordCurrency, balance, reshape } = VERDICT_CASES[name];
    const craftability = craftabilityFor(groups, overrides ?? {}, {
      items,
      affordCurrency,
      balance,
      reshape,
    });
    return { craftability, band: choiceBandFrames(choiceOf(craftability, 'g')) };
  };
  const readings = (band) =>
    band.frames.map((frame) => [frame.short, frame.tiles.map((tile) => tile.short)]);

  it('draws an All-of met through a shared tag stack ready, chosen or not', () => {
    assert.deepEqual(readings(caseBand('tagSharesStack').band)[1], [false, [false, false]]);
    const chosen = caseBand('tagSharesStack', { g: { optionIndex: 1 } });
    assert.equal(chosen.band.chosenId, '1');
    assert.deepEqual(readings(chosen.band)[1], [false, [false, false]]);
    assert.equal(chosen.band.frames[1].foot, localized(`${BAND}.Chosen`));
    assert.equal(choiceBandReason(chosen.craftability), '');
  });

  it('draws a tag part listed first ready once its exact part claims first', () => {
    const { craftability, band } = caseBand('tagListedFirst');
    assert.equal(craftability.canCraft, true);
    assert.deepEqual(readings(band), [
      [true, [true]],
      [false, [false, false]],
    ]);
    assert.deepEqual(
      band.frames[1].tiles.map((tile) => tile.pip),
      ['1/1', '1/1']
    );
  });

  it('draws a coin option the spender affords ready under a fixed coin cost', () => {
    const { craftability, band } = caseBand('coinsAbove');
    assert.equal(craftability.canCraft, true);
    assert.deepEqual(readings(band)[1], [false, [false]]);
    assert.equal(band.frames[1].tiles[0].pip, '15/15');
    assert.equal(choiceBandReason(craftability), '');
  });

  it('draws a refused coin option short in general words, never a zero count', () => {
    const { craftability, band } = caseBand('coinsRefused');
    assert.equal(craftability.canCraft, false);
    assert.deepEqual(readings(band)[1], [true, [true]]);
    assert.equal(band.frames[1].foot, localized(`${BAND}.Short`));
    assert.equal(
      choiceBandReason(craftability),
      localized(`${BAND}.ReasonShortUnnamed`, { group: '' })
    );
  });

  it('draws every frame short in general words when the shortfall names no row', () => {
    const { craftability, band } = caseBand('shortfallNamesNoRow');
    assert.equal(craftability.canCraft, false);
    assert.deepEqual(readings(band), [
      [true, [false]],
      [true, [false]],
    ]);
    assert.equal(band.frames[0].foot, localized(`${BAND}.Short`));
  });

  it('reads a chosen All-of short part off its own row of the resolver shortfall', () => {
    const craftability = craftabilityFor(STAGE_GROUPS, { 'g-band-2': { optionIndex: 1 } });
    const entry = craftability.selection.missingGroups.find(({ group }) => group.id === 'g-band-2');
    const allOf = STAGE_GROUPS.find(({ id }) => id === 'g-band-2').options[1].allOf;
    const row = entry.parts.find(({ ingredient }) => ingredient.match.componentId === 'bone');
    assert.ok(row && allOf.some((part) => part.match.componentId === 'bone'), 'the row is found');
    const tile = choiceBandFrames(choiceOf(craftability, 'g-band-2')).frames[1].tiles[1];
    assert.deepEqual([tile.pip, tile.short], [`${row.have}/${row.need}`, row.have < row.need]);
  });
});

describe('a short foot', () => {
  it('blames claims above only when the stock alone would cover the need', () => {
    const part = { name: 'Oak', have: 2, need: 3, claimedAbove: 1, satisfied: false };
    const band = choiceBandFrames({
      selectedOptionIndex: 1,
      options: [{ optionIndex: 0, satisfied: false, parts: [part] }],
    });
    assert.equal(band.frames[0].foot, localized(`${BAND}.NeedMore`, { count: 2, name: 'Oak' }));
    assert.equal(band.frames[0].footDetail, '');
  });
});
