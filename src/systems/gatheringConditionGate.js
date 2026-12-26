/**
 * The weather and time-of-day gate a composed task must pass, the one check the listing and the
 * start both make. A runtime task carries its required conditions, and a composed environment the
 * system's condition settings (`__conditionSettings`), as hidden fields: neither is enumerable, so
 * no snapshot, response or socket message carries them.
 */
import { evaluateEnvironmentMatch } from './gatheringMatch.js';

const hidden = (value) => ({ value, enumerable: false, configurable: true, writable: true });

/** Hide `normalized`'s required weather and time of day on its runtime projection. */
export function hideConditionRequirements(runtimeTask, normalized) {
  const requirements = {
    weather: [...(normalized?.weather ?? [])],
    timeOfDay: [...(normalized?.timeOfDay ?? [])],
  };
  return Object.defineProperty(runtimeTask, '__conditionRequirements', hidden(requirements));
}

/**
 * The options of the `CONDITIONS_BLOCKED` reason `task` earns in `environment` under its current
 * conditions, or null while they are met; `redact` drops the data for a task the viewer may not
 * see. A task with no hidden requirements is read by its own fields.
 */
export function unmetConditions({ task, environment, redact }) {
  const required = task?.__conditionRequirements ?? task;
  const { conditionsMet, evidence } = evaluateEnvironmentMatch(
    required,
    environment,
    environment?.conditions || {},
    { includeDanger: false, conditionSettings: environment?.__conditionSettings ?? null }
  );
  if (conditionsMet !== false) return null;
  const data = {
    taskId: task.id,
    requiredWeather: evidence?.weather?.recordValues ?? [],
    requiredTimeOfDay: evidence?.time?.recordValues ?? [],
  };
  return { data: redact ? null : data };
}
