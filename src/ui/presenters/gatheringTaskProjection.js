/**
 * The one projection of what a viewer's browser receives for a gathering task, an opaque row's
 * reasons and an opaque run's evidence. Each branch is an allowlist that builds its own object, so
 * a field added to a task reaches no viewer until it is gated here.
 */
import { makeRollDataExpressionResolver } from '../../systems/checkModifierResolver.js';
import { gatheringBiomeLines } from '../../systems/gatheringCheckTarget.js';
import {
  iterableToArray,
  redactRichEvidence,
  stringOrEmpty,
  stringOrNull,
  uniqueReasons,
} from '../../systems/gatheringEngineInternals.js';
import { publicPoolPlans } from '../../systems/gatheringFailureSettlement.js';
import { progressiveStaticRefusal } from '../../systems/gatheringProgressiveRefusal.js';
import { runtimeTaskMode } from '../../systems/gatheringResolutionMode.js';
import { complicationsEnabled } from '../../systems/gatheringRules.js';
import { unspendableSteps } from '../../systems/gatheringUnspendableSteps.js';
import { durationToSeconds } from '../../utils/timeRequirementSeconds.js';

import { progressiveTaskSteps } from './gatheringProgressiveSteps.js';
import {
  checkUnavailableReasons,
  d100FailureYields,
  progressiveTaskCheck,
  routedTaskCard,
  simpleTaskCard,
} from './gatheringTaskCheckCard.js';

/** Reason codes about the world, the place, the system or the player's own state, which an
 *  opaque row keeps; every other code collapses to `BLIND_NO_CANDIDATE`. */
export const OPAQUE_KEPT_REASON_CODES = Object.freeze([
  'GAME_PAUSED',
  'SCENE_TOKEN_BLOCKED',
  'LOCATION_BLOCKED',
  'NO_CURRENT_REALM',
  'ENVIRONMENT_DISABLED',
  'SYSTEM_DISABLED',
  'GATHERING_NOT_UPGRADED',
  'GATHERING_CHECK_OFF',
  'DUPLICATE_ACTIVE_RUN',
  'NO_SELECTABLE_ACTORS',
  'ACTOR_NOT_SELECTABLE',
  'INVALID_REMEMBERED_ACTOR',
  'NO_VISIBLE_TARGETED_TASKS',
  'BLIND_SOLE_TASK_HIDDEN',
  'BLIND_NO_CANDIDATE',
]);
/** Kept only while the row's pool is the place's own active node, never an opaque task's. */
export const OPAQUE_OWN_NODE_REASON_CODES = Object.freeze(['NODE_DEPLETED', 'NODE_EXHAUSTED']);

/** `actor`'s expression reader, built on first use; a sheet that cannot be read reads none. */
function lazyExpressionReader(actor) {
  let read = null;
  return (expression) => {
    try {
      read ??= makeRollDataExpressionResolver(actor);
      return read(expression);
    } catch {
      return null;
    }
  };
}

const KEPT = new Set(OPAQUE_KEPT_REASON_CODES);
const OWN_NODE = new Set(OPAQUE_OWN_NODE_REASON_CODES);
const TOOL_DATA_KEYS = ['taskId', 'missingToolIds', 'disabledToolIds'];

/**
 * An opaque row's reasons: the kept codes in their order, else one `generic` reason when anything
 * blocks, else none.
 *
 * @param {object[]} reasons The place's raw reasons.
 * @param {{ownNode?: boolean, generic: object}} options
 */
export function opaqueReasons(reasons, { ownNode = false, generic }) {
  const list = iterableToArray(reasons);
  const kept = list.filter(
    (reason) => KEPT.has(reason?.code) || (ownNode && OWN_NODE.has(reason?.code))
  );
  if (kept.length > 0) return uniqueReasons(kept);
  return list.length > 0 ? [generic] : [];
}

/** A clear task's reason for a non-GM, its `data` reduced to ids where a provider writes records. */
export function clearReason(reason) {
  if (reason?.code !== 'TOOL_BLOCKED' || !reason.data) return reason;
  const data = Object.fromEntries(TOOL_DATA_KEYS.map((key) => [key, reason.data[key] ?? null]));
  return { ...reason, data };
}

/**
 * The row for an opaque task: a generic action that takes the place's `attemptable` and reasons,
 * the place's risk and conditions, no event, and a node only as the place's own depletion.
 *
 * @param {object} args
 * @param {string} args.label The localized generic label.
 * @param {object} args.environment The composed place.
 * @param {object} args.rich The rich metadata read for the opaque view.
 * @param {boolean} args.attemptable The place's aggregate.
 * @param {object[]} args.blockedReasons The place's aggregate reasons.
 * @param {object} args.generic The `BLIND_NO_CANDIDATE` reason.
 */
export function projectOpaqueTask({
  label,
  environment,
  rich,
  attemptable,
  blockedReasons,
  generic,
}) {
  const ownNode = rich?.nodes
    ? { depleted: rich.nodes.depleted === true, current: null, max: null }
    : null;
  return {
    action: 'blindGather',
    name: null,
    label,
    description: '',
    blind: true,
    visible: true,
    attemptable: attemptable === true,
    blockedReasons:
      attemptable === true
        ? []
        : opaqueReasons(blockedReasons, { ownNode: Boolean(ownNode), generic }),
    rich: {
      ...(ownNode && { nodes: ownNode }),
      risk: stringOrNull(environment?.risk) || 'safe',
      conditions: rich?.conditions ?? {},
      events: [],
    },
    visibility: { reasonCode: null, description: '', diagnostic: null },
  };
}

/** One `STEP_NO_DIFFICULTY` reason for each award step the start gate would refuse, naming its
 * component, so the row says why Attempt is off before it is pressed. */
function stepDifficultyReasons({ system = null, localize = (key) => key } = {}, task) {
  const messageKey = 'FABRICATE.App.Gathering.Detail.StepNoDifficultyDetail';
  return unspendableSteps(system, task).map(({ name }) => ({
    code: 'STEP_NO_DIFFICULTY',
    messageKey,
    message: localize(messageKey, { name }),
    data: { name },
  }));
}

/** A `PROGRESSIVE_CHECK_REFUSED` reason when the start gate refuses the task's check for anyone:
 * a GM reads the gate's rule, a player a sentence in their own words. */
function progressiveRefusalReasons(
  { system = null, actor = null, localize = (key) => key },
  task,
  gm
) {
  const rule = progressiveStaticRefusal({ task, system, actor });
  if (!rule) return [];
  const messageKey = 'FABRICATE.App.Gathering.Detail.ProgressiveCheckRefusedDetail';
  const message = gm ? rule : localize(messageKey);
  return [{ code: 'PROGRESSIVE_CHECK_REFUSED', messageKey, message, data: null }];
}

/** What each mode's transparent row previews before the attempt; d100 has its chance. */
const TASK_CARDS = Object.freeze({
  simple: simpleTaskCard,
  routed: routedTaskCard,
  progressive: progressiveTaskCheck,
});

/** `yields` without its choice groups. */
const withoutChoices = (yields) =>
  Array.isArray(yields) ? yields.filter((entry) => entry?.kind !== 'group') : yields;

/**
 * A card's `outcomes` with no choice group in any tier: a blind place tells a player nothing of a
 * choice before the attempt, not even that there is one.
 */
function hideChoices(preview) {
  const outcomes = preview?.outcomes;
  if (!outcomes) return preview;
  const hidden = Object.fromEntries(
    Object.entries(outcomes).map(([key, value]) => [key, withoutChoices(value)])
  );
  if (Array.isArray(outcomes.tiers)) {
    hidden.tiers = outcomes.tiers.map((tier) => ({ ...tier, yields: withoutChoices(tier.yields) }));
  }
  return { ...preview, outcomes: hidden };
}

/**
 * The row for a clear task: a targeted task, a discovered task or any task a GM sees.
 *
 * @param {object} args
 * @param {object} args.task The composed task.
 * @param {object} args.environment The composed place.
 * @param {{gm: boolean}} args.view From `blindView`.
 * @param {object} args.visibility The visibility gate's answer.
 * @param {object[]} args.blockedReasons The task's raw reasons.
 * @param {?object} args.time The task's normalised time requirement, null when it takes none.
 * @param {?number} args.successChance
 * @param {object[]} args.tools
 * @param {object} args.rich
 * @param {object} [args.card] What a task's card reads beside the task: `simpleTaskCard`'s
 *   system, actor, `localize`, formula resolver, components and currency units, for a Simple,
 *   Routed or Progressive task's `check`, and a Simple or Routed task's `outcomes`. A d100 task
 *   reads it for `failureYields`, sent only when it awards something. A Progressive task outside
 *   a blind place reads it for `progressive`, its award steps (`progressiveTaskSteps`), and for
 *   its check's static refusal. A task with biome check terms in this place reads it for
 *   `biomeTerms`, each biome's name and whether it helps, hinders or varies.
 */
export function projectClearTask({
  task,
  environment,
  view,
  visibility,
  blockedReasons,
  time,
  successChance,
  tools,
  rich,
  card = {},
}) {
  const mode = runtimeTaskMode(task);
  const blind = environment.selectionMode === 'blind';
  const veilChoices = blind && !view.gm;
  const built = Object.hasOwn(TASK_CARDS, mode) ? TASK_CARDS[mode]({ ...card, task }) : null;
  const preview = veilChoices ? hideChoices(built) : built;
  const allFailureYields = mode === 'd100' ? d100FailureYields({ ...card, task }) : [];
  const failureYields = veilChoices ? withoutChoices(allFailureYields) : allFailureYields;
  // A check the actor's own row cannot work out refuses the attempt; an opaque row never reads it.
  const reasons = [
    ...blockedReasons,
    ...(mode === 'progressive' && !blind ? progressiveRefusalReasons(card, task, view.gm) : []),
    ...(mode === 'progressive' && !blind ? stepDifficultyReasons(card, task) : []),
    ...checkUnavailableReasons({ ...card, task }),
  ];
  const complications = complicationsEnabled(task, environment);
  const steps =
    mode === 'progressive' && !blind
      ? progressiveTaskSteps({ ...card, task, complications })
      : null;
  const readExpression = card.actor ? lazyExpressionReader(card.actor) : null;
  const biomeTerms = gatheringBiomeLines(card.system, task, {
    readExpression,
    names: card.biomeTags,
  });
  return {
    id: stringOrNull(task.id),
    name: stringOrEmpty(task.name),
    label: stringOrEmpty(task.name),
    description: stringOrEmpty(task.description),
    img: stringOrNull(task.img),
    blind,
    visible: true,
    attemptable: reasons.length === 0,
    blockedReasons: view.gm ? reasons : reasons.map(clearReason),
    visibility: {
      reasonCode: stringOrNull(visibility?.reasonCode),
      description: stringOrEmpty(visibility?.description),
      diagnostic: view.gm ? (visibility?.diagnostic ?? null) : null,
    },
    resolutionMode: mode,
    hasTimeRequirement: Boolean(time),
    duration: time ? { seconds: durationToSeconds(time) } : null,
    ...preview,
    ...(failureYields.length > 0 && { failureYields }),
    // A blind place's player is told no set's emptiness either, which a hidden choice would fake.
    ...(veilChoices && { choicesVeiled: true }),
    ...(steps && { progressive: steps }),
    ...(biomeTerms.length > 0 && { biomeTerms }),
    successChance,
    tools: Array.isArray(tools) ? tools : [],
    rich,
  };
}

/** The place's own risk, which an opaque run reports in place of the drawn task's. */
export function opaqueRunRisk(environment) {
  return stringOrNull(environment?.risk) || 'safe';
}

/**
 * An opaque run's evidence as a player's client receives it: no event, no character modifier
 * contribution, the place's risk, and a node only as the place's own depletion. The player's own
 * stamina stays, as they see it fall; stored records keep `redactRichEvidence` alone.
 *
 * @param {object} evidence The stored evidence.
 * @param {{environment?: object, ownNode?: boolean}} [scope] The run's place, and whether its
 *   pool is the place's own active node.
 */
export function opaqueRunEvidence(evidence, { environment = null, ownNode = false } = {}) {
  const redacted = redactRichEvidence(evidence);
  if (Array.isArray(redacted.events)) redacted.events = [];
  delete redacted.characterModifierSnapshot;
  delete redacted.node;
  if (environment) redacted.risk = opaqueRunRisk(environment);
  else delete redacted.risk;
  if (ownNode && redacted.nodes) redacted.nodes = { depleted: redacted.nodes.depleted === true };
  else delete redacted.nodes;
  return redacted;
}

/**
 * An opaque run's execution journal: each economy receipt reduced as its evidence is, each pool
 * plan without its pool, and no node restore, since a returned unit is never stated.
 */
function opaqueExecutionJournal(journal, scope) {
  const effects = iterableToArray(journal?.effects)
    .filter((effect) => effect?.kind !== 'restoreGatheringNode')
    .map((effect) =>
      effect?.kind === 'commitGatheringEconomy' && effect.receipt
        ? { ...effect, receipt: opaqueRunEvidence(effect.receipt, scope) }
        : effect
    );
  return publicPoolPlans({ ...journal, effects });
}

/**
 * An opaque run as a player's client receives it, at every run exit: no task id, no character
 * modifier contribution, the place's risk, and its evidence reduced by `opaqueRunEvidence`.
 *
 * @param {object} run The stored run.
 * @param {{environment?: object}} [scope] The run's place, when it still exists.
 */
export function opaqueRun(run, { environment = null } = {}) {
  if (!run || typeof run !== 'object') return run;
  const scope = { environment, ownNode: Boolean(run.interactableRef) };
  const redacted = { ...run, taskId: null };
  if (redacted.economyEvidence && typeof redacted.economyEvidence === 'object') {
    redacted.economyEvidence = opaqueRunEvidence(redacted.economyEvidence, scope);
  }
  if (redacted.executionJournal && typeof redacted.executionJournal === 'object') {
    redacted.executionJournal = opaqueExecutionJournal(redacted.executionJournal, scope);
  }
  delete redacted.characterModifierSnapshot;
  if (environment) redacted.riskLevel = opaqueRunRisk(environment);
  else delete redacted.riskLevel;
  delete redacted.diagnostic;
  delete redacted.diagnostics;
  return redacted;
}
