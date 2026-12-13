/**
 * Structural / resolution-mode validation errors must be user-facing — localized and free of
 * leaked internal step/set/result ids on every resolution mode.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createKeyedI18n, localized } from './helpers/localizedCopy.js';

const PREFIX = 'FABRICATE.Admin.Manager.RecipeActivation';
const echo = createKeyedI18n().format;

// A Foundry-shaped random id (16 alphanumerics) — the shape a leaked id takes.
const FOUNDRY_ID_RE = /\b[A-Za-z0-9]{16}\b/;

// --- Minimal Foundry globals so RecipeManager's save path is reachable. --------
let idSeq = 0;
const settingsStore = new Map();
globalThis.foundry = {
  utils: {
    randomID: () => `rid-${++idSeq}`,
    getProperty: (obj, path) =>
      String(path || '')
        .split('.')
        .reduce((value, key) => value?.[key], obj),
  },
};
globalThis.game = {
  user: { isGM: true },
  actors: [],
  fabricate: {},
  settings: {
    get: (_ns, key) => settingsStore.get(key),
    set: async (_ns, key, value) => {
      settingsStore.set(key, value);
      return value;
    },
  },
};
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } };

const { ResolutionModeService } = await import('../src/systems/ResolutionModeService.js');
const { RecipeManager } = await import('../src/systems/RecipeManager.js');
const { RecipePersistenceError } = await import('../src/systems/RecipePersistenceError.js');
const { localizeActivationIssue, localizeRecipePersistenceError } =
  await import('../src/utils/recipeActivationMessages.js');

// A Foundry-shaped id every UNNAMED step/set below carries, so a leak is detectable.
const STEP_ID = 'aZrvhxMlMBWxYFam';
const SET_ID = 'ZskumdJApJlvdmvw';
const GHOST_GROUP_ID = 'GhOsTgRoUp123456';

function buildService(system) {
  return new ResolutionModeService({
    getSystem: (id) => (system && id === system.id ? system : null),
  });
}

function buildRecipe(steps, overrides = {}) {
  return {
    id: 'r-1',
    craftingSystemId: 'sys-1',
    getExecutionSteps: () => steps,
    ...overrides,
  };
}

// A step with NO name (only a Foundry-shaped id) and a deliberately-wrong
// cardinality so the mode's step-cardinality rule fires.
function unnamedFailingStep() {
  return { id: STEP_ID, ingredientSets: [], resultGroups: [{ id: 'rg-1', results: [] }] };
}

/** Each mode's ingredient-set cardinality code: exactly one set, or at least one when routed. */
const SET_CARDINALITY = {
  simple: 'stepIngredientSetCountExact',
  routedByIngredients: 'stepIngredientSetCountMin',
  routedByCheck: 'stepIngredientSetCountMin',
  progressive: 'stepIngredientSetCountExact',
};

for (const [mode, code] of Object.entries(SET_CARDINALITY)) {
  test(`${mode} — an UNNAMED step's cardinality error is coded, id-free, and reports a 1-based position`, () => {
    const system = {
      id: 'sys-1',
      resolutionMode: mode,
      // Give progressive an authored check so ONLY the cardinality issue is coded
      // (the missing-check message is a separate, id-free system-level string).
      craftingCheck: { progressive: { rollFormula: '1d20' } },
    };
    const result = buildService(system).validateRecipe(buildRecipe([unnamedFailingStep()]));

    assert.equal(result.valid, false, 'an empty ingredient set must fail cardinality');
    assert.ok(Array.isArray(result.issues), 'validateRecipe must expose structured issues');

    // The ingredient-set cardinality failure carries a stable code + a position label.
    const coded = result.issues.find((issue) => issue.code === code);
    assert.ok(coded, `expected ${code}, got: ${JSON.stringify(result.issues)}`);
    assert.deepEqual(coded.params, { step: '1', mode }, 'the unnamed step is its 1-based position');

    // No issue message (nor param) may leak the internal step id on ANY mode.
    for (const issue of result.issues) {
      assert.doesNotMatch(issue.message, FOUNDRY_ID_RE, `message leaked an id: ${issue.message}`);
      assert.ok(!issue.message.includes(STEP_ID), `message leaked the step id: ${issue.message}`);
      for (const value of Object.values(issue.params || {})) {
        assert.doesNotMatch(String(value), FOUNDRY_ID_RE, `param leaked an id: ${value}`);
      }
    }
  });
}

test('a NAMED step reports the cardinality issue under its name, never its id', () => {
  const system = { id: 'sys-1', resolutionMode: 'simple' };
  const named = { id: STEP_ID, name: 'Forge Blade', ingredientSets: [], resultGroups: [] };
  const result = buildService(system).validateRecipe(buildRecipe([named]));
  const cardinality = result.issues.filter((issue) => issue.code === 'stepIngredientSetCountExact');
  assert.equal(cardinality.length, 1, `one cardinality issue: ${JSON.stringify(result.issues)}`);
  assert.deepEqual(cardinality[0].params, { step: 'Forge Blade', mode: 'simple' });
  assert.ok(!JSON.stringify(cardinality[0].params).includes(STEP_ID), 'the step id is not a param');
});

test('routedByIngredients — an UNNAMED set mapping to a missing group is coded and id-free (no set id, no group id)', () => {
  const system = { id: 'sys-1', resolutionMode: 'routedByIngredients' };
  const step = {
    id: 'step-x',
    name: 'Only Step',
    ingredientSets: [{ id: SET_ID, resultGroupId: GHOST_GROUP_ID, ingredientGroups: [] }],
    resultGroups: [{ id: 'rg-real', results: [] }],
  };
  const result = buildService(system).validateRecipe(buildRecipe([step]));

  assert.equal(result.valid, false);
  const coded = result.issues.find((issue) => issue.code === 'ingredientSetInvalidResultGroup');
  assert.ok(
    coded,
    `expected the coded reference-integrity issue, got: ${JSON.stringify(result.issues)}`
  );
  assert.equal(coded.params.set, '1', 'the unnamed set reports its 1-based position');
  // Neither the set id nor the dangling group id may appear anywhere the user sees.
  assert.doesNotMatch(coded.message, FOUNDRY_ID_RE, `message leaked an id: ${coded.message}`);
  assert.ok(!coded.message.includes(SET_ID));
  assert.ok(!coded.message.includes(GHOST_GROUP_ID));
});

test('routedByCheck — an UNNAMED step with a reserved result-group name is coded and id-free', () => {
  const system = { id: 'sys-1', resolutionMode: 'routedByCheck' };
  const step = {
    id: STEP_ID,
    ingredientSets: [{ id: 'set-a', ingredientGroups: [] }],
    resultGroups: [{ id: 'rg-1', name: 'Hazard', results: [] }],
  };
  const result = buildService(system).validateRecipe(buildRecipe([step]));

  assert.equal(result.valid, false);
  const coded = result.issues.find((issue) => issue.code === 'routedGroupNameReserved');
  assert.ok(coded, `expected the reserved-name issue, got: ${JSON.stringify(result.issues)}`);
  assert.equal(coded.params.step, '1', 'the unnamed step reports its 1-based position');
  assert.ok(coded.message.includes('Hazard'), 'the authored group name is preserved');
  assert.doesNotMatch(coded.message, FOUNDRY_ID_RE, `message leaked an id: ${coded.message}`);
  assert.ok(!coded.message.includes(STEP_ID));
});

test('localizeActivationIssue maps a structural code through the localize fn with position params', () => {
  const issue = {
    code: 'stepIngredientSetCountExact',
    params: { step: '2', mode: 'simple' },
    message: 'fallback',
  };
  const out = localizeActivationIssue(issue, echo);
  assert.equal(out, localized(`${PREFIX}.IssueStepIngredientSetCountExact`, issue.params));
});

// --- RecipeManager SAVE path: an ordinary update, not an enable. ----

function makeRoutedManager() {
  const system = { id: 'sys-1', resolutionMode: 'routedByIngredients', features: {} };
  const csm = { getSystem: (id) => (id === system.id ? system : null) };
  game.fabricate.getCraftingSystemManager = () => csm;
  game.fabricate.getResolutionModeService = () => new ResolutionModeService(csm);
  const manager = new RecipeManager();
  manager.initialized = true;
  return manager;
}

test('RecipeManager.updateRecipe — a save-time invalid result-group reference throws a coded, id-free persistence error', async () => {
  settingsStore.clear();
  const manager = makeRoutedManager();

  // A persisted shell first (born disabled, allowIncomplete waives completeness).
  const shell = await manager.createRecipe(
    { craftingSystemId: 'sys-1' },
    { allowIncomplete: true }
  );

  // An ordinary SAVE (not an enable) whose only fault is a set pointing at a group
  // that does not exist — the pre-fix path threw a plain Error leaking both ids.
  const badUpdate = {
    ingredientSets: [{ id: SET_ID, resultGroupId: GHOST_GROUP_ID, ingredientGroups: [] }],
    resultGroups: [{ id: 'rg-real', results: [] }],
  };

  let thrown = null;
  await assert.rejects(
    () => manager.updateRecipe(shell.id, badUpdate, { allowIncomplete: true }),
    (err) => {
      thrown = err;
      return err instanceof RecipePersistenceError;
    }
  );

  // The structured issue is coded + id-free; the headless message keeps its prefix
  // but no longer echoes the set/group id.
  const coded = thrown.persistenceIssues.find(
    (issue) => issue.code === 'ingredientSetInvalidResultGroup'
  );
  assert.ok(
    coded,
    `expected the coded reference issue, got: ${JSON.stringify(thrown.persistenceIssues)}`
  );
  assert.equal(thrown.action, 'update', 'an update, not a create');
  assert.doesNotMatch(thrown.message, FOUNDRY_ID_RE, `save error leaked an id: ${thrown.message}`);
  assert.ok(!thrown.message.includes(SET_ID) && !thrown.message.includes(GHOST_GROUP_ID));

  // The UI toast the store would show is likewise localized + id-free.
  const toast = localizeRecipePersistenceError(thrown, echo);
  assert.ok(toast, 'a persistence error must localize to a toast');
  assert.doesNotMatch(withoutKeys(toast), FOUNDRY_ID_RE, `toast leaked an id: ${toast}`);
  assert.equal(toast, savedAs('IssueIngredientSetInvalidResultGroup', coded));
});

test('localizeRecipePersistenceError returns null for a plain (non-persistence) error', () => {
  assert.equal(
    localizeRecipePersistenceError(new Error('boom'), (k) => k),
    null
  );
});

// Base MODEL structural strings: these ride the same save path +
// RecipePersistenceError toast as the resolution-mode strings, so they must be id-free too.

/**
 * A keyed token's data, with its key names removed: a key segment is as long as an id, and only
 * the params can carry a leaked one.
 */
const withoutKeys = (text) => String(text).replaceAll(/FABRICATE(?:\.\w+)+/g, '');
/** The save toast for one issue, read under its own issue key with the issue's params. */
const savedAs = (issueKey, issue) =>
  localized(`${PREFIX}.CannotSave`, { errors: localized(`${PREFIX}.${issueKey}`, issue.params) });

function makeManagerWithSystem(system) {
  const csm = { getSystem: (id) => (id === system.id ? system : null) };
  game.fabricate.getCraftingSystemManager = () => csm;
  game.fabricate.getResolutionModeService = () => new ResolutionModeService(csm);
  const manager = new RecipeManager();
  manager.initialized = true;
  return manager;
}

async function persistenceErrorFromCreate(manager, data) {
  let thrown = null;
  await assert.rejects(
    () => manager.createRecipe({ enabled: false, ...data }, { allowIncomplete: true }),
    (err) => {
      thrown = err;
      return err instanceof RecipePersistenceError;
    }
  );
  return thrown;
}

test('save path — duplicate result-group ids are reported by position, not the leaked id', async () => {
  settingsStore.clear();
  const manager = makeManagerWithSystem({ id: 'sys-1', resolutionMode: 'simple', features: {} });
  const DUP = 'DupGroupIdAAAA01'; // 16-char Foundry-shaped id shared by both groups

  const thrown = await persistenceErrorFromCreate(manager, {
    craftingSystemId: 'sys-1',
    resultGroups: [
      { id: DUP, results: [] },
      { id: DUP, results: [] },
    ],
  });

  const coded = thrown.persistenceIssues.find((issue) => issue.code === 'resultGroupDuplicate');
  assert.ok(
    coded,
    `expected a coded duplicate-group issue, got: ${JSON.stringify(thrown.persistenceIssues)}`
  );
  // The group label is the author/auto NAME (the model auto-names groups) or a
  // 1-based position — never the id.
  assert.doesNotMatch(String(coded.params.group), FOUNDRY_ID_RE, 'group label must not be an id');
  assert.ok(!String(coded.params.group).includes(DUP));
  const toast = localizeRecipePersistenceError(thrown, echo);
  assert.doesNotMatch(withoutKeys(toast), FOUNDRY_ID_RE, `toast leaked an id: ${toast}`);
  assert.ok(!toast.includes(DUP), `toast leaked the group id: ${toast}`);
  assert.equal(toast, savedAs('IssueResultGroupDuplicate', coded));
});

test('save path — outcome routing to a deleted group is id-free (drops the dangling group id)', async () => {
  settingsStore.clear();
  const manager = makeManagerWithSystem({ id: 'sys-1', resolutionMode: 'simple', features: {} });
  const GHOST = 'GhOsTgRoUp123456';

  const thrown = await persistenceErrorFromCreate(manager, {
    craftingSystemId: 'sys-1',
    resultGroups: [{ id: 'rg-real', results: [] }],
    outcomeRouting: { success: GHOST },
  });

  const coded = thrown.persistenceIssues.find(
    (issue) => issue.code === 'outcomeRoutingInvalidResultGroup'
  );
  assert.ok(
    coded,
    `expected a coded outcome-routing issue, got: ${JSON.stringify(thrown.persistenceIssues)}`
  );
  const toast = localizeRecipePersistenceError(thrown, echo);
  assert.doesNotMatch(withoutKeys(toast), FOUNDRY_ID_RE, `toast leaked an id: ${toast}`);
  assert.ok(!toast.includes(GHOST));
  assert.equal(toast, savedAs('IssueOutcomeRoutingInvalidResultGroup', coded));
});

test('save path — an unknown essence reference leaks neither the set id nor the raw essence id', async () => {
  settingsStore.clear();
  const manager = makeManagerWithSystem({
    id: 'sys-1',
    resolutionMode: 'simple',
    features: { essences: true },
    essenceDefinitions: [{ id: 'ess-fire', name: 'Fire' }],
  });
  const UNKNOWN = 'UnknownEssId1234'; // 16-char raw essence id absent from definitions

  const thrown = await persistenceErrorFromCreate(manager, {
    craftingSystemId: 'sys-1',
    ingredientSets: [{ id: 'SetIdAAAAAAAAA01', essences: { [UNKNOWN]: 2 } }],
  });

  const coded = thrown.persistenceIssues.find(
    (issue) => issue.code === 'ingredientSetUnknownEssence'
  );
  assert.ok(
    coded,
    `expected a coded unknown-essence issue, got: ${JSON.stringify(thrown.persistenceIssues)}`
  );
  assert.equal(coded.params.set, '1', 'the unnamed set reports its 1-based position');
  const toast = localizeRecipePersistenceError(thrown, echo);
  assert.doesNotMatch(withoutKeys(toast), FOUNDRY_ID_RE, `toast leaked an id: ${toast}`);
  assert.ok(!toast.includes(UNKNOWN), `toast leaked the essence id: ${toast}`);
  assert.ok(!toast.includes('SetIdAAAAAAAAA01'));
  assert.equal(toast, savedAs('IssueIngredientSetUnknownEssence', coded));
});

test('save path — an unknown tag placeholder names the group by position, never the group id', async () => {
  settingsStore.clear();
  const manager = makeManagerWithSystem({
    id: 'sys-1',
    resolutionMode: 'simple',
    features: {},
    itemTags: [],
    tags: [],
  });
  const GROUP_ID = 'GroupIdAAAAAAA01';

  const thrown = await persistenceErrorFromCreate(manager, {
    craftingSystemId: 'sys-1',
    ingredientSets: [
      {
        id: 'SetIdAAAAAAAAA01',
        ingredientGroups: [
          { id: GROUP_ID, options: [{ match: { type: 'tags', tags: ['ghosttag'] } }] },
        ],
      },
    ],
  });

  const coded = thrown.persistenceIssues.find(
    (issue) => issue.code === 'ingredientGroupUnknownTag'
  );
  assert.ok(
    coded,
    `expected a coded unknown-tag issue, got: ${JSON.stringify(thrown.persistenceIssues)}`
  );
  const toast = localizeRecipePersistenceError(thrown, echo);
  assert.doesNotMatch(withoutKeys(toast), FOUNDRY_ID_RE, `toast leaked an id: ${toast}`);
  assert.ok(!toast.includes(GROUP_ID), `toast leaked the group id: ${toast}`);
  assert.equal(toast, savedAs('IssueIngredientGroupUnknownTag', coded));
  assert.ok(toast.includes('ghosttag'), 'the authored tag name is preserved');
});

test('save path — a bad quantity for a KNOWN essence names the essence, never its id', async () => {
  settingsStore.clear();
  const manager = makeManagerWithSystem({
    id: 'sys-1',
    resolutionMode: 'simple',
    features: { essences: true },
    essenceDefinitions: [{ id: 'ess-fire', name: 'Fire' }],
  });

  const thrown = await persistenceErrorFromCreate(manager, {
    craftingSystemId: 'sys-1',
    ingredientSets: [{ id: 'SetIdAAAAAAAAA01', essences: { 'ess-fire': 0 } }],
  });

  const toast = localizeRecipePersistenceError(thrown, echo);
  assert.doesNotMatch(withoutKeys(toast), FOUNDRY_ID_RE, `toast leaked an id: ${toast}`);
  assert.ok(!toast.includes('ess-fire'), `toast leaked the essence id: ${toast}`);
  assert.match(toast, /Fire/, 'the resolved essence name is shown');
});
