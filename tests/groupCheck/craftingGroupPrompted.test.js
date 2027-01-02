/**
 * Group rolls answered through the player's roll prompt, over both realms: the roll mode the
 * player picks decides whether the contribution is public, closing the prompt leaves the
 * character, and everyone else, free to roll straight away, and additional dice are the roller's.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { installCountDice } from '../helpers/countEngineDice.js';
import { countEvaluation } from '../helpers/countFixtures.js';

import { HOST, HOST_RUN, OWN, ROLLED, SECOND, groupCommandWorld } from './groupCommandWorld.js';
import { contribution, groupSettings } from './openCheckFixtures.js';

let world = null;
afterEach(() => {
  world?.restore();
  world = null;
});

const confirm = (rollMode) => () => ({ confirmed: true, rollMode, advantage: 'normal' });
const helpKey = (actorUuid) => ({ contributionKey: `help:${actorUuid}` });
const helpAs = (actorUuid, answer) =>
  world.prompted('contribute', actorUuid, helpKey(actorUuid), answer);

describe('a prompted group roll', () => {
  it('answered publicroll records a public contribution with its verdict and help', async () => {
    world = groupCommandWorld({ record: { settings: groupSettings({ help: { amount: 2 } }) } });
    const reply = await helpAs(OWN, confirm('publicroll'));
    assert.equal(reply.success, true, reply.reason);
    const [stored] = world.record().contributions;
    assert.deepEqual(
      [stored.private, stored.total, stored.passed, stored.adds],
      [false, ROLLED, true, 2]
    );
  });

  it('answered gmroll records a private contribution holding only its total', async () => {
    world = groupCommandWorld();
    await helpAs(OWN, confirm('gmroll'));
    const [stored] = world.record().contributions;
    assert.equal(stored.private, true);
    assert.equal(stored.total, ROLLED);
    assert.ok(!('passed' in stored) && !('adds' in stored));
  });

  it('closed leaves the character and everyone else free to roll straight away', async () => {
    world = groupCommandWorld();
    const closed = await helpAs(OWN, () => null);
    assert.equal(closed.reason, 'roll-cancelled');
    assert.deepEqual(world.record().contributions, [], 'closing records nothing');
    assert.equal(world.calls.evaluated, 0);
    const other = await helpAs(SECOND, confirm('publicroll'));
    assert.equal(other.success, true, other.reason);
    const again = await helpAs(OWN, confirm('publicroll'));
    assert.equal(again.success, true, again.reason);
    assert.equal(world.record().contributions.length, 2);
  });
});

describe('additional dice on a group roll', () => {
  const PATH = 'system.resources.focus.value';
  const PAID = {
    enabled: true,
    source: 'path',
    path: PATH,
    readMacroUuid: '',
    spendMacroUuid: '',
    max: 3,
    label: 'Focus',
  };

  /** An actor holding `focus`, which any user may spend, acknowledging its own writes. */
  const focusHolder = (focus) => () => ({
    _source: { system: { resources: { focus: { value: focus } } } },
    overrides: {},
    canUserModify: () => true,
    async update(changes) {
      this._source.system.resources.focus.value = changes[PATH];
      return this;
    },
  });

  it('offers and spends the roller’s own resource, never the starter’s', async () => {
    world = groupCommandWorld({
      check: { rollFormula: '', evaluation: countEvaluation({ additionalDice: PAID }) },
      actorExtra: { [OWN]: focusHolder(2), [HOST]: focusHolder(5) },
    });
    const dice = installCountDice({ faces: [10, 10, 10, 10] });
    let offered = null;
    const reply = await helpAs(OWN, (view) => {
      offered = view.additionalDiceOffer;
      return { confirmed: true, rollMode: 'publicroll', advantage: 'normal', additionalDice: 1 };
    }).finally(() => dice.restore());
    assert.equal(reply.success, true, reply.reason);
    assert.equal(offered?.available, 2, 'the offer reads the roller’s focus');
    assert.equal(world.actor._source.system.resources.focus.value, 1, 'the roller paid');
    assert.equal(world.host._source.system.resources.focus.value, 5, 'the starter paid nothing');
  });
});

describe('the starter’s final roll', () => {
  const final = (answer) =>
    world.prompted('contribute', HOST, { contributionKey: 'final' }, answer);

  /** While the starter's prompt is open, `entry` lands on the record, as another settle would. */
  const landing = (entry) => {
    const views = [];
    const answer = (view) => {
      views.push(view);
      if (views.length === 1) {
        const record = world.record();
        world.runs.patch(HOST, HOST_RUN, {
          groupCheck: { ...record, contributions: [...record.contributions, entry] },
        });
      }
      return { confirmed: true, rollMode: 'publicroll', advantage: 'normal' };
    };
    return { views, answer };
  };

  it('takes the help by modifier recorded, capped, as a group benefit on its roll', async () => {
    const settings = groupSettings({ help: { method: 'modifier', min: 0, cap: 5 } });
    world = groupCommandWorld({ hostOwner: 'player', record: { settings } });
    const helped = contribution('help', OWN, { total: 7, adds: 7, passed: true });
    world.runs.patch(HOST, HOST_RUN, {
      groupCheck: { ...world.record(), contributions: [helped] },
    });
    const reply = await final(confirm('publicroll'));
    assert.equal(reply.success, true, reply.reason);
    const stored = world.record().contributions.find(({ role }) => role === 'final');
    assert.equal(stored.total, ROLLED + 5);
  });

  it('is asked again, as changed, when help by modifier lands during its prompt', async () => {
    const settings = groupSettings({ help: { method: 'modifier', min: 0 } });
    world = groupCommandWorld({ hostOwner: 'player', record: { settings } });
    const { views, answer } = landing(
      contribution('help', OWN, { total: 3, adds: 3, passed: true })
    );
    const reply = await final(answer);
    assert.equal(reply.success, true, reply.reason);
    assert.equal(views.length, 2, 'the starter was asked again');
    assert.ok(views[1].notice, 'the reopened prompt says the check changed');
    const stored = world.record().contributions.find(({ role }) => role === 'final');
    assert.equal(stored.total, ROLLED + 3);
  });

  it('stands when a help roll lands during its prompt', async () => {
    world = groupCommandWorld({
      hostOwner: 'player',
      record: { settings: groupSettings({ help: { min: 0 } }) },
    });
    const { views, answer } = landing(
      contribution('help', OWN, { total: 15, adds: 2, passed: true })
    );
    const reply = await final(answer);
    assert.equal(reply.success, true, reply.reason);
    assert.equal(views.length, 1, 'the answer stood');
    assert.equal(world.record().contributions.length, 2);
  });
});
