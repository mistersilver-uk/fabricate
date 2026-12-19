import { CRAFTING_HOOKS } from '../config/hooks.js';
import { arrayOrEmpty as list, numberOrNull, stringOrNull } from '../utils/scalars.js';

import { holdsUnsettledAwardChoice } from './choiceGroupAward.js';

const SCHEMA_VERSION = 1;
const ANNOUNCED_STATUSES = new Set(['succeeded', 'failed']);
/** How many announced run ids a client remembers to keep one run from announcing twice. */
const ANNOUNCED_MEMORY = 500;
/** The versioned crafting commands that can carry a run to its terminal. */
const COMPLETING_ACTIONS = Object.freeze([
  'execute',
  'executeAlchemyFizzle',
  'takeAction',
  'settleRest',
  'chooseAward',
]);
/** The commands world-time processing sends; `timed` is informational, read off the request. */
const TIMED_ACTIONS = new Set(['settleRest']);

/** Whether a crafting run is at the terminal the hook announces: `succeeded` or `failed`, owing no
 * award choice. */
export function isAnnouncedCraftRun(run) {
  return ANNOUNCED_STATUSES.has(run?.status) && !holdsUnsettledAwardChoice(run);
}

/**
 * Publishes `fabricate.crafting.runCompleted` on this client through `Hooks.callAll`: a fresh,
 * frozen payload per run, at most once per run id. It never throws into the crafting flow, and it
 * contains a listener's synchronous throw only, not an async listener's rejection.
 */
export class CraftingHookPublisher {
  constructor({
    hooks = globalThis.Hooks,
    nowWorldTime = () => 0,
    currentUser = () => null,
    getUser = () => null,
    getSystem = () => null,
    getRecipe = () => null,
    getActor = () => null,
    recipeAccess = () => null,
  } = {}) {
    this.hooks = hooks;
    this.nowWorldTime = nowWorldTime;
    this.currentUser = currentUser;
    this.getUser = getUser;
    this.getSystem = getSystem;
    this.getRecipe = getRecipe;
    this.getActor = getActor;
    this.recipeAccess = recipeAccess;
    this.announced = new Set();
  }

  /**
   * Announce a crafting run record at its terminal, and nothing for any other state. The run's
   * checks were secret when its initiator, not a GM, cannot see its recipe, the rule the journal
   * evaluator rolls by. An alchemy attempt that failed or whose recipe its initiator has not
   * discovered, and a secret check on a client that is not a GM's, publish no recipe, outcome or
   * created items.
   */
  publishCraftRun({ actor, run, initiatedBy = 'immediate' } = {}) {
    try {
      if (!isAnnouncedCraftRun(run) || !this._firstAnnouncement('craft', run.id)) return;
      const system = this.getSystem(run.craftingSystemId);
      const recipe = this.getRecipe(run.recipeId);
      const resolutionMode = stringOrNull(system?.resolutionMode);
      const initiator = this.getUser(run.userId);
      const visible = this._visibleTo(initiator, recipe, actor, run);
      const secretCheck = initiator?.isGM !== true && !visible;
      const redacted =
        (resolutionMode === 'alchemy' && (run.status === 'failed' || !visible)) ||
        (secretCheck && this.currentUser()?.isGM !== true);
      this._emit({
        kind: 'craft',
        resolutionMode,
        status: run.status,
        initiatedBy,
        actor,
        run,
        craftingSystemId: run.craftingSystemId,
        recipeId: redacted ? null : run.recipeId,
        recipeName: redacted ? null : recipe?.name,
        outcomeId: redacted ? null : terminalStep(run)?.lastCheckResult?.data?.outcomeId,
        secretCheck,
        createdItems: redacted ? [] : list(run.steps).flatMap(createdResultsOf),
      });
    } catch (error) {
      console.warn('Fabricate | Crafting hook publication failed', error);
    }
  }

  /** Announce a salvage that resolved `succeeded` or `failed`, once per salvage run. A salvage
   * check is never rolled secretly. */
  publishSalvageRun({
    actor,
    run = null,
    status,
    craftingSystemId,
    componentId,
    sourceItemUuid,
    resolutionMode,
    createdResults = [],
    checkResult,
    initiatedBy = 'immediate',
  } = {}) {
    try {
      if (!ANNOUNCED_STATUSES.has(status)) return;
      if (stringOrNull(run?.id) && !this._firstAnnouncement('salvage', run.id)) return;
      this._emit({
        kind: 'salvage',
        resolutionMode,
        status,
        initiatedBy,
        actor,
        run,
        craftingSystemId,
        recipeId: null,
        recipeName: null,
        sourceComponentId: componentId,
        sourceItemUuid,
        outcomeId: checkResult?.data?.outcomeId,
        secretCheck: false,
        createdItems: createdResultsOf({ createdResults }),
      });
    } catch (error) {
      console.warn('Fabricate | Salvage hook publication failed', error);
    }
  }

  _emit(fields) {
    const salvage = fields.kind === 'salvage';
    const payload = Object.freeze({
      schemaVersion: SCHEMA_VERSION,
      kind: fields.kind,
      resolutionMode: stringOrNull(fields.resolutionMode),
      status: fields.status,
      initiatedBy: fields.initiatedBy === 'timed' ? 'timed' : 'immediate',
      userId: stringOrNull(fields.run?.userId) ?? stringOrNull(this.currentUser()?.id),
      viewerId: stringOrNull(this.currentUser()?.id),
      actorId: stringOrNull(fields.actor?.id),
      actorUuid: stringOrNull(fields.actor?.uuid),
      craftingSystemId: stringOrNull(fields.craftingSystemId),
      recipeId: stringOrNull(fields.recipeId),
      recipeName: stringOrNull(fields.recipeName),
      ...(salvage && {
        sourceComponentId: stringOrNull(fields.sourceComponentId),
        sourceItemUuid: stringOrNull(fields.sourceItemUuid),
      }),
      outcomeId: stringOrNull(fields.outcomeId),
      secretCheck: fields.secretCheck === true,
      createdItems: Object.freeze(fields.createdItems.map((entry) => Object.freeze(entry))),
      runId: stringOrNull(fields.run?.id),
      worldTime: numberOrNull(this.nowWorldTime()) ?? 0,
    });
    this.hooks?.callAll?.(CRAFTING_HOOKS.RUN_COMPLETED, payload);
  }

  /** Records a run id as announced, answering whether this is its first announcement. */
  _firstAnnouncement(kind, runId) {
    const key = `${kind}:${runId}`;
    if (this.announced.has(key)) return false;
    this.announced.add(key);
    if (this.announced.size > ANNOUNCED_MEMORY) {
      this.announced.delete(this.announced.values().next().value);
    }
    return true;
  }

  /** Whether `viewer` can see `recipe` with the run's crafting actor and component sources. */
  _visibleTo(viewer, recipe, actor, run) {
    if (!recipe || !viewer) return false;
    const componentSourceActors = list(run.componentSourceActorUuids)
      .map((uuid) => this.getActor(uuid))
      .filter(Boolean);
    const access = this.recipeAccess({
      recipe,
      viewer,
      craftingActor: actor,
      componentSourceActors,
    });
    return access?.visible === true;
  }
}

/**
 * `operations` with each run-completing crafting command announcing the run it carried to its
 * terminal. The commands run on the active GM's authority, so that client alone publishes.
 */
export function withCraftingRunPublication(operations, publisher) {
  const wrapped = { ...operations };
  for (const action of COMPLETING_ACTIONS) {
    const method = operations?.[action];
    if (typeof method !== 'function') continue;
    wrapped[action] = async (command) => {
      const announcedBefore = isAnnouncedCraftRun(command?.run);
      const result = await method(command);
      if (!announcedBefore)
        await announceCommandRun(operations, publisher, action, command, result);
      return result;
    };
  }
  return wrapped;
}

async function announceCommandRun(operations, publisher, action, command, result) {
  try {
    const runId = stringOrNull(result?.runId) ?? stringOrNull(command?.run?.id);
    const target = publisher?.();
    if (!runId || !target) return;
    const run = await operations.getRun?.({ actor: command.actor, runId });
    const timed =
      TIMED_ACTIONS.has(action) ||
      (action === 'execute' && command?.payload?.trigger === 'worldTime');
    target.publishCraftRun({
      actor: command.actor,
      run,
      initiatedBy: timed ? 'timed' : 'immediate',
    });
  } catch (error) {
    console.warn('Fabricate | Crafting hook publication failed', error);
  }
}

/** The step whose resolution ended the run: the last one that succeeded or failed. */
function terminalStep(run) {
  return list(run?.steps).findLast((step) => ANNOUNCED_STATUSES.has(step?.status)) ?? null;
}

function createdResultsOf(record) {
  return list(record?.createdResults).map((entry) => ({
    itemUuid: stringOrNull(entry?.itemUuid),
    componentId: stringOrNull(entry?.componentId),
    quantity: numberOrNull(entry?.quantity) ?? 1,
  }));
}
