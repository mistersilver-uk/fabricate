/**
 * What a crafting group check stores and sends (`data-models/spec.md` § Group Check
 * Commands, requirement 10): private contributions carry no verdict, help or subject DC, and no record, replicated
 * ledger write or reply carries a private formula, a private evaluation or an outcome id.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { groupCraftWorld, USERS } from './groupCraftWorld.js';

const TIERS = [
  { id: 'tier-fine', name: 'Fine', success: true, breakTools: false, dc: 0 },
  { id: 'tier-botch', name: 'Botch', success: false, breakTools: false, dc: -5 },
];
const ROUTED = {
  mode: 'relative',
  check: {
    type: 'relative',
    relativeOutcomes: TIERS,
    fixedOutcomes: [],
    rollFormula: '1d20 + @skill + 0',
  },
  groups: ['Fine', 'Botch'],
};
const UNDER = { product: 'sum', direction: 'under', target: { source: 'fixed' } };
/** Text that only a private evaluation, a formula or a graded outcome would carry. */
const SECRETS = ['@skill', '1d20 +', 'privateEvaluation', 'decisionPolicy', 'checkConfig', 'tier-'];

/** Every secret `value` carries, as text. */
const leaks = (value) => SECRETS.filter((secret) => JSON.stringify(value ?? null).includes(secret));

/** The contributions of the archived check. */
const contributions = (world) => world.historyRun().groupCheck.contributions;

/** Runs a one-roll check with Ana's help to its finish. */
async function helpedCheck(options) {
  const world = groupCraftWorld({ ...options, group: { help: { min: 1 } } });
  await world.start({ asked: [world.ana.uuid] });
  await world.contribute(world.ana, `help:${world.ana.uuid}`, USERS.p2);
  await world.contribute(world.starter, 'final', USERS.p1);
  return world;
}

describe('a private contribution', () => {
  it('stores no verdict, help or subject DC on a roll-high check', async () => {
    const world = await helpedCheck({ ...ROUTED, skills: { starter: 5, ana: 5 } });
    assert.ok(contributions(world).length === 2 && contributions(world).every((c) => c.private));
    for (const entry of contributions(world)) {
      for (const key of ['passed', 'adds', 'target', 'dice', 'diceGroups']) {
        assert.equal(Object.hasOwn(entry, key), false, `${entry.key} stores ${key}`);
      }
    }
  });

  it('stores only its own target on a roll-under check', async () => {
    const world = await helpedCheck({ check: { evaluation: UNDER } });
    for (const entry of contributions(world)) {
      assert.deepEqual(
        Object.keys(entry).filter((key) => ['passed', 'adds', 'target'].includes(key)),
        ['target']
      );
    }
  });
});

describe('the records and replies of a whole check', () => {
  it('carry no private formula, private evaluation or outcome id', async () => {
    const world = groupCraftWorld({ ...ROUTED, group: { help: { min: 1 } }, skills: { ana: 5 } });
    await world.start({ asked: [world.ana.uuid] });
    await world.contribute(world.ana, `help:${world.ana.uuid}`, USERS.p2);
    const execute = world.engine.executeVersionedStage;
    world.engine.executeVersionedStage = async () => ({ success: false });
    const completing = await world.contribute(world.starter, 'final', USERS.p1);
    world.engine.executeVersionedStage = execute;
    assert.deepEqual(leaks(completing.detail), [], 'the completing reply adds nothing');
    const finished = await world.finish();
    assert.equal(finished.detail.finished, true);
    const archived = world.historyRun();
    assert.match(archived.steps[0].lastCheckResult.data.outcomeId, /^tier-/, 'the craft graded');
    assert.deepEqual(leaks(archived.groupCheck), [], 'the record');
    assert.deepEqual(leaks(finished), [], 'the finish reply');
    const requests = world.ledger.state().requests;
    const finish = Object.values(requests).find((entry) => entry.response?.detail?.finished);
    assert.ok(finish, 'the finish is settled in the replicated ledger');
    assert.deepEqual(leaks(finish), [], 'the replicated finish');
  });

  it('stores no zero-pool flag or dice on a private count contribution', async () => {
    const world = groupCraftWorld({
      countFaces: [1, 1, 9, 9],
      check: {
        rollFormula: '',
        evaluation: {
          product: 'count',
          direction: 'over',
          pool: {
            die: 10,
            base: '2',
            threshold: '8',
            required: 1,
            modifierDestination: 'pool',
            zeroPoolFails: true,
          },
        },
      },
      group: { help: { min: 1 } },
    });
    await world.start({ asked: [world.ana.uuid] });
    await world.contribute(world.ana, `help:${world.ana.uuid}`, USERS.p2);
    await world.contribute(world.starter, 'final', USERS.p1);
    for (const entry of contributions(world)) {
      assert.deepEqual(
        Object.keys(entry).filter((key) => ['zeroPool', 'dice', 'passed', 'adds'].includes(key)),
        []
      );
    }
  });
});
