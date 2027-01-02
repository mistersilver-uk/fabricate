/**
 * The Group Salvage Run: the salvage run that holds an Open Group Check for salvage, in the
 * actor's salvage container, with the run lifecycle fields. Only the active GM creates and writes
 * one, and every ordinary salvage path reads past it.
 */
import { cloneJson, isPlainObject, trimStringOrNull } from '../../utils/scalars.js';
import { buildNewRunLifecycleFields, RunLifecycleError } from '../runLifecycleState.js';

import { isDamagedGroupCheck, normalizeOpenGroupCheck } from './openCheck.js';

/**
 * Whether `run` is a Group Salvage Run: a salvage run carrying both a lifecycle version and a
 * `groupCheck`, whatever either holds, so a damaged one is still read past.
 */
export const isGroupSalvageRun = (run) =>
  isPlainObject(run) && Object.hasOwn(run, 'lifecycleVersion') && Object.hasOwn(run, 'groupCheck');

/** `run` when an ordinary salvage may read it, else `null`. */
export const ordinarySalvageRun = (run) => (run && !isGroupSalvageRun(run) ? run : null);

/**
 * The salvage terms a Group Salvage Run accepts at open: the component, and the system's salvage
 * mode and check as they stood then.
 */
export function snapshotSalvageTerms(system, component) {
  return {
    component: cloneJson(component ?? null),
    salvageResolutionMode: system?.salvageResolutionMode ?? null,
    salvageCraftingCheck: cloneJson(system?.salvageCraftingCheck ?? null),
  };
}

/**
 * The run's accepted terms as the salvage check reads them: `system` holds only what
 * `resolveSalvageCheck` reads, and `component` the salvage overrides. `null` on any other run.
 */
export function groupSalvageTerms(run) {
  const terms = run?.termsSnapshot;
  if (!isGroupSalvageRun(run) || !isPlainObject(terms?.component)) return null;
  return {
    system: {
      salvageResolutionMode: terms.salvageResolutionMode ?? null,
      salvageCraftingCheck: cloneJson(terms.salvageCraftingCheck ?? null),
    },
    component: cloneJson(terms.component),
  };
}

function invalid(message) {
  return new RunLifecycleError(message, 'INVALID_GROUP_SALVAGE_RUN');
}

/** The open salvage check the run is created with, rebuilt from its allowlist. */
function openSalvageCheck(raw, starterUuid) {
  const check = normalizeOpenGroupCheck(raw, { starterUuid });
  if (isDamagedGroupCheck(check) || check.kind !== 'salvage' || check.status !== 'open') {
    throw invalid('A group salvage run needs an open salvage group check');
  }
  return check;
}

/**
 * A new Group Salvage Run: version-1 lifecycle fields at revision 0, the terms accepted at open
 * and its open check. `userId` is the starter's user, so a GM open records the player.
 * @throws {RunLifecycleError} `INVALID_GROUP_SALVAGE_RUN` for a missing id or an unusable check.
 */
export function buildGroupSalvageRun({
  id,
  actorUuid,
  now,
  craftingSystemId,
  componentId,
  componentName = null,
  userId,
  termsSnapshot,
  groupCheck,
}) {
  for (const [field, value] of Object.entries({
    actorUuid,
    craftingSystemId,
    componentId,
    userId,
  })) {
    if (trimStringOrNull(value) === null) throw invalid(`A group salvage run needs its ${field}`);
  }
  if (termsSnapshot?.component?.id !== componentId) {
    throw invalid('A group salvage run needs the accepted terms of its component');
  }
  return {
    id,
    actorUuid,
    userId,
    craftingSystemId,
    componentId,
    componentName: componentName ?? componentId,
    status: 'inProgress',
    startedAt: now,
    updatedAt: now,
    consumedComponents: [],
    usedTools: [],
    createdResults: [],
    ...buildNewRunLifecycleFields({ lifecycleVersion: 1, completionMode: 'manual' }),
    termsSnapshot: cloneJson(termsSnapshot),
    groupCheck: openSalvageCheck(groupCheck, actorUuid),
  };
}

/**
 * The caller's changed copy, with what only the store decides put back from the stored run: its
 * identity, its lifecycle version and its accepted terms.
 */
export function guardedGroupRunCopy(stored, changed) {
  const next = cloneJson(changed);
  for (const field of ['id', 'actorUuid', 'craftingSystemId', 'componentId', 'lifecycleVersion']) {
    next[field] = stored[field];
  }
  if (Object.hasOwn(stored, 'termsSnapshot')) next.termsSnapshot = cloneJson(stored.termsSnapshot);
  else delete next.termsSnapshot;
  return next;
}
