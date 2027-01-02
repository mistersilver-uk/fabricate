/**
 * Named stages on a progressive check: each character rolls their own stage through the real
 * commands with the check's formula, and the stages combine, summed or averaged, into the one
 * result a progressive check spends down its result list, unrounded.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { evaluatePreparedRunCheck } from '../../src/systems/checkRoll.js';
import { groupGradingFacts } from '../../src/systems/groupCheck/groupRollFacts.js';
import { normalizeOpenGroupCheck } from '../../src/systems/groupCheck/openCheck.js';
import { combineGroupResult } from '../../src/systems/groupCheck/openCheckRulesHelp.js';
import { installCountDice } from '../helpers/countEngineDice.js';
import { countEvaluation } from '../helpers/countFixtures.js';

import {
  OWN,
  PROGRESSIVE_DC,
  PROGRESSIVE_ROLLED,
  SECOND,
  groupCommandWorld,
} from './groupCommandWorld.js';
import { ACTOR, installSumDice, preparedCount, preparedSum } from './groupRollFixtures.js';
import { stage, stagedSettings } from './openCheckFixtures.js';

const PLUS = { id: 'plus', label: 'Plus', expression: '3' };

let world = null;
afterEach(() => {
  world?.restore();
  world = null;
});

/** A progressive world whose stage `a` takes `stageA` modifiers and stage `b` none. */
function progressive({ combine, check = {}, stageA = ['plus'] }) {
  const settings = stagedSettings(['a', 'b'], {
    combine,
    stageModifiers: 'perStage',
    stages: [
      { ...stage('a'), modifierIds: stageA },
      { ...stage('b'), modifierIds: [] },
    ],
  });
  world = groupCommandWorld({
    check,
    record: { settings, asked: [] },
    subject: {
      resolutionMode: 'progressive',
      modifiers: [PLUS],
      policy: { defaultModifierPolicy: 'addAll', defaultModifierIds: ['plus'] },
    },
  });
  return world;
}

const stageRoll = (actorUuid, stageId) =>
  world.prompted('contribute', actorUuid, { contributionKey: `stage:${stageId}` }, () => ({
    confirmed: true,
    rollMode: 'publicroll',
    advantage: 'normal',
  }));

/** Both characters roll a stage, and the record's stage totals in stage order. */
async function bothRoll() {
  for (const [actorUuid, stageId] of [
    [OWN, 'a'],
    [SECOND, 'b'],
  ]) {
    const reply = await stageRoll(actorUuid, stageId);
    assert.equal(reply.success, true, reply.reason);
  }
  const record = world.record();
  const totals = ['a', 'b'].map((id) => {
    const entry = record.contributions.find(({ stageId }) => stageId === id);
    assert.equal(entry.private, false, 'a public stage');
    return entry.total;
  });
  return { record, totals };
}

/** What the progressive check `preparation` spends for the record combined. */
async function spent(record, preparation) {
  const check = normalizeOpenGroupCheck(record);
  const combined = combineGroupResult(check, groupGradingFacts(preparation));
  assert.ok(combined.replacesRoll, combined.refusal);
  const policy = { ...preparation.decisionPolicy, group: combined };
  const result = await evaluatePreparedRunCheck({ ...preparation, decisionPolicy: policy }, ACTOR);
  return { combined: combined.replacesRoll.total, value: result.value };
}

describe('named stages on a progressive check', () => {
  for (const [combine, expected] of [
    ['sum', PROGRESSIVE_ROLLED + 3 + PROGRESSIVE_ROLLED],
    ['average', (PROGRESSIVE_ROLLED + 3 + PROGRESSIVE_ROLLED) / 2],
  ]) {
    it(`record each character’s stage and spend the ${combine}, unrounded`, async () => {
      progressive({ combine });
      const { record, totals } = await bothRoll();
      assert.deepEqual(
        totals,
        [PROGRESSIVE_ROLLED + 3, PROGRESSIVE_ROLLED],
        'each stage rolled the progressive slot with its own modifiers'
      );
      assert.ok(world.calls.formulas.every((formula) => formula.startsWith('1d1 + 24')));
      const dice = installSumDice();
      try {
        const { combined, value } = await spent(record, preparedSum({ kind: 'progressive' }));
        assert.deepEqual([combined, value], [expected, expected]);
      } finally {
        dice.restore();
      }
    });
  }
});

describe('a progressive stage', () => {
  it('rolled below the slot’s DC passes, as a progressive check grades no stage', async () => {
    progressive({ combine: 'sum' });
    const reply = await stageRoll(SECOND, 'b');
    assert.equal(reply.success, true, reply.reason);
    const [entry] = world.record().contributions;
    assert.ok(entry.total < PROGRESSIVE_DC, 'the stage fell short of the DC');
    assert.deepEqual([entry.total, entry.passed], [PROGRESSIVE_ROLLED, true]);
  });
});

describe('named stages on a count-based progressive check', () => {
  const COUNT = { rollFormula: '', dc: 0, evaluation: countEvaluation({ required: 1 }) };

  for (const [combine, expected] of [
    ['sum', 3],
    ['average', 1.5],
  ]) {
    it(`record each stage’s net and spend the ${combine}, unrounded`, async () => {
      progressive({ combine, check: COUNT, stageA: [] });
      // Stage a's pool of 2 rolls 10 and 10, stage b's rolls 10 and 1: nets 2 and 1.
      const dice = installCountDice({ faces: [10, 10, 10, 1] });
      let rolled;
      try {
        rolled = await bothRoll();
      } finally {
        dice.restore();
      }
      assert.deepEqual(rolled.totals, [2, 1]);
      const replay = installCountDice();
      try {
        const { combined, value } = await spent(rolled.record, preparedCount('progressive'));
        assert.deepEqual([combined, value], [expected, expected]);
      } finally {
        replay.restore();
      }
    });
  }
});
