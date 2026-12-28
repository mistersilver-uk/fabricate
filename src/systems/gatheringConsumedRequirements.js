/**
 * A gathering task's Consumed Requirements under the run authority (`gathering-and-harvesting` §
 * Gathering Consumed Requirements): whose items pay, the one selection a start spends, the refusal
 * that spends nothing, the `consume` effect that runs first in the start journal, and the record a
 * run keeps of what it consumed.
 */
import { heldToolMatches } from '../gatheringToolRuntime.js';
import { normalizeConsumedRequirements } from '../models/consumedRequirements.js';
import { arrayOrEmpty } from '../utils/scalars.js';

import { blindIgnoringReveals } from './gatheringBlindView.js';
import { keptStart } from './gatheringEconomyCommit.js';
import { versionedEffect } from './gatheringEffectRunner.js';
import { cloneJson, plainObjectOrNull, stringOrNull } from './gatheringEngineInternals.js';
import {
  gatheringLifecycleError,
  versionedGatheringFailure,
  versionedJournalOutcome,
} from './gatheringVersionedResults.js';
import { itemStackQuantityPath } from './itemStackQuantity.js';
import { materialIngredientSet } from './iterative/attemptMaterials.js';
import { pooledItemOrder } from './pooledAllocation.js';
import {
  consumeItemPlan,
  definiteEffectRefusal,
  mapConsumedIngredientRef,
  sourceItemQuantity,
} from './runHistoryEvidence.js';
import { resolvedEssencesFor } from './scopedEntityReads.js';

export const CONSUMED_BLOCKED_KEY = 'FABRICATE.Gathering.Blocked.ConsumedBlocked';
const CONSUMED_BLOCKED_UNNAMED_KEY = 'FABRICATE.Gathering.Blocked.ConsumedBlockedUnnamed';
const OPTION_KEY = 'FABRICATE.Gathering.Consumed.Option';
const ANY_ONE_KEY = 'FABRICATE.Gathering.Consumed.AnyOne';
const ESSENCE_KEY = 'FABRICATE.Labels.Essence.AmountNamed';
const UNKNOWN_KEY = 'FABRICATE.Labels.UnknownComponent';

/**
 * Whose items pay for a start: the gatherer first and always, then each chosen Component Source
 * once. The one place this is decided; a Tool is matched on the gatherer alone, elsewhere.
 */
export function consumedSourceActors(actor, sources = null) {
  const seen = new Set();
  const actors = [];
  for (const candidate of [actor, ...arrayOrEmpty(sources)]) {
    const key = candidate?.uuid ?? candidate?.id ?? candidate;
    if (!candidate || seen.has(key)) continue;
    seen.add(key);
    actors.push(candidate);
  }
  return actors;
}

/**
 * The gatherer's items any of its task's Tools match, every member of an any-one-of group
 * included, which are never consumed; a companion's copy may be.
 */
function toolItems(engine, { actor, system, environment, task }) {
  const { tools } = engine._resolveTaskTools({ environment, task });
  if (tools.length === 0) return [];
  const craftingSystemManager = engine.systemManager;
  return heldToolMatches({ actor, system, task, tools, craftingSystemManager });
}

/** What the sources' items cover: crafting's ingredient assignment over the task's groups. */
function consumedSelection(engine, { actors, system, task, excludedItems }) {
  const groups = normalizeConsumedRequirements(task?.consumedRequirements);
  const action = { id: `gathering:${task?.id}`, materials: groups };
  const set = materialIngredientSet(action, { excludedItems });
  const recipe = { id: action.id, craftingSystemId: system?.id ?? null };
  const recipes = engine.systemManager?.recipeManager;
  const matcher = (ingredient, item) =>
    recipes?.ingredientMatchesItem?.(recipe, ingredient, item) === true;
  const resolveItemEssences = recipes?._buildEssenceOptionResolver?.(recipe);
  const selection = set.resolveIngredientSelection(pooledItemOrder(actors), matcher, {
    resolveItemEssences,
  });
  return { groups, selection };
}

const DISJUNCTION = Object.freeze({ style: 'long', type: 'disjunction' });
const CONJUNCTION = Object.freeze({ style: 'long', type: 'conjunction' });

/** Names joined by the language the world runs in, else the platform's. */
function joinList(names, options) {
  const i18n = globalThis.game?.i18n;
  const formatter =
    typeof i18n?.getListFormatter === 'function'
      ? i18n.getListFormatter(options)
      : new Intl.ListFormat(undefined, options);
  return formatter.format(names);
}

/** One option as a player reads it: "2 Bait", "1 lure or fly", "4x Water". */
function optionLabel(engine, system, option) {
  const { match, quantity } = option;
  if (match.type === 'essence') {
    const essence = arrayOrEmpty(resolvedEssencesFor(system)).find(
      (e) => e?.id === match.essenceId
    );
    const name = essence?.name || engine.localize(UNKNOWN_KEY);
    return engine.localize(ESSENCE_KEY, { amount: match.amount, name });
  }
  const name =
    match.type === 'tags'
      ? joinList(match.tags, match.tagMatch === 'all' ? CONJUNCTION : DISJUNCTION)
      : engine._componentsById(system).get(match.componentId)?.name || engine.localize(UNKNOWN_KEY);
  return engine.localize(OPTION_KEY, { quantity, name });
}

/** One group as a player reads it: its options in the locale's "or" list. */
const groupLabel = (engine, system, group) =>
  joinList(
    group.options.map((option) => optionLabel(engine, system, option)),
    DISJUNCTION
  );

/**
 * Groups as a player reads them, in the locale's "and" list. A lone group is its options; among
 * several, each choice reads "any one of …" and follows the fixed groups, so "1 Salt and any one of
 * 2 Bait or 3 Worms" cannot be read as "2 Bait, or 3 Worms and 1 Salt".
 */
function groupsLabel(engine, system, groups) {
  const choice = (group) => groups.length > 1 && group.options.length > 1;
  const label = (group) => {
    const options = groupLabel(engine, system, group);
    return choice(group) ? engine.localize(ANY_ONE_KEY, { options }) : options;
  };
  const ordered = [...groups.filter((g) => !choice(g)), ...groups.filter(choice)];
  return joinList(ordered.map(label), CONJUNCTION);
}

/**
 * What each attempt at the task spends, as {@link groupsLabel} reads it, or '' when it consumes
 * nothing. The listing gives it to a clear row only, since an opaque one would name the task.
 */
export function consumedSpendLabel(engine, { system, task }) {
  return groupsLabel(engine, system, normalizeConsumedRequirements(task?.consumedRequirements));
}

/**
 * `CONSUMED_BLOCKED`, naming the short groups as {@link groupsLabel} reads them, with `allShort`
 * when they are every group; an opaque blind task's carries the code alone, since what it
 * consumes would name it.
 */
function consumedBlocked(engine, { system, task, redact, groups, selection }) {
  if (redact)
    return engine._blockedReason('CONSUMED_BLOCKED', { messageKey: CONSUMED_BLOCKED_UNNAMED_KEY });
  const missing = arrayOrEmpty(selection.missingGroups).flatMap((entry) => {
    const group = groups.find((candidate) => candidate.id === entry?.group?.id);
    if (!group) return [];
    const label = groupLabel(engine, system, group);
    return [
      { groupId: group.id, have: Number(entry.have) || 0, need: Number(entry.need) || 0, label },
    ];
  });
  const short = groups.filter((group) => missing.some((entry) => entry.groupId === group.id));
  const items = groupsLabel(engine, system, short);
  const allShort = short.length === groups.length;
  const data = { taskId: stringOrNull(task?.id), items, missing, allShort };
  return engine._blockedReason('CONSUMED_BLOCKED', { messageKey: CONSUMED_BLOCKED_KEY, data });
}

/**
 * The listing's reason when the gatherer and the Component Sources its request names cannot
 * cover the task, else null; the gatherer alone until a request names any, and for an opaque
 * blind row, which only the gatherer's own items may pay for.
 */
export async function listingConsumedReason(engine, context) {
  const { actor, system, task, redact, componentSourceActors = null } = context;
  if (normalizeConsumedRequirements(task?.consumedRequirements).length === 0) return null;
  const excludedItems = toolItems(engine, context);
  const { groups, selection } = consumedSelection(engine, {
    actors: consumedSourceActors(actor, redact ? null : componentSourceActors),
    system,
    task,
    excludedItems,
  });
  if (selection.success === true) return null;
  return consumedBlocked(engine, { system, task, redact, groups, selection });
}

/**
 * Whether only the gatherer's own items may pay for a start's task: a blind draw, which judges the
 * gatherer alone, or a blind task its player has not revealed and so cannot read by name.
 */
function gathererPaysAlone(engine, { environment, viewer, actor, task, taskId }) {
  if (environment?.selectionMode !== 'blind') return false;
  return (
    !stringOrNull(taskId) || engine._isBlindIdentityHidden({ environment, viewer, actor, task })
  );
}

/**
 * A start's consumption: null for a task that consumes nothing, `{ refusal }` for a start
 * without a run lifecycle version or one the sources cannot cover, else `{ consumption }`, the
 * plan the `consume` effect spends and the sources the run records.
 */
async function startConsumption(engine, context) {
  const { viewer, actor, system, environment, task, componentSourceActors } = context;
  if (normalizeConsumedRequirements(task?.consumedRequirements).length === 0) return null;
  if (!context.versionedContext) {
    const message = 'A gathering task that consumes items needs run lifecycle version 1.';
    return { refusal: versionedGatheringFailure(message, 'LIFECYCLE_VERSION_REQUIRED') };
  }
  const alone = gathererPaysAlone(engine, context);
  // A player's record of such a task names no item and no source; a GM's names them.
  const opaque = alone && blindIgnoringReveals({ environment, viewer });
  const actors = consumedSourceActors(actor, alone ? null : componentSourceActors);
  const excludedItems = toolItems(engine, context);
  const { groups, selection } = consumedSelection(engine, { actors, system, task, excludedItems });
  if (selection.success !== true) {
    const reason = consumedBlocked(engine, { system, task, redact: opaque, groups, selection });
    return { refusal: engine._blockedStart({ viewer, actor, environment, task, reason }) };
  }
  const sourceActorUuids = actors.map((source) => stringOrNull(source?.uuid)).filter(Boolean);
  const scope = { actors, excludedItems };
  return { consumption: { plan: selection.plan, opaque, sourceActorUuids, scope } };
}

/** The start's versioned context with what it consumes, or the refusal that stops the start. */
export async function consumingStart(engine, ctx) {
  const consumed = await startConsumption(engine, ctx);
  if (consumed?.refusal) return consumed;
  return { versioned: consumed ? { ...ctx.versionedContext, ...consumed } : ctx.versionedContext };
}

/** The `CONSUMED_BLOCKED` of a start whose consumption was refused, read again from the sources. */
export function startConsumedReason(engine, { system, task, consumption }) {
  const { groups, selection } = consumedSelection(engine, { ...consumption.scope, system, task });
  const redact = consumption.opaque;
  return consumedBlocked(engine, { system, task, redact, groups, selection });
}

/** What a consumption spends, as its run and its receipt record it: counts only when opaque. */
function consumedRecord(consumption, entries) {
  return consumption.opaque ? { count: entries.length } : { items: entries };
}

/** The waiting run's data with its sources and what its start consumes, when it consumes. */
export function consumedRunData(runData, consumption) {
  if (!consumption) return runData;
  const planned = consumption.plan.map(mapConsumedIngredientRef);
  const consumed = consumedRecord(consumption, planned);
  const economyEvidence = { ...plainObjectOrNull(runData.economyEvidence), consumed };
  const sources = consumption.opaque
    ? {}
    : { componentSourceActorUuids: consumption.sourceActorUuids };
  return { ...runData, ...sources, economyEvidence };
}

/** What a run's start consumed, or null. */
export const startConsumed = (run) => plainObjectOrNull(run?.economyEvidence?.consumed);

/** A terminal payload carrying what the run's start consumed into its evidence. */
export function withStartConsumed(payload, run) {
  const consumed = startConsumed(run);
  if (!consumed || !plainObjectOrNull(payload?.economyEvidence)) return payload;
  return {
    ...payload,
    economyEvidence: { ...payload.economyEvidence, consumed: cloneJson(consumed) },
  };
}

/** Refuses, before any write, a plan whose summed take of an Item is more than the Item holds. */
function assertPlanCovered(plan) {
  const path = itemStackQuantityPath();
  const takes = new Map();
  for (const { item, quantity } of plan) {
    const entry = takes.get(item.uuid) ?? { item, quantity: 0 };
    entry.quantity += quantity;
    takes.set(item.uuid, entry);
  }
  for (const { item, quantity } of takes.values()) {
    const collection = item.parent?.items;
    const live = typeof collection?.get === 'function' ? collection.get(item.id) : item;
    const held = live ? sourceItemQuantity(live, { path }) : 0;
    if (held === null || held < quantity) {
      const name = item.name ?? 'item';
      throw definiteEffectRefusal(
        `Could not consume "${name}": too few remain. Nothing was changed.`
      );
    }
  }
}

/**
 * The start's first effect: the planned Items used up, the run abandoned when the Items are
 * provably short before any write, and an uncertain consumption left for the GM.
 */
export function consumeEffect(consumption) {
  const planned = consumption.plan.map(({ item, quantity }) => ({
    actorUuid: item.parent?.uuid ?? null,
    itemUuid: item.uuid,
    quantity,
  }));
  const effect = versionedEffect(
    'consume',
    'consumeIngredients',
    consumption.opaque ? { count: planned.length } : planned,
    async () => {
      assertPlanCovered(consumption.plan);
      const consumed = await consumeItemPlan(consumption.plan);
      return consumedRecord(consumption, consumed.map(mapConsumedIngredientRef));
    }
  );
  return { ...effect, abandon: true, countReceipts: consumption.opaque };
}

/**
 * Invalid-run cleanup for a run whose start consumed Items: nothing is returned, and the run goes
 * to history as cancelled, naming what it consumed and what its start spent, rather than vanishing
 * as one that spent none.
 */
export async function clearConsumedRun(engine, args) {
  const { viewer, actor, run, environment, versionedContext } = args;
  const persistence = engine._cancelledRunWriteData({ run, environment, viewer });
  // Its plan replaces the start's journal, so the release keeps what the start spent.
  const kept = keptStart(run, { environment, viewer });
  const definitions = [
    versionedEffect('reservation', 'releaseGatheringReservation', kept, async () => {
      const released = await engine._releaseBlindReservation(run);
      const reservationUnits = Number(released?.reservation?.units) || 0;
      return { released: Boolean(released), reservationUnits };
    }),
  ];
  const executionPlan = {
    operationId: versionedContext.operationId,
    requestId: versionedContext.requestId,
    baseRunRevision: run.runRevision,
    intent: {
      activity: 'gathering',
      trigger: versionedContext.trigger || 'manual',
      status: 'cleared',
      reason: 'misconfigured',
      taskId: persistence.opaqueBlind ? 'blind' : stringOrNull(run.taskId),
    },
    effects: definitions.map(({ effectId, kind, planned }) => ({ effectId, kind, planned })),
  };
  const state = {
    run: await engine.runManager.completeRun(actor, run, 'cancelled', persistence.payload, {
      terminalRunData: persistence.terminalRunData,
      executionPlan,
      expectedRevision: run.runRevision,
      executionOperationId: versionedContext.operationId,
    }),
  };
  if (!state.run) {
    throw gatheringLifecycleError(
      'Gathering invalid-run history was not written',
      'TERMINAL_HISTORY_NOT_WRITTEN'
    );
  }
  const effects = engine._versionedEffectRunner({
    actor,
    state,
    operationId: versionedContext.operationId,
  });
  await effects.apply(definitions, { begun: true });
  const respond = () => engine._misconfiguredWaitingResult(args);
  await effects.commit(() => versionedJournalOutcome(respond()));
  return respond();
}
