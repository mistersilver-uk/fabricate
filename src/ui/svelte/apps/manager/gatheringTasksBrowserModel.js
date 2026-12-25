/**
 * What a gathering task browser row shows beside the task's name: its duration chip, its facts
 * (the mode count, active environments and stamina) and its biome, time and weather tags.
 */
import { iterableToArray } from '../../../../utils/scalars.js';
import { taskEnvironmentEntries } from '../../../model/gatheringTaskEnvironments.js';
import { biomeChipStyle } from '../../util/gatheringFormat.js';
import { localizeOr } from '../../util/localizeOr.js';

import { readTaskDuration } from './gathering-task/gatheringTaskDurationModel.js';
import { gatheringModeOptions } from './gatheringModeOptions.js';

const ROW = 'FABRICATE.Admin.Manager.Environment.Tasks.Row.';
/** Each mode's count, its singular and plural keys, and the English fallbacks. */
const MODE_COUNTS = Object.freeze({
  d100: {
    one: [`${ROW}DropRuleOne`, '{count} drop rule'],
    many: [`${ROW}DropRuleMany`, '{count} drop rules'],
    count: (task) => iterableToArray(task?.dropRows).length,
  },
  simple: {
    one: [`${ROW}ResultSetOne`, '{count} result set'],
    many: [`${ROW}ResultSetMany`, '{count} result sets'],
    count: (task) => iterableToArray(task?.resultGroups).length,
  },
  routed: {
    one: [`${ROW}ResultSetOne`, '{count} result set'],
    many: [`${ROW}ResultSetMany`, '{count} result sets'],
    count: (task) => iterableToArray(task?.resultGroups).length,
  },
  progressive: {
    one: [`${ROW}AwardStepOne`, '{count} award step'],
    many: [`${ROW}AwardStepMany`, '{count} award steps'],
    count: (task) => iterableToArray(iterableToArray(task?.resultGroups)[0]?.results).length,
  },
});
const ENVIRONMENTS = Object.freeze({
  one: [`${ROW}ActiveEnvironmentOne`, '{count} active environment'],
  many: [`${ROW}ActiveEnvironmentMany`, '{count} active environments'],
});
const STAMINA = [`${ROW}Stamina`, '{count} stamina'];
const TIMED = [`${ROW}Timed`, 'Timed · {duration}'];
const DEFAULT_ICONS = Object.freeze({
  biome: 'fas fa-tree',
  weather: 'fas fa-cloud-sun',
  timeOfDay: 'fas fa-clock',
});

const counted = (forms, count) => {
  const [key, fallback] = count === 1 ? forms.one : forms.many;
  return localizeOr(key, fallback, { count });
};

/** The mode a task is counted in: a world not yet upgraded keeps its drop rules. */
const countedMode = (mode) => (Object.hasOwn(MODE_COUNTS, mode) ? mode : 'd100');

/** The count the Results tab draws for the mode: drop rules, result sets or award steps. */
export function taskModeCount(task, mode) {
  return MODE_COUNTS[countedMode(mode)].count(task);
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
      text: counted(MODE_COUNTS[mode], taskModeCount(task, mode)),
    },
    { id: 'environments', icon: 'fas fa-mountain-sun', text: counted(ENVIRONMENTS, activeCount) },
  ];
  if (studio.staminaOn) {
    const count = Number(task?.staminaCost) || 0;
    facts.push({ id: 'stamina', icon: 'fas fa-bolt', text: localizeOr(...STAMINA, { count }) });
  }
  return facts;
}

/** The duration chip: the engine's duration behind a clock, or "Immediate" behind a bolt. */
export function taskDurationChip(task) {
  const { effective, label } = readTaskDuration(task?.timeRequirement);
  return effective
    ? { icon: 'fas fa-clock', timed: true, label: localizeOr(...TIMED, { duration: label }) }
    : { icon: 'fas fa-bolt', timed: false, label };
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
