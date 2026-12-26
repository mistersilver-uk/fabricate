/**
 * The task editor hides a gathering task's own check-modifier pick where its mode reads none: a
 * d100 task and a Simple task with its check off. The runtime agrees, and a hidden pick is kept
 * through an edit and a save.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

const { GatheringEngine } = await import('../src/systems/GatheringEngine.js');

const CATALOGUE = [{ id: 'med', label: 'Medicine', expression: '@med' }];
const ACTOR = { name: 'Ash', getRollData: () => ({ med: 3 }) };
const RESULTS = [
  { id: 'rg', name: 'Herbs', results: [{ id: 'r1', componentId: 'herb', quantity: 1 }] },
];
const SYSTEM = {
  modifiers: CATALOGUE,
  gatheringCraftingCheck: {
    enabled: true,
    defaultModifierPolicy: 'bySubject',
    defaultModifierIds: ['med'],
    simple: { rollFormula: '1d20', dc: 10, thresholdMode: 'meet' },
  },
};

/** Run `body` with a `Roll` double that records every formula it is handed. */
async function recordingRolls(body) {
  const rolled = [];
  const previous = globalThis.Roll;
  // ratchet-exempt(lint): the engine reads Foundry's global Roll, which this records.
  globalThis.Roll = class {
    constructor(formula) {
      this.formula = formula;
      this.total = 20;
      this.terms = [];
      this.dice = [];
      rolled.push(formula);
    }
    async evaluate() {
      return this;
    }
    async toMessage() {}
    static replaceFormulaData(formula, data) {
      return String(formula).replaceAll(/@(\w+)/g, (_match, key) => String(data?.[key] ?? 0));
    }
    static validate() {
      return true;
    }
  };
  try {
    await body();
  } finally {
    // ratchet-exempt(lint): restores the global Roll the test replaced.
    globalThis.Roll = previous;
  }
  return rolled;
}

const simpleTask = (checkEnabled, checkModifierIds = ['med']) => ({
  id: 't1',
  name: 'Forage',
  resolutionMode: 'simple',
  checkEnabled,
  checkModifierIds,
  resultGroups: RESULTS,
});

test('a Simple task rolls its own pick with its check on, and rolls nothing with it off', async () => {
  const engine = new GatheringEngine({});
  const resolve = (task) =>
    engine._resolveTaskOutcome({ actor: ACTOR, system: SYSTEM, environment: {}, task });
  const on = await recordingRolls(() => resolve(simpleTask(true)));
  assert.deepEqual(on, ['1d20 + 3[Modifiers]'], 'the check on rolls the pick');
  const none = await recordingRolls(() => resolve(simpleTask(true, [])));
  assert.deepEqual(none, ['1d20'], 'and reads it: a pick of zero rolls no modifier');
  const off = await recordingRolls(() => resolve(simpleTask(false)));
  assert.deepEqual(off, [], 'the check off rolls nothing, so no pick is read');
});

test('a d100 task resolves the same whatever its pick, and rolls no check formula', async () => {
  const attempts = [];
  const engine = new GatheringEngine({
    richState: {
      resolveD100Attempt: async (attempt) => {
        attempts.push({ ...attempt, task: null });
        return { status: 'succeeded', roll: 40, items: [] };
      },
    },
  });
  const rolled = await recordingRolls(async () => {
    for (const checkModifierIds of [['med'], [], undefined]) {
      await engine._resolveTaskOutcome({
        actor: ACTOR,
        system: SYSTEM,
        environment: {},
        task: { id: 't1', name: 'Forage', resolutionMode: 'd100', checkModifierIds, dropRows: [] },
      });
    }
  });
  assert.equal(attempts.length, 3, 'each attempt reached the d100 resolver');
  assert.deepEqual(attempts[1], attempts[0], 'a pick of zero changes nothing');
  assert.deepEqual(attempts[2], attempts[0], 'nor does no pick');
  assert.deepEqual(rolled, [], 'no check formula is rolled');
});

test('a hidden pick is kept through an edit and a save', async () => {
  const { createAdminStore } = await import('../src/ui/svelte/stores/adminStore.js');
  for (const [mode, checkEnabled] of [
    ['d100', undefined],
    ['simple', false],
  ]) {
    const task = {
      id: 't',
      name: 'T',
      resolutionMode: mode,
      checkEnabled,
      checkModifierIds: ['med'],
    };
    const settings = new Map([
      ['gatheringConfig', { systems: { 'sys-1': { resolutionMode: mode, tasks: [task] } } }],
      ['lastManagedCraftingSystem', ''],
    ]);
    const store = createAdminStore({
      getSetting: (key) => settings.get(key),
      setSetting: async (key, value) => settings.set(key, value),
      getCraftingSystemManager: () => ({ getSystems: () => [], getSystem: () => null }),
      getRecipeManager: () => ({ getRecipes: () => [] }),
    });
    await store.refresh();
    // The editor draws no pick card here, so an edit patches other fields only.
    const saved = await store.updateGatheringLibraryTask('sys-1', 't', { name: 'Renamed' });
    assert.equal(saved, true, `${mode} saves`);
    const [stored] = settings.get('gatheringConfig').systems['sys-1'].tasks;
    assert.equal(stored.name, 'Renamed');
    assert.deepEqual(stored.checkModifierIds, ['med'], `${mode}, check ${checkEnabled}: kept`);
  }
});
