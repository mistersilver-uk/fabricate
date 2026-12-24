/** The one Gathering Resolution Mode resolver, its runtime accessors and its pure mode writer. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { migrateGatheringSystemModes } from '../src/migration/migrateGatheringSystemModes.js';
import { MIGRATIONS } from '../src/migration/migrationRegistry.js';
import { checkSlotForMode } from '../src/systems/checkModifierResolver.js';
import {
  GATHERING_SYSTEM_MODE_VERSION,
  isLegacyGatheringWorld,
  MIGRATION_VERSION_SETTING,
  resolveGatheringResolution,
  resolveTaskResolution,
  runtimeResolutionBranch,
  runtimeResolutionStamp,
  runtimeTaskCheckEnabled,
  startTaskRefusal,
  withGatheringSystemMode,
  withResolvedTaskModes,
  withStoredSliceMode,
} from '../src/systems/gatheringResolutionMode.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';
import {
  GATHERING_RUN_MODES,
  GATHERING_SYSTEM_MODES,
  GATHERING_TASK_MODES,
} from '../src/systems/gatheringTaskModes.js';
import { normalizeSystem } from '../src/systems/normalize/system.js';

const checkOff = { gatheringCraftingCheck: { enabled: false } };

test('the mode lists: the legacy per-task four, the system four, and every run mode', () => {
  assert.deepEqual(GATHERING_TASK_MODES, ['straight', 'd100', 'routed', 'progressive']);
  assert.deepEqual(GATHERING_SYSTEM_MODES, ['simple', 'd100', 'routed', 'progressive']);
  assert.deepEqual(new Set(GATHERING_RUN_MODES), new Set([...GATHERING_SYSTEM_MODES, 'straight']));
});

test('a stored mode beats the task’s own, and the check flag is honoured', () => {
  for (const mode of ['d100', 'routed', 'progressive']) {
    const slice = { resolutionMode: mode };
    assert.deepEqual(resolveTaskResolution({ slice, task: { resolutionMode: 'straight' } }), {
      mode,
      checkEnabled: true,
      source: 'system',
    });
    assert.equal(resolveGatheringResolution({ slice, system: checkOff }).checkEnabled, false);
  }
});

test('Simple is check-off only, whatever the stored flag says', () => {
  const slice = { resolutionMode: 'simple' };
  for (const enabled of [true, false, undefined]) {
    const system = { gatheringCraftingCheck: { enabled } };
    assert.equal(resolveGatheringResolution({ slice, system }).checkEnabled, false);
  }
});

test('an absent or invalid stored mode is legacy: the task’s own mode, the flag ignored', () => {
  for (const resolutionMode of [undefined, null, 'straight', 'bogus']) {
    const slice = resolutionMode === undefined ? {} : { resolutionMode };
    assert.deepEqual(
      resolveTaskResolution({ slice, system: checkOff, task: { resolutionMode: 'routed' } }),
      { mode: 'routed', checkEnabled: true, source: 'legacy' }
    );
  }
  assert.equal(resolveTaskResolution({ task: { resolutionMode: 'bogus' } }).mode, 'd100');
});

test('the mode version is the registered migration that stores every system mode', () => {
  const entry = MIGRATIONS.find((migration) => migration.version === GATHERING_SYSTEM_MODE_VERSION);
  const world = { systems: [{ id: 's' }], gatheringConfig: {} };
  assert.deepEqual(entry.migrate(world), migrateGatheringSystemModes(world));
  assert.equal(isLegacyGatheringWorld('1.37.0'), true);
  assert.equal(isLegacyGatheringWorld(GATHERING_SYSTEM_MODE_VERSION), false);
});

test('the resolver reads the world migration version under its settings key', () => {
  assert.equal(MIGRATION_VERSION_SETTING, SETTING_KEYS.MIGRATION_VERSION);
});

test('the legacy gate is the world migration version, compared numerically', () => {
  const legacyAt = (migrationVersion) => resolveGatheringResolution({ migrationVersion }).source;
  assert.equal(legacyAt('1.37.9'), 'legacy');
  assert.equal(legacyAt('1.9.0'), 'legacy');
  assert.equal(legacyAt(null), 'legacy');
  assert.equal(legacyAt('not-a-version'), 'legacy');
  assert.equal(legacyAt(GATHERING_SYSTEM_MODE_VERSION), 'system');
  assert.equal(legacyAt('1.100.0'), 'system');
  const atVersion = resolveGatheringResolution({
    world: {
      getSetting: (key) =>
        key === MIGRATION_VERSION_SETTING ? GATHERING_SYSTEM_MODE_VERSION : null,
    },
    system: checkOff,
  });
  assert.deepEqual(atVersion, { mode: 'd100', checkEnabled: false, source: 'system' });
});

test('a legacy system writes no runtime stamp; a stored one stamps mode and check', () => {
  assert.equal(runtimeResolutionStamp({ slice: {} }), null);
  assert.deepEqual(
    runtimeResolutionStamp({ slice: { resolutionMode: 'routed' }, system: checkOff }),
    {
      resolutionMode: 'routed',
      checkEnabled: false,
    }
  );
});

test('tasks read under a stored mode carry it; legacy tasks are returned as they are', () => {
  const tasks = [{ id: 'a', resolutionMode: 'straight' }];
  assert.equal(withResolvedTaskModes(tasks, { slice: {} }), tasks);
  assert.deepEqual(withResolvedTaskModes(tasks, { slice: { resolutionMode: 'routed' } }), [
    { id: 'a', resolutionMode: 'routed' },
  ]);
});

test('runtime accessors: an absent check stamp reads as on, and the no-roll modes share a branch', () => {
  assert.equal(runtimeTaskCheckEnabled({}), true);
  assert.equal(runtimeTaskCheckEnabled({ checkEnabled: false }), false);
  assert.equal(runtimeResolutionBranch({ resolutionMode: 'simple' }), 'straight');
  assert.equal(runtimeResolutionBranch({ resolutionMode: 'straight' }), 'straight');
  assert.equal(runtimeResolutionBranch({ resolutionMode: 'routed' }), 'routed');
});

test('the start refusal: disabled first, then a mode that needs the check while it is off', () => {
  assert.equal(startTaskRefusal({ enabled: false, checkEnabled: false }), 'TASK_DISABLED');
  for (const resolutionMode of ['d100', 'routed', 'progressive']) {
    assert.equal(startTaskRefusal({ resolutionMode, checkEnabled: false }), 'GATHERING_CHECK_OFF');
    assert.equal(startTaskRefusal({ resolutionMode }), null);
  }
  for (const resolutionMode of ['simple', 'straight']) {
    assert.equal(startTaskRefusal({ resolutionMode, checkEnabled: false }), null);
  }
});

test('check slot mapping: routed and progressive roll their own slot, the rest none', () => {
  assert.equal(checkSlotForMode('routed'), 'routed');
  assert.equal(checkSlotForMode('progressive'), 'progressive');
  for (const mode of ['d100', 'simple', 'straight']) assert.equal(checkSlotForMode(mode), null);
});

test('the mode writer touches only the mode, so A to B to A restores the slice exactly', () => {
  const slice = { tasks: [{ id: 't', resolutionMode: 'd100' }], rules: { eventLimit: 2 } };
  const a = withGatheringSystemMode(slice, 'routed');
  const back = withGatheringSystemMode(withGatheringSystemMode(a, 'simple'), 'routed');
  assert.deepEqual(back, a);
  assert.deepEqual({ ...a, resolutionMode: undefined }, { ...slice, resolutionMode: undefined });
  assert.equal(slice.resolutionMode, undefined, 'the input is not mutated');
  assert.throws(() => withGatheringSystemMode(slice, 'straight'), TypeError);
});

test('an allowlist carries a valid stored mode through and never defaults one', () => {
  const rebuilt = { rules: {} };
  assert.deepEqual(withStoredSliceMode({ resolutionMode: 'progressive' }, rebuilt), {
    rules: {},
    resolutionMode: 'progressive',
  });
  for (const raw of [{}, { resolutionMode: 'straight' }, { resolutionMode: 'bogus' }, null]) {
    assert.equal(withStoredSliceMode(raw, rebuilt), rebuilt);
  }
});

test('the rich state resolves a system: its stored mode, else its economy’s legacy mode', () => {
  const config = {
    systems: {
      legacy: { economy: { resolutionMode: 'progressive' } },
      stored: { resolutionMode: 'routed', economy: { resolutionMode: 'progressive' } },
    },
  };
  const rich = new GatheringRichStateService({ getSetting: () => config });
  assert.deepEqual(rich.gatheringResolution({ id: 'legacy', ...checkOff }), {
    mode: 'progressive',
    checkEnabled: true,
    source: 'legacy',
  });
  assert.deepEqual(rich.gatheringResolution({ id: 'stored', ...checkOff }), {
    mode: 'routed',
    checkEnabled: false,
    source: 'system',
  });
  assert.equal(rich.gatheringResolution({ id: 'absent' }).mode, 'd100');
});

test('a normalized system with no check flag stores it on; a stored off stays off', () => {
  const system = normalizeSystem({ id: 'sys-n', name: 'Normalized' });
  assert.equal(system.gatheringCraftingCheck.enabled, true);
  const stored = resolveGatheringResolution({ slice: { resolutionMode: 'routed' }, system });
  assert.equal(stored.checkEnabled, true);
  const off = normalizeSystem({ id: 'sys-o', name: 'Off', ...checkOff });
  assert.equal(off.gatheringCraftingCheck.enabled, false);
  assert.equal(resolveGatheringResolution({ slice: {}, system: off }).checkEnabled, true, 'legacy');
});
