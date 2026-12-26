/**
 * A task waiting on the weather or time of day names what it needs by the GM's vocabulary labels
 * in the inspector's requirements card; a reason built without labels names the stored ids.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  PLAYER_APP_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-task-requirements-conditions-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...STATUS_TONE_RAW_MODULES,
  ],
  compiledModules: [
    ...PLAYER_APP_COMPILED_MODULES,
    'src/ui/svelte/apps/gathering/GatheringTaskRequirements.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/gathering/GatheringTaskRequirements.svelte',
});

const DETAIL = 'FABRICATE.App.Gathering.Detail.';
const blockedTask = (data) => ({
  id: 'task-rain',
  attemptable: false,
  blockedReasons: [{ code: 'CONDITIONS_BLOCKED', data }],
});
const lines = (root) =>
  [...root.querySelectorAll(':scope [data-gathering-blocked] li')].map((li) =>
    li.textContent.trim()
  );

describe('GatheringTaskRequirements for unmet conditions', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('names the required weather and time of day by their labels', async () => {
    const root = await harness.mount({
      task: blockedTask({
        taskId: 'task-rain',
        requiredWeather: ['rain', 'acid-fog'],
        requiredTimeOfDay: ['night'],
        requiredWeatherLabels: ['Rain', 'acid-fog'],
        requiredTimeOfDayLabels: ['Moonlit night'],
      }),
    });
    assert.deepEqual(lines(root), [
      localized(`${DETAIL}RequiresTimeOfDay`, { values: 'Moonlit night' }),
      localized(`${DETAIL}RequiresWeather`, { values: 'Rain, acid-fog' }),
    ]);
  });

  it('names the stored ids for a reason that carries no labels', async () => {
    const root = await harness.mount({
      task: blockedTask({ taskId: 'task-rain', requiredWeather: ['rain'], requiredTimeOfDay: [] }),
    });
    assert.deepEqual(lines(root), [localized(`${DETAIL}RequiresWeather`, { values: 'rain' })]);
  });
});
