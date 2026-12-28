/**
 * Dependency-free helpers shared by `GatheringEngine` and its collaborators, so each has one
 * definition; the duplication gate forbids a copy.
 */

import { authoredQuantityFormula } from '../utils/dropRowAmount.js';
import { cloneJson, iterableToArray, stringOrEmpty, stringOrNull } from '../utils/scalars.js';

import { publicPoolPlans } from './gatheringFailureSettlement.js';

/**
 * The `taskId` prefix an opaque-blind waiting run persists instead of the drawn task:
 * an owner receives the actor's flags, so the real id lives in the GM-only
 * `fabricate.gatheringBlindRuns` setting. Environment-scoped, keeping one active blind run per
 * blind environment; only an imported id starting `blind:` could collide.
 */
export const BLIND_WAITING_TASK_PREFIX = 'blind:';

export function blindWaitingTaskId(environment) {
  return `${BLIND_WAITING_TASK_PREFIX}${stringOrEmpty(environment?.id)}`;
}

/** Whether a `taskId` is the blind sentinel; false for a run persisted with a real task id, which
 * needs no migration. */
export function isBlindWaitingTaskId(taskId) {
  return typeof taskId === 'string' && taskId.startsWith(BLIND_WAITING_TASK_PREFIX);
}

export function idOf(document) {
  return stringOrNull(document?.id) || stringOrNull(document?.uuid);
}

/** Iterate an array, a Foundry collection or an `EmbeddedCollection`; nullish yields nothing. */
export function iterateCollection(collection) {
  if (!collection) return [];
  if (typeof collection[Symbol.iterator] === 'function') return collection;
  if (Array.isArray(collection?.contents)) return collection.contents;
  if (typeof collection?.values === 'function') return collection.values();
  return [];
}

export function plainObjectOrNull(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return { ...value };
}

export function mergeCharacterModifierSnapshots(base, environmental) {
  const baseSnapshot = plainObjectOrNull(base) ?? {};
  const environmentalSnapshot = plainObjectOrNull(environmental) ?? {};
  return {
    rows: iterableToArray(baseSnapshot.rows),
    events: iterableToArray(environmentalSnapshot.events),
  };
}

/** `value` as a list: an array as itself, a truthy scalar as one element, anything else as none. */
function listOf(value) {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

/** De-duplicated trimmed non-empty strings; a scalar is a one-element list. */
export function normalizeStringList(value) {
  return [
    ...new Set(
      iterableToArray(listOf(value))
        .map((entry) => stringOrEmpty(entry))
        .filter(Boolean)
    ),
  ];
}

/** Blocked reasons de-duplicated by `code`, first wins. */
export function uniqueReasons(reasons) {
  const byCode = new Map();
  for (const reason of reasons) {
    if (!reason?.code || byCode.has(reason.code)) continue;
    byCode.set(reason.code, reason);
  }
  return [...byCode.values()];
}

export function actorToOption(actor) {
  return {
    id: idOf(actor),
    uuid: stringOrNull(actor?.uuid),
    name: stringOrEmpty(actor?.name),
    img: stringOrNull(actor?.img),
  };
}

export function actorMatchesId(actor, actorId) {
  const id = String(actorId);
  return actor?.id === id || actor?.uuid === id;
}

export function sameActor(left, right) {
  return Boolean(
    left && right && (left === right || left.id === right.id || left.uuid === right.uuid)
  );
}

export function sameActorUuid(actor, actorUuid) {
  const runActorUuid = stringOrNull(actorUuid);
  if (!runActorUuid) return false;
  return stringOrNull(actor?.uuid) === runActorUuid;
}

export function normalizeActorList(value) {
  return iterableToArray(value).filter(Boolean);
}

/** Call an optional collaborator, or resolve `[]` when it is absent. */
export async function callMaybe(fn, payload) {
  return typeof fn === 'function' ? fn(payload) : [];
}

/** An interactable ref `{sceneId, regionId, behaviorId}`, or `null` if incomplete. */
export function normalizeInteractableRef(ref) {
  if (!ref || typeof ref !== 'object') return null;
  const sceneId = stringOrNull(ref.sceneId);
  const regionId = stringOrNull(ref.regionId);
  const behaviorId = stringOrNull(ref.behaviorId);
  if (!sceneId || !regionId || !behaviorId) return null;
  return { sceneId, regionId, behaviorId };
}

/**
 * A blind run's player-safe evidence: node availability only, events as bare matches, modifier
 * snapshots as bare contributions, and no items, rolls or snapshots, so no drop info leaks.
 */
export function redactRichEvidence(evidence = {}) {
  const redacted = cloneJson(evidence) || {};
  if (redacted.node) {
    redacted.node = {
      available: Number(redacted.node.remaining ?? redacted.node.current ?? 0) > 0,
    };
  }
  if (Array.isArray(redacted.events)) {
    redacted.events = redacted.events.map(() => ({ matched: true }));
  }
  if (
    redacted.characterModifierSnapshot &&
    typeof redacted.characterModifierSnapshot === 'object'
  ) {
    redacted.characterModifierSnapshot = {
      rows: iterableToArray(redacted.characterModifierSnapshot.rows).map((row) => ({
        rowId: null,
        contributions: iterableToArray(row?.contributions).map((entry) => ({
          contribution: Number(entry?.contribution ?? 0),
        })),
      })),
      events: iterableToArray(redacted.characterModifierSnapshot.events).map((event) => ({
        eventId: null,
        contributions: iterableToArray(event?.contributions).map((entry) => ({
          contribution: Number(entry?.contribution ?? 0),
        })),
      })),
    };
  }
  delete redacted.items;
  delete redacted.rolls;
  delete redacted.dropRows;
  delete redacted.selectedItems;
  delete redacted.selectedEvents;
  delete redacted.runtimeSnapshot;
  delete redacted.encounterOutcome;
  delete redacted.revealEvents;
  return redacted;
}

/** A deep clone for players: no resume-time `economyEvidence.runtimeSnapshot`, and no pool or
 * write sequence in its journal's pool plans. */
export function stripRuntimeSnapshotFromRun(run) {
  if (!run || typeof run !== 'object') return run;
  const publicRun = cloneJson(run);
  if (publicRun.economyEvidence && typeof publicRun.economyEvidence === 'object') {
    delete publicRun.economyEvidence.runtimeSnapshot;
  }
  if (publicRun.executionJournal) {
    publicRun.executionJournal = publicPoolPlans(publicRun.executionJournal);
  }
  return publicRun;
}

export {
  cloneJson,
  iterableToArray,
  laxNumberOrNull,
  stringOrEmpty,
  stringOrNull,
} from '../utils/scalars.js';

/** What a run's start commit recorded, or null for no run: a versioned run's applied economy
 * receipt's stamina and node; a legacy waiting run recorded none, so both stay undefined. */
export function runStartCommit(run) {
  if (!run) return null;
  const start = iterableToArray(run.executionJournal?.effects).find(
    (effect) => effect?.kind === 'commitGatheringEconomy' && effect.phase === 'applied'
  );
  if (!start) return {};
  const receipt = plainObjectOrNull(start.receipt);
  return { stamina: receipt?.stamina ?? null, node: receipt?.node ?? null };
}

/** A selected d100 drop as the result row the award seam rolls: a dice row keeps its formula. */
export function d100AwardRow(item) {
  return {
    id: item.id,
    resultRowId: item.resultRowId,
    componentId: stringOrNull(item.componentId),
    itemUuid: stringOrNull(item.itemUuid),
    quantity: Number(item.quantity || 1),
    ...authoredQuantityFormula(item.quantityFormula),
  };
}

/** A flat modifier's number: its `value`, else the provider itself, and 0 unless finite. */
export function finiteModifier(provider) {
  const number = Number(provider?.value ?? provider ?? 0);
  return Number.isFinite(number) ? number : 0;
}

/** A task's success sets: every result set but its Failure set (`role: 'failure'`), which every
 *  reader outside a failed Simple check or d100 attempt drops first. */
export function successSets(task) {
  return iterableToArray(task?.resultGroups).filter((group) => group?.role !== 'failure');
}

/** A task's Failure set, as a list: awarded only when a rolled Simple check or a d100 attempt
 *  fails, and the failure result policy permits it. */
export function failureSets(task) {
  return iterableToArray(task?.resultGroups).filter((group) => group?.role === 'failure');
}

/** An attempt outcome that refuses as misconfigured, with its code and diagnostics. */
export function misconfiguredOutcome({
  code = null,
  message = null,
  diagnostic = null,
  diagnostics = null,
  checkResult = null,
} = {}) {
  const outcome = {
    status: 'misconfigured',
    resultGroups: [],
    code: stringOrNull(code) || 'TASK_MISCONFIGURED',
    checkResult:
      checkResult && typeof checkResult === 'object' ? cloneJson(checkResult) : undefined,
  };
  const normalizedDiagnostics = iterableToArray(diagnostics);
  if (diagnostic) normalizedDiagnostics.push(diagnostic);
  if (message || normalizedDiagnostics.length > 0) {
    outcome.diagnostics = [
      ...normalizedDiagnostics,
      ...(message ? [{ code: outcome.code, message }] : []),
    ];
  }
  return outcome;
}
