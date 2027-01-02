/**
 * The Group Contribution an evaluated group roll records: a public roll keeps its verdict, a
 * help roll what it adds and a final roll its dice; a private roll keeps only its total, and its
 * own target rolling under; nothing is taken from outside the GM's evaluation.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { groupContribution } from '../../src/systems/groupCheck/craftingGroupContribution.js';

import { groupSettings } from './openCheckFixtures.js';

const OVER_FACTS = { family: 'over', anchor: 14, passTarget: 14, band: null, exceed: false };
const UNDER_FACTS = { ...OVER_FACTS, family: 'under' };
const COUNT_FACTS = { family: 'count', anchor: 2, passTarget: 2, band: null, exceed: false };
const DICE = [{ groupId: 0, group: '1d20', sum: 17, results: [17] }];
const HELP = { key: 'help:Actor.a', role: 'help', stageId: null };
const FINAL = { key: 'final', role: 'final', stageId: null };
const STAGE = { key: 'stage:a', role: 'stage', stageId: 'a' };

function record(parsed, { data = {}, rollMode = 'publicroll', facts = OVER_FACTS, ...rest } = {}) {
  return groupContribution({
    parsed,
    actor: { uuid: 'Actor.a' },
    userId: 'player',
    result: {
      success: true,
      data: { total: 17, diceGroups: DICE, ...data },
      visibility: { rollMode, secret: false },
      groupRoll: { facts },
      ...rest,
    },
    settings: groupSettings(),
    recordedAt: 300,
  });
}

describe('a public group roll', () => {
  it('records a help roll’s verdict and its fixed help, and no dice', () => {
    const stored = record(HELP);
    assert.equal(stored.passed, true);
    assert.equal(stored.adds, groupSettings().help.amount);
    assert.ok(!('diceGroups' in stored));
  });

  it('records a failed help roll as adding nothing', () => {
    const stored = record(HELP, { data: { total: 13 } });
    assert.equal(stored.passed, false);
    assert.equal(stored.adds, 0);
  });

  it('records a final roll’s dice and verdict, and no help', () => {
    const stored = record(FINAL);
    assert.deepEqual(stored.diceGroups, DICE);
    assert.equal(stored.passed, true);
    assert.ok(!('adds' in stored));
  });

  it('records a stage roll’s verdict alone', () => {
    const stored = record(STAGE, { data: { total: 13 } });
    assert.equal(stored.passed, false);
    assert.ok(!('adds' in stored) && !('diceGroups' in stored));
  });

  it('keeps no target rolling high, where it would be the subject’s DC', () => {
    assert.ok(!('target' in record(HELP, { data: { target: 14 } })));
  });

  it('records forced disadvantage only as the evaluation reported it', () => {
    assert.equal(record(STAGE, { groupDisadvantage: true }).disadvantage, true);
    assert.equal(record(STAGE).disadvantage, false);
  });
});

describe('a private group roll', () => {
  for (const rollMode of ['gmroll', 'blindroll', 'selfroll']) {
    it(`stores only its total under ${rollMode}`, () => {
      const stored = record(FINAL, { rollMode });
      assert.equal(stored.private, true);
      assert.equal(stored.total, 17);
      for (const field of ['passed', 'adds', 'diceGroups', 'target']) {
        assert.ok(!(field in stored), field);
      }
    });
  }

  for (const [name, visibility] of [
    ['an unknown roll mode', { rollMode: 'roll', secret: false }],
    ['no roll mode', { rollMode: null, secret: false }],
    ['no word on its secrecy', { rollMode: 'publicroll' }],
    ['no visibility at all', undefined],
  ]) {
    it(`is private with ${name}, as only a proven public roll is public`, () => {
      assert.equal(record(HELP, { visibility }).private, true);
    });
  }

  it('is private when its check was secret, whatever its roll mode', () => {
    const stored = groupContribution({
      parsed: HELP,
      actor: { uuid: 'Actor.a' },
      userId: 'player',
      result: {
        data: { total: 17 },
        visibility: { rollMode: 'gmroll', secret: true },
        groupRoll: { facts: OVER_FACTS },
      },
      settings: groupSettings(),
      recordedAt: 300,
    });
    assert.equal(stored.private, true);
  });

  it('keeps its own target rolling under', () => {
    const stored = record(HELP, {
      rollMode: 'blindroll',
      facts: UNDER_FACTS,
      data: { target: 16 },
    });
    assert.equal(stored.target, 16);
  });
});

describe('the recorded total', () => {
  it('records a zero pool as 0, which no help passes', () => {
    const stored = record(HELP, { facts: COUNT_FACTS, data: { total: null, zeroPool: true } });
    assert.equal(stored.total, 0);
    assert.equal(stored.zeroPool, true);
    assert.equal(stored.passed, false);
  });

  it('records nothing for a roll with no finite total', () => {
    assert.equal(record(HELP, { data: { total: undefined } }), null);
  });
});
