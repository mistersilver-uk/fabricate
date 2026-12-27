/**
 * A task read by name that consumes items says in the inspector's requirements card what each
 * attempt spends, ready or blocked, as the Tools row says which Tool it will use; a row that
 * carries no spend, such as an opaque blind one, says nothing of it.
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
  tmpPrefix: 'fabricate-task-requirements-spend-',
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

const SPEND = 'FABRICATE.App.Gathering.Detail.ConsumedSpend';
const items = '2 Bait or 3 Worms';
const spendOf = (root) => root.querySelector(':scope [data-gathering-consumes]');

describe('GatheringTaskRequirements spend line', () => {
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

  it('an available task says what each attempt spends, in place of no requirements', async () => {
    const root = await harness.mount({
      task: { id: 'task-fish', attemptable: true, blockedReasons: [], consumes: items },
    });
    assert.equal(spendOf(root)?.textContent.trim(), localized(SPEND, { items }));
    assert.ok(root.querySelector(':scope [data-gathering-no-requirements]') === null, 'not empty');
  });

  it('a blocked task says it too, above what is short', async () => {
    const short = { code: 'CONSUMED_BLOCKED', data: { taskId: 'task-fish', items } };
    const root = await harness.mount({
      task: { id: 'task-fish', attemptable: false, blockedReasons: [short], consumes: items },
    });
    assert.equal(spendOf(root)?.textContent.trim(), localized(SPEND, { items }));
    assert.ok(root.querySelector(':scope [data-gathering-blocked]'), 'the shortfall follows');
  });

  it('when every group is short, the line under it does not name them again', async () => {
    const lines = async (allShort) => {
      const short = { code: 'CONSUMED_BLOCKED', data: { taskId: 't', items, allShort } };
      const root = await harness.mount({
        task: { id: 't', attemptable: false, blockedReasons: [short], consumes: items },
      });
      const shown = [...root.querySelectorAll(':scope [data-gathering-blocked] li')].map((li) =>
        li.textContent.trim()
      );
      harness.remount();
      return shown;
    };
    const DETAIL = 'FABRICATE.App.Gathering.Detail.';
    assert.deepEqual(await lines(true), [localized(`${DETAIL}ConsumedShortUnnamed`)]);
    assert.deepEqual(await lines(false), [localized(`${DETAIL}ConsumedShort`, { items })]);
  });

  it('a row with no spend says nothing of it', async () => {
    const root = await harness.mount({
      task: { id: 'blind', attemptable: true, blockedReasons: [] },
    });
    assert.ok(spendOf(root) === null, 'no spend line');
  });
});
