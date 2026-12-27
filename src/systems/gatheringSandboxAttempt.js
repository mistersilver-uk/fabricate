/**
 * One gathering attempt rolled for the Checks Studio's sandbox. It runs the engine's own attempt:
 * the start's task lookup, the versioned check descriptor and its prepared evaluation, the terminal
 * pipeline's outcome, trigger effects and forced events, and the settlement's stamina arithmetic.
 * The pipeline ends at its history write, which answers the sandbox instead, so nothing commits:
 * no run, flag, pool, chat card or hook is written.
 */

import { evaluateCheckBreakageCondition } from '../toolBreakageRuntime.js';
import { iterableToArray } from '../utils/scalars.js';

import { createGatheringAttemptResolution, noRefusal } from './gatheringAttemptResolution.js';
import { awardsResultsFor } from './gatheringAwardGate.js';
import { failureDepletesNode } from './gatheringFailureCosts.js';
import { failurePolicyApplies, settledStaminaRefund } from './gatheringFailureSettlement.js';
import { shouldDepleteNode } from './gatheringNodeConfig.js';
import { withForcedEvents } from './gatheringOutcomeEvents.js';
import { runtimeResolutionBranch, runtimeResolutionStamp } from './gatheringResolutionMode.js';
import { normalizeGatheringRules } from './gatheringRules.js';
import { startConfigurationRefusal } from './gatheringStartRefusal.js';
import { terminalTriggerEffects } from './gatheringTriggerEffects.js';
import {
  conditionView,
  gatheringCheckBreakage,
  splitTriggerFacts,
} from './gatheringTriggerFacts.js';

const ROLLING_BRANCHES = new Set(['simple', 'routed', 'progressive']);

/**
 * The runtime task an attempt in `environment` starts, else the library task with no place: the
 * editor's unsaved `draft` where one is given, which no place composes.
 */
function sandboxTask(engine, { system, environment, taskId, stamp, draft }) {
  if (draft) return engine.richState._libraryTaskToRuntimeTask(draft, null, stamp);
  if (environment) return engine._findStartTask({ environment, taskId });
  const library = engine.richState?._config?.().systems?.[String(system?.id)]?.tasks;
  const task = iterableToArray(library).find((entry) => entry?.id === taskId);
  return task ? engine.richState._libraryTaskToRuntimeTask(task, null, stamp) : null;
}

/** The check a formula mode rolls, as the authority evaluates it; none for d100 and no roll. */
async function sandboxCheck(engine, { actor, system, environment, task }) {
  if (!ROLLING_BRANCHES.has(runtimeResolutionBranch(task))) {
    return { resolvedCheckResult: null, triggerFacts: null };
  }
  const { privateEvaluation } = engine._versionedCheckDescriptor({
    actor,
    run: null,
    system,
    environment,
    task,
  });
  const evaluated = await engine.evaluatePreparedVersionedCheck({ actor, privateEvaluation });
  return splitTriggerFacts(evaluated);
}

/** Every trigger the final check result matches, world effect or not, as the evaluator reads it. */
function firedTriggerIds(system, task, view) {
  return iterableToArray(gatheringCheckBreakage(system, task)?.triggers)
    .filter((trigger) => trigger?.id && evaluateCheckBreakageCondition(trigger.condition, view))
    .map((trigger) => trigger.id);
}

/** The start's stamina charge and what the settlement returns of it, signed. */
async function sandboxStamina(rich, { actor, system, environment, task, outcome, effects }) {
  if (rich?.staminaEnabled?.(system?.id) !== true) return { enabled: false };
  const charged = await rich._effectiveStaminaCost({ actor, system, environment, task });
  const check = system?.gatheringCraftingCheck;
  const failed = failurePolicyApplies({ outcome });
  const refund = settledStaminaRefund({ charged, failed, check, effects });
  const ordinary = settledStaminaRefund({ charged, failed, check, effects: {} });
  return { enabled: true, charged, spent: charged - refund, fromTriggers: ordinary - refund };
}

/** Whether the attempt takes a node unit: its timing and failure rule, or a fired trigger. */
function sandboxNode(rich, { system, task, outcome, effects }) {
  if (rich?.nodesEnabled?.(system?.id) !== true || !task?.nodes) return { enabled: false };
  const failed = failurePolicyApplies({ outcome });
  const kept = failed && !failureDepletesNode(system?.gatheringCraftingCheck);
  const ordinary = shouldDepleteNode(task, outcome) && !kept;
  return { enabled: true, used: ordinary || effects?.depletesNode === true };
}

/** The stored place `id` names, read as the engine's own lookup reads it: by id, else listed. */
function storedEnvironment(store, id) {
  if (!id) return null;
  const found = store?.get?.(id);
  return found ?? iterableToArray(store?.list?.()).find((entry) => entry?.id === id) ?? null;
}

/** `environment` with the staged `rules` laid over its own, as d100's odds read them. */
function withStagedRules(environment, rules) {
  if (!environment || !rules) return environment;
  return { ...environment, rules: { ...environment.rules, ...rules } };
}

/**
 * The place a draft rolls in: none, so no event and no place modifier, under the system's own
 * stored rules with the staged ones laid over them.
 */
function draftEnvironment(engine, system, rules) {
  const stored = engine.richState?._config?.().systems?.[String(system?.id)]?.rules;
  const craftingSystemId = system?.id ?? null;
  return {
    id: null,
    craftingSystemId,
    events: [],
    rules: normalizeGatheringRules({ ...stored, ...rules }),
  };
}

/**
 * A draft a player's start would refuse before anything is spent, as `{ refusal, message }` with
 * the engine's own reason; else null. Only the draft path asks: the Checks sandbox rolls a task
 * as stored, whatever its start would say.
 */
function draftRefusal(engine, attempt) {
  // A player's start is always a versioned run, so its journal can credit a currency.
  const blocked = startConfigurationRefusal(engine, { ...attempt, versionedContext: {} });
  const reason = blocked?.blockedReasons?.[0];
  if (!reason) return null;
  const errors = iterableToArray(reason.data?.errors).filter(Boolean);
  return { refusal: 'start', code: reason.code, message: errors.join(' ') || reason.message };
}

/** A refusal's reason in words: the engine's own first diagnostic, else its message. */
function refusalMessage(outcome) {
  const diagnostic = outcome?.diagnostic ?? iterableToArray(outcome?.diagnostics)[0];
  return diagnostic?.message ?? outcome?.message ?? null;
}

/**
 * The stored system with the staged check laid over it: the page's copy of a system may not carry
 * the components and libraries an attempt reads, and the staged check is all the page changes.
 */
function stagedSystem(engine, staged) {
  const stored = engine._allSystems?.().get(String(staged?.id));
  return stored ? { ...stored, gatheringCraftingCheck: staged.gatheringCraftingCheck } : staged;
}

/** The attempt itself; {@link runGatheringSandbox} answers its throws as a refusal. */
async function rollSandbox(engine, request) {
  const { system: staged, environmentId, taskId, mode, actor, rules, draft } = request;
  const system = stagedSystem(engine, staged);
  const stamp = runtimeResolutionStamp({ slice: { resolutionMode: mode }, system });
  const raw = draft ? null : storedEnvironment(engine.environmentStore, environmentId);
  const placed = withStagedRules(raw ? engine._composeEnvironment(raw, system) : null, rules);
  const environment = draft ? draftEnvironment(engine, system, rules) : placed;
  const found = sandboxTask(engine, { system, environment: placed, taskId, stamp, draft });
  if (!found) return { refusal: 'task' };
  const task = { ...found, ...stamp };
  const attempt = { viewer: null, actor, system, environment, task };
  const refused = draft ? draftRefusal(engine, attempt) : null;
  if (refused) return refused;
  const { resolvedCheckResult, triggerFacts } = await sandboxCheck(engine, attempt);
  if (resolvedCheckResult?.cancelled) return { refusal: 'cancelled' };
  const resolveAttempt = createGatheringAttemptResolution({
    prepare: () => ({ ...attempt, resolvedCheckResult, versionedContext: { triggerFacts } }),
    validate: noRefusal,
    resolveOutcome: (context) => engine._resolveTaskOutcome(context),
    checkPersistAvailable: noRefusal,
    planSideEffects: () => ({}),
    resolveTriggerEffects: terminalTriggerEffects,
    forceTriggerEvents: withForcedEvents,
    composeHistory: () => ({}),
    // The pipeline's last stage before any commit: it answers here, and nothing is written.
    writeTerminalHistory: ({ outcome, triggerEffects }) => ({
      response: { outcome, triggerEffects },
    }),
    refuse: (kind, { outcome = null } = {}) => ({ refusal: kind, outcome }),
  });
  const settled = await resolveAttempt({});
  if (settled.refusal) {
    const { refusal, outcome } = settled;
    return { refusal, outcome, message: refusalMessage(outcome) };
  }
  const { outcome, triggerEffects: effects } = settled;
  const view = conditionView(outcome.checkResult ?? null, triggerFacts);
  const facts = { ...attempt, outcome, effects };
  return {
    mode,
    outcome,
    awards: awardsResultsFor(outcome, system),
    check: resolvedCheckResult,
    firedIds: firedTriggerIds(system, task, view),
    stamina: await sandboxStamina(engine.richState, facts),
    node: sandboxNode(engine.richState, facts),
  };
}

/**
 * The sandbox attempt of `taskId` in `environmentId` (none for a task no place composes), or of
 * the editor's unsaved `draft` with no place under the system's own rules, under the edited
 * `system` and staged drop `rules` read in `mode`, for `actor` or nobody. Answers the
 * outcome, the check result, its facts' fired triggers, and the stamina and node it costs; or
 * `{ refusal }`: no engine yet, no such task, a draft a player's start refuses (`start`, with its
 * `code` and `message`), a cancelled roll, the pipeline's own refusal with its `message`, or
 * `error` with the message of anything the attempt threw. It never rejects.
 */
export async function runGatheringSandbox(
  engine,
  { system, environmentId = null, taskId, mode, actor = null, rules = null, draft = null }
) {
  if (!engine) return { refusal: 'engine' };
  try {
    const request = { system, environmentId, taskId, mode, actor, rules, draft };
    return await rollSandbox(engine, request);
  } catch (error) {
    return { refusal: 'error', message: error?.message ?? String(error) };
  }
}
