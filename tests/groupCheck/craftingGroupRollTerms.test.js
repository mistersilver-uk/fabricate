/**
 * The terms of a group roll as the commands record them: the GM's own verdict whatever the client
 * sends, forced disadvantage whatever the answer, a stage's own modifier subset, the roller's own
 * Tool, and a total stored as rolled, negative or fractional.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { HOST, HOST_RUN, OWN, ROLLED, SECOND, groupCommandWorld } from './groupCommandWorld.js';
import { contribution, groupSettings, stage, stagedSettings } from './openCheckFixtures.js';

let world = null;
afterEach(() => {
  world?.restore();
  world = null;
});

const answer =
  (fields = {}) =>
  () => ({ confirmed: true, rollMode: 'publicroll', advantage: 'normal', ...fields });
const rollAs = (actorUuid, key, fields = {}, payload = {}) =>
  world.prompted('contribute', actorUuid, { contributionKey: key, ...payload }, answer(fields));
const stored = (key) => world.record().contributions.find((entry) => entry.key === key);

const PLUS = { id: 'plus', label: 'Plus', expression: '3' };
const WITH_PLUS = {
  modifiers: [PLUS],
  policy: { defaultModifierPolicy: 'addAll', defaultModifierIds: ['plus'] },
};

describe('a public group roll the client sends facts with', () => {
  it('records the GM’s own failed verdict and no help, whatever the client claims', async () => {
    world = groupCommandWorld({
      check: { rollFormula: '1d1 + 2' },
      record: { settings: groupSettings({ help: { amount: 2 } }) },
    });
    const reply = await rollAs(OWN, `help:${OWN}`, {}, { passed: true, adds: 9, total: 99 });
    assert.equal(reply.success, true, reply.reason);
    const entry = stored(`help:${OWN}`);
    assert.deepEqual([entry.private, entry.total, entry.passed, entry.adds], [false, 3, false, 0]);
  });
});

describe('a stage roll', () => {
  it('forced to disadvantage rolls 2d20kl, even answered with advantage', async () => {
    const settings = stagedSettings(['a', 'b'], { sameCharacter: 'disadvantage' });
    world = groupCommandWorld({ record: { settings, asked: [] }, check: { rollFormula: '1d20' } });
    world.runs.patch(HOST, HOST_RUN, {
      groupCheck: {
        ...world.record(),
        contributions: [contribution('stage', OWN, { stageId: 'a' })],
      },
    });
    const reply = await rollAs(OWN, 'stage:b', { advantage: 'advantage' });
    assert.equal(reply.success, true, reply.reason);
    assert.match(world.calls.formulas.join(','), /^2d20kl/);
    assert.equal(stored('stage:b').disadvantage, true);
  });

  it('takes only its own modifier subset, whatever wider modifiers are asked for', async () => {
    const settings = stagedSettings(['a', 'b'], {
      stageModifiers: 'perStage',
      stages: [
        { ...stage('a'), modifierIds: ['plus'] },
        { ...stage('b'), modifierIds: [] },
      ],
    });
    world = groupCommandWorld({ record: { settings, asked: [] }, subject: WITH_PLUS });
    const reply = await rollAs(
      OWN,
      'stage:b',
      { chosenModifierIds: ['plus'] },
      { modifierIds: ['plus'] }
    );
    assert.equal(reply.success, true, reply.reason);
    assert.equal(stored('stage:b').total, ROLLED, 'the stage’s empty subset added nothing');
  });
});

describe('a group roll’s Tool', () => {
  it('is the roller’s own, with the roller’s own bonus, never the starter’s', async () => {
    world = groupCommandWorld({
      tools: true,
      rollData: { [OWN]: { craft: 4 }, [SECOND]: { craft: 1 }, [HOST]: { craft: 9 } },
    });
    for (const actorUuid of [OWN, SECOND]) {
      const reply = await rollAs(actorUuid, `help:${actorUuid}`);
      assert.equal(reply.success, true, reply.reason);
    }
    assert.deepEqual(
      [stored(`help:${OWN}`).total, stored(`help:${SECOND}`).total],
      [ROLLED + 4, ROLLED + 1]
    );
  });
});

describe('a group roll’s total', () => {
  for (const [name, rollFormula, total] of [
    ['negative', '1d1 - 20', -19],
    ['fractional', '1d1 + 0.5', 1.5],
  ]) {
    it(`is stored as rolled when ${name}`, async () => {
      world = groupCommandWorld({ check: { rollFormula } });
      const reply = await rollAs(OWN, `help:${OWN}`);
      assert.equal(reply.success, true, reply.reason);
      assert.equal(stored(`help:${OWN}`).total, total);
    });
  }
});
