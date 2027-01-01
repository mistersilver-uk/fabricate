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
const { awardSlot, claimedNames, unclaimableText } =
  await import('../src/ui/presenters/awardChoiceRows.js');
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
const bounty = { id: 'b3', kind: 'currency', unit: 'gp', quantity: 12, label: 'Guild bounty' };
const [INGOT, GEM] = COMPONENTS.map((component) => component.name);
/** The bundle's rows as each is named with its amount. */
const BUNDLE_PARTS = [`${INGOT} ×2`, `${GEM} ×1`];
const BOUNTY_PART = `${bounty.label} ${bounty.quantity} ${bounty.unit}`;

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
    assert.equal(all.name, allOfName(BUNDLE_PARTS));
    assert.equal(all.amountText, localized('FABRICATE.Labels.AllOfRewards', { count: 2 }));
    assert.deepEqual(
      all.parts.map((part) => [part.name, part.qty]),
      [
        [INGOT, 2],
        [GEM, 1],
      ]
    );
  });

  it('names a credit row of an All-of with its amount and unit', () => {
    const [groupRow] = resultOutputRows(
      [{ results: [group([bundle([row('b1', 'ingot', 2), bounty]), row('g', 'gem')])] }],
      describeCtx()
    );
    assert.equal(groupRow.members[0].name, allOfName([BUNDLE_PARTS[0], BOUNTY_PART]));
  });

  it('reads a credit with no label as its amount, without the unit twice', () => {
    const { label: _label, ...coins } = bounty;
    const [groupRow] = resultOutputRows(
      [{ results: [group([bundle([row('b1', 'ingot', 2), coins]), row('g', 'gem')])] }],
      describeCtx()
    );
    assert.equal(groupRow.members[0].name, allOfName([`${INGOT} ×2`, '12 gp']));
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
    const other = resultSignature([
      { results: [group([bundle([row('b1', 'ingot', 3), row('b2', 'gem')]), row('g', 'gem')])] },
    ]);
    assert.notEqual(forward, other, 'a different row amount signs differently');
    const ranged = { ...bundle(), selectionRange: { from: 1, to: 3 } };
    const rolled = resultSignature([{ results: [group([ranged, row('g', 'gem')])] }]);
    assert.notEqual(forward, rolled, 'a ranged All-of signs differently from an unranged one');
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
    assert.equal(all.name, allOfName(['Iron Ingot', 'Ruby']), 'the caption names rows only');
    assert.deepEqual(
      all.rows.map(({ id, quantity, unclaimable }) => [id, quantity, unclaimable]),
      [
        ['b1', 2, null],
        ['b2', 1, 'componentMissing'],
      ]
    );
    assert.equal(all.unclaimable, 'componentMissing');
    assert.equal(all.blockingName, 'Ruby');
    assert.equal(choice.ceiling, 2, 'the All-of counts as one alternative');
  });

  it('names the first blocked row when every row is blocked', () => {
    const choice = projected([bundle(), row('g', 'gem')], {
      b1: 'currencyDisabled',
      b2: 'componentMissing',
    });
    const [all] = choice.alternatives;
    assert.equal(all.unclaimable, 'currencyDisabled');
    assert.equal(all.blockingName, INGOT);
  });

  it("asks the settle about an All-of none of whose rows blocks, so an empty one reads 'other'", () => {
    const empty = { id: 'empty', allOf: [] };
    const [all] = projected([empty, row('g', 'gem')], { empty: 'other' }).alternatives;
    assert.equal(all.unclaimable, 'other');
  });

  it('lists a claimed All-of as each of its rows with its amount, in pick order', () => {
    const localize = (key, data) => globalThis.game.i18n.format(key, data);
    const choice = projected([bundle([row('b1', 'ingot', 2), bounty]), row('g', 'gem')]);
    assert.deepEqual(claimedNames(choice, ['kit', 'g'], localize), [
      BUNDLE_PARTS[0],
      BOUNTY_PART,
      BUNDLE_PARTS[1],
    ]);
  });

  it('lists a claimed credit with no label as its amount alone', () => {
    const coins = { kind: 'currency', name: 'gp', amountText: '12 gp' };
    const choice = { alternatives: [{ id: 'coins', ...coins }] };
    assert.deepEqual(claimedNames(choice, ['coins'], localized), ['12 gp']);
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
    assert.equal(tile.name, allOfName(['Iron Ingot', 'Ruby']), 'the caption names rows only');
    assert.equal(tile.wrapperProps.title, allOfName(BUNDLE_PARTS));
    assert.equal(
      tile.label,
      localized('FABRICATE.App.Journal.AwardChoice.TileLabel', {
        name: allOfSpokenName(BUNDLE_PARTS),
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
    assert.equal(all.name, allOfName(BUNDLE_PARTS));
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
