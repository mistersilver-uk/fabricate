// Salvage and gathering check parity: the salvage check now exposes the
// crafting simple/routed/progressive sub-object shapes, a system-level gathering
// check exists, and salvage components carry an optional per-component DC override.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.foundry = {
  utils: { randomID: () => Math.random().toString(36).slice(2) },
};
globalThis.game = { user: { isGM: true }, system: { id: 'dnd5e' }, actors: [], fabricate: null };
globalThis.ui = { notifications: { warn: () => {}, error: () => {} } };

const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
const { normalizeCheckEvaluation } = await import('../src/systems/normalize/checkEvaluation.js');
const { normalizeCheckAdvantage } = await import('../src/systems/normalize/checkAdvantage.js');

function makeManager() {
  return new CraftingSystemManager({ getRecipes: () => [] });
}

// ── Salvage check: simple/routed/progressive sub-objects ────────────────────

test('_normalizeSalvageCraftingCheck adds default simple/routed/progressive sub-objects', () => {
  const mgr = makeManager();
  const check = mgr._normalizeSalvageCraftingCheck({});
  // Macro/award/consumption fields preserved.
  assert.equal(check.enabled, false);
  assert.deepEqual(check.outcomes, ['fail', 'pass']);
  // Reuses the crafting shapes.
  assert.deepEqual(check.simple, {
    rollFormula: '',
    evaluation: normalizeCheckEvaluation(),
    offerSituationalBonus: true,
    advantage: normalizeCheckAdvantage(),
    dc: 15,
    thresholdMode: 'meet',
    dcMode: 'static',
    tiers: [],
    macroUuid: null,
    checkBreakage: { triggers: [] },
  });
  assert.equal(check.routed.type, 'relative');
  assert.equal(check.routed.dc, 15);
  assert.deepEqual(check.progressive, {
    awardMode: 'equal',
    thresholdMode: 'meet',
    rollFormula: '',
    evaluation: normalizeCheckEvaluation(),
    offerSituationalBonus: true,
    advantage: normalizeCheckAdvantage(),
    checkBreakage: { triggers: [] },
  });
});

test('_normalizeSalvageCraftingCheck normalizes provided salvage simple/progressive config and migrates crits', () => {
  const mgr = makeManager();
  const check = mgr._normalizeSalvageCraftingCheck({
    simple: { rollFormula: '1d20', dc: '18.6', thresholdMode: 'exceed' },
    progressive: {
      awardMode: 'partial',
      rollFormula: '2d6',
      diceCrits: [{ id: 'c1', die: '2d6', raw: 12, success: true, breakTools: false }],
    },
  });
  assert.equal(check.simple.rollFormula, '1d20');
  assert.equal(check.simple.dc, 18, 'dc truncates to an integer');
  assert.equal(check.simple.thresholdMode, 'exceed');
  assert.equal(check.simple.diceCrits, undefined, 'the legacy diceCrits field is dropped');
  assert.equal(check.progressive.awardMode, 'partial');
  assert.equal(check.progressive.rollFormula, '2d6');
  assert.equal(check.progressive.diceCrits, undefined, 'the legacy diceCrits field is dropped');
  // The legacy crit is migrated into a unified trigger forcing success.
  assert.equal(check.progressive.checkBreakage.triggers.length, 1);
  assert.equal(check.progressive.checkBreakage.triggers[0].outcome, 'success');
});

// ── System-level gathering check ────────────────────────────────────────────

test('_normalizeGatheringCraftingCheck defaults to enabled with simple/progressive/routed shapes', () => {
  const mgr = makeManager();
  const check = mgr._normalizeGatheringCraftingCheck({});
  // An absent switch reads as on; only a stored `false` turns the check off.
  assert.equal(check.enabled, true);
  assert.equal(mgr._normalizeGatheringCraftingCheck({ enabled: false }).enabled, false);
  assert.deepEqual(check.progressive, {
    awardMode: 'equal',
    thresholdMode: 'meet',
    rollFormula: '',
    evaluation: normalizeCheckEvaluation(),
    offerSituationalBonus: true,
    advantage: normalizeCheckAdvantage(),
    checkBreakage: { triggers: [] },
    awardStages: 'all',
  });
  assert.equal(check.routed.type, 'relative');
  // Each task's own difficulty is read until the check stores one DC for every attempt.
  assert.deepEqual([check.routed.dcScope, check.simple.dcScope], ['task', 'task']);
  // Simple's own slot defaults to no formula, so a system saved before it existed never rolls.
  assert.equal(check.simple.rollFormula, '');
  assert.equal(check.simple.dc, 15);
  const kept = mgr._normalizeGatheringCraftingCheck({ simple: { rollFormula: '1d20', dc: 9 } });
  assert.deepEqual([kept.simple.rollFormula, kept.simple.dc], ['1d20', 9]);
  // d100 stores its failure rule alone.
  assert.deepEqual(check.d100, { failureRule: 'none', failureBelow: 5 });
});

test('_normalizeSystem includes a normalized gatheringCraftingCheck', () => {
  const mgr = makeManager();
  const system = mgr._normalizeSystem({
    id: 'sys-1',
    name: 'Sys',
    gatheringCraftingCheck: { enabled: true, routed: { type: 'fixed' } },
  });
  assert.ok(system.gatheringCraftingCheck, 'gathering check is present on the system');
  assert.equal(system.gatheringCraftingCheck.enabled, true);
  assert.equal(system.gatheringCraftingCheck.routed.type, 'fixed');
});

// ── Per-component salvage DC override ───────────────────────────────────────

test('_normalizeSalvage coerces dcOverride (finite truncates, else null)', () => {
  const mgr = makeManager();
  assert.equal(mgr._normalizeSalvage({ enabled: true, dcOverride: '17.9' }).dcOverride, 17);
  assert.equal(mgr._normalizeSalvage({ enabled: true, dcOverride: 'nope' }).dcOverride, null);
  assert.equal(mgr._normalizeSalvage({ enabled: true }).dcOverride, null, 'absent → null');
  // The non-object default branch also carries the field.
  assert.equal(mgr._normalizeSalvage(null).dcOverride, null);
  // Re-normalizing a null override stays null (Number(null) is 0 — must not become 0).
  const once = mgr._normalizeSalvage({ enabled: true });
  assert.equal(mgr._normalizeSalvage(once).dcOverride, null, 'null override is idempotent');
  // A finite override round-trips unchanged.
  const withDc = mgr._normalizeSalvage({ enabled: true, dcOverride: 12 });
  assert.equal(mgr._normalizeSalvage(withDc).dcOverride, 12);
});

// ── Idempotence ─────────────────────────────────────────────────────────────

test('salvage + gathering check normalization is idempotent', () => {
  const mgr = makeManager();
  const salvageOnce = mgr._normalizeSalvageCraftingCheck({
    simple: { rollFormula: '1d20', dc: 18 },
    progressive: { awardMode: 'exceed', rollFormula: '2d6' },
  });
  assert.deepEqual(mgr._normalizeSalvageCraftingCheck(salvageOnce), salvageOnce);
  const gatherOnce = mgr._normalizeGatheringCraftingCheck({
    enabled: true,
    routed: { type: 'fixed' },
  });
  assert.deepEqual(mgr._normalizeGatheringCraftingCheck(gatherOnce), gatherOnce);
});

test('an older bundle with no Simple slot resolves every mode as it did before', async () => {
  const { resolveGatheringResolution } = await import('../src/systems/gatheringResolutionMode.js');
  const mgr = makeManager();
  const older = (enabled) =>
    mgr._normalizeSystem({ id: 'old', name: 'Old', gatheringCraftingCheck: { enabled } });
  const resolve = (system, resolutionMode) =>
    resolveGatheringResolution({ slice: { resolutionMode }, system }).checkEnabled;
  for (const enabled of [true, false]) {
    assert.equal(resolve(older(enabled), 'simple'), false, `Simple, switch ${enabled}`);
    for (const mode of ['d100', 'routed', 'progressive']) {
      assert.equal(resolve(older(enabled), mode), enabled, `${mode}, switch ${enabled}`);
    }
  }
  // An exported Simple slot survives a reload, and a build that drops it reads no roll again.
  const authored = mgr._normalizeSystem({
    id: 'new',
    name: 'New',
    gatheringCraftingCheck: { enabled: true, simple: { rollFormula: '1d20 + 2', dc: 11 } },
  });
  const reloaded = mgr._normalizeSystem(JSON.parse(JSON.stringify(authored)));
  assert.deepEqual(reloaded.gatheringCraftingCheck.simple, authored.gatheringCraftingCheck.simple);
  assert.equal(resolve(reloaded, 'simple'), true);
  const { simple: _dropped, ...downgraded } = reloaded.gatheringCraftingCheck;
  const upgraded = mgr._normalizeSystem({ ...reloaded, gatheringCraftingCheck: downgraded });
  assert.equal(resolve(upgraded, 'simple'), false);
});
