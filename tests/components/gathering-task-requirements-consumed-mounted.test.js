/**
 * A task the selected items cannot pay for states in the inspector's requirements card what each
 * attempt spends from the reason's data, and names nothing when an opaque blind task's reason
 * carries none, rather than the engine's bare message.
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
  tmpPrefix: 'fabricate-task-requirements-consumed-',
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
const blockedTask = (reason) => ({
  id: 'task-fish',
  attemptable: false,
  blockedReasons: [{ code: 'CONSUMED_BLOCKED', message: 'engine-message', ...reason }],
});
const lines = (root) =>
  [...root.querySelectorAll(':scope [data-gathering-blocked] li')].map((li) =>
    li.textContent.trim()
  );

describe('GatheringTaskRequirements for missing materials', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('names what each attempt spends from the reason’s data', async () => {
    const items = '2 Bait or 3 Worms';
    const root = await harness.mount({
      task: blockedTask({ data: { taskId: 'task-fish', items } }),
    });
    assert.deepEqual(lines(root), [localized(`${DETAIL}ConsumedShort`, { items })]);
  });

  it('names nothing for a reason that carries no data', async () => {
    const root = await harness.mount({ task: blockedTask({ data: null }) });
    assert.deepEqual(lines(root), [localized(`${DETAIL}ConsumedShortUnnamed`)]);
  });
});
