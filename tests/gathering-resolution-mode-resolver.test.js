/** The one Gathering Resolution Mode resolver, its runtime accessors and its pure mode writer. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { migrateGatheringSystemModes } from '../src/migration/migrateGatheringSystemModes.js';
import { MIGRATIONS } from '../src/migration/migrationRegistry.js';
import { checkSlotForMode } from '../src/systems/checkModifierResolver.js';
import {
  awaitsGatheringModeUpgrade,
  GATHERING_SYSTEM_MODE_VERSION,
  MIGRATION_VERSION_SETTING,
  resolveGatheringResolution,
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

const NO_MODE = { mode: null, checkEnabled: false, source: 'none' };
const upgraded = { migrationVersion: GATHERING_SYSTEM_MODE_VERSION };

test('the mode lists: the legacy per-task four, the system four, and every run mode', () => {
  assert.deepEqual(GATHERING_TASK_MODES, ['straight', 'd100', 'routed', 'progressive']);
  assert.deepEqual(GATHERING_SYSTEM_MODES, ['simple', 'd100', 'routed', 'progressive']);
  assert.deepEqual(new Set(GATHERING_RUN_MODES), new Set([...GATHERING_SYSTEM_MODES, 'straight']));
});

test('a stored mode is the mode, in any world, and the check flag is honoured', () => {
  for (const mode of ['d100', 'routed', 'progressive']) {
    const slice = { resolutionMode: mode };
    for (const migrationVersion of ['1.37.0', GATHERING_SYSTEM_MODE_VERSION]) {
      assert.deepEqual(resolveGatheringResolution({ slice, migrationVersion }), {
        mode,
        checkEnabled: true,
        source: 'system',
      });
    }
    assert.equal(resolveGatheringResolution({ slice, system: checkOff }).checkEnabled, false);
  }
});

test("Simple's check is on only while switched on with an active check of its own", () => {
  const slice = { resolutionMode: 'simple' };
  const checkOf = (enabled, simple) => ({ gatheringCraftingCheck: { enabled, simple } });
  const count = { evaluation: { product: 'count' } };
  const read = (system) => resolveGatheringResolution({ slice, system }).checkEnabled;
  for (const enabled of [true, undefined]) {
    assert.equal(read(checkOf(enabled, { rollFormula: '1d20' })), true);
    assert.equal(read(checkOf(enabled, count)), true, 'a count needs no formula');
    for (const rollFormula of ['', '  ', '@craftingmod', ' + @craftingmod']) {
      assert.equal(read(checkOf(enabled, { rollFormula })), false, rollFormula);
    }
    assert.equal(read(checkOf(enabled, undefined)), false, 'no simple slot, no roll');
  }
  assert.equal(read(checkOf(false, { rollFormula: '1d20' })), false, 'switched off');
});

test('below the mode version, an absent or invalid stored mode is no mode, never d100', () => {
  for (const resolutionMode of [undefined, null, 'straight', 'bogus']) {
    const slice = resolutionMode === undefined ? {} : { resolutionMode };
    for (const system of [null, checkOff, { gatheringCraftingCheck: { enabled: true } }]) {
      assert.deepEqual(resolveGatheringResolution({ slice, system }), NO_MODE);
    }
  }
});

test('at the mode version, an absent or invalid stored mode is d100 with the check flag', () => {
  for (const resolutionMode of [undefined, 'straight', 'bogus']) {
    const slice = resolutionMode === undefined ? {} : { resolutionMode };
    assert.deepEqual(resolveGatheringResolution({ slice, ...upgraded }), {
      mode: 'd100',
      checkEnabled: true,
      source: 'system',
    });
  }
});

test('the mode version is the registered migration that stores every system mode', () => {
  const entry = MIGRATIONS.find((migration) => migration.version === GATHERING_SYSTEM_MODE_VERSION);
  const world = { systems: [{ id: 's' }], gatheringConfig: {} };
  assert.deepEqual(entry.migrate(world), migrateGatheringSystemModes(world));
  assert.equal(awaitsGatheringModeUpgrade('1.37.0'), true);
  assert.equal(awaitsGatheringModeUpgrade(GATHERING_SYSTEM_MODE_VERSION), false);
});

test('the resolver reads the world migration version under its settings key', () => {
  assert.equal(MIGRATION_VERSION_SETTING, SETTING_KEYS.MIGRATION_VERSION);
});

test('the upgrade gate is the world migration version, compared numerically', () => {
  const sourceAt = (migrationVersion) => resolveGatheringResolution({ migrationVersion }).source;
  assert.equal(sourceAt('1.37.9'), 'none');
  assert.equal(sourceAt('1.9.0'), 'none');
  assert.equal(sourceAt(null), 'none');
  assert.equal(sourceAt('not-a-version'), 'none');
  assert.equal(sourceAt(GATHERING_SYSTEM_MODE_VERSION), 'system');
  assert.equal(sourceAt('1.100.0'), 'system');
  const atVersion = resolveGatheringResolution({
    world: {
      getSetting: (key) =>
        key === MIGRATION_VERSION_SETTING ? GATHERING_SYSTEM_MODE_VERSION : null,
    },
    system: checkOff,
  });
  assert.deepEqual(atVersion, { mode: 'd100', checkEnabled: false, source: 'system' });
});

test('every system stamps its runtime tasks: no mode below the version, else mode and check', () => {
  assert.deepEqual(runtimeResolutionStamp({ slice: {} }), {
    resolutionMode: null,
    checkEnabled: false,
  });
  assert.deepEqual(runtimeResolutionStamp({ slice: {}, ...upgraded }), {
    resolutionMode: 'd100',
    checkEnabled: true,
  });
  assert.deepEqual(
    runtimeResolutionStamp({ slice: { resolutionMode: 'routed' }, system: checkOff }),
    {
      resolutionMode: 'routed',
      checkEnabled: false,
    }
  );
});

test('tasks read under their system carry its mode, never their own', () => {
  const tasks = [{ id: 'a', resolutionMode: 'straight' }];
  assert.deepEqual(withResolvedTaskModes(tasks, { slice: {} }), [
    { id: 'a', resolutionMode: null },
  ]);
  assert.deepEqual(withResolvedTaskModes(tasks, { slice: { resolutionMode: 'routed' } }), [
    { id: 'a', resolutionMode: 'routed' },
  ]);
});

test('runtime accessors: an absent check stamp reads as on, and the no-roll modes share a branch', () => {
  assert.equal(runtimeTaskCheckEnabled({}), true);
  assert.equal(runtimeTaskCheckEnabled({ checkEnabled: false }), false);
  assert.equal(runtimeResolutionBranch({ resolutionMode: 'simple' }), 'straight');
  assert.equal(runtimeResolutionBranch({ resolutionMode: 'simple', checkEnabled: true }), 'simple');
  assert.equal(runtimeResolutionBranch({ resolutionMode: 'straight' }), 'straight');
  assert.equal(runtimeResolutionBranch({ resolutionMode: 'routed' }), 'routed');
});

test('the start refusal: disabled, then no mode, then a mode that needs the check while it is off', () => {
  assert.equal(startTaskRefusal({ enabled: false, checkEnabled: false }), 'TASK_DISABLED');
  for (const task of [{}, { resolutionMode: null, checkEnabled: false }]) {
    assert.equal(startTaskRefusal(task), 'GATHERING_NOT_UPGRADED');
  }
  for (const resolutionMode of ['d100', 'routed', 'progressive']) {
    assert.equal(startTaskRefusal({ resolutionMode, checkEnabled: false }), 'GATHERING_CHECK_OFF');
    assert.equal(startTaskRefusal({ resolutionMode }), null);
  }
  for (const resolutionMode of ['simple', 'straight']) {
    assert.equal(startTaskRefusal({ resolutionMode, checkEnabled: false }), null);
  }
});

test('check slot mapping: Simple, routed and progressive roll their own slot, the rest none', () => {
  for (const mode of ['simple', 'routed', 'progressive'])
    assert.equal(checkSlotForMode(mode), mode);
  for (const mode of ['d100', 'straight']) assert.equal(checkSlotForMode(mode), null);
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

test('the rich state resolves a system by its stored mode, never its economy’s', () => {
  const config = {
    systems: {
      unstored: { economy: { resolutionMode: 'progressive' } },
      stored: { resolutionMode: 'routed', economy: { resolutionMode: 'progressive' } },
    },
  };
  const rich = new GatheringRichStateService({ getSetting: () => config });
  assert.deepEqual(rich.gatheringResolution({ id: 'unstored', ...checkOff }), NO_MODE);
  assert.deepEqual(rich.gatheringResolution({ id: 'stored', ...checkOff }), {
    mode: 'routed',
    checkEnabled: false,
    source: 'system',
  });
  const at = (key) => (key === MIGRATION_VERSION_SETTING ? GATHERING_SYSTEM_MODE_VERSION : config);
  const upgradedRich = new GatheringRichStateService({ getSetting: at });
  assert.equal(upgradedRich.gatheringResolution({ id: 'unstored' }).mode, 'd100');
  assert.equal(upgradedRich.gatheringResolution({ id: 'absent' }).mode, 'd100');
});

test('a normalized system with no check flag stores it on; a stored off stays off', () => {
  const system = normalizeSystem({ id: 'sys-n', name: 'Normalized' });
  assert.equal(system.gatheringCraftingCheck.enabled, true);
  const stored = resolveGatheringResolution({ slice: { resolutionMode: 'routed' }, system });
  assert.equal(stored.checkEnabled, true);
  const off = normalizeSystem({ id: 'sys-o', name: 'Off', ...checkOff });
  assert.equal(off.gatheringCraftingCheck.enabled, false);
  assert.equal(
    resolveGatheringResolution({ slice: {}, system: off, ...upgraded }).checkEnabled,
    false
  );
});
