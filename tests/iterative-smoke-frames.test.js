/**
 * The iterative smoke walk's thirteen frames as one registration: the
 * capture map orders them as the harness takes them, the evidence recipes reach each from the
 * sources that draw it, the lab cases pair with them, and the seeds the walk leaves are swept.
 */

import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';

import d0Iterative, {
  assertStudioGone,
  removeStudio,
  STUDIO,
  STUDIO_CHECK_CODES,
} from '../scripts/foundry-smoke/scenarios/d0-iterative.mjs';
import phaseB, {
  STALE_SMOKE_SYSTEM_NAMES,
  sweepStaleSmokeData,
} from '../scripts/foundry-smoke/scenarios/phase-b-actors-items.mjs';
import {
  capturePlayerWorkpiece,
  FORGE,
} from '../scripts/foundry-smoke/scenarios/phase-e-iterative-attempts.mjs';
import { CIRCUMSTANCE_FORGE } from '../scripts/foundry-smoke/scenarios/phase-e-iterative-circumstance.mjs';
import { PREREQUISITE_FORGE } from '../scripts/foundry-smoke/scenarios/phase-e-iterative-prerequisites.mjs';
import { defaultRunTimeoutMs } from '../scripts/lib/foundryRunBudget.js';
import {
  CLASS_A_LABELS,
  CLASS_B_LABELS,
  D0_SKIPPABLE_SECTIONS,
  SCREENSHOT_CAPTURE_ORDER,
} from '../scripts/lib/screenshotCaptureMap.js';
import { VIEW_LAB_CASES } from '../scripts/lib/viewLabCases.js';
import { mapChangedFilesToViews, VIEW_RECIPES } from '../scripts/ui-pr-screenshot-evidence.mjs';

import { createSmokeWorld, createStubPage } from './helpers/smokeForgeWorld.js';

const CS = 'manager-crafting-settings-iterative';

const MANAGER_LABELS = Object.freeze([
  `${CS}-switch-in`,
  CS,
  'manager-recipes-iterative-setup-notice',
  'manager-iterative-counters',
  'manager-iterative-actions',
  'manager-iterative-action-edit',
  'manager-recipe-edit-iterative',
  'manager-recipe-edit-iterative-results',
  `${CS}-multistep-disable-confirm`,
  `${CS}-blocked`,
  `${CS}-switch-out`,
]);
const PLAYER_LABELS = Object.freeze([
  'player-journal-iterative-cards',
  'player-crafting-iterative-in-progress',
]);
const ALL_LABELS = [...MANAGER_LABELS, ...PLAYER_LABELS];
/** The frames whose state lives in the manager's store rather than the world. */
const STAGED_LABELS = Object.freeze([
  `${CS}-switch-in`,
  `${CS}-multistep-disable-confirm`,
  `${CS}-blocked`,
  `${CS}-switch-out`,
]);
/** The frames with a lab twin; the multi-step confirm is a Foundry dialog the lab does not draw. */
const PAIRED_LABELS = ALL_LABELS.filter((label) => label !== `${CS}-multistep-disable-confirm`);

test("the iterative D0 span lists the section's frames, and the section closes D0 with its milestone", () => {
  const span = D0_SKIPPABLE_SECTIONS.find((section) => section.name === 'iterative');
  assert.deepEqual([...span.labels], MANAGER_LABELS);
  assert.equal(d0Iterative.section, 'iterative');
  assert.ok(d0Iterative.publishes.includes('d0RequiredCapturesComplete'));
  assert.equal(D0_SKIPPABLE_SECTIONS.at(-1).name, 'iterative');
});

test('the player frames close the capture order, after the craft detail', () => {
  assert.deepEqual(SCREENSHOT_CAPTURE_ORDER.slice(-2), PLAYER_LABELS);
  assert.ok(
    SCREENSHOT_CAPTURE_ORDER.indexOf('fabricate-journal-craft-detail') <
      SCREENSHOT_CAPTURE_ORDER.indexOf(PLAYER_LABELS[0])
  );
});

/** A Playwright locator whose chained `first`, `waitFor`, `click` and `fill` all resolve. */
function stubLocator() {
  const locator = {
    first: () => locator,
    locator: () => locator,
    waitFor: async () => {},
    click: async () => {},
    isVisible: async () => true,
    fill: async () => {},
    count: async () => 0,
  };
  return locator;
}

const STAGED_RUN = Object.freeze({ crafterId: 'crafter', runId: 'run-1', recipeId: 'recipe-1' });

test('a profile without screenshot phases never touches the player client', async () => {
  const player = new Proxy(
    {},
    {
      get: (_target, key) => assert.fail(`player.${String(key)} was read`),
      has: (_target, key) => assert.fail(`player has ${String(key)} was asked`),
    }
  );
  const ctx = {
    profile: { RUN_SCREENSHOT_PHASES: false },
    screenshot: () => assert.fail('a frame was taken'),
  };
  await capturePlayerWorkpiece(ctx, player, STAGED_RUN);
});

test('a screenshot profile takes the player frames on its client, Journal then Crafting', async () => {
  const events = [];
  const clientPage = {
    locator: stubLocator,
    evaluate: async (_fn, arg) => {
      if (arg?.tab) events.push(['open', arg.tab]);
      return 0;
    },
    waitForTimeout: async () => {},
    waitForFunction: async () => {},
  };
  const ctx = {
    page: { name: 'gm page' },
    profile: { RUN_SCREENSHOT_PHASES: true },
    screenshot: async (page, label) => {
      assert.equal(page, clientPage, `${label} is taken on the player client`);
      events.push(['screenshot', label]);
    },
  };
  await capturePlayerWorkpiece(ctx, { clientPage }, STAGED_RUN);
  assert.deepEqual(events, [
    ['open', 'journal'],
    ['screenshot', PLAYER_LABELS[0]],
    ['open', 'crafting'],
    ['screenshot', PLAYER_LABELS[1]],
  ]);
});

test('the staged frames are class B, the player frames class A, and the classes stay disjoint', () => {
  for (const label of ALL_LABELS) {
    assert.equal(
      CLASS_B_LABELS.has(label),
      STAGED_LABELS.includes(label),
      `${label} class B membership`
    );
    // The player's workpiece is persisted run state, as the Journal's craft detail is.
    assert.equal(CLASS_A_LABELS.has(label), PLAYER_LABELS.includes(label), `${label} class A`);
  }
  for (const label of CLASS_B_LABELS) {
    assert.ok(!CLASS_A_LABELS.has(label), `${label} is in both classes`);
  }
});

const filesIn = (dir) => readdirSync(dir).map((name) => `${dir}/${name}`);
const MANAGER = 'src/ui/svelte/apps/manager';
const idsFor = (file) => mapChangedFilesToViews([file]).map((view) => view.id);

/** Each source that draws a frame, with the frames a change to it must re-capture. */
const SOURCES = Object.freeze([
  [
    [`${MANAGER}/CraftingSettingsView.svelte`, ...filesIn(`${MANAGER}/crafting-settings`)],
    [`${CS}-switch-in`, CS, `${CS}-multistep-disable-confirm`, `${CS}-blocked`, `${CS}-switch-out`],
  ],
  [['src/ui/svelte/stores/multiStepDisableConfirm.js'], [`${CS}-multistep-disable-confirm`]],
  [
    [
      `${MANAGER}/RecipesBrowserView.svelte`,
      `${MANAGER}/recipes/recipeBrowserLabels.js`,
      'src/ui/svelte/stores/recipeIterativeStatus.js',
      'src/ui/model/iterativeRecipeIssues.js',
    ],
    ['manager-recipes-iterative-setup-notice'],
  ],
  [
    [
      ...filesIn(`${MANAGER}/iterative`),
      'src/ui/model/iterativeLibraryNames.js',
      'src/ui/model/iterativeRecipeIssues.js',
    ],
    ['manager-iterative-counters', 'manager-iterative-actions', 'manager-iterative-action-edit'],
  ],
  [
    filesIn(`${MANAGER}/recipe/iterative`),
    ['manager-recipe-edit-iterative', 'manager-recipe-edit-iterative-results'],
  ],
  [
    [
      ...filesIn('src/ui/svelte/apps/journal/iterative'),
      'src/ui/presenters/iterative/workpieceStepCard.js',
      'src/ui/presenters/iterative/attemptCheckKind.js',
    ],
    ['player-journal-iterative-cards'],
  ],
  [
    [
      'src/ui/svelte/apps/crafting/detail/IterativeRecipeBody.svelte',
      'src/ui/presenters/iterative/iterativeWorkpieceKicker.js',
    ],
    ['player-crafting-iterative-in-progress'],
  ],
]);

test('every iterative frame is claimed by exactly one recipe, over each source that draws it', () => {
  for (const label of ALL_LABELS) {
    const claimants = VIEW_RECIPES.filter((recipe) => recipe.smokeLabels.includes(label));
    assert.deepEqual(
      claimants.map((recipe) => recipe.id),
      [label],
      `${label} is published by its own single-label recipe`
    );
    assert.deepEqual(claimants[0].smokeLabels, [label], `${label} recipe publishes one state`);
  }
  for (const [files, labels] of SOURCES) {
    assert.ok(files.length > 0);
    for (const file of files) {
      const ids = idsFor(file);
      for (const label of labels) assert.ok(ids.includes(label), `${file} must select ${label}`);
    }
  }
});

test('the crafting check strip re-captures the iterative settings frame, and no other library file does', () => {
  const strip = `${MANAGER}/iterative/RoutedCheckStrip.svelte`;
  assert.ok(idsFor(strip).includes(CS), `${strip} must select ${CS}`);
  const others = filesIn(`${MANAGER}/iterative`).filter((name) => name !== strip);
  assert.ok(others.length > 0);
  assert.deepEqual(
    others.filter((file) => idsFor(file).includes(CS)),
    [],
    `only the strip selects ${CS}`
  );
});

test("the manager library and the recipe editor select their own iterative frames, not each other's", () => {
  const libraryLabels = SOURCES[3][1];
  const editorLabels = SOURCES[4][1];
  for (const file of SOURCES[3][0]) {
    for (const label of editorLabels)
      assert.ok(!idsFor(file).includes(label), `${file} selects ${label}`);
  }
  for (const file of SOURCES[4][0]) {
    for (const label of libraryLabels)
      assert.ok(!idsFor(file).includes(label), `${file} selects ${label}`);
  }
});

test('each paired iterative frame has one lab twin that reaches the smoke as a window', () => {
  for (const label of PAIRED_LABELS) {
    const twins = VIEW_LAB_CASES.filter((viewCase) => viewCase.smokeLabels?.includes(label));
    assert.equal(twins.length, 1, `${label} is claimed by one lab case`);
    assert.equal(twins[0].id, label, `${label} pairs with the case of the same id`);
    assert.equal(twins[0].reaches, 'window', `${label} twin reaches as a window`);
    assert.deepEqual(twins[0].smokeLabels, [label]);
  }
  const claimed = VIEW_LAB_CASES.filter((viewCase) =>
    viewCase.smokeLabels?.some((label) => ALL_LABELS.includes(label))
  );
  assert.equal(
    claimed.length,
    PAIRED_LABELS.length,
    'no other case claims an iterative smoke frame'
  );
});

test('the screenshots profile gets the full walk budget', () => {
  assert.equal(defaultRunTimeoutMs('screenshots'), defaultRunTimeoutMs('full'));
});

test('phase B sweeps every system the iterative scenarios create', () => {
  assert.ok(Object.isFrozen(STALE_SMOKE_SYSTEM_NAMES));
  for (const forge of [STUDIO, FORGE, CIRCUMSTANCE_FORGE, PREREQUISITE_FORGE]) {
    assert.ok(STALE_SMOKE_SYSTEM_NAMES.includes(forge.name), `${forge.name} is swept`);
  }
});

test('phase B sweeps the stale systems before it seeds anything', async () => {
  const calls = [];
  const page = {
    evaluate: async (_fn, arg) => {
      calls.push(arg);
      throw new Error('stop after the first evaluate');
    },
    waitForTimeout: async () => {},
  };
  const ctx = { page, results: { steps: [] }, screenshot: async () => {}, shared: { cleanup: {} } };
  await phaseB.run(ctx);
  assert.deepEqual(calls[0], { staleSystemNames: [...STALE_SMOKE_SYSTEM_NAMES] });
});

const ITERATIVE_FORGE_NAMES = [STUDIO, FORGE, CIRCUMSTANCE_FORGE, PREREQUISITE_FORGE].map(
  (forge) => forge.name
);
const KEPT_NAMES = ['Smoke Roll-Under Forge', 'Unrelated Guild'];

/** A world holding one system per name, each with one recipe, and a page that can list both. */
function staleWorld(names) {
  const world = createSmokeWorld();
  for (const [index, name] of names.entries()) {
    world.systems.set(`system-${index}`, { id: `system-${index}`, name });
    world.recipes.set(`recipe-${index}`, {
      id: `recipe-${index}`,
      craftingSystemId: `system-${index}`,
    });
  }
  const csm = world.globals.game.fabricate.getCraftingSystemManager();
  const rm = world.globals.game.fabricate.getRecipeManager();
  const cleaned = [];
  const environmentStore = {
    load: () => {
      world.ops.push({ op: 'environments.load' });
    },
    cleanupByCraftingSystem: async (systemId) => {
      cleaned.push(systemId);
    },
  };
  const game = {
    ...world.globals.game,
    fabricate: {
      ...world.globals.game.fabricate,
      getCraftingSystemManager: () => ({ ...csm, getSystems: () => [...world.systems.values()] }),
      getRecipeManager: () => ({
        ...rm,
        getRecipes: ({ craftingSystemId }) =>
          [...world.recipes.values()].filter((r) => r.craftingSystemId === craftingSystemId),
      }),
      getGatheringEnvironmentStore: () => environmentStore,
    },
  };
  const systemNames = () => [...world.systems.values()].map((system) => system.name);
  return { world, cleaned, page: createStubPage(world, { game }), systemNames };
}

test('the stale sweep resets the gathering environments and deletes each listed system with its recipes', async () => {
  const names = [...ITERATIVE_FORGE_NAMES, 'Arcane Forge', ...KEPT_NAMES];
  const { world, cleaned, page, systemNames } = staleWorld(names);
  await sweepStaleSmokeData(page);
  assert.deepEqual(world.settings.get('fabricate.gatheringEnvironments'), []);
  assert.ok(world.ops.some((entry) => entry.op === 'environments.load'));
  assert.deepEqual(systemNames(), KEPT_NAMES);
  const kept = [...world.systems.keys()];
  assert.deepEqual(
    [...world.recipes.values()].map((recipe) => recipe.craftingSystemId),
    kept,
    'only the kept systems keep their recipes'
  );
  assert.equal(cleaned.length, names.length - KEPT_NAMES.length);
});

test('the stale sweep deletes the names it is handed, not its default list', async () => {
  const { page, systemNames } = staleWorld([...ITERATIVE_FORGE_NAMES, ...KEPT_NAMES]);
  await sweepStaleSmokeData(page, ['Unrelated Guild']);
  assert.deepEqual(systemNames(), [...ITERATIVE_FORGE_NAMES, 'Smoke Roll-Under Forge']);
});

const INGOT_UUID = 'Item.studio-ingot';
const STUDIO_SEED = Object.freeze({
  systemId: 'studio',
  recipeIds: ['studio-recipe-1', 'studio-recipe-2'],
  itemIds: ['studio-ingot'],
  ingotUuid: INGOT_UUID,
});
const v13Copy = (id) => ({ id, _stats: { compendiumSource: INGOT_UUID } });
const v14Copy = (id) => ({ id, flags: { core: { sourceId: INGOT_UUID } } });

function fakeActor(id, held) {
  const items = new Map(held.map((item) => [item.id, item]));
  return {
    id,
    held: items,
    items: { filter: (keep) => [...items.values()].filter(keep) },
    deleteEmbeddedDocuments: async (_type, ids) => {
      for (const itemId of ids) items.delete(itemId);
    },
  };
}

/** A world holding the named parts of the studio, two actors' items and the active runs. */
function studioWorld({
  system = false,
  recipeIds = [],
  items = false,
  held = [[], []],
  runs = [],
}) {
  const world = createSmokeWorld();
  if (system)
    world.systems.set(STUDIO_SEED.systemId, { id: STUDIO_SEED.systemId, name: STUDIO.name });
  for (const id of recipeIds) world.recipes.set(id, { id, craftingSystemId: STUDIO_SEED.systemId });
  if (items) world.items.set('studio-ingot', { id: 'studio-ingot', uuid: INGOT_UUID });
  const actors = held.map((list, index) => fakeActor(`actor-${index}`, list));
  const active = [...runs];
  const game = {
    ...world.globals.game,
    actors,
    fabricate: {
      ...world.globals.game.fabricate,
      getCraftingRunManager: () => ({
        removeRunsForSystem: async (systemId) => {
          for (let i = active.length - 1; i >= 0; i -= 1) {
            if (active[i].craftingSystemId === systemId) active.splice(i, 1);
          }
        },
        getActiveRuns: (actor) => active.filter((run) => run.actorId === actor.id),
      }),
    },
  };
  return { world, actors, active, page: createStubPage(world, { game }) };
}

const STUDIO_RUN = Object.freeze({ actorId: 'actor-0', craftingSystemId: STUDIO_SEED.systemId });

test('removing the studio deletes its V13 and V14 actor copies, system, recipes, item and run', async () => {
  const { world, actors, active, page } = studioWorld({
    system: true,
    recipeIds: STUDIO_SEED.recipeIds,
    items: true,
    held: [[v13Copy('copy-v13'), v14Copy('copy-v14'), { id: 'other' }], [v14Copy('copy-two')]],
    runs: [STUDIO_RUN],
  });
  await removeStudio(page, STUDIO_SEED);
  assert.deepEqual([...actors[0].held.keys()], ['other']);
  assert.deepEqual([...actors[1].held.keys()], []);
  assert.equal(world.systems.size, 0);
  assert.equal(world.recipes.size, 0);
  assert.equal(world.items.size, 0);
  assert.deepEqual(active, []);
  await assertStudioGone(page, STUDIO_SEED);
});

const LEFTOVERS = Object.freeze({
  'a V13 copy': { held: [[v13Copy('copy-v13')], []] },
  'a V14 copy': { held: [[], [v14Copy('copy-v14')]] },
  'the system': { system: true },
  'a recipe': { recipeIds: [STUDIO_SEED.recipeIds[1]] },
  'the world item': { items: true },
  'the run': { runs: [STUDIO_RUN] },
});

for (const [what, left] of Object.entries(LEFTOVERS)) {
  test(`the studio check refuses ${what} left behind`, async () => {
    const { page } = studioWorld(left);
    await assert.rejects(assertStudioGone(page, STUDIO_SEED), {
      code: STUDIO_CHECK_CODES.OUTLIVED_SECTION,
    });
  });
}
