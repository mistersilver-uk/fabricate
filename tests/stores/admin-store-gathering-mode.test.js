/**
 * The admin store's gathering-mode readers: task validation and the world-scope production leg
 * both resolve a stored task in its system's mode, and in a world past the gathering-mode version.
 * Below the version a system with no stored mode has none: it produces nothing and validates
 * neither half, whatever mode its task authored.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { get } from 'svelte/store';

import { GATHERING_SYSTEM_MODE_VERSION as AT } from '../../src/systems/gatheringResolutionMode.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { makeEssenceStoreHarness } from '../helpers/essenceFixtures.js';
import { makeWorldScopeStoreFake } from '../helpers/worldScopeStoreFixture.js';

const COMPONENTS = [
  { id: 'ingot', name: 'Iron Ingot', originItemUuid: 'Item.ingot' },
  { id: 'coal', name: 'Coal', originItemUuid: 'Item.coal' },
];
// A straight task authoring drops and a result group: the mode decides which one it produces.
const TASK = {
  id: 'task-forage',
  name: 'Forage',
  resolutionMode: 'straight',
  dropRows: [{ id: 'drop-1', componentId: 'ingot', quantity: 1, dropRate: 50 }],
  resultGroups: [
    { id: 'rg', name: 'Coal', results: [{ id: 'r', componentId: 'coal', quantity: 1 }] },
  ],
};

async function openStore({ slice = {}, version = null } = {}) {
  const harness = makeEssenceStoreHarness({ components: COMPONENTS });
  const shipped = harness.services.getSetting;
  const config = { systems: { sys1: { tasks: [structuredClone(TASK)], ...slice } } };
  harness.services.getSetting = (key) => {
    if (key === 'gatheringConfig') return structuredClone(config);
    if (key === 'migrationVersion') return version;
    return shipped(key);
  };
  harness.services.getComponentScopeStore = () => makeWorldScopeStoreFake(COMPONENTS).store;
  const store = createAdminStore(harness.services);
  await store.selectSystem('sys1');
  return store;
}

// Which authored half the validator demands under each branch: drop rows, a result group, neither.
const DEMANDS = {
  straight: [false, true],
  d100: [true, false],
  routed: [false, false],
  none: [false, false],
};
const PRODUCES = { straight: ['coal'], d100: ['ingot'], routed: ['coal'], none: [] };

// Each case: the store options and the branch the task then resolves and validates in.
const CASES = [
  ['no stored mode, no world version', {}, 'none'],
  ['a stored d100 system', { slice: { resolutionMode: 'd100' } }, 'd100'],
  ['a stored routed system', { slice: { resolutionMode: 'routed' } }, 'routed'],
  ['no stored mode, world below the version', { version: '1.37.0' }, 'none'],
  ['no stored mode, world at the version', { version: AT }, 'd100'],
  [
    'an invalid stored mode, world above the version',
    { version: '3.0.0', slice: { resolutionMode: 'bogus' } },
    'd100',
  ],
];

for (const [label, options, branch] of CASES) {
  test(`the store reads the task in its resolved mode: ${label}`, async () => {
    const store = await openStore(options);
    const entries = get(store.viewState).worldScope.component.entries;
    const producers = entries
      .filter((entry) => entry.producedBy.some((reference) => reference.id === TASK.id))
      .map((entry) => entry.id);
    assert.deepEqual(producers, PRODUCES[branch], 'production leg');
    const task = get(store.viewState).gatheringConfig.systems.sys1.tasks[0];
    const fails = (draft) => store.validateGatheringLibraryTask(draft).errors.length > 0;
    assert.deepEqual(
      [fails({ ...task, dropRows: [] }), fails({ ...task, resultGroups: [] })],
      DEMANDS[branch],
      'validation'
    );
  });
}

// A Progressive task awards from its first result set, each step spending its component's DC.
const STEP = (id, componentId) => ({ id, componentId, quantity: 1 });
const progressiveErrors = async (resultGroups) => {
  const store = await openStore({ slice: { resolutionMode: 'progressive' } });
  const task = get(store.viewState).gatheringConfig.systems.sys1.tasks[0];
  return store.validateGatheringLibraryTask({ ...task, resultGroups }).resultErrors;
};

test('a Progressive task with no award steps cannot be saved', async () => {
  assert.equal((await progressiveErrors([])).length, 1, 'no result set');
  assert.equal(
    (await progressiveErrors([{ id: 'rg', name: '', results: [] }])).length,
    1,
    'an empty result set'
  );
});

test('a Progressive step whose component has no DC cannot be saved, and names the component', async () => {
  COMPONENTS[0].difficulty = 3;
  try {
    const errors = await progressiveErrors([
      { id: 'rg', name: '', results: [STEP('a', 'ingot'), STEP('b', 'coal')] },
    ]);
    assert.equal(errors.length, 1, 'only the step without a DC');
    assert.ok(errors[0].includes(COMPONENTS[1].name), 'the error names the component');
  } finally {
    delete COMPONENTS[0].difficulty;
  }
});

test('a Progressive step with no component says so, rather than naming an empty component', async () => {
  COMPONENTS[0].difficulty = 3;
  try {
    const errors = await progressiveErrors([
      { id: 'rg', name: '', results: [STEP('a', 'ingot'), { id: 'b', quantity: 1 }] },
    ]);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /\b2\b/, 'the error names the step by its place');
    assert.ok(
      COMPONENTS.every(({ name }) => !errors[0].includes(name)),
      'and no component'
    );
    assert.ok(!errors[0].includes('""'), 'no empty quoted name');
  } finally {
    delete COMPONENTS[0].difficulty;
  }
});

test('a Progressive task holding two result sets cannot be saved: the runtime refuses it', async () => {
  COMPONENTS[0].difficulty = 3;
  try {
    const set = (id) => ({ id, name: '', results: [STEP(`${id}-a`, 'ingot')] });
    const errors = await progressiveErrors([set('rg'), set('rg2')]);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /cannot be attempted until one result set is left/);
  } finally {
    delete COMPONENTS[0].difficulty;
  }
});

// A Rolled amount left without a roll: the editor's draft keeps the blank, and Save refuses it.
const ROLL_MISSING = 'FABRICATE.Admin.Manager.Recipe.AmountRollMissing';
const blankRollErrors = async (slice, edit) => {
  const store = await openStore({ slice });
  const task = get(store.viewState).gatheringConfig.systems.sys1.tasks[0];
  const { valid, errors } = store.validateGatheringLibraryTask(edit(structuredClone(task)));
  return Object.assign(errors, { valid });
};

test('a draft whose Rolled amount has no roll cannot be saved, on a drop row or a result set', async () => {
  // Break: drop the blank-roll check, and Save takes a Rolled amount with no roll as Fixed.
  const onDrop = await blankRollErrors({ resolutionMode: 'd100' }, (task) => {
    task.dropRows[0].quantityFormula = '';
    return task;
  });
  const onResult = await blankRollErrors({ resolutionMode: 'routed' }, (task) => {
    task.resultGroups[0].results[0].quantityFormula = ' ';
    return task;
  });
  const onCount = await blankRollErrors({ resolutionMode: 'routed' }, (task) => {
    task.resultGroups[0].results[0] = {
      id: 'g',
      kind: 'choiceGroup',
      chooser: 'playerChooses',
      awardStrategy: 'upTo',
      awardCountFormula: '',
      alternatives: [STEP('a', 'coal'), STEP('b', 'ingot')],
    };
    return task;
  });
  for (const errors of [onDrop, onResult, onCount]) {
    assert.equal(errors.filter((error) => error.includes(ROLL_MISSING)).length, 1);
    assert.equal(errors.valid, false, 'the header Save reads valid');
  }
});

test('a draft whose rolls are all typed or Fixed raises no missing-roll error', async () => {
  // Break: read any roll key as blank, and a typed roll blocks Save.
  const errors = await blankRollErrors({ resolutionMode: 'd100' }, (task) => {
    task.dropRows[0].quantityFormula = '1d4';
    return task;
  });
  assert.equal(errors.filter((error) => error.includes(ROLL_MISSING)).length, 0);
});
