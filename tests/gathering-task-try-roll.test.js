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
import { economyWorld, TASK_ID } from './helpers/gatheringEconomyWorld.js';
import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const text = (key, fallback, data) => (data ? `${key}|${JSON.stringify(data)}` : key);

let restore = null;
afterEach(() => {
  restore?.();
  restore = null;
});

/** A Routed economy world whose authority rolls a real d20 (11), with the check's DC at `dc`. */
function routedWorld(dc) {
  const globals = installTriggerGlobals();
  restore = globals.restore;
  const economy = economyWorld({ passes: true, mode: 'routed' });
  const { engine } = economy.world;
  engine.versionedRunAuthority.evaluatePreparedRunCheck = evaluatePreparedRunCheck;
  const system = structuredClone(economy.world.systems[0]);
  system.gatheringCraftingCheck.routed.dc = dc;
  const library = () => economy.world.settings.get(SETTING_KEYS.GATHERING_CONFIG);
  const before = JSON.stringify([...economy.world.settings.entries()]);
  const roll = (draft) =>
    runGatheringSandbox(engine, {
      system,
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: TASK_ID,
      mode: 'routed',
      actor: economy.world.actor,
      draft,
    });
  const unchanged = () => JSON.stringify([...economy.world.settings.entries()]) === before;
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
    assert.ok(world.unchanged(), 'no setting is written');
    const reading = routedTryReading({ task: draft, system: world.system, result, text });
    assert.deepEqual(reading.chip, { label: `${KEY}Granted`, tone: 'positive' });
    assert.deepEqual(
      reading.rows.map((row) => [row.id, row.value, row.danger === true]),
      [
        ['outcome', 'Yield', false],
        ['awards', 'Draft haul', false],
      ]
    );
  });

  it('reads an outcome no set is assigned to as refused, awarding nothing', async () => {
    const world = routedWorld(5);
    const draft = draftOf(world, [set('other', 'Other', [])]);
    const result = await world.roll(draft);
    assert.ok(world.unchanged(), 'a refused roll writes nothing either');
    const reading = routedTryReading({ task: draft, system: world.system, result, text });
    assert.deepEqual(reading.chip, { label: `${KEY}Refused`, tone: 'danger' });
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
    assert.deepEqual(reading.chip, { label: `${KEY}Failed`, tone: 'negative' });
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
    assert.ok(tryMaths(bare, '', text).includes(`${KEY}MathsDice`));
    assert.equal(tryMaths({ refusal: 'engine' }, '', text), '');
  });

  it("reads the mode's own formula, and says why nothing was rolled", () => {
    const system = { gatheringCraftingCheck: { routed: { rollFormula: ' 1d20 + 2 ' } } };
    assert.equal(tryFormula(system, 'routed'), '1d20 + 2');
    assert.equal(tryFormula(system, 'simple'), '');
    assert.equal(tryRefusal({ refusal: 'engine' }, text), `${KEY}NoEngine`);
    assert.equal(tryRefusal({ refusal: 'task' }, text), `${KEY}NoTask`);
    assert.ok(tryRefusal({ refusal: 'error', message: 'x' }, text).startsWith(`${KEY}Error|`));
    assert.equal(tryRefusal(rolled, text), '');
  });
});

describe('which task editor tabs keep the inspector rail', () => {
  it('keeps it on Overview always, and on Results only in a mode with a rail body', () => {
    assert.deepEqual(RESULTS_RAIL_MODES, ['routed']);
    const table = ['simple', 'routed', 'progressive', 'd100', null].map((mode) => [
      mode,
      ['overview', 'results', 'validation'].filter((tab) => taskTabKeepsRail(tab, mode)),
    ]);
    assert.deepEqual(table, [
      ['simple', ['overview']],
      ['routed', ['overview', 'results']],
      ['progressive', ['overview']],
      ['d100', ['overview']],
      [null, ['overview']],
    ]);
  });
});
