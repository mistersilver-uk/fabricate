/**
 * A result All-of Alternative awarded as one unit: each draw or pick of it awards every row once,
 * the strategies count it as one alternative, and a pending one persists, reads back and settles
 * only while every row is claimable.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { memberUnclaimableReason } from '../src/systems/awardChoiceSettle.js';
import {
  awardRoutedResults,
  choiceCeiling,
  groupEvidenceFields,
  owesClaimablePick,
  pendingAwardChoiceRecord,
} from '../src/systems/choiceGroupAward.js';

import { coin, craftWithGroup, gem, lore } from './helpers/choiceGroupWorld.js';
import { scriptedFormulaRoll } from './helpers/scriptedFormulaRoll.js';

const bundle = (rows = [gem({ id: 'b-gem' }), coin({ id: 'b-coin' })], extra = {}) => ({
  id: 'bundle',
  allOf: rows,
  ...extra,
});

const crafter = { getRollData: () => ({}) };

async function award(group, script) {
  const roll = scriptedFormulaRoll(script);
  const awarded = [];
  const answer = await awardRoutedResults([{ id: 'set', results: [group] }], {
    actor: crafter,
    Roll: roll.Roll,
    awardOne: async (result, carrier) => {
      awarded.push([result.id, carrier?.id ?? null]);
    },
  });
  return { ...answer, awarded };
}

test('two draws with repeats landing on an All-of award each row twice', async () => {
  const group = {
    id: 'loot',
    chooser: 'rolled',
    awardStrategy: 'upTo',
    awardCount: 2,
    withReplacement: true,
    selectionFormula: '1d10',
    alternatives: [
      bundle(undefined, { selectionRange: { from: 1, to: 5 } }),
      gem({ selectionRange: { from: 6, to: 10 } }),
    ],
  };
  const { awarded, groupAwards } = await award(group, { '1d10': [2, 4] });
  assert.deepEqual(awarded, [
    ['b-gem', 'loot'],
    ['b-coin', 'loot'],
    ['b-gem', 'loot'],
    ['b-coin', 'loot'],
  ]);
  assert.deepEqual(
    groupAwards[0].selections.map((selection) => selection.alternativeId),
    ['bundle', 'bundle']
  );
});

test('without repeats a drawn All-of leaves the ladder as one rung', async () => {
  const group = {
    id: 'loot',
    chooser: 'rolled',
    awardStrategy: 'upTo',
    awardCount: 5,
    selectionFormula: '1d10',
    alternatives: [
      bundle(undefined, { selectionRange: { from: 1, to: 5 } }),
      { ...lore, selectionRange: { from: 11, to: 12 } },
      gem({ selectionRange: { from: 6, to: 10 } }),
    ],
  };
  const { awarded, groupAwards } = await award(group, { '1d10': [1, 1, 1] });
  assert.equal(groupAwards[0].selections.length, 3, 'three alternatives, so three draws');
  assert.equal(awarded.length, 4, 'the All-of awarded its two rows, the others one each');
});

test('a player choice snapshots the All-of with its rows and counts it as one pick', async () => {
  const group = {
    id: 'pick',
    awardStrategy: 'upTo',
    awardCount: 3,
    alternatives: [bundle(), lore],
  };
  const { pendingAwardChoices, awarded } = await award(group, {});
  assert.deepEqual(awarded, [], 'nothing is awarded until the player picks');
  const [choice] = pendingAwardChoices;
  assert.deepEqual(choice.alternatives[0], {
    id: 'bundle',
    allOf: [gem({ id: 'b-gem' }), coin({ id: 'b-coin' })],
  });
  assert.equal(choiceCeiling(choice), 2, 'two alternatives, whatever the All-of holds');
  assert.equal(choiceCeiling({ ...choice, awardStrategy: 'anyOne' }), 1);
});

test('a pending All-of reads back unchanged, and an older pending record still reads', () => {
  const choice = { choiceId: 'pick', count: 1, alternatives: [bundle(), lore] };
  const read = pendingAwardChoiceRecord(JSON.parse(JSON.stringify(choice)));
  assert.deepEqual(read.alternatives, choice.alternatives);
  const older = { choiceId: 'old', count: 1, alternatives: [gem(), lore] };
  const { pendingAwardChoices } = groupEvidenceFields({ pendingAwardChoices: [older] });
  assert.deepEqual(pendingAwardChoices[0].alternatives, older.alternatives);
});

const pickBundle = (rows = bundle().allOf) => ({ id: 'pick', alternatives: [bundle(rows), lore] });

test('a persisted pending All-of settles with every row awarded once', async () => {
  const { record, gp, settled, owedBefore } = await craftWithGroup(pickBundle(), {
    act: async ({ execute, settle, engine, run, actor }) => {
      await execute();
      const read = groupEvidenceFields(run().steps[0]);
      assert.deepEqual(read.pendingAwardChoices[0].alternatives[0].allOf.length, 2);
      const owed = owesClaimablePick(run(), () => engine.awardChoiceClaimability(run(), actor));
      return { owedBefore: owed, settled: await settle(['bundle']) };
    },
  });
  assert.equal(owedBefore, true, 'the All-of holds the next stage while claimable');
  assert.equal(settled.success, true, settled.message);
  assert.equal(gp, 4, 'the currency row was credited once');
  const [step] = record.steps;
  assert.deepEqual(step.currencyCredits, [
    { resultId: 'pick', alternativeId: 'b-coin', unit: 'gp', amount: 3, unitName: 'gp' },
  ]);
  const created = step.createdResults.at(-1);
  assert.equal(created.resultRowId, 'outputs-0:pick:1:b-gem');
  assert.equal(created.quantity, 2);
  assert.deepEqual(step.groupAwards.at(-1).selections, [{ alternativeId: 'bundle' }]);
});

test('an unclaimable row blocks the All-of claim and is the reason it states', async () => {
  const rows = [gem({ id: 'b-gem' }), coin({ id: 'b-coin', unit: 'mark' })];
  const { refused, reason } = await craftWithGroup(pickBundle(rows), {
    midRun: true,
    act: async ({ execute, settle, engine, run, actor }) => {
      await execute();
      const unclaimable = engine.awardChoiceClaimability(run(), actor);
      const [owed] = run().steps[0].pendingAwardChoices;
      return {
        reason: [unclaimable(owed.alternatives[0]), unclaimable(owed.alternatives[0].allOf[1])],
        refused: await settle(['bundle']),
      };
    },
  });
  assert.equal(refused.success, false);
  assert.equal(refused.code, 'AWARD_PICK_UNCLAIMABLE');
  assert.ok(reason[0] !== null);
  assert.equal(reason[0], reason[1], 'the All-of answers its blocking row');
});

test('a row amount that cannot be rolled is refused in the settle pre-flight', async () => {
  const rows = [gem({ id: 'b-gem', quantityFormula: '1d6' }), coin({ id: 'b-coin' })];
  const extremes = {};
  const { refused, gp, counts } = await craftWithGroup(pickBundle(rows), {
    script: { '1d6': [4] },
    extremes,
    act: async ({ execute, settle, run }) => {
      await execute();
      extremes['1d6'] = [NaN, NaN];
      const answer = await settle(['bundle']);
      assert.equal(run().awardChoiceJournal, undefined, 'nothing was planned');
      return { refused: answer };
    },
  });
  assert.equal(refused.success, false);
  assert.equal(refused.code, 'AWARD_CHOICE_REFUSED');
  assert.equal(counts['1d6'], undefined, 'refused before anything was rolled');
  assert.equal(gp, 1, 'no row was credited');
});

test('a rolled All-of draw records each row under its carrier', async () => {
  const group = {
    id: 'loot',
    chooser: 'rolled',
    selectionFormula: '1d10',
    alternatives: [
      bundle(undefined, { selectionRange: { from: 1, to: 5 } }),
      gem({ selectionRange: { from: 6, to: 10 } }),
    ],
  };
  const { record, gp } = await craftWithGroup(group, { script: { '1d10': [3] } });
  const [step] = record.steps;
  assert.equal(gp, 4);
  assert.deepEqual(step.currencyCredits, [
    { resultId: 'loot', alternativeId: 'b-coin', unit: 'gp', amount: 3, unitName: 'gp' },
  ]);
  assert.equal(step.createdResults.at(-1).resultRowId, 'outputs-0:loot:1:b-gem');
  assert.deepEqual(step.groupAwards[0].selections, [
    { alternativeId: 'bundle', roll: { formula: '1d10', total: 3 } },
  ]);
});

test('an All-of with no rows is never claimable, so it cannot settle as an empty pick', () => {
  assert.equal(memberUnclaimableReason({ id: 'empty', allOf: [] }, {}), 'other');
});
