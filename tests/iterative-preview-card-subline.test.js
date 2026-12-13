/**
 * The Preview action card's sub-line (costs, then whether it rolls and at what DC) and its keyed
 * effect line, which names the one counter that varies and appends what every outcome shares.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { startDryRunStep } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { atLeast } from './helpers/iterativeAttemptFixtures.js';
import { RELATIVE_ROUTED_CHECK, ROUTED_CHECK } from './helpers/iterativeCommandWorld.js';
import {
  action,
  card,
  effect,
  library,
  oneStep,
  preview,
  system,
} from './helpers/iterativePreviewWorld.js';
import { createKeyedI18n, localized, localizedIn, rendered } from './helpers/localizedCopy.js';

installFoundryUtilsEnv();

const KEYED = createKeyedI18n();
const keyed = (key, data) => (data ? KEYED.format(key, data) : KEYED.localize(key));
const SLOTTED = createKeyedI18n({ fillSlots: true });
const slotted = (key, data) => (data ? SLOTTED.format(key, data) : SLOTTED.localize(key));
const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
const CARD = 'FABRICATE.App.Journal.Iterative.Card';
const CHIP = 'FABRICATE.App.Journal.Iterative.Chip';
const EFFECT = 'FABRICATE.Admin.Manager.Iterative';
const LIST = 'FABRICATE.App.Journal.Iterative.List';

const relative = (extra = {}) => ({ ...structuredClone(RELATIVE_ROUTED_CHECK), ...extra });
const UNDER = { product: 'sum', direction: 'under', target: { source: 'fixed' } };
const COUNT = {
  product: 'count',
  pool: { die: 10, base: '6', threshold: '8', required: 2 },
};

/** The ready card `id` of a library holding only `actions`, over `routed`. */
const cardOf = (actions, routed = relative(), options = {}) => {
  const lib = library();
  lib.actions = actions;
  const world = preview(oneStep(), { localize: slotted, sys: system(lib, routed), ...options });
  return card(world.startModel(startDryRunStep(world.dryRun)), actions[0].id);
};
const rolls = (extra = {}) => action('only', { check: 'roll', ...extra });
const cost = (amount) => [{ id: 'burn', counterId: 'fuel', amount }];
const costNote = (...pairs) => {
  const items = pairs.map(([counter, amount]) =>
    rendered(`${PREVIEW}.CardCost`, { counter, amount })
  );
  return rendered(`${PREVIEW}.CardCosts`, {
    costs: items.reduce((first, next) => rendered(`${LIST}.Comma`, { first, next })),
  });
};
const outcome = (name, changes) => rendered(`${PREVIEW}.EffectOutcome`, { outcome: name, changes });
const single = (values) => rendered(`${PREVIEW}.EffectSingle`, { counter: 'Heat', values });
const noCost = rendered(`${CARD}.NoCost`);
const rollsDc = (dc) => rendered(`${PREVIEW}.CardRollsDc`, { dc });
const rollsCheck = (check) => rendered(`${CARD}.Rolls`, { check });
const crafting = rendered(`${CARD}.CheckName`);
const sub = (cost, check) => `${cost} · ${check}`;

describe('the sub-line', () => {
  it('names the costs paid and the difficulty the action rolls', () => {
    assert.equal(
      cardOf([rolls({ costs: cost('3') })]).note,
      sub(costNote(['Fuel', '3']), rollsDc('10'))
    );
    assert.equal(cardOf([rolls()]).note, sub(noCost, rollsDc('10')));
  });

  it('reads the difficulty of the action’s own plan, not the check’s default', () => {
    const hard = rolls({ difficulty: { tierId: 'tier-hard' } });
    assert.equal(cardOf([hard]).note, sub(noCost, rollsDc('18')));
  });

  it('reads a roll-under check as "Rolls under", never a DC', () => {
    const note = cardOf([rolls()], relative({ evaluation: UNDER })).note;
    assert.equal(note, sub(noCost, rendered(`${PREVIEW}.CardRollsUnder`, { dc: '10' })));
  });

  it('keeps "Rolls the {check}" for a count pool, named when the check has a name', () => {
    const counted = relative({ evaluation: COUNT });
    assert.equal(cardOf([rolls()], counted).note, sub(noCost, rollsCheck(crafting)));
    const named = relative({ evaluation: COUNT, name: 'Smithing check' });
    assert.equal(cardOf([rolls()], named).note, sub(noCost, rollsCheck('Smithing check')));
  });

  it('falls back to the check’s name where the plan reads no difficulty', () => {
    const routed = { ...ROUTED_CHECK, name: 'Smithing check' };
    const note = cardOf([rolls()], routed, { unusable: ['only'] }).note;
    assert.equal(note, sub(noCost, rollsCheck('Smithing check')));
    assert.equal(
      cardOf([rolls()], structuredClone(ROUTED_CHECK), { unusable: ['only'] }).note,
      sub(noCost, rollsCheck(crafting)),
      'the default name while the routed check has none'
    );
  });

  it('leads with a hazard that holds, before the costs, in the danger tone', () => {
    const holds = effect('hiss', 'heat', '1', { combine: 'all', rules: [atLeast('heat', 0)] });
    const read = cardOf([rolls({ costs: cost('3'), effects: [holds] })], relative(), {
      localize: keyed,
    });
    const hazard = localized('FABRICATE.App.Journal.Iterative.Card.HazardAtLeast', {
      counter: 'Heat',
      value: 0,
      threshold: 0,
      effects: localized('FABRICATE.App.Journal.Iterative.Chip.Add', {
        counter: 'Heat',
        amount: '1',
      }),
    });
    const costs = localized(`${PREVIEW}.CardCosts`, {
      costs: localized(`${PREVIEW}.CardCost`, { counter: 'Fuel', amount: 3 }),
    });
    assert.equal(
      read.note,
      [hazard, costs, localized(`${PREVIEW}.CardRollsDc`, { dc: 10 })].join(' · ')
    );
    assert.equal(read.card.noteTone, 'danger');
  });

  it('lists several costs in order, comma-joined', () => {
    const costs = [
      { id: 'warm', counterId: 'heat', amount: '5', needsEnough: false },
      { id: 'burn', counterId: 'fuel', amount: '3' },
    ];
    assert.equal(
      cardOf([rolls({ costs })]).note,
      sub(costNote(['Heat', '5'], ['Fuel', '3']), rollsDc('10'))
    );
  });

  it('does not lead with a hazard that does not hold, and stays muted', () => {
    const hazard = effect('hiss', 'heat', '1', { combine: 'all', rules: [atLeast('heat', 99)] });
    const read = cardOf([rolls({ costs: cost('3'), effects: [hazard] })]);
    assert.equal(read.note, sub(costNote(['Fuel', '3']), rollsDc('10')));
    assert.equal(read.card.noteTone, 'muted');
  });

  it('shows the disabled reason, not the costs, for a cost the piece cannot pay', () => {
    const read = cardOf([rolls({ costs: cost('99') })], relative(), { localize: keyed });
    const [{ key, data }] = localizedIn(read.note);
    assert.equal(key, 'FABRICATE.App.Journal.Iterative.Card.Short');
    assert.deepEqual([data.counter, data.amount], ['Fuel', 99]);
    assert.equal(typeof data.value, 'number');
    assert.equal(read.card.enabled, false);
  });
});

describe('the keyed effect line', () => {
  const success = (...ids) => ({ combine: 'all', success: true, checkOutcomeIds: ids });
  const lineOf = (effects) => cardOf([rolls({ effects })]).effect.line;

  it('appends what every outcome shares after the one counter that varies', () => {
    const line = lineOf([
      effect('grow', 'heat', '5', success('hit', 'great')),
      effect('wear', 'fuel', '1', { combine: 'all' }, 'subtract'),
    ]);
    const wear = rendered(`${CHIP}.Subtract`, { counter: 'Fuel', amount: '1' });
    assert.equal(line, rendered(`${LIST}.Comma`, { first: single('0 / +5 / +5'), next: wear }));
  });

  it('keys the amounts with a zero reading where an outcome changes nothing', () => {
    const line = lineOf([
      effect('small', 'heat', '5', success('hit')),
      effect('big', 'heat', '10', success('great')),
    ]);
    assert.equal(line, single('0 / +5 / +10'));
  });

  it('names every outcome when two counters vary', () => {
    const line = lineOf([
      effect('grow', 'heat', '5', success('hit', 'great')),
      effect('wear', 'fuel', '1', { combine: 'all', success: false }, 'subtract'),
    ]);
    const chip = (op, counter, amount) => rendered(`${CHIP}.${op}`, { counter, amount });
    assert.equal(
      line,
      [
        outcome('Miss', chip('Subtract', 'Fuel', '1')),
        outcome('Hit', chip('Add', 'Heat', '5')),
        outcome('Great', chip('Add', 'Heat', '5')),
      ].join(' · ')
    );
  });

  it('keeps the counted form of a refused action', () => {
    const gated = rolls({
      availability: { combine: 'all', rules: [atLeast('heat', 99)] },
      effects: [effect('grow', 'heat', '5', success('hit', 'great'))],
    });
    const addFive = rendered(`${EFFECT}.EffectSummaryAdd`, { counter: 'Heat', amount: '5' });
    const grows = `${addFive} · ${rendered(`${EFFECT}.WhenMany`, { count: '2' })}`;
    assert.equal(
      cardOf([gated]).effect.line,
      [
        outcome('Miss', rendered(`${PREVIEW}.NoChange`)),
        outcome('Hit', grows),
        outcome('Great', grows),
      ].join(' · ')
    );
  });
});
