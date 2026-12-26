/**
 * Where a gathering task stands in its system's environments: one entry for each enabled
 * environment that includes or excludes it, and the count of those it is active in right now.
 * The task browser's rows read it for their environment count, and the browsed task's inspector
 * for its environment list and its Active environments fact.
 */
import {
  ENVIRONMENT_COMPOSED_COMPOSITION_STATES,
  conditionSettingsToCurrent,
  resolveGatheringCompositionMode,
} from '../../systems/gatheringComposition.js';

import { classifyCompositionRecords } from './environmentComposition.js';

/** The composition states an entry is kept for: the composed ones and an explicit exclusion. */
const LISTED_STATES = new Set([...ENVIRONMENT_COMPOSED_COMPOSITION_STATES, 'excluded']);

/**
 * `unownedSystemId` is the system an environment with no `craftingSystemId` counts as. An entry
 * is `waiting` while the task is composed but its conditions do not hold now; `activeCount` counts
 * the composed entries that are not waiting, as `activeEnvironmentsForRecord` does.
 */
export function taskEnvironmentEntries({
  task,
  environments,
  systemId,
  unownedSystemId = systemId,
  conditionSettings = null,
}) {
  if (!task) return { entries: [], activeCount: 0 };
  const conditions = conditionSettingsToCurrent(conditionSettings);
  const entries = (Array.isArray(environments) ? environments : [])
    .filter(
      (environment) =>
        environment?.enabled !== false &&
        String(environment?.craftingSystemId || unownedSystemId || '') === String(systemId || '')
    )
    .flatMap((environment) => {
      const [{ compositionState, runtimeState }] = classifyCompositionRecords({
        records: [task],
        environment,
        conditions,
        conditionSettings,
        compositionMode: resolveGatheringCompositionMode(environment),
        kind: 'task',
        includeDanger: false,
        order: [],
      });
      if (!LISTED_STATES.has(compositionState)) return [];
      const composed = ENVIRONMENT_COMPOSED_COMPOSITION_STATES.has(compositionState);
      return [
        {
          environment,
          state: compositionState,
          composed,
          waiting: composed && runtimeState === 'unavailable',
        },
      ];
    });
  return {
    entries,
    activeCount: entries.filter((entry) => entry.composed && !entry.waiting).length,
  };
}
