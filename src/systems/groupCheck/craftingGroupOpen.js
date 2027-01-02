/**
 * Opening a crafting Open Group Check (`data-models/spec.md` § Group Check Open, Finish and
 * Cancel): a `start` that carries `payload.group`, or an `openGroup` on a run whose timed stage is
 * ready. Each step takes `ctx`, the wiring `{ deps, operations, reader }`.
 */
import { prePlanRefusal } from '../iterative/iterativeRefusals.js';
import { resolveRunRecipe } from '../runTerms.js';

import { GROUP_COMMAND_REFUSALS, groupRefusal } from './groupCommandGuard.js';
import { groupRequirementRefusal, isGroupSubject } from './groupSettings.js';
import { OPEN_GROUP_CHECK_VERSION, findHeldGroupCheck } from './openCheck.js';
import { eligibleCharacters, openRefusal } from './openCheckRules.js';
import { createTrustedGroupContext } from './trustedGroupContext.js';

const KIND = 'crafting';
const uniqueTexts = (value) =>
  Array.isArray(value) ? [...new Set(value.filter((entry) => typeof entry === 'string'))] : [];

/** The stage assignments the open asks for, on the check's own stages only. */
function openAssignments(settings, raw) {
  if (settings.rollShape !== 'stages' || raw === null || typeof raw !== 'object') return {};
  const assigned = {};
  for (const { id } of settings.stages) {
    if (typeof raw[id] === 'string') assigned[id] = raw[id];
  }
  return assigned;
}

/** What the open command asks: `{ asked, assignments, starterOnly }`, from `payload.group`. */
function openRequest(settings, group) {
  const staged = settings.rollShape === 'stages';
  return {
    asked: staged ? [] : uniqueTexts(group?.asked),
    assignments: openAssignments(settings, group?.assignments),
    starterOnly: group?.starterOnly === true,
  };
}

/** The record an accepted open writes. */
function openedRecord({ settings, request, requestId, now, sender, materialsTaken }) {
  return {
    version: OPEN_GROUP_CHECK_VERSION,
    id: String(requestId),
    kind: KIND,
    status: 'open',
    settings,
    openedAt: now,
    openedByUserId: sender?.id ?? null,
    expiresAt: null,
    ...request,
    declined: [],
    materialsTaken,
    contributions: [],
    closedAt: null,
    closeReason: null,
  };
}

/** The check `starter` already holds for `recipe`'s subject, or null. */
function heldCheck(ctx, starter, recipe) {
  const { deps } = ctx;
  const runs = deps.runManager()?.getActiveRuns?.(starter) ?? [];
  const entries = runs.map((run) => ({
    systemId: run.craftingSystemId,
    subjectId: run.recipeId,
    runActive: true,
    check: run.groupCheck ?? null,
  }));
  const found = findHeldGroupCheck(entries, {
    kind: KIND,
    systemId: recipe.craftingSystemId,
    subjectId: recipe.id,
  });
  return found
    ? groupRefusal(GROUP_COMMAND_REFUSALS.alreadyOpen, { checkId: found.check.id })
    : null;
}

/** `{ settings, request }` for an open of `recipe` by `starter`, or `{ refusal }`. */
function openingTerms(ctx, { starter, recipe, group }) {
  const { deps, reader } = ctx;
  if (starter?.isToken === true) return { refusal: GROUP_COMMAND_REFUSALS.tokenActor };
  if (!reader.isWorldCharacter(starter)) return { refusal: GROUP_COMMAND_REFUSALS.hostNotFound };
  const system = recipe ? deps.engine()._getRecipeSystem(recipe) : null;
  const subject = recipe ? isGroupSubject({ kind: KIND, system, subject: recipe }) : null;
  if (!subject) return { refusal: GROUP_COMMAND_REFUSALS.ineligible };
  const settings = subject.effective;
  if (settings.openUntil === 'duration') {
    return { refusal: GROUP_COMMAND_REFUSALS.durationUnavailable };
  }
  const request = openRequest(settings, group);
  const eligible = eligibleCharacters({
    settings,
    starterUuid: starter.uuid,
    actors: deps.listActors(),
    parties: deps.listParties(),
  });
  const refused = openRefusal({ settings, starterUuid: starter.uuid, eligible, ...request });
  return refused ? { refusal: refused } : { settings, request };
}

/** The first stage of a group start, under the engine the start calls: the record, then the take. */
function openingEngine(ctx, engine, record, takeNow) {
  const { deps } = ctx;
  const view = Object.create(engine, {
    // A function, so the base runs under the caller's `this`: a station view stacked above.
    _startFirstVersionedStage: {
      async value(args) {
        const run = await deps
          .runManager()
          .updateRun(
            args.actor,
            { ...args.run, groupCheck: record },
            { expectedRevision: args.run.runRevision }
          );
        if (!takeNow) return { success: true, run };
        return engine._startFirstVersionedStage.call(this, { ...args, run });
      },
    },
  });
  return view;
}

/** A `start` carrying `payload.group`: a new run that opens its check as it starts. */
async function start(ctx, command) {
  const { deps, operations } = ctx;
  const group = command.payload?.group;
  if (group === undefined || group === null) return operations.start(command);
  const engine = deps.engine();
  const recipe = engine?.recipeManager?.getRecipe?.(command.payload?.recipeId) ?? null;
  const terms = openingTerms(ctx, { starter: command.actor, recipe, group });
  if (terms.refusal) return groupRefusal(terms.refusal);
  const held = heldCheck(ctx, command.actor, recipe);
  if (held) return held;
  const now = deps.worldTime();
  if (!Number.isFinite(now)) return groupRefusal(GROUP_COMMAND_REFUSALS.worldTimeUnknown);
  const step = engine._executionSteps(recipe)[0];
  // A timed stage takes its inputs when it begins; its check opens once it is ready.
  const timed = engine._stageStartSeconds(recipe, step) > 0;
  const record = openedRecord({
    ...terms,
    requestId: command.requestId,
    now,
    sender: command.sender,
    materialsTaken: terms.settings.setAside,
  });
  const reply = await operations.start({
    ...command,
    payload: { ...command.payload, completionMode: 'manual' },
    trustedGroup: createTrustedGroupContext({ checkId: record.id, hostRunId: '', kind: KIND }),
    engineView: timed ? engine : openingEngine(ctx, engine, record, terms.settings.setAside),
  });
  if (timed || reply?.success !== true) return reply;
  return { ...reply, detail: { ...reply.detail, checkId: record.id } };
}

/** An `openGroup` on the host run: its timed stage has begun and is ready to roll. */
async function openGroup(ctx, command) {
  const { deps } = ctx;
  const { actor, run } = command;
  const granted = deps.consumeGrant(command.executionGrant, {
    operation: 'openGroup',
    actor,
    runId: command.runId,
    expectedRevision: command.expectedRevision,
    requestId: command.requestId,
  });
  if (!granted) return groupRefusal('execution-grant-invalid');
  const engine = deps.engine();
  const recipe = resolveRunRecipe(run, engine?.recipeManager);
  if (!run || !deps.runManager()?.getActiveRun?.(actor, run.id) || !recipe) {
    return groupRefusal('run-not-found');
  }
  const held = heldCheck(ctx, actor, recipe);
  if (held) return held;
  const terms = openingTerms(ctx, { starter: actor, recipe, group: command.payload?.group });
  if (terms.refusal) return groupRefusal(terms.refusal);
  const stepIndex = Number(run.currentStepIndex);
  const step = engine._executionSteps(recipe)[stepIndex];
  const ready =
    engine._versionedStageStarted(run, stepIndex) &&
    engine._versionedStageRollable({ run, recipe, step, stepIndex });
  if (!ready) return groupRefusal(GROUP_COMMAND_REFUSALS.stageNotReady);
  const now = deps.worldTime();
  if (!Number.isFinite(now)) return groupRefusal(GROUP_COMMAND_REFUSALS.worldTimeUnknown);
  const record = openedRecord({
    ...terms,
    requestId: command.requestId,
    now,
    sender: command.sender,
    materialsTaken: true,
  });
  try {
    const written = await deps
      .runManager()
      .updateRun(actor, { ...run, groupCheck: record }, { expectedRevision: run.runRevision });
    if (!written) return groupRefusal('run-not-found');
    const reply = { success: true, runId: written.id, status: written.status };
    return { ...reply, runRevision: written.runRevision, detail: { checkId: record.id } };
  } catch (error) {
    const refusal = prePlanRefusal(error ?? {});
    if (refusal) return refusal;
    throw error;
  }
}

/** An execute on a run with no check, refused only when its accepted terms require a group. */
function execute(ctx, command) {
  const { deps, operations } = ctx;
  const engine = deps.engine();
  // A run that accepted no terms never required a group, whatever its recipe says now.
  const accepted = command.run?.termsSnapshot != null;
  const recipe = accepted ? resolveRunRecipe(command.run, engine?.recipeManager) : null;
  const system = recipe ? engine._getRecipeSystem(recipe) : null;
  const required = recipe && groupRequirementRefusal({ kind: KIND, system, subject: recipe });
  return required ? { results: null, ...required } : operations.execute(command);
}

/** The group openers over `deps` (see `withCraftingGroupOperations`) and the host reader. */
export function craftingGroupOpeners(deps, operations, reader) {
  const ctx = { deps, operations, reader };
  return {
    start: (command) => start(ctx, command),
    openGroup: (command) => openGroup(ctx, command),
    execute: (command) => execute(ctx, command),
  };
}
