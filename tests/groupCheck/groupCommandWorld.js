/**
 * A GM and a player realm over one seeded host run holding an Open Group Check: the starter's
 * actor, owned by another player, two characters the player owns, and the crafting engine's real
 * check description over a one-step recipe rolling `1d1 + 14` against 14.
 */
import { CraftingEngine } from '../../src/systems/CraftingEngine.js';
import { RUN_LIFECYCLE_VERSION, RunLifecycleError } from '../../src/systems/runLifecycleState.js';
import { overrideRollPromptSurface } from '../../src/ui/svelte/apps/crafting/rollPrompt.js';
import { bootstrapJournalRealms } from '../helpers/bootstrapJournalRealms.js';
import { Die, installTermBearingRoll } from '../helpers/termBearingRoll.js';

import { storedCheck } from './openCheckFixtures.js';

export const HOST = 'Actor.host';
export const OWN = 'Actor.a';
export const SECOND = 'Actor.b';
export const OUTSIDER = 'Actor.out';
export const HOST_RUN = 'run-host';
/** The roll every check in this world makes, and the DC it is graded against. */
export const ROLLED = 15;
export const DC = 14;

const walk = (object, path) =>
  String(path)
    .split('.')
    .reduce((node, key) => node?.[key], object);
const hasPath = (object, path) => walk(object, path) !== undefined;

const ownedBy = (userId) => (user, level) => level === 'OWNER' && user?.id === userId;

function character(uuid, owner, extra = {}, rollData = {}) {
  const id = uuid.slice('Actor.'.length);
  return {
    uuid,
    id,
    name: id,
    hasPlayerOwner: true,
    items: [],
    getRollData: () => structuredClone(rollData[uuid] ?? {}),
    testUserPermission: ownedBy(owner),
    ...extra,
  };
}

const slot = (check) => ({ rollFormula: '1d1 + 14', dc: DC, ...check });

const system = (check, { resolutionMode = 'simple', modifiers = [], policy = {} }) => ({
  id: 'sys',
  resolutionMode,
  features: { craftingChecks: true },
  modifiers,
  craftingCheck: { ...policy, simple: slot(check), progressive: slot(check) },
});

/** A crafting run store holding each actor's active runs, asserting a write's revision. */
function runStore() {
  const active = new Map();
  const key = (actor) => actor?.uuid;
  const runsOf = (actor) => active.get(key(actor)) ?? new Map();
  const store = {
    writes: 0,
    seed(actorUuid, run) {
      const runs = active.get(actorUuid) ?? new Map();
      runs.set(run.id, structuredClone(run));
      active.set(actorUuid, runs);
    },
    /** Replaces a seeded run's fields in place, as another command's write would. */
    patch(actorUuid, runId, fields) {
      Object.assign(active.get(actorUuid).get(runId), structuredClone(fields));
    },
    read: (actorUuid, runId) => structuredClone(active.get(actorUuid)?.get(runId) ?? null),
    invalidateCache() {},
    getRun: (actor, runId) => structuredClone(runsOf(actor).get(runId) ?? null),
    getActiveRun: (actor, runId) => structuredClone(runsOf(actor).get(runId) ?? null),
    reconstructVersionedExecutions: async () => ({ success: true }),
    async updateRun(actor, run, { expectedRevision } = {}) {
      const stored = runsOf(actor).get(run.id);
      if (!stored) return null;
      if (stored.runRevision !== expectedRevision) {
        throw new RunLifecycleError('stale', 'STALE_RUN_REVISION');
      }
      const written = { ...structuredClone(run), runRevision: stored.runRevision + 1 };
      runsOf(actor).set(run.id, written);
      store.writes += 1;
      return structuredClone(written);
    },
  };
  return store;
}

/** Every engine method as an own property bound to `engine`, as the realm's facade spreads it. */
function ownMethods(engine) {
  const names = Object.getOwnPropertyNames(CraftingEngine.prototype).filter(
    (name) => name !== 'constructor' && typeof engine[name] === 'function'
  );
  return Object.fromEntries(names.map((name) => [name, engine[name].bind(engine)]));
}

/** The engine whose stage lookups read the seeded run, with every check lookup its own. */
function checkEngine(check, calls, subject) {
  const recipe = { id: 'recipe', name: 'Tonic', craftingSystemId: 'sys', ...subject.recipe };
  const engine = new CraftingEngine({ getRecipe: () => recipe, getToolsForSet: () => [] }, null);
  Object.assign(engine, {
    _getRecipeSystem: () => system(check, subject),
    _executionSteps: () => [{ id: 'step' }],
    _lockedStageSelection: () => ({ selectedIngredientSetId: 'set' }),
    _selectedIngredientSet: () => ({ id: 'set' }),
    _buildStepRecipeView: (view) => view,
  });
  const methods = ownMethods(engine);
  const versionedCheckTarget = methods._versionedCheckTarget;
  methods._versionedCheckTarget = (...args) => {
    calls.described.push(args[2]?.uuid);
    calls.onDescribe?.();
    return versionedCheckTarget(...args);
  };
  return { ...methods, recipeManager: engine.recipeManager };
}

/** A `contribute` or `decline` by `actorUuid`, naming the host run. */
const groupCommand = (action, actorUuid, payload) => ({
  actorUuid,
  runId: HOST_RUN,
  expectedRevision: 0,
  action,
  payload: { host: { actorUuid: HOST }, ...payload },
});

/** A host run at revision 3 holding the stored `groupCheck`. */
export function hostRun(groupCheck) {
  return {
    id: HOST_RUN,
    actorUuid: HOST,
    recipeId: 'recipe',
    craftingSystemId: 'sys',
    lifecycleVersion: RUN_LIFECYCLE_VERSION,
    runRevision: 3,
    status: 'inProgress',
    currentStepIndex: 0,
    steps: [{ status: 'pending', selectionPlan: { selectedIngredientSetId: 'set' } }],
    componentSourceActorUuids: [HOST],
    ...(groupCheck && { groupCheck }),
  };
}

/**
 * The realms over a host run holding `storedCheck(record)`. `check` adds to the subject's
 * check config, `visible` says whether the player sees the recipe, `worldTime` is the world time.
 * `subject` is `{ resolutionMode, modifiers, policy, recipe }`: the system's mode, its modifier
 * library, the check's modifier policy fields and the recipe's own fields; `rollData` maps an
 * actor uuid to that character's roll data, and `actorExtra` to a function answering fields
 * added to that character's actor. `extraActors` are further world actors, resolved by uuid.
 */
export function groupCommandWorld({
  record = {},
  check = {},
  visible = true,
  worldTime = 500,
  hostOwner = 'player2',
  hostExtra = {},
  subject = {},
  rollData = {},
  actorExtra = {},
  extraActors = [],
} = {}) {
  const calls = { described: [], evaluated: 0, formulas: [] };
  const dice = installTermBearingRoll({
    extend: (Base) =>
      class extends Base {
        async evaluate(options) {
          calls.evaluated += 1;
          calls.onEvaluate?.();
          const rolled = await super.evaluate(options);
          calls.formulas.push(this.formula);
          return rolled;
        }
      },
  });
  const runs = runStore();
  const extra = (uuid) => actorExtra[uuid]?.() ?? {};
  const host = character(HOST, hostOwner, { ...hostExtra, ...extra(HOST) }, rollData);
  const second = character(SECOND, 'player', extra(SECOND), rollData);
  const outsider = character(OUTSIDER, 'player', extra(OUTSIDER), rollData);
  const worldActors = [host, second, outsider, ...extraActors];
  const parties = [{ id: 'p', enabled: true, memberActorUuids: [HOST, OWN, SECOND] }];
  const stored = storedCheck({ asked: [OWN, SECOND], ...record });
  runs.seed(HOST, hostRun(stored));
  const realms = bootstrapJournalRealms({
    startVersionedRun: async () => ({ success: false, reason: 'unsupported-operation' }),
    actors: worldActors,
    world: { actors: worldActors, time: { worldTime } },
    gm: {
      craftingEngine: checkEngine(check, calls, subject),
      craftingRunManager: runs,
      gatheringPartyStore: { list: () => parties },
      recipeManager: {
        getRecipe: () => ({ id: 'recipe', name: 'Tonic', craftingSystemId: 'sys' }),
      },
      recipeVisibilityService: {
        getVisibleRecipes: () => (visible ? [{ recipe: { id: 'recipe' } }] : []),
      },
    },
  });
  // Core's die class, so a check can offer and take kept advantage as it does in Foundry.
  globalThis.foundry.dice = { terms: { Die } };
  Object.assign(globalThis.foundry.utils, { getProperty: walk, hasProperty: hasPath });
  Object.assign(realms.actor, character(OWN, 'player', extra(OWN), rollData), {
    testUserPermission: ownedBy('player'),
  });
  worldActors.push(realms.actor);
  return {
    ...realms,
    runs,
    calls,
    parties,
    host,
    second,
    outsider,
    record: () => runs.read(HOST, HOST_RUN)?.groupCheck ?? null,
    /** A `contribute` or `decline` by `actorUuid`, naming the host run. */
    group: (action, actorUuid, payload = {}) =>
      realms.send(groupCommand(action, actorUuid, payload)),
    /** The same command sent by the GM, answering for `actorUuid`. */
    groupAsGm: (action, actorUuid, payload = {}) =>
      realms.sendAsGm(groupCommand(action, actorUuid, payload)),
    /**
     * The same command sent interactively, the roll prompt answering `answer(view)`, as the
     * player's modal would; `null` closes the prompt.
     */
    async prompted(action, actorUuid, payload, answer) {
      const restoreSurface = overrideRollPromptSurface(async (view) => answer(view));
      try {
        return await realms.send(
          {
            actorUuid,
            runId: HOST_RUN,
            expectedRevision: 0,
            action,
            payload: { host: { actorUuid: HOST }, ...payload },
          },
          { interactive: true }
        );
      } finally {
        restoreSurface();
      }
    },
    restore() {
      realms.restore();
      dice.restore();
    },
  };
}
