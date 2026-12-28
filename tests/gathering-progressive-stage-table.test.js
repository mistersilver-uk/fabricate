/**
 * The shared Progressive stage table through the real engine: each row's player attempt, with the
 * order it sends, publishes the award report the table states and awards exactly the steps it
 * reads as granted, and the task rail's reader, given that same report, draws the table's
 * thresholds and states. Each row's draft also rolls through the engine's own sandbox, as the
 * rail's Roll does, and the rail's reader of that answer draws the row's sandbox states. A row
 * whose step has no usable cost is refused at start by both, and awards nothing.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { evaluatePreparedRunCheck } from '../src/systems/checkRoll.js';
import { runGatheringSandbox } from '../src/systems/gatheringSandboxAttempt.js';
import {
  progressiveSteps,
  progressiveTryReading,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringProgressiveTryModel.js';

import {
  PROGRESSIVE_STAGE_TABLE,
  sandboxReading,
  stageComponents,
  stageResults,
  withSpentSteps,
} from './fixtures/progressiveGatheringStageTable.js';
import { economyWorld, TASK_ID } from './helpers/gatheringEconomyWorld.js';
import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';
import { installTermBearingRoll } from './helpers/termBearingRoll.js';

const text = (key) => key;
const byText = (left, right) => left.localeCompare(right);
const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;

function world(row) {
  const components = stageComponents(row).map((entry) => ({
    ...entry,
    name: entry.id,
    registeredItemUuid: uuidOf(entry.id),
  }));
  const fixture = gatheringFixture({
    mode: 'progressive',
    components,
    resultGroups: [{ id: 'group-steps', name: 'Steps', results: stageResults(row) }],
  });
  fixture.system.gatheringCraftingCheck.progressive = { rollFormula: '1d20', ...row.award };
  fixture.environment.rules.progressiveEvents = false;
  if (row.reorder === false) fixture.task.allowPlayerResultReorder = false;
  const sources = Object.fromEntries(
    components.map((entry) => [
      uuidOf(entry.id),
      compendiumSourceItem({ uuid: uuidOf(entry.id), name: entry.id, img: '' }),
    ])
  );
  return { fixture, components, sources };
}

async function attempt(row) {
  const { fixture, components, sources } = world(row);
  const result = await runRealGatheringAttempt({
    ...fixture,
    sources,
    versioned: true,
    startArgs: row.order ? { resultOrder: row.order } : {},
    resolvedCheckResult: {
      success: true,
      status: 'success',
      outcome: null,
      value: row.total,
      data: { total: row.total, formula: '1d20' },
    },
  });
  return { result, components, system: fixture.system, task: fixture.environment.tasks?.[0] };
}

/** The ids of the steps a row reads as granted, partial included, as the award names them. */
const grantedComponents = (row) =>
  stageResults(row)
    .filter((_, index) => ['granted', 'partial'].includes(row.states[index]))
    .map((result) => result.componentId);

describe('the shared Progressive stage table, through the real engine', () => {
  for (const row of PROGRESSIVE_STAGE_TABLE) {
    it(`${row.id}: the engine's report and award, and the ladder's reading of them`, async () => {
      const { result, components, system } = await attempt(row);
      const record = result.record;
      const reported = record?.checkResult?.resolutionMeta ?? null;
      const awarded = result.actor.items.map((item) => item.name);
      assert.equal(result.error, null, JSON.stringify(result.error));
      if (row.refused) {
        assert.equal(result.response?.accepted, false, 'the start is refused');
        assert.equal(result.response?.blockedReasons?.[0]?.code, row.refused, 'for its step');
        assert.equal(reported, null, 'with no report');
        assert.deepEqual(awarded, [], 'and nothing is awarded');
      } else {
        assert.deepEqual(reported, withSpentSteps(row.meta, row), 'the award report');
        assert.deepEqual(
          awarded.toSorted(byText),
          grantedComponents(row).toSorted(byText),
          'the award'
        );
      }
      const task = { resultGroups: [{ id: 'group-steps', results: stageResults(row) }] };
      const steps = progressiveSteps({ task, system, components });
      assert.deepEqual(
        steps.map((step) => step.threshold),
        row.thresholds,
        'the ladder thresholds'
      );
      if (row.meta === null) return;
      const reading = progressiveTryReading({
        task,
        system,
        components,
        result: { outcome: { checkResult: record.checkResult }, check: { value: row.total } },
        text,
      });
      assert.deepEqual(
        reading.steps.map((step) => step.state),
        row.states,
        'the ladder states'
      );
    });
  }
});

let restore = () => {};
afterEach(() => {
  restore();
  restore = () => {};
});

/**
 * The rail's Roll on a row: the row's steps as the editor's draft of the stored task, rolled by the
 * engine's own sandbox in Progressive with every die landing on the row's total.
 */
async function sandboxAttempt(row) {
  const globals = installTriggerGlobals();
  const dice = installTermBearingRoll({ total: row.total });
  restore = () => {
    dice.restore();
    globals.restore();
  };
  const economy = economyWorld({ mode: 'progressive', passes: true });
  const { engine, actor } = economy.world;
  engine.versionedRunAuthority.evaluatePreparedRunCheck = evaluatePreparedRunCheck;
  const components = stageComponents(row);
  economy.world.systems[0].components = components;
  const system = structuredClone(economy.world.systems[0]);
  system.gatheringCraftingCheck.progressive = { rollFormula: '1d20', ...row.award };
  const library = economy.world.settings.get(SETTING_KEYS.GATHERING_CONFIG);
  const stored = library.systems[system.id].tasks.find((task) => task.id === TASK_ID);
  const draft = {
    ...structuredClone(stored),
    resultGroups: [{ id: 'group-steps', name: 'Steps', results: stageResults(row) }],
    ...(row.reorder === false && { allowPlayerResultReorder: false }),
  };
  const result = await runGatheringSandbox(engine, {
    system,
    taskId: TASK_ID,
    mode: 'progressive',
    actor,
    draft,
  });
  return { result, draft, system, components };
}

describe('the shared Progressive stage table, through the rail’s sandbox roll', () => {
  for (const row of PROGRESSIVE_STAGE_TABLE) {
    it(`${row.id}: the sandbox's answer, as the ladder reads it`, async () => {
      const { result, draft, system, components } = await sandboxAttempt(row);
      const reading = progressiveTryReading({ task: draft, system, components, result, text });
      if (row.refused) {
        assert.equal(result.refusal, 'start', JSON.stringify(result));
        assert.equal(result.code, row.refused, 'the start gate names the step');
        assert.equal(result.check, undefined, 'nothing is rolled');
        assert.equal(reading, null, 'the ladder draws no roll; the shared refusal says why');
        return;
      }
      const expected = sandboxReading(row);
      assert.equal(result.refusal, undefined, JSON.stringify(result));
      assert.equal(result.mode, 'progressive');
      assert.deepEqual(
        result.outcome.checkResult.resolutionMeta,
        withSpentSteps(expected.meta, row),
        'the report'
      );
      assert.equal(reading.total, row.total, 'the total the cut is drawn at');
      assert.deepEqual(
        reading.steps.map((step) => step.state),
        expected.states,
        'the ladder states, in authored order'
      );
    });
  }
});
