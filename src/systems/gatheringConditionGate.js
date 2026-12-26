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

/** The values `field` requires while its kind gates, with their vocabulary labels. */
function requiredValues(field, settings) {
  const ids = field?.applicable === false ? [] : (field?.recordValues ?? []);
  const vocabulary = Array.isArray(settings?.values) ? settings.values : [];
  const labelOf = (id) => {
    const label = vocabulary.find((option) => option?.id === id)?.label;
    return typeof label === 'string' && label.trim() ? label : id;
  };
  return { ids, labels: ids.map(labelOf) };
}

/**
 * The options of the `CONDITIONS_BLOCKED` reason `task` earns in `environment` under its current
 * conditions, or null while they are met; `redact` drops the data for a task the viewer may not
 * see. The data names each gating kind's required ids and their labels, an id outside the
 * vocabulary labelled as stored. A task with no hidden requirements is read by its own fields.
 */
export function unmetConditions({ task, environment, redact }) {
  const required = task?.__conditionRequirements ?? task;
  const settings = environment?.__conditionSettings ?? null;
  const { conditionsMet, evidence } = evaluateEnvironmentMatch(
    required,
    environment,
    environment?.conditions || {},
    { includeDanger: false, conditionSettings: settings }
  );
  if (conditionsMet !== false) return null;
  const weather = requiredValues(evidence?.weather, settings?.weather);
  const time = requiredValues(evidence?.time, settings?.timeOfDay);
  const data = {
    taskId: task.id,
    requiredWeather: weather.ids,
    requiredTimeOfDay: time.ids,
    requiredWeatherLabels: weather.labels,
    requiredTimeOfDayLabels: time.labels,
  };
  return { data: redact ? null : data };
}
