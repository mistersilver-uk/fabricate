/**
 * What a recipe step card reads about one step's iterative configuration: the config itself from
 * `normalizeStepIterative`'s defaults, its allowed actions and circumstances, and the Counter
 * Instances it can hide or lock. Pure, so the card and its tests share one reading.
 */
import {
  normalizeStepIterative,
  STEP_ACTION_MODES,
  stepIdListFault,
} from '../../../../../../models/iterativeStepConfig.js';
import { circumstancesOn } from '../../../../../../systems/iterative/circumstanceAdvance.js';
import { isIterativeId } from '../../../../../../systems/normalize/iterativeRecord.js';
import { arrayOrEmpty, isPlainObject, trimString } from '../../../../../../utils/scalars.js';
import { counterUses } from '../../iterative/iterativeLibraryModel.js';

/** The step's config, or the normalizer's defaults when none is authored. */
export const stepConfigOf = (raw) => normalizeStepIterative(raw) ?? normalizeStepIterative({});

/** `'only'` when the step allows a chosen list, else `'all'`. */
export const actionModeOf = (config) =>
  isPlainObject(config?.actions) && config.actions.mode === 'only' ? 'only' : 'all';

/** The allowed ids as authored, or `[]` when the list does not parse. */
export const allowedIdsOf = (config) =>
  isPlainObject(config?.actions) && Array.isArray(config.actions.actionIds)
    ? config.actions.actionIds
    : [];

/** `{ id, label }` for each Counter Instance, named from the library and else by its id. */
export function instanceSources(instances, libraryCounters) {
  const labels = new Map(arrayOrEmpty(libraryCounters).map((entry) => [entry.id, entry.label]));
  return arrayOrEmpty(instances)
    .filter((entry) => typeof entry?.counterId === 'string')
    .map((entry) => ({
      id: entry.counterId,
      label: labels.get(entry.counterId) || entry.counterId,
      visible: entry.visible !== false,
    }));
}

/**
 * The library actions as `SetPicker` options; `meta` is `idleMeta` for an action no Counter
 * Instance's `counterUses` lists, because it changes nothing in this recipe.
 */
export function actionOptions(library, sources, idleMeta) {
  const active = new Set(
    sources.flatMap((source) => counterUses(library, [], source.id).actions.map((use) => use.id))
  );
  return arrayOrEmpty(library?.actions).map((action) => ({
    id: action.id,
    label: action.label || action.id,
    dataId: action.id,
    ...(!active.has(action.id) && { meta: idleMeta }),
  }));
}

/** `ids` with `id` added when it is absent, else removed. */
export function toggledId(ids, id) {
  const list = arrayOrEmpty(ids);
  return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
}

/** The step's Post-goal Rest as `normalizeStepIterative` reads it, or `null` while it has none. */
export const restOf = (config) => (isPlainObject(config?.rest) ? config.rest : null);

/**
 * `config` resting for `time`, keeping its name and what happens; a `null` time drops the whole
 * rest, because a rest of zero is not emitted.
 */
export function withRestTime(config, time) {
  const { rest, ...unrested } = config;
  if (!time) return unrested;
  return {
    ...unrested,
    rest: { time, label: rest?.label ?? '', description: rest?.description ?? '' },
  };
}

/** `config` with its rest's `label` or `description` set; a step with no rest is left as it is. */
export function withRestText(config, key, value) {
  const rest = restOf(config);
  return rest ? { ...config, rest: { ...rest, [key]: value } } : config;
}

/**
 * The step's circumstance allow-list, `{ mode, circumstanceIds }`; an absent or unreadable one reads
 * `{ mode: 'all', circumstanceIds: [] }`, so the first edit writes a readable list over it.
 */
export function stepCircumstancesOf(config) {
  const list = config?.circumstances;
  const readable =
    isPlainObject(list) &&
    STEP_ACTION_MODES.includes(list.mode) &&
    !stepIdListFault(list.circumstanceIds);
  return readable
    ? { mode: list.mode, circumstanceIds: arrayOrEmpty(list.circumstanceIds) }
    : { mode: 'all', circumstanceIds: [] };
}

/**
 * What a step card's "Circumstances in this step" draws over `library`: `shown` while circumstances
 * are on and listed, or while the step authors a list (so a list naming a missing circumstance can
 * still be fixed); one row per listed circumstance, then one per id the list names that the library
 * lacks; and `none` when a later step allows none while on. `first` is step 1, whose start
 * circumstance is always allowed.
 */
export function stepCircumstanceRows(library, config, first) {
  const block = library?.circumstances;
  const on = circumstancesOn(library);
  const listed = arrayOrEmpty(block?.list).filter((entry) => isIterativeId(entry?.id));
  const known = new Set(listed.map((entry) => entry.id));
  const { mode, circumstanceIds } = stepCircumstancesOf(config);
  const startId = first ? block?.startId : undefined;
  const rows = [
    ...listed.map((entry) => ({
      id: entry.id,
      label: trimString(entry.label) || entry.id,
      tint: typeof entry.tint === 'string' ? entry.tint : '',
      start: entry.id === startId,
      known: true,
      checked: mode === 'all' || entry.id === startId || circumstanceIds.includes(entry.id),
    })),
    ...circumstanceIds
      .filter((id) => !known.has(id))
      .map((id) => ({ id, label: id, tint: '', start: false, known: false, checked: true })),
  ];
  return {
    shown: (on && listed.length > 0) || config?.circumstances != null,
    on,
    rows,
    none: on && !first && mode === 'only' && rows.every((row) => !row.known || !row.checked),
    unknown: rows.some((row) => !row.known),
  };
}

/**
 * The allow-list after `row` is pressed: the first untick of an `all` list writes every other
 * listed circumstance, a missing one is dropped from the list as authored, and any other row is
 * toggled.
 */
export function toggledCircumstances(config, rows, row) {
  const { mode, circumstanceIds } = stepCircumstancesOf(config);
  if (!row.known) {
    return { mode, circumstanceIds: circumstanceIds.filter((id) => id !== row.id) };
  }
  if (mode === 'all') {
    const others = rows.filter((entry) => entry.known && entry.id !== row.id);
    return { mode: 'only', circumstanceIds: others.map((entry) => entry.id) };
  }
  return { mode: 'only', circumstanceIds: toggledId(circumstanceIds, row.id) };
}
