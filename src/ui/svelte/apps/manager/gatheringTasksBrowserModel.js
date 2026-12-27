/**
 * What a gathering task browser row shows beside the task's name: its duration chip, its facts
 * (the mode count, active environments and stamina) and its biome, time and weather tags.
 */
import { permitsFailureResults } from '../../../../utils/failureResultPolicy.js';
import { iterableToArray } from '../../../../utils/scalars.js';
import { taskEnvironmentEntries } from '../../../model/gatheringTaskEnvironments.js';
import { biomeChipStyle } from '../../util/gatheringFormat.js';
import { localizeOr } from '../../util/localizeOr.js';

import { readTaskDuration } from './gathering-task/gatheringTaskDurationModel.js';
import { gatheringModeOptions } from './gatheringModeOptions.js';

/** A task's result sets but its Failure set, which only a failed attempt awards. */
export const awardedSets = (task) =>
  iterableToArray(task?.resultGroups).filter((group) => group?.role !== 'failure');

/** Each mode's count, its singular and plural keys, and the English fallbacks. */
const MODE_COUNTS = Object.freeze({
  d100: {
    one: ['FABRICATE.Admin.Manager.Environment.Tasks.Row.DropRuleOne', '{count} drop rule'],
    many: ['FABRICATE.Admin.Manager.Environment.Tasks.Row.DropRuleMany', '{count} drop rules'],
    count: (task) => iterableToArray(task?.dropRows).length,
  },
  simple: {
    one: ['FABRICATE.Admin.Manager.Environment.Tasks.Row.ResultSetOne', '{count} result set'],
    many: ['FABRICATE.Admin.Manager.Environment.Tasks.Row.ResultSetMany', '{count} result sets'],
    count: (task) => awardedSets(task).length,
  },
  routed: {
    one: ['FABRICATE.Admin.Manager.Environment.Tasks.Row.ResultSetOne', '{count} result set'],
    many: ['FABRICATE.Admin.Manager.Environment.Tasks.Row.ResultSetMany', '{count} result sets'],
    count: (task) => awardedSets(task).length,
  },
  progressive: {
    one: ['FABRICATE.Admin.Manager.Environment.Tasks.Row.AwardStepOne', '{count} award step'],
    many: ['FABRICATE.Admin.Manager.Environment.Tasks.Row.AwardStepMany', '{count} award steps'],
    count: (task) => iterableToArray(awardedSets(task)[0]?.results).length,
  },
});
const ENVIRONMENTS = Object.freeze({
  one: [
    'FABRICATE.Admin.Manager.Environment.Tasks.Row.ActiveEnvironmentOne',
    '{count} active environment',
  ],
  many: [
    'FABRICATE.Admin.Manager.Environment.Tasks.Row.ActiveEnvironmentMany',
    '{count} active environments',
  ],
});
const STAMINA = ['FABRICATE.Admin.Manager.Environment.Tasks.Row.Stamina', '{count} stamina'];
const TIMED = ['FABRICATE.Admin.Manager.Environment.Tasks.Row.Timed', 'Timed · {duration}'];
const DEFAULT_ICONS = Object.freeze({
  biome: 'fas fa-tree',
  weather: 'fas fa-cloud-sun',
  timeOfDay: 'fas fa-clock',
});

const counted = (forms, count) => {
  const [key, fallback] = count === 1 ? forms.one : forms.many;
  return localizeOr(key, fallback, { count });
};

/**
 * The Failure set a Simple task's system awards, or null: its check, the studio's, and results on
 * failure are on, and the set has a result. Every count and list of the task includes it.
 */
export function shownFailureSet(task, mode, studio) {
  const check = studio?.system?.gatheringCraftingCheck;
  const awarded = check?.enabled === true && permitsFailureResults(check?.failureResultPolicy);
  if (mode !== 'simple' || !awarded) return null;
  const holds = (group) => group?.role === 'failure' && iterableToArray(group.results).length > 0;
  return iterableToArray(task?.resultGroups).find(holds) ?? null;
}

/** The mode count every screen shows, on a row, a header or the inspector. */
export function taskShownCount(task, mode, studio) {
  return taskModeCount(task, mode) + (shownFailureSet(task, mode, studio) ? 1 : 0);
}

/** The mode a task is counted in: a world not yet upgraded keeps its drop rules. */
const countedMode = (mode) => (Object.hasOwn(MODE_COUNTS, mode) ? mode : 'd100');

/** The count the Results tab draws for the mode: drop rules, result sets or award steps. */
export function taskModeCount(task, mode) {
  return MODE_COUNTS[countedMode(mode)].count(task);
}

/** The mode count as one phrase, such as "5 drop rules", read with the `studio`'s system. */
export function taskModeCountLabel(task, mode, studio = null) {
  const known = countedMode(mode);
  return counted(MODE_COUNTS[known], taskShownCount(task, known, studio));
}

/** The task's stamina cost as one phrase, such as "4 stamina". */
export function taskStaminaLabel(task) {
  return localizeOr(...STAMINA, { count: Number(task?.staminaCost) || 0 });
}

/**
 * The row's facts, in order, each `{ id, icon, text }`: the mode count, the active environments
 * and, while stamina is on, the task's stamina cost.
 */
export function taskRowMeta(task, studio) {
  const mode = countedMode(studio.mode);
  const { activeCount } = taskEnvironmentEntries({
    task,
    environments: studio.environments,
    systemId: studio.systemId,
    conditionSettings: studio.conditionSettings,
  });
  const facts = [
    {
      id: 'mode',
      icon: gatheringModeOptions.find((option) => option.value === mode).icon,
      text: taskModeCountLabel(task, mode, studio),
    },
    { id: 'environments', icon: 'fas fa-mountain-sun', text: counted(ENVIRONMENTS, activeCount) },
  ];
  if (studio.staminaOn)
    facts.push({ id: 'stamina', icon: 'fas fa-bolt', text: taskStaminaLabel(task) });
  return facts;
}

/**
 * The duration chip, by `state`: `timed`, the engine's duration behind a clock; `immediate`, behind
 * a bolt; or `invalid`, a warning that no player can start the task, neither timed nor immediate.
 */
export function taskDurationChip(task) {
  const { effective, invalid, label } = readTaskDuration(task?.timeRequirement);
  if (invalid)
    return { icon: 'fas fa-triangle-exclamation', state: 'invalid', tone: 'warning', label };
  return effective
    ? { icon: 'fas fa-clock', state: 'timed', label: localizeOr(...TIMED, { duration: label }) }
    : { icon: 'fas fa-bolt', state: 'immediate', label };
}

function vocabularyValues(systemConfig, kind) {
  const values =
    kind === 'biome'
      ? systemConfig?.vocabularies?.biomes?.values
      : systemConfig?.conditions?.[kind]?.values;
  return Array.isArray(values) ? values : [];
}

/** A biome, weather or time-of-day id as the system's vocabulary names and draws it. */
export function tagEntry(systemConfig, kind, id) {
  const option = vocabularyValues(systemConfig, kind).find(
    (value) => String(value?.id || value) === String(id || '')
  );
  const entry = {
    id: String(id || ''),
    kind,
    label: String(option?.label || option?.id || id || '').trim(),
    icon: String(option?.icon || '').trim() || DEFAULT_ICONS[kind],
  };
  if (kind !== 'biome') return entry;
  const colorToken = typeof option === 'object' && option?.colorToken ? option.colorToken : '';
  const customColor = typeof option === 'object' && option?.customColor ? option.customColor : '';
  return { ...entry, colorToken: String(colorToken), customColor: String(customColor) };
}

/**
 * A task's tags: its biomes in their authored colour (`tint` plus the exact style value, since
 * `tint` validates `--fab-tag-*` keys only), then time of day and weather in family tones.
 */
export function taskTagChips(task, systemConfig) {
  const of = (kind, field) =>
    iterableToArray(task?.[field])
      .map((id) => tagEntry(systemConfig, kind, id))
      .filter((entry) => entry.label);
  return [
    ...of('biome', 'biomes').map((entry) => ({
      ...entry,
      tint: entry.colorToken || 'sage',
      style: biomeChipStyle(entry),
    })),
    ...of('timeOfDay', 'timeOfDay').map((entry) => ({ ...entry, tone: 'tag' })),
    ...of('weather', 'weather').map((entry) => ({ ...entry, tone: 'warning' })),
  ].map((entry) => ({ ...entry, key: `${entry.kind}:${entry.id}` }));
}
