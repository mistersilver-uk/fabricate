/** The stage, preparation, timed-start, import, save and salvage refusals carry stable codes. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  MANAGER_SYSTEM_RAIL_ENTRIES,
  MANAGER_WORLD_SCOPED_RAIL_ENTRIES,
} from '../scripts/lib/managerRailEntries.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { CRAFT_REFUSAL_CODES, SALVAGE_REFUSAL_CODES } from '../src/systems/craftRefusalCodes.js';
import {
  RECIPE_PERSISTENCE_ERROR_CODES,
  RecipePersistenceError,
} from '../src/systems/RecipePersistenceError.js';
import { ITERATIVE_LIBRARY_VERSION } from '../src/systems/normalize/iterativeLibrary.js';
import {
  IMPORT_MODE_REFUSAL_CODES,
  importModeRefusal,
} from '../src/systems/resolutionModeAvailability.js';
import { invalidCraftRefusal } from '../src/systems/rolledAmountResolver.js';
import {
  VERSIONED_REFUSAL_CODES,
  componentSourcesChangedPreparation,
  preparedStageFailure,
} from '../src/systems/versionedCommandResults.js';
import {
  managerSystemNavItems,
  managerWorldNavItems,
} from '../src/ui/svelte/apps/manager/managerNavItems.js';

import { createPersistedCraftingHistory } from './helpers/journal-fixtures.js';

let requests = 0;
const grant = () => ({ requestId: `stage-code-${++requests}`, executionGrant: 'grant' });
const revision = (context) => context.manager().getRun(context.actor, context.runId).runRevision;
const call = (context, operation, extra = {}) =>
  context.engine[operation]({
    viewer: context.gm,
    actor: context.actor,
    componentSourceActors: context.sources,
    runId: context.runId,
    expectedRevision: revision(context),
    ...grant(),
    ...extra,
  });

test('the new versioned refusal codes are frozen and distinct', () => {
  assert.ok(Object.isFrozen(VERSIONED_REFUSAL_CODES));
  const codes = [
    VERSIONED_REFUSAL_CODES.STAGE_NOT_STARTED,
    VERSIONED_REFUSAL_CODES.STAGE_ALREADY_STARTED,
    VERSIONED_REFUSAL_CODES.COMPONENT_SOURCES_CHANGED,
  ];
  assert.ok(codes.every((code) => typeof code === 'string' && code.length > 0));
  assert.equal(new Set(codes).size, codes.length);
});

test('a manual execute of an unbegun stage is STAGE_NOT_STARTED, and its begin is uncoded', async () => {
  const fixture = await createPersistedCraftingHistory({
    stageCount: 2,
    drive: async (context) => {
      game.time.worldTime += 600;
      await call(context, 'executeVersionedStage');
      const refused = await call(context, 'executeVersionedStage');
      const begun = await call(context, 'beginVersionedStage');
      return { refused, begun };
    },
  });
  assert.equal(fixture.refused.success, false);
  assert.equal(fixture.refused.code, VERSIONED_REFUSAL_CODES.STAGE_NOT_STARTED);
  assert.equal(fixture.begun.started, true);
  assert.ok(!('code' in fixture.begun), 'a stage that begins carries no refusal code');
});

test('beginning a started stage is STAGE_ALREADY_STARTED', async () => {
  const fixture = await createPersistedCraftingHistory({
    stageCount: 1,
    drive: async (context) => ({ again: await call(context, 'beginVersionedStage') }),
  });
  assert.equal(fixture.again.success, false);
  assert.equal(fixture.again.code, VERSIONED_REFUSAL_CODES.STAGE_ALREADY_STARTED);
});

test('a begin or execute whose sources changed is COMPONENT_SOURCES_CHANGED on both paths', async () => {
  const fixture = await createPersistedCraftingHistory({
    stageCount: 2,
    drive: async (context) => {
      game.time.worldTime += 600;
      const started = await call(context, 'executeVersionedStage', { componentSourceActors: [] });
      await call(context, 'executeVersionedStage');
      const unbegun = await call(context, 'beginVersionedStage', { componentSourceActors: [] });
      return { started, unbegun };
    },
  });
  for (const refused of [fixture.started, fixture.unbegun]) {
    assert.equal(refused.success, false);
    assert.equal(refused.code, VERSIONED_REFUSAL_CODES.COMPONENT_SOURCES_CHANGED);
  }
});

test('the sources preparation refuses only a changed source set', () => {
  const run = { componentSourceActorUuids: ['Actor.a', 'Actor.b'] };
  const same = [{ uuid: 'Actor.b' }, { uuid: 'Actor.a' }];
  assert.equal(componentSourcesChangedPreparation(run, same), null);
  for (const changed of [[], [{ uuid: 'Actor.a' }], [...same, { uuid: 'Actor.c' }]]) {
    const refusal = componentSourcesChangedPreparation(run, changed);
    assert.equal(refusal.valid, false);
    assert.equal(refusal.code, VERSIONED_REFUSAL_CODES.COMPONENT_SOURCES_CHANGED);
  }
});

test('a prepared stage failure keeps its blocker and code, and adds no code it lacked', () => {
  const coded = preparedStageFailure({ message: 'm', code: 'SOME_CODE' });
  assert.equal(coded.code, 'SOME_CODE');
  assert.ok(!('blocker' in coded));
  const blocked = preparedStageFailure({ message: 'm', blocker: 'tool' });
  assert.equal(blocked.blocker, 'tool');
  assert.ok(!('code' in blocked));
});

test('an invalid recipe refusal always carries a code, keeping a narrower one', () => {
  const plain = invalidCraftRefusal({ valid: false, errors: ['x'] });
  assert.equal(plain.code, CRAFT_REFUSAL_CODES.INVALID_RECIPE);
  const narrower = {
    valid: false,
    errors: ['x'],
    code: CRAFT_REFUSAL_CODES.PLAYER_CHOICE_UNVERSIONED,
  };
  assert.equal(invalidCraftRefusal(narrower).code, CRAFT_REFUSAL_CODES.PLAYER_CHOICE_UNVERSIONED);
});

/** `_startTimedStep` against a recipe manager answering `canCraft`, and a run manager that
 *  records each discard. */
function timedStart({ canCraft, craftSelection = { success: true, plan: [] } }) {
  const discarded = [];
  const engine = new CraftingEngine({ canCraft: () => canCraft, getToolsForSet: () => [] }, null);
  engine._buildStepRecipeView = () => ({ name: 'Tonic', ingredientSets: [{ id: 'set' }] });
  engine._resolveCraftSelection = () => craftSelection;
  const runManager = { discardRun: async (_actor, id) => discarded.push(id) };
  const started = engine._startTimedStep({
    craftingActor: { id: 'crafter' },
    componentSourceActors: [{ id: 'source' }],
    recipe: {},
    step: { id: 'step' },
    stepIndex: 0,
    ingredientEssenceAllocation: { stepId: 'step', ingredientSetId: 'set', allocation: {} },
    options: {},
    runManager,
    run: { id: 'run' },
    createdThisCall: true,
  });
  return started.then((answer) => ({ ...answer, discarded }));
}

test('a timed start short of items is MISSING_ITEMS, and short of an allocation is ESSENCE_ALLOCATION_SHORT', async () => {
  const missing = await timedStart({
    canCraft: { canCraft: false, missing: { ingredients: [], essences: [], tools: [] } },
  });
  assert.equal(missing.result.code, CRAFT_REFUSAL_CODES.MISSING_ITEMS);
  assert.deepEqual(missing.discarded, ['run']);

  const short = await timedStart({
    canCraft: { canCraft: true, satisfiableSet: { id: 'set' } },
    craftSelection: { success: false, missingGroups: [] },
  });
  assert.equal(short.result.code, CRAFT_REFUSAL_CODES.ESSENCE_ALLOCATION_SHORT);
  assert.deepEqual(short.discarded, ['run']);
});

test('an import newer than the iterative library is refused with a code, a current one is not', () => {
  assert.ok(Object.isFrozen(IMPORT_MODE_REFUSAL_CODES));
  const newer = importModeRefusal({ iterative: { version: ITERATIVE_LIBRARY_VERSION + 1 } });
  assert.equal(newer.code, IMPORT_MODE_REFUSAL_CODES.ITERATIVE_VERSION_UNSUPPORTED);
  assert.equal(importModeRefusal({ iterative: { version: ITERATIVE_LIBRARY_VERSION } }), null);
});

test('a refused recipe save carries the code of the action it attempted', () => {
  assert.ok(Object.isFrozen(RECIPE_PERSISTENCE_ERROR_CODES));
  const issues = [{ code: 'x', message: 'bad' }];
  const created = new RecipePersistenceError('create', 'Tonic', issues);
  const updated = new RecipePersistenceError('update', 'Tonic', issues);
  assert.equal(created.code, RECIPE_PERSISTENCE_ERROR_CODES.CREATE_INVALID);
  assert.equal(updated.code, RECIPE_PERSISTENCE_ERROR_CODES.UPDATE_INVALID);
  assert.notEqual(created.code, updated.code);
});

test('salvage answers its actor and feature gates with their codes', async () => {
  const saved = { game: globalThis.game, fromUuid: globalThis.fromUuid };
  const actor = { id: 'salvager', uuid: 'Actor.salvager', items: [], flags: {} };
  const system = {
    id: 'sys',
    features: { salvage: false },
    components: [{ id: 'c', salvage: {} }],
  };
  try {
    globalThis.game = {
      time: { worldTime: 0 },
      fabricate: { getCraftingSystemManager: () => ({ getSystem: () => system }) },
    };
    globalThis.fromUuid = async (uuid) => (uuid === actor.uuid ? actor : null);
    const engine = new CraftingEngine({ getToolsForSet: () => [] }, null);
    const missing = await engine.salvage('Actor.gone', 'sys', 'c');
    const disabled = await engine.salvage(actor.uuid, 'sys', 'c');
    assert.equal(missing.code, SALVAGE_REFUSAL_CODES.ACTOR_NOT_FOUND);
    assert.equal(disabled.code, SALVAGE_REFUSAL_CODES.FEATURE_DISABLED);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

const LANG = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
const langValue = (key) => key.split('.').reduce((node, part) => node?.[part], LANG);
const RAIL_ENTRIES = [...MANAGER_SYSTEM_RAIL_ENTRIES, ...MANAGER_WORLD_SCOPED_RAIL_ENTRIES];

test('every rail entry names the lang key its label resolves from', () => {
  assert.ok(RAIL_ENTRIES.length >= 13);
  for (const entry of RAIL_ENTRIES) {
    assert.equal(typeof langValue(entry.labelKey), 'string', entry.id);
    assert.equal(langValue(entry.labelKey), entry.label, entry.id);
  }
});

test('the rail model localizes each entry through its declared lang key', () => {
  const keyText = (key) => key;
  const navRail = { expanded: {}, lockedOpen: {}, toggleGroup: () => {} };
  const system = managerSystemNavItems(
    {
      navRail,
      selectedSystem: { id: 'sys' },
      canShowEssences: true,
      canShowEnvironments: true,
      experimentalFeaturesEnabled: true,
    },
    keyText
  );
  const rows = [
    ...system.map((entry) => (entry.kind === 'group' ? entry.parent : entry)),
    ...managerWorldNavItems({ navRail }, keyText),
  ];
  for (const entry of RAIL_ENTRIES) {
    const row = rows.find((candidate) => candidate.domId === entry.id);
    assert.equal(row?.label, entry.labelKey, entry.id);
  }
});
