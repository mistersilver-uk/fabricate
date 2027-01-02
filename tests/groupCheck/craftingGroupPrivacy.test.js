/**
 * What a group roller is shown and what the record repeats: a roller who may not see the subject
 * gets the generic prompt, a roll is public only in `publicroll` with nothing secret, a private
 * total is never repeated, and closing the prompt releases the roller's own preparation.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { installCountDice } from '../helpers/countEngineDice.js';
import { countEvaluation } from '../helpers/countFixtures.js';

import { HOST, OWN, ROLLED, SECOND, groupCommandWorld } from './groupCommandWorld.js';
import { groupSettings, stagedSettings } from './openCheckFixtures.js';

let world = null;
afterEach(() => {
  world?.restore();
  world = null;
});

const confirm = (rollMode) => () => ({ confirmed: true, rollMode, advantage: 'normal' });
const helpKey = (actorUuid) => ({ contributionKey: `help:${actorUuid}` });
const staged = () => ({ record: { settings: stagedSettings(['a', 'b']), asked: [] } });

/** The prompt view `actorUuid` is shown for `payload`, closing it unanswered. */
async function promptView(actorUuid, payload) {
  let shown = null;
  await world.prompted('contribute', actorUuid, payload, (view) => {
    shown = view;
    return null;
  });
  return shown;
}

/** Whether `view` names the subject: its recipe, image, formula, DC or modifiers. */
const namesSubject = (view) =>
  /Tonic|1d1|blueprint|Plus/.test(JSON.stringify(view)) || view.dc !== null;

describe('the prompt a group roller may not see the subject of', () => {
  const PLUS = { id: 'plus', label: 'Plus', expression: '3' };
  const subject = {
    modifiers: [PLUS],
    policy: { defaultModifierPolicy: 'addAll', defaultModifierIds: ['plus'] },
  };

  for (const [name, options, payload] of [
    ['a helper', {}, helpKey(OWN)],
    ['a stage roller', staged(), { contributionKey: 'stage:a' }],
  ]) {
    it(`is the generic prompt for ${name}, which can still choose its roll`, async () => {
      world = groupCommandWorld({ ...options, subject, visible: false });
      const view = await promptView(OWN, payload);
      assert.equal(namesSubject(view), false, JSON.stringify(view));
      assert.deepEqual([view.formula, view.img, view.subtitle], ['', '', '']);
      assert.ok(view.rollModes.length > 0 && view.offerSituationalBonus === true);
      world.restore();
      world = groupCommandWorld({ ...options, subject });
      assert.equal(namesSubject(await promptView(OWN, payload)), true, 'a seen subject is named');
    });
  }

  it('records a publicroll answer privately, with no verdict or help', async () => {
    world = groupCommandWorld({ visible: false });
    const reply = await world.prompted('contribute', OWN, helpKey(OWN), confirm('publicroll'));
    assert.equal(reply.success, true, reply.reason);
    const [stored] = world.record().contributions;
    assert.equal(stored.private, true);
    assert.ok(!('passed' in stored) && !('adds' in stored));
  });
});

describe('a count group roll', () => {
  it('answered publicroll is public, as its roll reports the mode', async () => {
    world = groupCommandWorld({
      check: { rollFormula: '', dc: 0, evaluation: countEvaluation({ required: 1 }) },
    });
    const dice = installCountDice({ faces: [10, 10] });
    const reply = await world
      .prompted('contribute', OWN, helpKey(OWN), confirm('publicroll'))
      .finally(() => dice.restore());
    assert.equal(reply.success, true, reply.reason);
    const [stored] = world.record().contributions;
    assert.deepEqual([stored.private, stored.total, stored.passed], [false, 2, true]);
  });
});

describe('a repeated or declined roll', () => {
  const rollThen = async (rollMode, action, payload) => {
    world = groupCommandWorld({ record: { settings: groupSettings({ help: { max: 2 } }) } });
    const first = await world.prompted('contribute', OWN, helpKey(OWN), confirm(rollMode));
    assert.equal(first.success, true, first.reason);
    return world.group(action, OWN, payload);
  };

  for (const [action, payload] of [
    ['contribute', helpKey(OWN)],
    ['decline', {}],
  ]) {
    it(`${action} after a public roll names its total`, async () => {
      const reply = await rollThen('publicroll', action, payload);
      assert.equal(reply.reason, 'already-contributed');
      assert.deepEqual(reply.detail, { total: ROLLED });
    });

    it(`${action} after a private roll does not repeat its total`, async () => {
      const reply = await rollThen('gmroll', action, payload);
      assert.equal(reply.reason, 'already-contributed');
      assert.equal(reply.detail, undefined);
    });
  }
});

describe('closing a group roll prompt', () => {
  it('releases a helper’s preparation, and a starter’s final roll', async () => {
    for (const [roller, payload, hostOwner] of [
      [OWN, helpKey(OWN), 'player2'],
      [HOST, { contributionKey: 'final' }, 'player'],
    ]) {
      world = groupCommandWorld({ hostOwner });
      const closed = await world.prompted('contribute', roller, payload, () => null);
      assert.equal(closed.reason, 'roll-cancelled');
      const release = await world.handled();
      assert.deepEqual(release.response, { success: true, cancelled: true }, roller);
      world.restore();
    }
    world = null;
  });

  it('cannot release another character’s preparation', async () => {
    world = groupCommandWorld();
    let release = null;
    let token = null;
    await world.prompted('contribute', OWN, helpKey(OWN), async () => {
      const { response } = await world.handled();
      token = response.prepareToken;
      release = await world.send({
        actorUuid: SECOND,
        runId: 'run-host',
        expectedRevision: 0,
        action: 'releaseCheck',
        payload: {
          host: { actorUuid: HOST },
          ...helpKey(SECOND),
          prepareToken: token,
          releases: 'contribute',
        },
      });
      return null;
    });
    assert.equal(typeof token, 'string', 'the helper’s own preparation was issued');
    assert.equal(release.reason, 'prepare-token-invalid');
    const own = await world.handled();
    assert.deepEqual(own.response, { success: true, cancelled: true }, 'the helper’s still held');
  });
});
