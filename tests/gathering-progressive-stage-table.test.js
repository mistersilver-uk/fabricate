/**
 * The shared Progressive stage table through the real engine: each row's attempt publishes the
 * award report the table states and awards exactly the steps it reads as granted, and the task
 * rail's reader, given that same report, draws the table's thresholds and states. A row whose step
 * has no usable cost is refused and awards nothing.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  progressiveSteps,
  progressiveTryReading,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringProgressiveTryModel.js';

import {
  PROGRESSIVE_STAGE_TABLE,
  stageComponents,
  stageResults,
} from './fixtures/progressiveGatheringStageTable.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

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
      if (row.meta === null) {
        assert.equal(reported, null, 'a step no total can spend is refused, with no report');
        assert.deepEqual(awarded, [], 'and nothing is awarded');
      } else {
        assert.deepEqual(reported, row.meta, 'the award report');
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
