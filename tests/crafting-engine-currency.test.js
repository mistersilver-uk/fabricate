import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DND5E_CURRENCY_PRESETS,
  PF2E_CURRENCY_PRESETS,
  seedCurrencyPresets,
} from '../src/config/currencyPresets.js';
import { CraftingSystemManager } from '../src/systems/CraftingSystemManager.js';
import { Pf2eInventoryCoinAdapter } from '../src/systems/Pf2eInventoryCoinAdapter.js';
import {
  CURRENCY_MACRO_KEYS,
  CURRENCY_PROFILE_CODES,
  buildCurrencySpendUpdates,
  canAddCurrencySubUnit,
  currencySubUnitOptions,
  currencyUnitDisplayName,
  formatCurrencyRequirement,
  normalizeCurrencyConfig,
  normalizeCurrencyUnit,
  normalizeWorldCurrencyConfig,
  readCurrencyBalances,
  resolveCurrencyUnitByName,
  validateCurrencyProfile,
} from '../src/systems/currencyProfile.js';

const CODES = CURRENCY_PROFILE_CODES;
const codesOf = (profile) => profile.issues.map((issue) => issue.code);

function getProperty(object, path) {
  if (!object || !path) return undefined;
  return String(path)
    .split('.')
    .reduce((value, key) => (value == null ? undefined : value[key]), object);
}

function setupGlobals(systemConfig) {
  globalThis.foundry = {
    utils: {
      getProperty,
      randomID: () => 'generated-id',
    },
  };
  globalThis.game = {
    fabricate: {
      getCraftingSystemManager: () => ({
        getSystem: () => systemConfig,
      }),
    },
  };
}

test('currency profile validation rejects circular and stale sub-unit references', () => {
  const circular = validateCurrencyProfile([
    { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [{ unitId: 'sp', amount: 10 }] },
    { id: 'sp', label: 'Silver', abbreviation: 'sp', actorPath: 'system.currency.sp', contains: [{ unitId: 'gp', amount: 10 }] },
  ]);
  assert.equal(circular.valid, false);
  assert.ok(codesOf(circular).includes(CODES.CIRCULAR_REFERENCE));

  const stale = validateCurrencyProfile([
    { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [{ unitId: 'missing', amount: 10 }] },
  ]);
  assert.equal(stale.valid, false);
  assert.ok(codesOf(stale).includes(CODES.UNKNOWN_SUB_UNIT));
});

// Sub-unit eligibility and conflicting-conversion-path rule:
// reachable(parent) ∩ reachable(child) must be empty.
function ladderUnit(id, contains = []) {
  return { id, label: id, abbreviation: id, actorPath: `system.currency.${id}`, contains };
}

test('canAddCurrencySubUnit rejects a descendant reachable through an existing chain', () => {
  // Chain P -> A -> B -> C. Adding C directly to P would give P two paths to C.
  const units = [
    ladderUnit('p', [{ unitId: 'a', amount: 10 }]),
    ladderUnit('a', [{ unitId: 'b', amount: 10 }]),
    ladderUnit('b', [{ unitId: 'c', amount: 10 }]),
    ladderUnit('c'),
  ];
  assert.equal(canAddCurrencySubUnit(units, 'p', 'c'), false);
  assert.equal(canAddCurrencySubUnit(units, 'p', 'b'), false);
  // A still legitimately reaches C and B; adding the next rung in a fresh chain is fine.
  assert.equal(canAddCurrencySubUnit(units, 'c', 'p'), false); // cycle
});

test('validateCurrencyProfile rejects a unit with two paths to the same descendant', () => {
  // P -> A -> B -> C and also P -> C: two distinct paths to C.
  const chainConflict = validateCurrencyProfile([
    ladderUnit('p', [
      { unitId: 'a', amount: 10 },
      { unitId: 'c', amount: 1000 },
    ]),
    ladderUnit('a', [{ unitId: 'b', amount: 10 }]),
    ladderUnit('b', [{ unitId: 'c', amount: 10 }]),
    ladderUnit('c'),
  ]);
  assert.equal(chainConflict.valid, false);
  assert.deepEqual(
    chainConflict.issues.map(({ code, params }) => ({ code, params })),
    [{ code: CODES.CONFLICTING_PATHS, params: { label: 'p', unitId: 'c' } }]
  );
});

test('canAddCurrencySubUnit rejects a diamond (shared child via the new edge)', () => {
  // gp -> sp; ep -> sp. Adding ep to gp gives gp two paths to sp (gp->sp and gp->ep->sp).
  const units = [
    ladderUnit('gp', [{ unitId: 'sp', amount: 10 }]),
    ladderUnit('ep', [{ unitId: 'sp', amount: 5 }]),
    ladderUnit('sp'),
  ];
  assert.equal(canAddCurrencySubUnit(units, 'gp', 'ep'), false);
});

test('validateCurrencyProfile allows a node shared by two different parents', () => {
  // The legitimate DAG: gp -> sp and ep -> sp built separately is valid (no single unit reaches sp
  // twice). sp is still addable to a fresh parent.
  const units = [
    ladderUnit('gp', [{ unitId: 'sp', amount: 10 }]),
    ladderUnit('ep', [{ unitId: 'sp', amount: 5 }]),
    ladderUnit('sp', [{ unitId: 'cp', amount: 10 }]),
    ladderUnit('cp'),
    ladderUnit('pp'),
  ];
  const profile = validateCurrencyProfile(units);
  assert.equal(profile.valid, true, profile.errors.join('; '));
  // pp has nothing in common with sp's subtree, so sp remains addable to it.
  assert.equal(canAddCurrencySubUnit(units, 'pp', 'sp'), true);
});

test('canAddCurrencySubUnit still excludes self, already-contained, and cycles', () => {
  const units = [
    ladderUnit('gp', [{ unitId: 'sp', amount: 10 }]),
    ladderUnit('sp', [{ unitId: 'cp', amount: 10 }]),
    ladderUnit('cp'),
  ];
  assert.equal(canAddCurrencySubUnit(units, 'gp', 'gp'), false); // self
  assert.equal(canAddCurrencySubUnit(units, 'gp', 'sp'), false); // already contained
  assert.equal(canAddCurrencySubUnit(units, 'gp', 'cp'), false); // descendant
  assert.equal(canAddCurrencySubUnit(units, 'cp', 'gp'), false); // cycle
  assert.equal(canAddCurrencySubUnit(units, 'sp', 'gp'), false); // cycle (sp reaches cp, gp reaches sp,cp)
});

test('currencySubUnitOptions only offers conflict-free sub-units and labels an unauthored abbreviation', () => {
  const units = [
    ladderUnit('gp', [{ unitId: 'sp', amount: 10 }]),
    ladderUnit('sp', [{ unitId: 'cp', amount: 10 }]),
    ladderUnit('cp'),
    // Unauthored abbreviation ('') with a label; must fall back to the label, never the id.
    { id: 'gem', label: 'Gemstone', abbreviation: '', actorPath: 'system.currency.gem', contains: [] },
  ];
  const options = currencySubUnitOptions(units, 'gp');
  // gp already reaches sp and cp; gem is unrelated and eligible.
  assert.deepEqual(
    options.map((option) => option.id),
    ['gem'],
  );
  // An unauthored abbreviation resolves to the unit's label, not the raw id.
  assert.equal(options[0].abbreviation, 'Gemstone');
});

test('normalizeCurrencyConfig defaults, trims, and drops the legacy inventoryMode field', () => {
  const defaults = normalizeCurrencyConfig({ enabled: true });
  assert.equal('inventoryMode' in defaults, false);
  assert.equal(defaults.spendStrategy, 'actorProperty');
  assert.equal(defaults.providerId, '');
  // Every DECLARED slot, emitted empty.
  assert.deepEqual(
    Object.keys(defaults.macros).sort(),
    [...CURRENCY_MACRO_KEYS].sort()
  );
  assert.deepEqual(
    Object.values(defaults.macros),
    CURRENCY_MACRO_KEYS.map(() => '')
  );

  const trimmed = normalizeCurrencyConfig({
    enabled: true,
    spendStrategy: 'macro',
    providerId: '  pf2e-inventory  ',
    macros: { canAfford: '  Macro.a  ', increment: '', decrement: 'Macro.d', bogus: 'x' },
  });
  assert.equal(trimmed.spendStrategy, 'macro');
  assert.equal('inventoryMode' in trimmed, false);
  assert.equal(trimmed.providerId, 'pf2e-inventory');
  assert.deepEqual(trimmed.macros, {
    canAfford: 'Macro.a',
    increment: '',
    decrement: 'Macro.d',
    balance: '',
  });

  // Legacy nested actorInventory + inventoryMode: 'macro' maps forward to the peer macro strategy
  // and drops inventoryMode; round-trips stably.
  const legacy = normalizeCurrencyConfig({
    spendStrategy: 'actorInventory',
    inventoryMode: 'macro',
  });
  assert.equal(legacy.spendStrategy, 'macro');
  assert.equal('inventoryMode' in legacy, false);
  assert.deepEqual(normalizeCurrencyConfig(legacy), legacy);

  // An unknown spendStrategy falls back to actorProperty.
  const fallback = normalizeCurrencyConfig({ spendStrategy: 'nonsense' });
  assert.equal(fallback.spendStrategy, 'actorProperty');
});

test('validateCurrencyProfile enforces macro config and actorInventory denominations', () => {
  const units = [{ id: 'gp', label: 'Gold', abbreviation: 'gp' }];

  const missingMacros = validateCurrencyProfile(units, {
    spendStrategy: 'macro',
    macros: {},
  });
  assert.equal(missingMacros.valid, false);
  assert.deepEqual(codesOf(missingMacros), [
    CODES.CAN_AFFORD_MACRO_REQUIRED,
    CODES.DECREMENT_MACRO_REQUIRED,
  ]);

  // increment stays optional.
  const incrementOptional = validateCurrencyProfile(units, {
    spendStrategy: 'macro',
    macros: { canAfford: 'Macro.a', decrement: 'Macro.d' },
  });
  assert.equal(incrementOptional.valid, true);

  // actorInventory still requires a pf2e denomination, not a macro set. The unit id "coins"
  // is not a pf2e denomination and carries no explicit denomination, so it fails.
  const providerUnits = [{ id: 'coins', label: 'Coins', abbreviation: 'c' }];
  const inventoryMode = validateCurrencyProfile(providerUnits, {
    spendStrategy: 'actorInventory',
  });
  assert.equal(inventoryMode.valid, false);
  assert.deepEqual(codesOf(inventoryMode), [CODES.INVALID_DENOMINATION]);

  // The same unit is fine under the macro strategy (abbreviation present, macros configured).
  const macroOk = validateCurrencyProfile(providerUnits, {
    spendStrategy: 'macro',
    macros: { canAfford: 'Macro.a', decrement: 'Macro.d' },
  });
  assert.equal(macroOk.valid, true);

  // actorProperty still requires an actor path.
  const propertyMode = validateCurrencyProfile(units, { spendStrategy: 'actorProperty' });
  assert.equal(propertyMode.valid, false);
  assert.deepEqual(
    propertyMode.issues.map(({ code, params }) => ({ code, params })),
    [{ code: CURRENCY_PROFILE_CODES.MISSING_ACTOR_PATH, params: { label: 'Gold' } }]
  );
});

test('validateCurrencyProfile renders its errors from one recorded issue per distinct message', () => {
  const twins = [
    { id: 'gp', label: 'Gold', abbreviation: 'gp' },
    { id: 'gp', label: 'Gold', abbreviation: 'gp' },
  ];
  const profile = validateCurrencyProfile(twins, { spendStrategy: 'actorProperty' });
  assert.deepEqual(
    profile.issues.map((issue) => issue.code),
    [CURRENCY_PROFILE_CODES.DUPLICATE_UNIT_ID, CURRENCY_PROFILE_CODES.MISSING_ACTOR_PATH]
  );
  assert.deepEqual(
    profile.errors,
    profile.issues.map((issue) => issue.message)
  );
});

test('the currency profile codes keep their stable values', () => {
  assert.deepEqual(
    { ...CURRENCY_PROFILE_CODES },
    {
      NO_UNITS: 'CURRENCY_NO_UNITS',
      DUPLICATE_UNIT_ID: 'CURRENCY_UNIT_ID_DUPLICATE',
      INVALID_SUB_UNIT_AMOUNT: 'CURRENCY_SUB_UNIT_AMOUNT_INVALID',
      MISSING_ABBREVIATION: 'CURRENCY_UNIT_ABBREVIATION_MISSING',
      INVALID_DENOMINATION: 'CURRENCY_UNIT_DENOMINATION_INVALID',
      MISSING_ACTOR_PATH: 'CURRENCY_UNIT_ACTOR_PATH_MISSING',
      SELF_CONTAINED: 'CURRENCY_UNIT_CONTAINS_ITSELF',
      UNKNOWN_SUB_UNIT: 'CURRENCY_SUB_UNIT_UNKNOWN',
      CONFLICTING_PATHS: 'CURRENCY_CONVERSION_PATHS_CONFLICT',
      MIXED_BASE_UNITS: 'CURRENCY_BASE_UNITS_MIXED',
      UNRESOLVED_BASE_UNIT: 'CURRENCY_BASE_UNIT_UNRESOLVED',
      CIRCULAR_REFERENCE: 'CURRENCY_CIRCULAR_REFERENCE',
      CAN_AFFORD_MACRO_REQUIRED: 'CURRENCY_CAN_AFFORD_MACRO_REQUIRED',
      DECREMENT_MACRO_REQUIRED: 'CURRENCY_DECREMENT_MACRO_REQUIRED',
    }
  );
});

test('CraftingSystemManager defaults time requirements ON, honouring an explicit opt-out', () => {
  setupGlobals({});
  const manager = new CraftingSystemManager({});
  // Absent flag → enabled (backward compatibility: existing timed recipes keep running).
  assert.equal(manager._normalizeRequirements({}).time.enabled, true);
  assert.equal(manager._normalizeRequirements({ time: {} }).time.enabled, true);
  // Explicit true stays true; explicit false is honoured as a GM opt-out.
  assert.equal(manager._normalizeRequirements({ time: { enabled: true } }).time.enabled, true);
  assert.equal(manager._normalizeRequirements({ time: { enabled: false } }).time.enabled, false);
});

// The crafting system keeps only the participation flag: the ladder, strategy,
// provider and macros are world scope.
test('CraftingSystemManager reduces the per-system currency block to the participation flag', () => {
  setupGlobals({});
  const manager = new CraftingSystemManager({});
  const normalized = manager._normalizeRequirements({
    currency: {
      enabled: true,
      provider: 'system',
      systemAdapter: 'dnd5e',
      units: [{ id: 'gp' }],
      spendStrategy: 'macro',
    },
  });
  assert.deepEqual(normalized.currency, { enabled: true });
});

test('world normalizer resolves a legacy system adapter to seeded units', () => {
  setupGlobals({});
  const normalized = normalizeWorldCurrencyConfig({
    provider: 'system',
    systemAdapter: 'dnd5e',
  });
  assert.equal(normalized.units.length, DND5E_CURRENCY_PRESETS.length);
  assert.equal('provider' in normalized, false);
  assert.equal('systemAdapter' in normalized, false);
  // The world config describes WHAT the currency is; participation is the system's call.
  assert.equal('enabled' in normalized, false);
});

function buildPf2eActor(coins, removeImpl) {
  const inventory = {
    coins: {
      ...coins,
      copperValue:
        (coins.cp || 0) + (coins.sp || 0) * 10 + (coins.gp || 0) * 100 + (coins.pp || 0) * 1000,
    },
    removeCoins: removeImpl,
  };
  return { name: 'PF2e Hero', inventory };
}

test('Pf2eInventoryCoinAdapter spends through removeCoins and never makes its own change', async () => {
  const removeCalls = [];
  const adapter = new Pf2eInventoryCoinAdapter();
  const actor = buildPf2eActor({ pp: 0, gp: 5, sp: 0, cp: 0 }, async (coins) => {
    removeCalls.push(coins);
    return true;
  });
  const result = await adapter.spend(actor, {
    unit: { id: 'gp', denomination: 'gp', label: 'Gold' },
    amount: 3,
  });
  assert.equal(result.valid, true);
  assert.deepEqual(removeCalls, [{ gp: 3 }]);

  const broke = buildPf2eActor({ pp: 0, gp: 0, sp: 0, cp: 0 }, async () => false);
  const insufficient = await adapter.spend(broke, {
    unit: { id: 'gp', denomination: 'gp', label: 'Gold' },
    amount: 1,
  });
  assert.equal(insufficient.valid, false);
  assert.equal(insufficient.wroteNothing, true, 'removeCoins answers false before any write');

  const gold = { unit: { id: 'gp', denomination: 'gp' }, amount: 1 };
  const nameless = await adapter.spend(actor, { unit: { id: '' }, amount: 1 });
  const unspendable = await adapter.spend({ inventory: { coins: {} } }, gold);
  for (const refused of [nameless, unspendable]) {
    assert.equal(refused.valid, false);
    assert.equal(refused.wroteNothing, true, refused.message);
  }
  assert.deepEqual(removeCalls, [{ gp: 3 }], 'neither refusal reached removeCoins');
});

test('macro mode does not require a denomination on units', async () => {
  const macroPresets = [
    { id: 'gp', label: 'Gold', abbreviation: 'gp', contains: [{ unitId: 'sp', amount: 10 }] },
    { id: 'sp', label: 'Silver', abbreviation: 'sp', contains: [] },
  ];
  const profile = validateCurrencyProfile(macroPresets, {
    spendStrategy: 'macro',
    macros: { canAfford: 'Macro.can', decrement: 'Macro.dec' },
  });
  assert.equal(profile.valid, true);
});

test('readCurrencyBalances treats missing paths as zero and present non-numeric as not available', () => {
  const units = [
    { id: 'cp', label: 'Copper', abbreviation: 'cp', actorPath: 'system.currency.cp', contains: [] },
    { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [] },
  ];
  setupGlobals({});

  const missing = readCurrencyBalances({ system: { currency: { gp: 5 } } }, units);
  assert.equal(missing.valid, true);
  assert.equal(missing.balances.get('cp'), 0);
  assert.equal(missing.balances.get('gp'), 5);

  const corrupt = readCurrencyBalances({ system: { currency: { cp: 'abc', gp: 5 } } }, units);
  assert.equal(corrupt.valid, false);
  assert.ok(corrupt.message.includes('"Copper"'), 'the refusal names the unreadable unit');
});

test('validateCurrencyProfile rejects a unit that references its own id', () => {
  const result = validateCurrencyProfile([
    {
      id: 'gp',
      label: 'Gold',
      abbreviation: 'gp',
      actorPath: 'system.currency.gp',
      contains: [{ unitId: 'gp', amount: 10 }],
    },
  ]);
  assert.equal(result.valid, false);
  assert.ok(codesOf(result).includes(CODES.SELF_CONTAINED));
});

test('validateCurrencyProfile surfaces non-integer and non-positive sub-unit amounts', () => {
  const fractional = validateCurrencyProfile([
    { id: 'cp', label: 'Copper', abbreviation: 'cp', actorPath: 'system.currency.cp', contains: [] },
    {
      id: 'sp',
      label: 'Silver',
      abbreviation: 'sp',
      actorPath: 'system.currency.sp',
      contains: [{ unitId: 'cp', amount: 2.5 }],
    },
  ]);
  assert.equal(fractional.valid, false);
  assert.deepEqual(codesOf(fractional), [CODES.INVALID_SUB_UNIT_AMOUNT]);

  const nonPositive = validateCurrencyProfile([
    { id: 'cp', label: 'Copper', abbreviation: 'cp', actorPath: 'system.currency.cp', contains: [] },
    {
      id: 'sp',
      label: 'Silver',
      abbreviation: 'sp',
      actorPath: 'system.currency.sp',
      contains: [{ unitId: 'cp', amount: 0 }],
    },
  ]);
  assert.equal(nonPositive.valid, false);
  assert.ok(codesOf(nonPositive).includes(CODES.INVALID_SUB_UNIT_AMOUNT));
});

test('validateCurrencyProfile applies the conditional actorPath vs denomination rule', () => {
  // actorProperty: actorPath required, missing one is invalid.
  const actorPropertyMissing = validateCurrencyProfile(
    [{ id: 'gp', label: 'Gold', abbreviation: 'gp', contains: [] }],
    { spendStrategy: 'actorProperty' }
  );
  assert.equal(actorPropertyMissing.valid, false);
  assert.deepEqual(
    actorPropertyMissing.issues.map((issue) => issue.code),
    [CURRENCY_PROFILE_CODES.MISSING_ACTOR_PATH]
  );

  // actorInventory: actorPath not required; a valid denomination passes.
  const inventoryValid = validateCurrencyProfile(
    [{ id: 'gp', label: 'Gold', abbreviation: 'gp', denomination: 'gp', contains: [] }],
    { spendStrategy: 'actorInventory' }
  );
  assert.equal(inventoryValid.valid, true);

  // actorInventory: a unit whose id/denomination is not a pf2e coin is invalid.
  const inventoryInvalid = validateCurrencyProfile(
    [{ id: 'shards', label: 'Shards', abbreviation: 'sh', contains: [] }],
    { spendStrategy: 'actorInventory' }
  );
  assert.equal(inventoryInvalid.valid, false);
  assert.deepEqual(codesOf(inventoryInvalid), [CODES.INVALID_DENOMINATION]);

  // actorInventory: denomination defaults to the unit id (cp is valid).
  const inventoryDefault = validateCurrencyProfile(
    [{ id: 'cp', label: 'Copper', abbreviation: 'cp', contains: [] }],
    { spendStrategy: 'actorInventory' }
  );
  assert.equal(inventoryDefault.valid, true);
});

test('normalizeCurrencyConfig normalizes spendStrategy and unit denomination', () => {
  const normalized = normalizeCurrencyConfig({
    enabled: true,
    spendStrategy: 'actorInventory',
    units: [{ id: 'gp', label: 'Gold', denomination: ' gp ', actorPath: '' }],
  });
  assert.equal(normalized.spendStrategy, 'actorInventory');
  assert.equal(normalized.units[0].denomination, 'gp');

  const fallback = normalizeCurrencyConfig({ enabled: true, spendStrategy: 'bogus', units: [] });
  assert.equal(fallback.spendStrategy, 'actorProperty');

  const noDenom = normalizeCurrencyUnit({ id: 'gp', actorPath: 'system.currency.gp' });
  assert.equal('denomination' in noDenom, false);
});

test('normalizeCurrencyUnit defaults an unauthored abbreviation to empty, never the id', () => {
  const unit = normalizeCurrencyUnit({ id: 'K9grZcOMgO9Xbm41', label: 'Platinum Pieces' });
  assert.equal(unit.abbreviation, '');
});

test('normalizeCurrencyUnit self-heals a generated-id abbreviation back to empty', () => {
  // The reporter's case: a unit saved before an abbreviation was typed baked the raw
  // generated id in as the abbreviation. It must self-heal to empty on normalize.
  const unit = normalizeCurrencyUnit({
    id: 'K9grZcOMgO9Xbm41',
    label: 'Platinum Pieces',
    abbreviation: 'K9grZcOMgO9Xbm41',
  });
  assert.equal(unit.abbreviation, '');
});

test('normalizeCurrencyUnit preserves a generated-shape abbreviation that is not the id', () => {
  // Guards against a mis-implementation that tests isGeneratedUnitId(abbreviation)
  // instead of abbreviation === id: an authored generated-shape abbreviation stays.
  const unit = normalizeCurrencyUnit({ id: 'someOtherId', abbreviation: 'ABCDEFGHIJ' });
  assert.equal(unit.abbreviation, 'ABCDEFGHIJ');
});

test('normalizeCurrencyUnit pins the generated-id length boundary at 10 characters', () => {
  // A 9-char id === abbreviation is too short to be generated and is preserved.
  const shortId = normalizeCurrencyUnit({ id: 'abcdefghi', abbreviation: 'abcdefghi' });
  assert.equal(shortId.abbreviation, 'abcdefghi');
  // A 10-char generated-shape id === abbreviation heals.
  const boundaryId = normalizeCurrencyUnit({ id: 'abcdefghij', abbreviation: 'abcdefghij' });
  assert.equal(boundaryId.abbreviation, '');
});

test('normalizeCurrencyUnit preserves a preset coin abbreviation equal to its short id', () => {
  const unit = normalizeCurrencyUnit({ id: 'gp', label: 'Gold', abbreviation: 'gp' });
  assert.equal(unit.abbreviation, 'gp');
});

test('normalizeCurrencyUnit leaves a real authored abbreviation unchanged', () => {
  const unit = normalizeCurrencyUnit({ id: 'K9grZcOMgO9Xbm41', abbreviation: 'PP' });
  assert.equal(unit.abbreviation, 'PP');
});

test('normalizeCurrencyConfig self-heals a baked-id abbreviation through the unit map', () => {
  // Composition binding: fails if the config layer drops or bypasses the per-unit
  // normalizer that the pure-normalizeCurrencyUnit tests cannot catch.
  const config = normalizeCurrencyConfig({
    enabled: true,
    units: [
      {
        id: 'K9grZcOMgO9Xbm41',
        label: 'Platinum Pieces',
        abbreviation: 'K9grZcOMgO9Xbm41',
        actorPath: 'system.currency.pp',
      },
    ],
  });
  assert.equal(config.units[0].abbreviation, '');
});

test('formatCurrencyRequirement falls back to the label when the abbreviation is empty', () => {
  const units = [normalizeCurrencyUnit({ id: 'K9grZcOMgO9Xbm41', label: 'Platinum' })];
  assert.equal(units[0].abbreviation, '');
  assert.equal(
    formatCurrencyRequirement({ unit: 'K9grZcOMgO9Xbm41', amount: 100 }, units),
    '100 Platinum'
  );
});

test('validateCurrencyProfile under macro rejects an empty abbreviation and accepts a real one', () => {
  // With the abbreviation default now '' (no longer the id), a genuinely-unauthored
  // unit correctly fails macro validation (macros key coins by abbreviation).
  const missing = validateCurrencyProfile([{ id: 'K9grZcOMgO9Xbm41', label: 'Platinum' }], {
    spendStrategy: 'macro',
    macros: { canAfford: 'Macro.a', decrement: 'Macro.d' },
  });
  assert.equal(missing.valid, false);
  assert.deepEqual(codesOf(missing), [CODES.MISSING_ABBREVIATION]);

  const authored = validateCurrencyProfile(
    [{ id: 'K9grZcOMgO9Xbm41', label: 'Platinum', abbreviation: 'PP' }],
    { spendStrategy: 'macro', macros: { canAfford: 'Macro.a', decrement: 'Macro.d' } }
  );
  assert.equal(authored.valid, true);
});

test('currency presets survive normalization with their abbreviations intact', () => {
  // Drift guard: a future shape-guard tweak must not silently strip preset coin keys.
  for (const preset of [...DND5E_CURRENCY_PRESETS, ...PF2E_CURRENCY_PRESETS]) {
    const normalized = normalizeCurrencyUnit(preset);
    assert.equal(normalized.abbreviation, preset.abbreviation);
  }
});

test('world normalizer maps a legacy pf2e adapter to actorInventory units', () => {
  setupGlobals({});
  const normalized = normalizeWorldCurrencyConfig({
    provider: 'system',
    systemAdapter: 'pf2e',
  });
  assert.equal(normalized.spendStrategy, 'actorInventory');
  assert.equal(normalized.units.length, PF2E_CURRENCY_PRESETS.length);
  const gp = normalized.units.find((unit) => unit.id === 'gp');
  assert.equal(gp.denomination, 'gp');
});

test('seedCurrencyPresets preserves the pf2e denomination field', () => {
  const { added } = seedCurrencyPresets({ presets: PF2E_CURRENCY_PRESETS, currentUnits: [] });
  const gp = added.find((unit) => unit.id === 'gp');
  assert.equal(gp.denomination, 'gp');
  // Idempotent: re-seeding over existing units adds nothing and keeps user edits.
  const second = seedCurrencyPresets({ presets: PF2E_CURRENCY_PRESETS, currentUnits: added });
  assert.equal(second.added.length, 0);
});

function containsAmount(unit, unitId) {
  return (unit.contains || []).find((entry) => entry.unitId === unitId)?.amount;
}

test('dnd5e presets break down hierarchically into the parent denomination', () => {
  const byId = Object.fromEntries(DND5E_CURRENCY_PRESETS.map((unit) => [unit.id, unit]));
  assert.deepEqual([...byId.cp.contains], []);
  assert.equal(containsAmount(byId.sp, 'cp'), 10);
  assert.equal(containsAmount(byId.ep, 'sp'), 5);
  assert.equal(containsAmount(byId.gp, 'sp'), 10);
  assert.equal(containsAmount(byId.pp, 'gp'), 10);
  // No coin flattens straight to copper except silver itself.
  assert.equal(containsAmount(byId.gp, 'cp'), undefined);
  assert.equal(containsAmount(byId.pp, 'cp'), undefined);
});

test('pf2e presets break down hierarchically with no electrum', () => {
  const byId = Object.fromEntries(PF2E_CURRENCY_PRESETS.map((unit) => [unit.id, unit]));
  assert.equal(byId.ep, undefined);
  assert.deepEqual([...byId.cp.contains], []);
  assert.equal(containsAmount(byId.sp, 'cp'), 10);
  assert.equal(containsAmount(byId.gp, 'sp'), 10);
  assert.equal(containsAmount(byId.pp, 'gp'), 10);
});

test('hierarchical presets resolve to the same base values as the flat ladder', () => {
  const profile = validateCurrencyProfile(DND5E_CURRENCY_PRESETS);
  assert.equal(profile.valid, true);
  assert.equal(profile.metadata.get('cp').baseValue, 1);
  assert.equal(profile.metadata.get('sp').baseValue, 10);
  assert.equal(profile.metadata.get('ep').baseValue, 50);
  assert.equal(profile.metadata.get('gp').baseValue, 100);
  assert.equal(profile.metadata.get('pp').baseValue, 1000);
});

test('buildCurrencySpendUpdates stays exact when paying with mixed denominations', () => {
  // gp x2 requirement (200 cp), actor has gp:1, sp:9, cp:10 -> exactly 200 cp.
  setupGlobals({});
  const actor = {
    name: 'Exact',
    system: { currency: { cp: 10, sp: 9, ep: 0, gp: 1, pp: 0 } },
  };
  const result = buildCurrencySpendUpdates(actor, { unit: 'gp', amount: 2 }, DND5E_CURRENCY_PRESETS);
  assert.equal(result.valid, true);
  assert.equal(result.updates['system.currency.cp'], 0);
  assert.equal(result.updates['system.currency.sp'], 0);
  assert.equal(result.updates['system.currency.gp'], 0);
});

// Resolving a unit from a string a human wrote.

/** Three coins whose ids, abbreviations and labels are all distinct, so a hit names its tier. */
const NAMED_LADDER = [
  { id: 'gp', label: 'Gold Pieces', abbreviation: 'GP', actorPath: 'system.currency.gp', contains: [] },
  { id: 'sp', label: 'Silver', abbreviation: 'sp', actorPath: 'system.currency.sp', contains: [] },
];

test('currencyUnitDisplayName is the ONE abbreviation-then-label-then-id chain', () => {
  assert.equal(currencyUnitDisplayName({ id: 'gp', label: 'Gold', abbreviation: 'gp' }), 'gp');
  assert.equal(currencyUnitDisplayName({ id: 'K9grZcOMgO9Xbm41', label: 'Platinum' }), 'Platinum');
  assert.equal(currencyUnitDisplayName({ id: 'ecu' }), 'ecu');
  assert.equal(currencyUnitDisplayName(null), '', 'a unit that names itself in no way is blank');
  // The tolerant aliases the normalizer accepts, so a RAW unit displays as its normalized form.
  assert.equal(currencyUnitDisplayName({ id: 'gp', name: 'Gold Pieces' }), 'Gold Pieces');
  assert.equal(currencyUnitDisplayName({ id: 'gp', abbr: 'gp', name: 'Gold Pieces' }), 'gp');
});

test('resolveCurrencyUnitByName accepts a unit id, an abbreviation or a label', () => {
  const by = (name) => resolveCurrencyUnitByName(NAMED_LADDER, name);

  assert.equal(by('gp').unit?.id, 'gp', 'the id itself');
  assert.equal(by('GP').unit?.id, 'gp', 'the abbreviation');
  assert.equal(by('Gold Pieces').unit?.id, 'gp', 'the label');
  // Folded and trimmed the way the component definition index folds its own name lookup, so a
  // caller typing a requirement by hand is not punished for its shift key.
  assert.equal(by('gold pieces').unit?.id, 'gp');
  assert.equal(by('  GOLD PIECES  ').unit?.id, 'gp');
  assert.equal(by('Gp').unit?.id, 'gp');
  assert.equal(by('SILVER').unit?.id, 'sp');

  for (const miss of ['zorkmid', '', '   ', null, undefined]) {
    assert.deepEqual(by(miss), { unit: null, ambiguous: false }, `"${miss}" names no coin`);
  }
});

test('an exact id wins outright, so another unit’s label can never shadow it', () => {
  // A world whose unit ids are ordinary words.
  const words = [
    { id: 'bar', label: 'Gold Bar', abbreviation: 'bar', contains: [] },
    { id: 'gold', label: 'Gold Coin', abbreviation: 'gc', contains: [] },
    { id: 'gc', label: 'gold', abbreviation: 'g', contains: [] },
  ];

  const resolved = resolveCurrencyUnitByName(words, 'gold');

  assert.equal(resolved.unit?.id, 'gold', 'the id match, not the third unit’s label');
  assert.equal(resolved.ambiguous, false, 'and an exact id is never reported as a collision');
  // The same string one case off falls to the folded tier and NOW sees both, which is the honest
  // answer rather than a silent pick.
  assert.equal(resolveCurrencyUnitByName(words, 'GOLD').ambiguous, true);
});

test('a name two coins answer to is reported ambiguous, never first-matched silently', () => {
  const clash = [
    { id: 'u1', label: 'Crown', abbreviation: 'cr', contains: [] },
    { id: 'u2', label: 'Shilling', abbreviation: 'crown', contains: [] },
  ];

  const crossField = resolveCurrencyUnitByName(clash, 'Crown');
  assert.equal(crossField.ambiguous, true, 'one coin’s label collides with another’s abbreviation');
  assert.equal(crossField.unit?.id, 'u1', 'and the first in LADDER order is still offered');

  const sameField = resolveCurrencyUnitByName(
    [
      { id: 'u1', label: 'Coin', contains: [] },
      { id: 'u2', label: 'coin', contains: [] },
    ],
    'COIN'
  );
  assert.equal(sameField.ambiguous, true, 'two coins sharing a label collide too');

  // One coin matching on SEVERAL of its own fields is not a collision: ambiguity is about how
  // many COINS answered, not how many fields did.
  const selfMatch = resolveCurrencyUnitByName([{ id: 'gp', label: 'gp', abbreviation: 'gp' }], 'GP');
  assert.equal(selfMatch.ambiguous, false);
  assert.equal(selfMatch.unit?.id, 'gp');
});

test('a coin with no id is unaddressable and is skipped rather than half-resolved', () => {
  // Resolving a name to it could only produce an id lookup that then misses, which would read as
  // `unitNotFound` for a coin the caller can plainly see on the ladder.
  const ladder = [
    { id: '', label: 'Ghost', contains: [] },
    { id: 'gp', label: 'Gold', contains: [] },
  ];

  assert.equal(resolveCurrencyUnitByName(ladder, 'Ghost').unit, null);
  assert.equal(resolveCurrencyUnitByName(ladder, 'Gold').unit?.id, 'gp');
});

test('every name a coin DISPLAYS is a name it ACCEPTS, across the shipped presets', () => {
  // The round trip is the property the shared field list exists to guarantee, and it is why the
  // reverse resolver reads the same declaration the display chain reads instead of choosing its own
  // set: a string Fabricate printed must be a string Fabricate takes back.
  for (const preset of [DND5E_CURRENCY_PRESETS, PF2E_CURRENCY_PRESETS]) {
    const units = preset.map((entry) => normalizeCurrencyUnit(entry));
    assert.ok(units.length > 0, 'the preset really does carry coins');
    for (const unit of units) {
      const displayed = currencyUnitDisplayName(unit);
      assert.ok(displayed, `${unit.id} displays as something`);
      const resolved = resolveCurrencyUnitByName(units, displayed);
      assert.equal(resolved.unit?.id, unit.id, `"${displayed}" must resolve back to ${unit.id}`);
      // And so must its label and its id, whatever the display chain happened to pick.
      assert.equal(resolveCurrencyUnitByName(units, unit.label).unit?.id, unit.id);
      assert.equal(resolveCurrencyUnitByName(units, unit.id).unit?.id, unit.id);
    }
  }
});
