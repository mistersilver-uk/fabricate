/**
 * TRUE single-store KEEP-mode round-trip. export → import → export through ONE shared
 * in-memory settings map + the REAL GatheringEnvironmentStore, so the second export reads exactly
 * what the import persisted.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

// The shared harness installs the minimal Foundry globals + the single-store
// GatheringEnvironmentStore harness and the export resolution helpers.
const { makeHarness, exportCurrent } = await import('./helpers/authoringExportHarness.js');
const { validateImportData, prepareForImport } = await import(
  '../src/systems/CraftingSystemExporter.js'
);
const { CompendiumImporter } = await import('../src/systems/CompendiumImporter.js');
const {
  buildFullAuthoringFixture,
  FIXTURE_SYSTEM_ID,
  FIXTURE_REALM_ID,
  normalizeExportEnvelope,
} = await import('./helpers/fullAuthoringFixture.js');
const { emptyCopyOptions } = await import('./helpers/worldEntityIndex.js');
const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');

const D100_RULE = Object.freeze({ failureRule: 'threshold', failureBelow: 17 });
const GATHERING_TIER = Object.freeze({ id: 'gathering-tier-hard', name: 'Hard', dc: 19, adjustment: 2, successes: 3 });

/** Named difficulty tiers on both gathering slots, and the first task's pick of one by its id. */
function seedGatheringTiers(fixture) {
  for (const slot of ['routed', 'simple']) (fixture.system.gatheringCraftingCheck[slot] ??= {}).tiers = [{ ...GATHERING_TIER }];
  fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].tasks[0].checkTierId = GATHERING_TIER.id;
}

/** Import never remaps a tier id, so the task still names the tier its check holds. */
function assertGatheringTiers(system, task, stage) {
  for (const slot of ['routed', 'simple']) {
    assert.deepEqual(system.gatheringCraftingCheck[slot].tiers, [GATHERING_TIER], `tiers ${slot} ${stage}`);
  }
  assert.equal(task.checkTierId, GATHERING_TIER.id, `checkTierId ${stage}`);
}

/** A group check on each activity, every field away from its default, naming real subjects. */
function groupCheck(subjectId) {
  return {
    level: 'required',
    who: 'anyCharacter',
    rollShape: 'stages',
    help: { min: 1, max: 4, method: 'modifier', adds: 'margin', amount: 3, cap: null },
    stages: [
      { id: 'forge', name: 'Forge', modifierIds: ['mod-medicine'] },
      { id: 'quench', name: 'Quench', modifierIds: null },
    ],
    stageModifiers: 'perStage',
    combine: 'sum',
    sameCharacter: 'disadvantage',
    openUntil: 'duration',
    duration: { minutes: 30, hours: 1, days: 0, months: 0, years: 0 },
    setAside: false,
    subjectsOff: [subjectId],
  };
}
const GROUP_CHECKS = Object.freeze({
  craftingCheck: groupCheck('recipe-elixir'),
  salvageCraftingCheck: groupCheck('comp-herb'),
});

function seedFutureCheckFields(fixture) {
  for (const [checkName, group] of Object.entries(GROUP_CHECKS)) {
    fixture.system[checkName].group = structuredClone(group);
  }
  const authoredEvaluations = new Map();
  let ordinal = 0;
  for (const [checkName, slots] of [
    ['craftingCheck', ['simple', 'progressive', 'routed']],
    ['salvageCraftingCheck', ['simple', 'progressive', 'routed']],
    ['gatheringCraftingCheck', ['simple', 'progressive', 'routed']],
  ]) {
    for (const slot of slots) {
      ordinal += 1;
      const evaluation = {
        product: 'count',
        direction: 'under',
        target: {
          source: 'attribute',
          expression: `@skills.repair.value + ${ordinal}`,
          adjustmentKind: 'multiply',
          baseAdjustment: 0.5,
        },
        pool: {
          die: 20,
          base: '@abilities.int.value',
          threshold: '@skills.repair.value',
          required: ordinal,
          modifierDestination: 'threshold',
          zeroPoolFails: false,
          explode: { enabled: true, faces: { kind: 'from', value: 19 }, once: true },
          cancel: { enabled: true, faces: { kind: 'from', value: 2 } },
          additionalDice: {
            enabled: true,
            source: 'macro',
            path: 'system.resources.ap.value',
            readMacroUuid: 'Macro.read',
            spendMacroUuid: 'Macro.spend',
            max: 4,
            label: `Resource ${ordinal}`,
          },
        },
      };
      // A non-default advantage record per slot, so a dropped record cannot pass.
      const advantage = {
        mode: ordinal % 2 === 0 ? 'off' : 'bonus',
        extraDice: 1 + (ordinal % 4),
        bonusExpression: `1d${ordinal + 3} + 1`,
        offerDisadvantage: false,
        countEnabled: false,
        countDice: 1 + (ordinal % 5),
      };
      fixture.system[checkName][slot] ??= {};
      fixture.system[checkName][slot].evaluation = evaluation;
      fixture.system[checkName][slot].advantage = advantage;
      authoredEvaluations.set(`${checkName}.${slot}`, { evaluation, advantage });
    }
  }
  fixture.system.craftingCheck.simple.tiers = [
    { id: 'tier', name: 'Hard', dc: 15, adjustment: 0.5, successes: 3 },
  ];
  fixture.system.craftingCheck.routed.relativeOutcomes = [
    { id: 'outcome', name: 'Hard', dc: 3, adjustment: 0.2 },
  ];
  fixture.system.components.find((component) => component.id === 'comp-herb').salvage = {
    ...fixture.system.components.find((component) => component.id === 'comp-herb').salvage,
    adjustmentOverride: 0.5,
    successesOverride: 2,
  };
  fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].tasks[0].adjustmentOverride = 0.2;
  fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].tasks[0].successesOverride = 4;
  // A non-default d100 failure rule, so a dropped block reads back as `none` and fails.
  fixture.system.gatheringCraftingCheck.d100 = D100_RULE;
  // Gathering's highest step only, which Crafting's progressive block never carries.
  fixture.system.gatheringCraftingCheck.progressive.awardStages = 'highest';
  // One DC for every attempt on both gathering slots, which no other activity carries.
  for (const slot of ['routed', 'simple']) fixture.system.gatheringCraftingCheck[slot].dcScope = 'system';
  seedGatheringTiers(fixture);
  return authoredEvaluations;
}

function assertFutureCheckFields(payload, authoredEvaluations, stage) {
  for (const [key, { evaluation, advantage }] of authoredEvaluations) {
    const [checkName, slot] = key.split('.');
    assert.deepEqual(payload.system[checkName][slot].evaluation, evaluation, `${key} ${stage}`);
    assert.deepEqual(payload.system[checkName][slot].advantage, advantage, `${key} ${stage}`);
  }
  assert.equal(payload.system.craftingCheck.simple.tiers[0].adjustment, 0.5);
  assert.equal(payload.system.craftingCheck.simple.tiers[0].successes, 3);
  assert.equal(payload.system.craftingCheck.routed.relativeOutcomes[0].adjustment, 0.2);
  const salvage = payload.system.components.find((component) => component.id === 'comp-herb').salvage;
  assert.equal(salvage.adjustmentOverride, 0.5);
  assert.equal(salvage.successesOverride, 2);
  assert.equal(payload.gatheringConfig.system.tasks[0].adjustmentOverride, 0.2);
  assert.equal(payload.gatheringConfig.system.tasks[0].successesOverride, 4);
  assert.deepEqual(payload.system.gatheringCraftingCheck.d100, D100_RULE, `d100 ${stage}`);
  for (const [checkName, group] of Object.entries(GROUP_CHECKS)) {
    assert.deepEqual(payload.system[checkName].group, group, `${checkName}.group ${stage}`);
  }
  assertAwardStages(payload.system, stage);
  assertGatheringTiers(payload.system, payload.gatheringConfig.system.tasks[0], stage);
}

function assertAwardStages(system, stage) {
  assert.equal(system.gatheringCraftingCheck.progressive.awardStages, 'highest', `awardStages ${stage}`);
  assert.equal(Object.hasOwn(system.craftingCheck.progressive, 'awardStages'), false, `crafting ${stage}`);
  for (const slot of ['routed', 'simple']) {
    assert.equal(system.gatheringCraftingCheck[slot].dcScope, 'system', `dcScope ${slot} ${stage}`);
    assert.equal(Object.hasOwn(system.craftingCheck[slot], 'dcScope'), false, `crafting ${slot} ${stage}`);
  }
}

test('round-trip: export → import(keep) → export is deep-equal modulo volatile fields', async () => {
  const fixture = buildFullAuthoringFixture();
  const authoredEvaluations = seedFutureCheckFields(fixture);
  const sourceTask = fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].tasks[0];
  // An upgraded world stores the system's gathering mode, so the import elects nothing.
  fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].resolutionMode = 'routed';
  sourceTask.resultGroups = [
    {
      id: 'route-rich',
      name: 'Rich',
      results: [
        {
          id: 'result-herb',
          componentId: 'comp-herb',
          quantity: 3,
          // A rolled amount must survive export → import → export verbatim.
          quantityFormula: '1d4+1',
          propertyMacroUuid: 'Macro.herb-properties'
        }
      ]
    }
  ];
  // A recipe result's rolled amount, authored through the result card, rides the same trip.
  const rolledResult = { id: 'res-rolled', componentId: 'comp-herb', quantity: 2, quantityFormula: '1d4+1' };
  fixture.recipes[0].resultGroups = [{ id: 'rg-1', name: 'Vigor', results: [rolledResult] }];
  // …and so does a salvage result's, authored through the salvage row.
  const herbSalvage = fixture.system.components.find((component) => component.id === 'comp-herb').salvage;
  herbSalvage.resultGroups = [{ ...herbSalvage.resultGroups[0], results: [{ ...rolledResult, id: 'salv-rolled', componentId: 'comp-ore' }] }];
  fixture.system.exportVersion = '1.4.2';
  const h = makeHarness(fixture);

  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
  assertFutureCheckFields(first, authoredEvaluations, 'first export');
  assert.equal(first.system.exportVersion, '1.4.2');

  // Envelope carries the explicit schema markers.
  assert.equal(first.schemaVersion, 6);
  assert.equal(first.runtimeStateIncluded, false);
  // Runtime state stripped on export.
  for (const env of first.gatheringEnvironments) {
    assert.deepEqual(env.nodeRuntime, {}, 'nodeRuntime stripped');
  }
  // Current-condition selection reset to defaults; authoring survives.
  const slice = first.gatheringConfig.system;
  assert.equal(slice.conditions.weather.current, 'clear', 'weather current reset');
  assert.equal(slice.conditions.timeOfDay.current, 'day', 'timeOfDay current reset');
  assert.equal(slice.conditions.weather.enabled, true, 'weather enabled preserved');
  assert.ok(slice.conditions.weather.values.length >= 2, 'weather values preserved');
  assert.equal(first.gatheringConfig.shared.conditions.weather, 'clear');
  assert.equal(first.gatheringConfig.shared.conditions.timeOfDay, 'day');

  const validation = validateImportData(first);
  assert.equal(validation.valid, true, validation.errors.join('; '));

  const packData = prepareForImport(first, 'keep');
  const importer = new CompendiumImporter(h.systemManager, h.recipeManager, {
    environmentStore: h.environmentStore,
    getSetting: h.getSetting,
    setSetting: h.setSetting,
    isGM: () => true,
  });
  await importer.importFromPackData(packData, { overwriteExisting: true });

  const second = exportCurrent(h, FIXTURE_SYSTEM_ID);
  assertFutureCheckFields(second, authoredEvaluations, 're-export');
  // The harness stores systems verbatim, so the persisting normalizer is exercised directly.
  const persisted = new CraftingSystemManager(
    { getRecipes: () => [] },
    { componentScopeStore: null, essenceScopeStore: null, toolScopeStore: null }
  )._normalizeSystem(second.system);
  for (const [checkName, group] of Object.entries(GROUP_CHECKS)) {
    assert.deepEqual(persisted[checkName].group, group, `${checkName}.group persisted`);
  }
  for (const [key, { evaluation, advantage }] of authoredEvaluations) {
    const [checkName, slot] = key.split('.');
    assert.deepEqual(persisted[checkName][slot].evaluation, evaluation, `${key} persisted`);
    assert.deepEqual(persisted[checkName][slot].advantage, advantage, `${key} persisted`);
  }
  assert.deepEqual(persisted.gatheringCraftingCheck.d100, D100_RULE, 'the d100 rule persists');
  assertAwardStages(persisted, 'persisted');
  assert.equal(second.system.exportVersion, '1.4.2', 'the export version survives the trip');
  assert.equal(persisted.exportVersion, '1.4.2', 'and the persisting normalizer keeps it');

  assert.deepEqual(normalizeExportEnvelope(second), normalizeExportEnvelope(first));

  // Stated field by field rather than left to the deep-equal. The envelope comparison
  // above is a strong guard, but it cannot distinguish "both exports carry the field" from "NEITHER
  // does".
  const exported = second.system;
  assert.equal(exported.modifiers, undefined, 'no per-system copy survives the round trip');
  assert.deepEqual(
    second.characterLibraries.modifiers,
    [
      // `isRollExpression` is present: the world slice is assembled through the
      // real `normalizeModifierLibrary`, which derives it, whereas the old per-system copy rode
      // this harness's plain-store system manager and was never normalized.
      {
        id: 'mod-medicine',
        label: 'Medicine',
        expression: '@abilities.med.mod',
        isRollExpression: false,
        min: -1,
        max: 5,
      },
      {
        id: 'mod-alchemy',
        label: 'Alchemy',
        expression: '@abilities.alch.mod',
        isRollExpression: false,
      },
      {
        id: 'mod-skilled',
        label: 'Skilled',
        expression: '@abilities.str.mod',
        isRollExpression: false,
      },
    ],
    'the ONE library round-trips in the WORLD slice, and the unbounded entries keep ' +
      'NEITHER bound key — an absence-preserving field that acquired `min: 0` on the way ' +
      'through would still be a legal library'
  );
  assert.deepEqual(
    second.characterLibraries.characterPrerequisites,
    [
      {
        id: 'prereq-smith',
        name: "Smith's Tools",
        icon: 'fa-solid fa-hammer',
        path: 'tools.smith.value',
        op: 'gte',
        value: 1,
      },
    ],
    'and the prerequisite library rides the same slice, comparand and all'
  );
  assert.equal(
    Object.hasOwn(second.gatheringConfig.system, 'characterModifiers'),
    false,
    'and the gathering slice carries no second library'
  );
  for (const [key, policy, ids, cap, count] of [
    ['craftingCheck', 'bySubject', ['mod-medicine'], 2, 3],
    ['salvageCraftingCheck', 'highest', ['mod-medicine', 'mod-alchemy'], 1, 2],
    ['gatheringCraftingCheck', 'bySubject', ['mod-alchemy'], 3, undefined],
  ]) {
    assert.equal(exported[key].defaultModifierPolicy, policy, `${key}: the rule round-trips`);
    assert.deepEqual(exported[key].defaultModifierIds, ids, `${key}: the id set round-trips`);
    assert.equal(exported[key].maxModifierPicks, cap, `${key}: the cap round-trips`);
    // An absent count stays absent: it reads as 1, and a stamped 1 would be a second spelling.
    assert.equal(exported[key].highestModifierCount, count, `${key}: the count round-trips`);
    assert.equal(Object.hasOwn(exported[key], 'highestModifierCount'), count !== undefined, key);
  }
  const herb = exported.components.find((component) => component.id === 'comp-herb');
  assert.deepEqual(
    herb.salvage.checkModifierIds,
    [],
    'an AUTHORED EMPTY component pick survives as a pick of zero — the one shape a ' +
      'truthiness test loses, and it resolves to a DIFFERENT roll from an absent one'
  );
  const ore = exported.components.find((component) => component.id === 'comp-ore');
  assert.equal(
    Object.hasOwn(ore.salvage ?? {}, 'checkModifierIds'),
    false,
    '…and a component that authored nothing keeps the key ABSENT, so it goes on inheriting'
  );
  const [salvageResult] = herb.salvage.resultGroups[0].results;
  assert.equal(salvageResult.quantityFormula, '1d4+1', 'a salvage result keeps its rolled amount');
  assert.equal(salvageResult.quantity, 2, 'beside the authored quantity');
  const [recipeResult] = second.recipes[0].resultGroups[0].results;
  assert.equal(recipeResult.quantityFormula, '1d4+1', 'a recipe result keeps its rolled amount');
  assert.equal(recipeResult.quantity, 2, 'beside the authored quantity');
  const task = second.gatheringConfig.system.tasks.find((entry) => entry.name === 'Forage Herbs');
  assert.equal(second.gatheringConfig.system.resolutionMode, 'routed');
  assert.deepEqual(task.resultGroups, sourceTask.resultGroups);
  assert.equal(
    task.resultGroups[0].results[0].quantityFormula,
    '1d4+1',
    'a rolled amount survives export → import → export verbatim'
  );
  assert.deepEqual(
    task.checkModifierIds,
    ['mod-medicine', 'mod-alchemy'],
    // What this proves is the EXPORT/IMPORT path for the gathering config setting — the pick
    // survives export, `prepareForImport`, the importer's write and a second export.
    'the gathering task pick survives export → import → export'
  );
});

test('round-trip: importing keeps other systems’ environments (single-store)', async () => {
  const fixture = buildFullAuthoringFixture();
  const h = makeHarness(fixture);
  // Register the unrelated system so the REAL store validates its environment.
  await h.systemManager.createSystem({ id: 'other-system', name: 'Other', gatheringRealms: [] });
  // Seed an unrelated system's environment into the shared global list.
  const foreign = {
    id: 'env-foreign',
    craftingSystemId: 'other-system',
    name: 'Foreign Env',
    enabled: false, // disabled so it needs no task source
    selectionMode: 'targeted',
    compositionMode: 'automatic',
  };
  const seeded = [...h.environmentStore.list(), foreign];
  h.settings.set('gatheringEnvironments', structuredClone(seeded));
  h.environmentStore.load();

  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
  const packData = prepareForImport(first, 'keep');
  const importer = new CompendiumImporter(h.systemManager, h.recipeManager, {
    environmentStore: h.environmentStore,
    getSetting: h.getSetting,
    setSetting: h.setSetting,
    isGM: () => true,
  });
  await importer.importFromPackData(packData, { overwriteExisting: true });

  const all = h.environmentStore.list();
  assert.ok(
    all.some((e) => e.id === 'env-foreign'),
    'the other system’s environment survives the import'
  );
});

test('copy-mode: id rebind is self-consistent (env→task linkage preserved)', () => {
  const fixture = buildFullAuthoringFixture();
  const sourceTask = fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].tasks[0];
  sourceTask.resolutionMode = 'straight';
  sourceTask.resultGroups = [
    {
      id: 'copy-result-group',
      name: 'Direct yield',
      results: [
        {
          id: 'copy-result',
          componentId: 'comp-herb',
          systemItemId: 'comp-herb',
          quantity: 2
        }
      ]
    }
  ];
  fixture.system.exportVersion = '2.0.1';
  seedGatheringTiers(fixture);
  const h = makeHarness(fixture);
  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);

  const copy = prepareForImport(first, 'copy', emptyCopyOptions());
  assertGatheringTiers(copy.system, copy.gatheringConfig.system.tasks[0], 'copy');
  assert.equal(copy.system.exportVersion, '2.0.1', 'copy mode keeps the export version');
  const copied = new CraftingSystemManager(
    { getRecipes: () => [] },
    { componentScopeStore: null, essenceScopeStore: null, toolScopeStore: null }
  )._normalizeSystem({ ...copy.system, id: 'copied-system' });
  assert.equal(copied.exportVersion, '2.0.1', 'and the copied system persists it');
  assertGatheringTiers(copied, copy.gatheringConfig.system.tasks[0], 'copied system');

  // System + environment container ids regenerated.
  assert.equal(copy.system.id, undefined, 'system id stripped for copy');

  // Realm ids are not regenerated.
  assert.deepEqual(
    copy.travelConfig.realms.map((realm) => realm.id),
    [FIXTURE_REALM_ID],
    'a copy import shares the world’s realms rather than forking them'
  );

  // Env realm refs therefore stay exactly as authored: they still name the same places.
  for (const env of copy.gatheringEnvironments) {
    if (env.includedRealmIds?.length) {
      assert.deepEqual(env.includedRealmIds, [FIXTURE_REALM_ID]);
    }
  }

  // Task ids PRESERVED, so env→task linkage still resolves.
  const taskId = copy.gatheringConfig.system.tasks[0].id;
  const targeted = copy.gatheringEnvironments.find((e) => e.selectionMode === 'targeted');
  assert.ok(targeted.enabledTaskIds.includes(taskId), 'env still references the preserved task id');

  const copiedHerb = copy.system.components.find((component) => component.name === 'Moonleaf');
  const copiedResult = copy.gatheringConfig.system.tasks[0].resultGroups[0].results[0];
  assert.notEqual(copiedHerb.id, 'comp-herb', 'copy mode regenerated the component id');
  assert.equal(copiedResult.componentId, copiedHerb.id);
  assert.equal(copiedResult.systemItemId, copiedHerb.id);
});

test('round-trip: an absent export version stays absent under keep mode', async () => {
  const fixture = buildFullAuthoringFixture();
  delete fixture.system.exportVersion;
  const h = makeHarness(fixture);
  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
  assert.equal(Object.hasOwn(first.system, 'exportVersion'), false);
  const importer = new CompendiumImporter(h.systemManager, h.recipeManager, {
    environmentStore: h.environmentStore,
    getSetting: h.getSetting,
    setSetting: h.setSetting,
    isGM: () => true,
  });
  await importer.importFromPackData(prepareForImport(first, 'keep'), { overwriteExisting: true });
  const second = exportCurrent(h, FIXTURE_SYSTEM_ID);
  assert.equal(Object.hasOwn(second.system, 'exportVersion'), false);
});

test('round-trip: an All-of Alternative survives export → import → export byte-equal', async () => {
  const fixture = buildFullAuthoringFixture();
  const part = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
  fixture.recipes[0].ingredientSets = [
    {
      id: 'set-1',
      ingredientGroups: [
        { id: 'grp-1', options: [{ allOf: [part('comp-ore'), part('comp-herb')] }, part('comp-ore')] },
      ],
    },
  ];
  const h = makeHarness(fixture);
  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
  assert.equal(first.recipes[0].ingredientSets[0].ingredientGroups[0].options[0].allOf.length, 2);

  const importer = new CompendiumImporter(h.systemManager, h.recipeManager, {
    environmentStore: h.environmentStore,
    getSetting: h.getSetting,
    setSetting: h.setSetting,
    isGM: () => true,
  });
  await importer.importFromPackData(prepareForImport(first, 'keep'), { overwriteExisting: true });
  const second = exportCurrent(h, FIXTURE_SYSTEM_ID);

  assert.equal(
    JSON.stringify(normalizeExportEnvelope(second).recipes),
    JSON.stringify(normalizeExportEnvelope(first).recipes)
  );
  assert.equal(second.recipes[0].ingredientSets[0].ingredientGroups[0].options[0].allOf.length, 2);
});

test('round-trip: a result All-of Alternative survives export → import → export byte-equal', async () => {
  const fixture = buildFullAuthoringFixture();
  const row = (id, componentId) => ({ id, componentId, quantity: 1 });
  const bundle = { id: 'rb', allOf: [row('rb-1', 'comp-ore'), row('rb-2', 'comp-herb')] };
  fixture.recipes[0].resultGroups = [
    {
      id: 'rg-1',
      name: 'Spoils',
      results: [{ id: 'pick', alternatives: [bundle, row('rg', 'comp-ore')] }],
    },
  ];
  const h = makeHarness(fixture);
  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
  assert.equal(first.recipes[0].resultGroups[0].results[0].alternatives[0].allOf.length, 2);

  const importer = new CompendiumImporter(h.systemManager, h.recipeManager, {
    environmentStore: h.environmentStore,
    getSetting: h.getSetting,
    setSetting: h.setSetting,
    isGM: () => true,
  });
  await importer.importFromPackData(prepareForImport(first, 'keep'), { overwriteExisting: true });
  const second = exportCurrent(h, FIXTURE_SYSTEM_ID);

  assert.equal(
    JSON.stringify(normalizeExportEnvelope(second).recipes),
    JSON.stringify(normalizeExportEnvelope(first).recipes)
  );
  assert.equal(second.recipes[0].resultGroups[0].results[0].alternatives[0].allOf.length, 2);
});

test('copy-mode: a gathering task holding a choice exports and imports with its members rewritten', () => {
  const fixture = buildFullAuthoringFixture();
  fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].resolutionMode = 'simple';
  const sourceTask = fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].tasks[0];
  sourceTask.resolutionMode = 'straight';
  const member = (id, componentId) => ({ id, componentId, systemItemId: componentId, quantity: 1 });
  sourceTask.resultGroups = [
    {
      id: 'choice-set',
      name: 'Either',
      results: [
        {
          id: 'choice',
          chooser: 'playerChooses',
          alternatives: [member('m-ore', 'comp-ore'), member('m-herb', 'comp-herb')],
        },
      ],
    },
  ];
  const h = makeHarness(fixture);
  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
  const exported = first.gatheringConfig.system.tasks[0].resultGroups[0].results[0];
  assert.equal(exported.alternatives.length, 2, 'the export keeps the choice');

  const copy = prepareForImport(first, 'copy', emptyCopyOptions());
  const newId = (oldId) =>
    copy.system.components[first.system.components.findIndex((entry) => entry.id === oldId)].id;
  const copied = copy.gatheringConfig.system.tasks[0].resultGroups[0].results[0];
  assert.equal(copied.chooser, 'playerChooses');
  assert.deepEqual(
    copied.alternatives.map((entry) => [entry.componentId, entry.systemItemId]),
    [
      [newId('comp-ore'), newId('comp-ore')],
      [newId('comp-herb'), newId('comp-herb')],
    ]
  );
  assert.equal(newId('comp-ore') === 'comp-ore', false, 'copy mode regenerated the component ids');
});
