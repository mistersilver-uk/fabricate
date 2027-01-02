/**
 * Help by modifier through both realms: a `contribute` with a help key rolls nothing, asks nothing
 * and needs no preparation; the GM records the helper's own library-modifier contribution, chosen
 * by the check's modifier rule, under every participation rule.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { normalizeOpenGroupCheck } from '../../src/systems/groupCheck/openCheck.js';
import { groupHelpTotal } from '../../src/systems/groupCheck/openCheckRulesHelp.js';

import { HOST, OWN, SECOND, groupCommandWorld } from './groupCommandWorld.js';
import { groupSettings } from './openCheckFixtures.js';

const FLAT = { id: 'flat', label: 'Flat', expression: '2' };
const BIG = { id: 'big', label: 'Big', expression: '5' };
const DICE = { id: 'dice', label: 'Dice', expression: '1d6' };
const NEGATIVE = { id: 'minus', label: 'Minus', expression: '-3' };
const OWN_BONUS = { id: 'own', label: 'Own', expression: '@bonus' };
const ids = (...entries) => entries.map(({ id }) => id);

let world = null;
afterEach(() => {
  world?.restore();
  world = null;
});

/** A world whose check takes help by modifier, over `modifiers` under `policy`. */
function open({ modifiers = [FLAT, BIG], policy = {}, help = {}, ...options } = {}) {
  const settings = groupSettings({ help: { method: 'modifier', ...help } });
  world = groupCommandWorld({
    ...options,
    record: { settings, ...options.record },
    subject: {
      modifiers,
      policy: { defaultModifierPolicy: 'addAll', defaultModifierIds: ids(...modifiers), ...policy },
      ...options.subject,
    },
  });
  return world;
}

const help = (actorUuid, payload = {}) =>
  world.group('contribute', actorUuid, { contributionKey: `help:${actorUuid}`, ...payload });

/** Helps as OWN and answers the reply and the one contribution it recorded. */
async function helped(payload = {}) {
  const reply = await help(OWN, payload);
  return { reply, stored: world.record().contributions.find(({ actorUuid }) => actorUuid === OWN) };
}

describe('help by modifier', () => {
  for (const [family, options] of [
    ['a roll-high check', {}],
    ['a roll-under check', { check: { evaluation: { product: 'sum', direction: 'under' } } }],
    ['a count check', { check: { evaluation: { product: 'count' } } }],
    ['a one-roll progressive check', { subject: { resolutionMode: 'progressive' } }],
  ]) {
    it(`records its amount on ${family}, with no roll, prompt or preparation`, async () => {
      open(options);
      const { reply, stored } = await helped();
      assert.equal(reply.success, true, reply.reason);
      assert.ok(!reply.checkRequired && !reply.prepareToken, 'nothing was prepared or asked');
      assert.equal(world.calls.evaluated, 0);
      assert.deepEqual(world.calls.described, [], 'no check was described');
      assert.deepEqual(
        [stored.total, stored.adds, stored.passed, stored.private],
        [7, 7, true, false]
      );
      assert.ok(!('target' in stored) && !('diceGroups' in stored));
      assert.equal(world.runs.writes, 1);
    });
  }

  for (const [policy, fields, amount] of [
    ['addAll', {}, 7],
    ['highest', { defaultModifierPolicy: 'highest', highestModifierCount: 1 }, 5],
    ['playerPicks', { defaultModifierPolicy: 'playerPicks', maxModifierPicks: 1 }, 5],
    ['bySubject', { defaultModifierPolicy: 'bySubject' }, 2],
  ]) {
    it(`chooses by the check’s ${policy} rule`, async () => {
      open({
        policy: fields,
        subject: { recipe: { craftingModifier: { modifierIds: ['flat'] } } },
      });
      assert.equal((await helped()).stored.total, amount);
    });
  }

  it('counts only scalar terms, so a modifier that rolls dice adds nothing', async () => {
    open({ modifiers: [FLAT, DICE] });
    assert.equal((await helped()).stored.total, 2);
  });

  it('adds nothing for a negative sum', async () => {
    open({ modifiers: [FLAT, NEGATIVE, NEGATIVE] });
    assert.equal((await helped()).stored.total, 0);
  });

  it('reads the helper’s own roll data, not the starter’s', async () => {
    open({ modifiers: [OWN_BONUS], rollData: { [OWN]: { bonus: 4 }, [HOST]: { bonus: 9 } } });
    assert.equal((await helped()).stored.total, 4);
  });

  it('ignores every amount and verdict the client sends', async () => {
    open();
    const { stored } = await helped({ total: 99, adds: 99, passed: false, private: true });
    assert.deepEqual(
      [stored.total, stored.adds, stored.passed, stored.private],
      [7, 7, true, false]
    );
  });

  it('is private, keeping only its total, when the helper may not see the subject', async () => {
    open({ visible: false });
    const { stored } = await helped();
    assert.equal(stored.private, true);
    assert.equal(stored.total, 7);
    assert.ok(!('adds' in stored) && !('passed' in stored));
  });

  it('is bounded by help.cap where the help total is read', async () => {
    open({ help: { cap: 10 } });
    await help(OWN);
    await help(SECOND);
    const check = normalizeOpenGroupCheck(world.record());
    assert.equal(groupHelpTotal(check, { family: 'over', anchor: 14 }).total, 10);
  });
});

describe('help by modifier under the participation rules', () => {
  it('refuses a character who was not asked, recording nothing', async () => {
    open({ record: { asked: [SECOND] } });
    assert.equal((await help(OWN)).reason, 'not-asked');
    assert.equal(world.runs.writes, 0);
  });

  it('refuses help past help.max', async () => {
    open({ help: { max: 1 } });
    await help(SECOND);
    assert.equal((await help(OWN)).reason, 'help-full');
  });

  it('answers a repeat with already-contributed and the stored amount', async () => {
    open();
    await help(OWN);
    const reply = await help(OWN);
    assert.equal(reply.reason, 'already-contributed');
    assert.deepEqual(reply.detail, { total: 7 });
    assert.equal(world.runs.writes, 1);
  });
});
