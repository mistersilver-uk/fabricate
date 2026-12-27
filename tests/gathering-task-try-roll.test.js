/**
 * The task editor's try-out roll: the engine's own sandbox attempt of the unsaved draft, which
 * writes nothing to the world, read for a Routed task through the one router, so an outcome no set
 * is assigned to, or one several share, is refused and never reads as awarding. Also which editor
 * tabs keep the inspector rail.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { evaluatePreparedRunCheck } from '../src/systems/checkRoll.js';
import { runGatheringSandbox } from '../src/systems/gatheringSandboxAttempt.js';
import { routedTryReading } from '../src/ui/svelte/apps/manager/gathering-task/gatheringRoutedTryModel.js';
import {
  RESULTS_RAIL_MODES,
  taskTabKeepsRail,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskRails.js';
import {
  tryFormula,
  tryMaths,
  tryRefusal,
  tryTotal,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskTryModel.js';

import { BLIND_ENVIRONMENT_ID } from './helpers/gathering-blind-runs.js';
import { currencyWorld, GOLD, ORE } from './helpers/gatheringCurrencyWorld.js';
import { economyWorld, TASK_ID } from './helpers/gatheringEconomyWorld.js';
import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const text = (key, fallback, data) => (data ? `${key}|${JSON.stringify(data)}` : key);

let restore = null;
afterEach(() => {
  restore?.();
  restore = null;
});

/**
 * A Routed economy world whose authority rolls a real d20 (11), with the check's DC at `dc`; a
 * `currency` world's set pays gold, its currency switched on or off.
 */
function routedWorld(dc, { currency = null } = {}) {
  let economy;
  if (currency === null) {
    restore = installTriggerGlobals().restore;
    economy = economyWorld({ passes: true, mode: 'routed' });
  } else {
    economy = currencyWorld({ passes: true, mode: 'routed', currency, results: [ORE, GOLD] });
  }
  const { engine } = economy.world;
  engine.versionedRunAuthority.evaluatePreparedRunCheck = evaluatePreparedRunCheck;
  const system = structuredClone(economy.world.systems[0]);
  system.gatheringCraftingCheck.routed.dc = dc;
  const library = () => economy.world.settings.get(SETTING_KEYS.GATHERING_CONFIG);
  // The world's settings, and the character's items and flags, as a roll would find them.
  const state = () => {
    const { actor } = economy.world;
    return JSON.stringify([
      [...economy.world.settings.entries()],
      [...(actor.items ?? [])],
      actor.flags,
    ]);
  };
  const before = state();
  const roll = (draft) =>
    runGatheringSandbox(engine, {
      system,
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: TASK_ID,
      mode: 'routed',
      actor: economy.world.actor,
      draft,
    });
  const unchanged = () => state() === before;
  return { economy, system, library, roll, unchanged };
}

/** The stored task with the draft's own result sets. */
function draftOf(world, resultGroups) {
  const stored = world.library().systems[world.system.id].tasks.find((t) => t.id === TASK_ID);
  return { ...structuredClone(stored), name: 'Draft name', resultGroups };
}

const set = (id, name, tiers) => ({
  id,
  name,
  checkOutcomeIds: tiers,
  results: [{ id: `${id}-r`, componentId: 'comp-ore', quantity: 1 }],
});

describe('the try-out roll of an unsaved Routed draft', () => {
  it('rolls the draft, not the stored task, and writes nothing to the world', async () => {
    const world = routedWorld(5);
    const draft = draftOf(world, [set('draft-set', 'Draft haul', ['tier-Yield'])]);
    const result = await world.roll(draft);
    assert.equal(result.refusal, undefined, JSON.stringify(result.message ?? null));
    assert.equal(tryTotal(result), 11, 'a d20 rolls 11');
    assert.deepEqual(
      result.outcome.resultGroups.map((group) => group.id),
      ['draft-set'],
      "the draft's own set is the one the engine awards"
    );
    assert.ok(world.unchanged(), "no setting, nor the character's items or flags, is written");
    const reading = routedTryReading({ task: draft, system: world.system, result, text });
    assert.deepEqual(reading.chip, { label: `${KEY}Granted`, tone: 'positive', state: 'granted' });
    assert.deepEqual(
      reading.rows.map((row) => [row.id, row.value, row.danger === true]),
      [
        ['outcome', 'Yield', false],
        ['awards', `${KEY}SetQuoted|{"name":"Draft haul"}`, false],
      ]
    );
  });

  it("rolls a draft in no place, under the system's own stored rules", async () => {
    const world = routedWorld(5);
    world.library().systems[world.system.id].rules = { rewardSelectionMode: 'allDrops' };
    const seen = [];
    const { engine } = world.economy.world;
    const resolve = engine._resolveTaskOutcome.bind(engine);
    engine._resolveTaskOutcome = (context) => {
      seen.push(context.environment);
      return resolve(context);
    };
    await world.roll(draftOf(world, [set('draft-set', 'Draft haul', ['tier-Yield'])]));
    const [environment] = seen;
    assert.deepEqual(
      [environment.id, environment.craftingSystemId, environment.events],
      [null, world.system.id, []]
    );
    assert.equal(environment.rules.rewardSelectionMode, 'allDrops');
  });

  it("reads a draft a player could not start as refused, in the engine's words", async () => {
    const world = routedWorld(5);
    const empty = set('draft-set', 'Draft haul', ['tier-Yield']);
    empty.results[0].quantity = 0;
    const result = await world.roll(draftOf(world, [empty]));
    assert.deepEqual([result.refusal, result.code], ['start', 'TASK_MISCONFIGURED']);
    assert.ok(result.message, 'the reason is said');
    assert.ok(tryTotal(result) === null, 'nothing was rolled');
    assert.ok(tryRefusal(result, text).startsWith(`${KEY}StartRefused|`));
    assert.ok(routedTryReading({ task: empty, system: world.system, result, text }) === null);
    assert.ok(world.unchanged(), 'a refused draft writes nothing');
  });

  it('reads a draft that pays currency as refused only while currency is off', async () => {
    const paying = (world) =>
      draftOf(world, [{ ...set('pay', 'Purse', ['tier-Yield']), results: [ORE, GOLD] }]);
    const off = routedWorld(5, { currency: false });
    const refused = await off.roll(paying(off));
    assert.equal(refused.refusal, 'start', JSON.stringify(refused));
    assert.ok(off.unchanged());
    const on = routedWorld(5, { currency: true });
    const granted = await on.roll(paying(on));
    assert.equal(granted.refusal, undefined, JSON.stringify(granted.message ?? null));
    const reading = routedTryReading({
      task: paying(on),
      system: on.system,
      result: granted,
      text,
    });
    assert.equal(reading.chip.state, 'granted');
  });

  it('reaches a tier by its id before its name', () => {
    const system = {
      gatheringCraftingCheck: {
        routed: {
          dc: 10,
          relativeOutcomes: [
            { id: 'a', name: 'Twin', success: true, dc: 0 },
            { id: 'b', name: 'Twin', success: true, dc: -5 },
          ],
        },
      },
    };
    const task = { resultGroups: [set('g', 'Haul', ['b'])] };
    const result = {
      check: { outcome: 'Twin', data: { total: 6, dc: 10, outcomeId: 'b' } },
      outcome: { status: 'succeeded', resultGroups: [{ id: 'g' }] },
      awards: true,
    };
    const reading = routedTryReading({ task, system, result, text });
    assert.equal(reading.chip.state, 'granted', 'the tier the engine reached, not the first Twin');
    // The floor band's template as its bare slot, so the band it fills is read whole.
    const bare = (key, fallback, data) =>
      key.endsWith('.BandOrBelow') ? '{band}' : text(key, fallback, data);
    const { reached } = routedTryReading({ task, system, result, text: bare });
    assert.deepEqual(reached, { name: 'Twin', band: 'DC 5', meets: false }, 'no offset');
  });

  it('never reads Granted unless the engine says it succeeded and awards', () => {
    const system = {
      gatheringCraftingCheck: {
        routed: { dc: 10, relativeOutcomes: [{ id: 'a', name: 'Win', success: true, dc: 0 }] },
      },
    };
    const task = { resultGroups: [set('g', 'Haul', ['a'])] };
    const check = { outcome: 'Win', data: { total: 11, dc: 10, outcomeId: 'a' } };
    const read = (outcome, awards) =>
      routedTryReading({ task, system, result: { check, outcome, awards }, text }).chip.state;
    assert.deepEqual(
      [
        read({ status: 'succeeded', resultGroups: [{ id: 'g' }] }, true),
        read({ status: 'succeeded', resultGroups: [{ id: 'g' }] }, false),
        read({ status: 'failed', resultGroups: [{ id: 'g' }] }, true),
      ],
      ['granted', 'failed', 'failed']
    );
  });

  it('reads an outcome no set is assigned to as refused, awarding nothing', async () => {
    const world = routedWorld(5);
    const draft = draftOf(world, [set('other', 'Other', [])]);
    const result = await world.roll(draft);
    assert.ok(world.unchanged(), 'a refused roll writes nothing either');
    const reading = routedTryReading({ task: draft, system: world.system, result, text });
    assert.deepEqual(reading.chip, { label: `${KEY}Refused`, tone: 'danger', state: 'refused' });
    const awards = reading.rows.find((row) => row.id === 'awards');
    assert.deepEqual([awards.value, awards.danger], [`${KEY}Nothing`, true]);
    assert.ok(reading.note.startsWith(`${KEY}UnassignedNote|`), reading.note);
  });

  it('reads an outcome several sets share as refused, naming them', async () => {
    const world = routedWorld(5);
    const draft = draftOf(world, [set('a', 'Ore', ['tier-Yield']), set('b', '', ['tier-Yield'])]);
    const result = await world.roll(draft);
    const reading = routedTryReading({ task: draft, system: world.system, result, text });
    assert.equal(reading.chip.label, `${KEY}Refused`);
    assert.equal(reading.rows.find((row) => row.id === 'awards').danger, true);
    const { sets } = JSON.parse(reading.note.split('|', 2)[1]);
    assert.equal(sets, 'Ore, FABRICATE.Admin.Manager.Environment.Tasks.Results.UnnamedSet');
  });

  it('reads a failing outcome as failed, awarding nothing under a policy that awards none', async () => {
    const world = routedWorld(15);
    const draft = draftOf(world, [set('draft-set', 'Draft haul', ['tier-Yield'])]);
    const result = await world.roll(draft);
    const reading = routedTryReading({ task: draft, system: world.system, result, text });
    assert.deepEqual(reading.chip, { label: `${KEY}Failed`, tone: 'danger', state: 'failed' });
    assert.deepEqual(
      reading.rows.map((row) => row.value),
      ['Ruined', `${KEY}Nothing`]
    );
    // Sets the engine names on a failure it does not award are not read as an award either.
    const unawarded = {
      ...result,
      outcome: { ...result.outcome, resultGroups: [{ id: 'draft-set' }] },
    };
    const awards = routedTryReading({ task: draft, system: world.system, result: unawarded, text });
    assert.equal(awards.rows[1].value, `${KEY}Nothing`);
  });
});

describe('the try-out roll in words', () => {
  const rolled = { check: { data: { total: 17, dc: 15, diceGroups: [{ sum: 14 }] } } };

  it('says the dice, what the modifiers added and the DC', () => {
    const line = tryMaths(rolled, 'Krusk', text);
    const { head, dc } = JSON.parse(line.split('|').slice(1).join('|'));
    assert.equal(dc, 15);
    assert.ok(head.startsWith(`${KEY}MathsActor|`), head);
    assert.deepEqual(JSON.parse(head.split('|', 2)[1]), {
      dice: 14,
      added: '+ 3',
      total: 17,
      actor: 'Krusk',
      dc: 15,
    });
    assert.ok(tryMaths(rolled, '', text).includes(`${KEY}MathsModifiers`));
    const bare = { check: { data: { total: 9, diceGroups: [{ sum: 9 }] } } };
    assert.ok(tryMaths(bare, '', text).startsWith(`${KEY}MathsEnd|`));
    const { head: dice } = JSON.parse(tryMaths(bare, '', text).split('|').slice(1).join('|'));
    assert.equal(dice, `${KEY}MathsDice|{"dice":9}`, 'nothing added, so no second total');
    assert.equal(tryMaths({ refusal: 'engine' }, '', text), '');
    const met = tryMaths(rolled, 'Krusk', text, { name: 'Rich', band: 'DC 20', meets: true });
    const { tier, band } = JSON.parse(met.split('|').slice(1).join('|'));
    assert.ok(met.startsWith(`${KEY}MathsMeets|`));
    assert.deepEqual([tier, band], ['Rich', 'DC 20']);
    const floor = tryMaths(rolled, 'Krusk', text, { name: 'Barren', band: 'x', meets: false });
    assert.ok(floor.startsWith(`${KEY}MathsReached|`), 'the floor tier is reached, not met');
  });

  it("reads the mode's own formula, and says why nothing was rolled", () => {
    const system = { gatheringCraftingCheck: { routed: { rollFormula: ' 1d20 + 2 ' } } };
    assert.equal(tryFormula(system, 'routed'), '1d20 + 2');
    assert.equal(tryFormula(system, 'simple'), '');
    assert.equal(tryRefusal({ refusal: 'engine' }, text), `${KEY}NoEngine`);
    assert.equal(tryRefusal({ refusal: 'task' }, text), `${KEY}NoTask`);
    assert.ok(tryRefusal({ refusal: 'error', message: 'x' }, text).startsWith(`${KEY}Error|`));
    assert.equal(tryRefusal(rolled, text), '');
    assert.ok(
      tryRefusal({ refusal: 'start', message: 'x' }, text).startsWith(`${KEY}StartRefused|`)
    );
    assert.ok(
      tryRefusal({ refusal: 'refused', message: 'x' }, text).startsWith(`${KEY}NotRolled|`)
    );
    assert.equal(tryRefusal({ refusal: 'refused' }, text), `${KEY}NothingRolled`);
    assert.equal(tryRefusal({ ...rolled, refusal: 'refused' }, text), '', "a total is the body's");
  });
});

describe('which task editor tabs keep the inspector rail', () => {
  it('keeps it on Overview always, and on the tabs a mode draws a rail body on', () => {
    assert.deepEqual(RESULTS_RAIL_MODES, ['routed', 'd100', 'progressive']);
    const table = ['simple', 'routed', 'progressive', 'd100', null, 'toString'].map((mode) => [
      mode,
      ['overview', 'results', 'failure', 'validation'].filter((tab) => taskTabKeepsRail(tab, mode)),
    ]);
    assert.deepEqual(table, [
      ['simple', ['overview']],
      ['routed', ['overview', 'results']],
      ['progressive', ['overview', 'results']],
      ['d100', ['overview', 'results', 'failure']],
      [null, ['overview']],
      ['toString', ['overview']],
    ]);
  });
});
