/**
 * The read side of a result All-of Alternative: the output rows and their signature, the award
 * face's projection and tile, the recipe library's produce rows, and the interim editor edits.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { installKeyedI18n, localized } from './helpers/localizedCopy.js';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => crypto.randomUUID(), getProperty: () => undefined } },
});

const { resultOutputRows, resultSignature } =
  await import('../src/ui/presenters/resultOutputRows.js');
const { awardChoiceFields } = await import('../src/ui/presenters/runAwardChoiceProjection.js');
const { awardSlot, unclaimableText } = await import('../src/ui/presenters/awardChoiceRows.js');
const { ALL_OF_GLYPH, allOfName, allOfSpokenName } =
  await import('../src/ui/presenters/allOfLabel.js');
const { buildRecipeProduceRows } = await import('../src/ui/model/recipeBrowserModel.js');
const { groupProblems, withoutAlternative } =
  await import('../src/ui/svelte/components/resultGroupEdits.js');

let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n();
});
after(() => restoreI18n?.());

const COMPONENTS = [
  { id: 'ingot', name: 'Iron Ingot', img: 'ingot.webp' },
  { id: 'gem', name: 'Ruby', img: 'gem.webp' },
];
const row = (id, componentId, quantity = 1) => ({ id, componentId, quantity });
const bundle = (rows = [row('b1', 'ingot', 2), row('b2', 'gem')]) => ({ id: 'kit', allOf: rows });
const group = (alternatives) => ({ id: 'pick', alternatives });

const describeCtx = () => ({
  system: { id: 'sys', components: COMPONENTS },
  currencyUnits: () => [],
  taughtName: () => null,
  localize: (key, data) => globalThis.game.i18n.format(key, data),
});

describe('resultOutputRows', () => {
  it('draws an All-of member as one row naming its rows and counting its rewards', () => {
    const [groupRow] = resultOutputRows(
      [{ results: [group([bundle(), row('g', 'gem')])] }],
      describeCtx()
    );
    const [all] = groupRow.members;
    assert.equal(all.kind, 'allOf');
    assert.equal(all.glyph, ALL_OF_GLYPH);
    assert.equal(all.name, allOfName(['Iron Ingot', 'Ruby']));
    assert.equal(all.amountText, localized('FABRICATE.Labels.AllOfRewards', { count: 2 }));
    assert.deepEqual(
      all.parts.map((part) => part.qty),
      [2, 1]
    );
  });

  it('signs an All-of by its rows, whatever their order', () => {
    const forward = resultSignature([{ results: [group([bundle(), row('g', 'gem')])] }]);
    const reversed = bundle([row('b2', 'gem'), row('b1', 'ingot', 2)]);
    const backward = resultSignature([{ results: [group([reversed, row('g', 'gem')])] }]);
    const flat = resultSignature([
      { results: [group([row('b1', 'ingot', 2), row('b2', 'gem'), row('g', 'gem')])] },
    ]);
    assert.equal(forward, backward);
    assert.notEqual(forward, flat);
  });
});

/** A run owing `alternatives`, projected with `reasons` naming each blocked row by id. */
function projected(alternatives, reasons = {}, { count = 2, awardStrategy = 'upTo' } = {}) {
  const choice = { choiceId: 'pick', awardStrategy, count, alternatives };
  const run = { steps: [{ pendingAwardChoices: [choice] }] };
  const fields = awardChoiceFields({
    run,
    actions: {},
    owner: true,
    entitled: true,
    authority: null,
    describe: describeCtx(),
    claimability: () => (member) => reasons[member.id] ?? null,
  });
  return fields.awardChoices[0];
}

describe('the award face', () => {
  it('projects an All-of with its named rows and the reason its first blocked row gives', () => {
    const choice = projected([bundle(), row('g', 'gem')], { b2: 'componentMissing' });
    const [all] = choice.alternatives;
    assert.equal(all.kind, 'allOf');
    assert.equal(all.name, allOfName(['Iron Ingot', 'Ruby']));
    assert.equal(all.spokenName, allOfSpokenName(['Iron Ingot', 'Ruby']));
    assert.deepEqual(
      all.rows.map(({ id, unclaimable }) => [id, unclaimable]),
      [
        ['b1', null],
        ['b2', 'componentMissing'],
      ]
    );
    assert.equal(all.unclaimable, 'componentMissing');
    assert.equal(all.blockingName, 'Ruby');
    assert.equal(choice.ceiling, 2, 'the All-of counts as one alternative');
  });

  it('draws an All-of as one tile: the glyph, the reward count and the blocking row named', () => {
    const localize = (key, data) => globalThis.game.i18n.format(key, data);
    const choice = projected([bundle(), row('g', 'gem')], { b2: 'componentMissing' });
    const [tile] = awardSlot(choice, [], localize).alternatives;
    const pip = localized('FABRICATE.Labels.AllOfRewards', { count: 2 });
    assert.equal(tile.icon, ALL_OF_GLYPH);
    assert.equal(tile.pip, pip);
    assert.equal(tile.disabled, true);
    assert.equal(tile.reading, unclaimableText('componentMissing', 'Ruby', localize));
    assert.equal(
      tile.label,
      localized('FABRICATE.App.Journal.AwardChoice.TileLabel', {
        name: allOfSpokenName(['Iron Ingot', 'Ruby']),
        amount: pip,
      })
    );
  });

  it('holds the up-to ceiling with an All-of picked as one', () => {
    const localize = (key, data) => globalThis.game.i18n.format(key, data);
    const choice = projected([bundle(), row('g', 'gem'), row('h', 'ingot')]);
    const slot = awardSlot(choice, ['kit', 'g'], localize);
    assert.deepEqual(
      slot.alternatives.map((tile) => [tile.id, tile.disabled]),
      [
        ['kit', false],
        ['g', false],
        ['h', true],
      ]
    );
  });
});

describe('the recipe library', () => {
  it('lists an All-of member as one produce row naming its rows', () => {
    const recipe = {
      id: 'r',
      resultGroups: [{ id: 'rg', results: [group([bundle(), row('g', 'gem')])] }],
    };
    const [groupRow] = buildRecipeProduceRows(recipe, { componentOptions: COMPONENTS });
    const [all, gem] = groupRow.members;
    assert.deepEqual([all.kind, all.icon], ['allOf', ALL_OF_GLYPH]);
    assert.equal(all.name, allOfName(['Iron Ingot', 'Ruby']));
    assert.equal(all.amountLabel, localized('FABRICATE.Labels.AllOfRewards', { count: 2 }));
    assert.equal(gem.name, 'Ruby');
  });
});

describe('the interim editor edits', () => {
  it('counts an All-of as one alternative', () => {
    assert.ok(groupProblems(group([bundle()])).includes('tooFew'));
    assert.ok(!groupProblems(group([bundle(), row('g', 'gem')])).includes('tooFew'));
  });

  it('unwraps a group left with its All-of into the All-of rows, never an All-of', () => {
    const ranged = { ...bundle(), selectionRange: { from: 1, to: 3 } };
    const unwrapped = withoutAlternative(
      { ...group([ranged, row('g', 'gem')]), chooser: 'rolled' },
      1
    );
    assert.deepEqual(unwrapped, bundle().allOf);
    const kept = withoutAlternative(group([bundle(), row('g', 'gem'), row('h', 'ingot')]), 1);
    assert.deepEqual(
      kept.alternatives[0],
      bundle(),
      'a sibling removal leaves the All-of as it was'
    );
  });
});
