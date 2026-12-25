/**
 * The one projection of what a viewer's browser receives for a gathering task, an opaque row's
 * reasons and an opaque run's evidence. Each branch is an allowlist that builds its own object, so
 * a field added to a task reaches no viewer until it is gated here.
 */
import {
  iterableToArray,
  redactRichEvidence,
  stringOrEmpty,
  stringOrNull,
  uniqueReasons,
} from '../../systems/gatheringEngineInternals.js';
import { runtimeTaskMode } from '../../systems/gatheringResolutionMode.js';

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
/** Kept only while the row's pool is the place's own active node, never a hidden task's. */
export const OPAQUE_OWN_NODE_REASON_CODES = Object.freeze(['NODE_DEPLETED', 'NODE_EXHAUSTED']);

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

/** A clear task's reason, its `data` reduced to ids and labels where a provider writes records. */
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

/**
 * The row for a clear task: a targeted task, a discovered task or any task a GM sees.
 *
 * @param {object} args
 * @param {object} args.task The composed task.
 * @param {object} args.environment The composed place.
 * @param {{gm: boolean}} args.view From `blindView`.
 * @param {object} args.visibility The visibility gate's answer.
 * @param {object[]} args.blockedReasons The task's raw reasons.
 * @param {boolean} args.timed Whether the task takes time.
 * @param {?number} args.successChance
 * @param {object[]} args.tools
 * @param {object} args.rich
 */
export function projectClearTask({
  task,
  environment,
  view,
  visibility,
  blockedReasons,
  timed,
  successChance,
  tools,
  rich,
}) {
  return {
    id: stringOrNull(task.id),
    name: stringOrEmpty(task.name),
    label: stringOrEmpty(task.name),
    description: stringOrEmpty(task.description),
    img: stringOrNull(task.img),
    blind: environment.selectionMode === 'blind',
    visible: true,
    attemptable: blockedReasons.length === 0,
    blockedReasons: blockedReasons.map(clearReason),
    visibility: {
      reasonCode: stringOrNull(visibility?.reasonCode),
      description: stringOrEmpty(visibility?.description),
      diagnostic: view.gm ? (visibility?.diagnostic ?? null) : null,
    },
    resolutionMode: runtimeTaskMode(task),
    hasTimeRequirement: timed === true,
    successChance,
    tools: Array.isArray(tools) ? tools : [],
    rich,
  };
}

/** A modifier snapshot as one summed contribution, with no per-row or per-event entry. */
export function summedModifierSnapshot(snapshot) {
  const entries = [...iterableToArray(snapshot?.rows), ...iterableToArray(snapshot?.events)];
  const contribution = entries
    .flatMap((entry) => iterableToArray(entry?.contributions))
    .reduce((sum, entry) => sum + (Number(entry?.contribution) || 0), 0);
  return { contribution };
}

/** An opaque run's evidence as a player's client receives it; stored records keep
 *  `redactRichEvidence` alone. */
export function opaqueRunEvidence(evidence) {
  const redacted = redactRichEvidence(evidence);
  if (Array.isArray(redacted.events)) redacted.events = [];
  if (
    redacted.characterModifierSnapshot &&
    typeof redacted.characterModifierSnapshot === 'object'
  ) {
    redacted.characterModifierSnapshot = summedModifierSnapshot(redacted.characterModifierSnapshot);
  }
  return redacted;
}
