/**
 * The gathering system-mode election: each crafting system takes the mode most of its tasks use,
 * writes an explicit check flag, and every task in another mode is converted (a `straight` task
 * that awards the same items as 100% drop rows) or switched off with `modeSwitchOff`. Pure and
 * non-mutating; the world migration and import share `applyGatheringModeElection`.
 */
import { withGatheringSystemMode } from '../systems/gatheringResolutionMode.js';
import { normalizeGatheringResultGroups } from '../systems/gatheringResultGroups.js';
import { keepsEveryHit, normalizeGatheringRules, selectDrops } from '../systems/gatheringRules.js';
import { switchOffMarkerOf } from '../systems/gatheringSwitchOffMarker.js';
import { isGatheringSystemMode, authoredTaskMode } from '../systems/gatheringTaskModes.js';
import { isAllOfAlternative, isChoiceGroup } from '../utils/choiceGroupShape.js';
import { normalizeFailureResultPolicy } from '../utils/failureResultPolicy.js';
import { isPlainObject, normalizeTag, stringOrNull } from '../utils/scalars.js';

/** Tie order, first wins; a `straight` win stores `simple` with the check off. */
const TIE_ORDER = Object.freeze(['d100', 'routed', 'progressive', 'straight']);

export const GATHERING_MODE_SWITCH_OFF_REASONS = Object.freeze([
  'otherMode',
  'limitedRewards',
  'gatheringModifier',
  'choiceGroup',
  'unsupportedResult',
  'emptyResults',
  'severalResultSets',
]);

const EMPTY_CONDITION_MODIFIERS = Object.freeze({ timeOfDay: [], weather: [], biome: [] });

const emptyReport = () => ({ systems: [], converted: [], switchedOff: [] });

/** One plain console warning that `owner`'s stored `what` could not be read and was replaced. */
function warnReplaced(owner, what) {
  console.warn(
    `Fabricate | gathering mode election: crafting system "${owner.systemName}" (${owner.systemId}) stored ${what} that could not be read; Fabricate replaced the unreadable value.`
  );
}

/** `{ mode, counts, tie }` over every plain-object task, disabled ones included. */
export function electGatheringMode(tasks) {
  const counts = Object.fromEntries(TIE_ORDER.map((mode) => [mode, 0]));
  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (isPlainObject(task)) counts[authoredTaskMode(task)] += 1;
  }
  const top = Math.max(...Object.values(counts));
  const leaders = TIE_ORDER.filter((mode) => counts[mode] === top);
  const winner = top === 0 ? 'd100' : leaders[0];
  return {
    mode: winner === 'straight' ? 'simple' : winner,
    counts,
    tie: top > 0 && leaders.length > 1,
  };
}

/** The id composition gives a library task: its own trimmed id, else one derived from its name. */
function composedTaskId(task) {
  return stringOrNull(task.id) ?? `task-${normalizeTag(task.name) || 'gather'}`;
}

/** Whether every one of `rowCount` rows that all hit is awarded under the reward rule an attempt
 * resolves: the slice's rules object when stored, else the task's own legacy selection. */
function awardsEveryRow(slice, task, rowCount) {
  if (!isPlainObject(slice.rules)) return keepsEveryHit(task.itemSelectionMode) || rowCount === 1;
  const { rewardSelectionMode, rewardLimit } = normalizeGatheringRules(slice.rules);
  const hits = Array.from({ length: rowCount }, (_, rank) => ({ rank, finalDropRate: 100 }));
  return selectDrops(hits, rewardSelectionMode, rewardLimit).length === rowCount;
}

/** The modifier a d100 roll adds: a provider object's finite `value`, else nothing. */
function effectiveGatheringModifier(task) {
  const provider = task.gatheringModifier ?? task.modifier;
  if (!isPlainObject(provider)) return 0;
  const value = Number(provider.value);
  return Number.isFinite(value) ? value : 0;
}

/** Per task id, every row key a stored adjustment could apply to. Both keys are trimmed as the
 * environment store trims them on load; blank keys match nothing. */
function indexAdjustmentKeys(environments) {
  const index = new Map();
  for (const environment of Array.isArray(environments) ? environments : []) {
    const maps = environment?.taskDropRateAdjustments;
    if (isPlainObject(maps)) addAdjustmentKeys(index, maps);
  }
  return index;
}

/** One environment's adjustment maps, added to `index` under each trimmed task id. */
function addAdjustmentKeys(index, maps) {
  for (const [taskKey, rows] of Object.entries(maps)) {
    if (!isPlainObject(rows)) continue;
    const taskId = taskKey.trim();
    const keys = index.get(taskId) ?? new Set();
    index.set(taskId, keys);
    for (const rowKey of Object.keys(rows)) if (rowKey.trim()) keys.add(rowKey.trim());
  }
}

/** Whether a normalized result awards through a drop row exactly as through a result: a component
 * leaf naming a component or item, with an integer amount of at least one and nothing a row cannot
 * carry. A stray `unit` is ignored, as the award ignores it. */
function fitsDropRow(result) {
  return (
    (result.kind ?? 'component') === 'component' &&
    Boolean(stringOrNull(result.componentId) ?? stringOrNull(result.itemUuid)) &&
    Number.isInteger(result.quantity) &&
    result.quantity >= 1 &&
    ['quantityFormula', 'propertyMacroUuid', 'disclosure', 'recipeId'].every(
      (key) => result[key] == null
    )
  );
}

/** The task's results as composition reads them, or a switch-off reason when they cannot become
 * drop rows. Group shapes are refused before normalizing, which would mint random member ids. */
function convertibleResults(task) {
  const groups = Array.isArray(task.resultGroups) ? task.resultGroups : [];
  if (groups.length > 1) return { reason: 'severalResultSets' };
  const raw = Array.isArray(groups[0]?.results) ? groups[0].results : [];
  if (raw.length === 0) return { reason: 'emptyResults' };
  if (raw.some(isChoiceGroup)) return { reason: 'choiceGroup' };
  if (raw.some(isAllOfAlternative)) return { reason: 'unsupportedResult' };
  const [{ results: normalized }] = normalizeGatheringResultGroups(groups, {
    fallbackPrefix: 'election',
  });
  if (!normalized.every(fitsDropRow)) return { reason: 'unsupportedResult' };
  return { raw, normalized };
}

/** The results of a `straight` task in a d100 system that awards them unchanged at zero typed
 * bonus, or why it would not: only a negative modifier can make a 100% row miss. */
function conversionPlan(task, slice) {
  const plan = convertibleResults(task);
  if (plan.reason) return plan;
  if (!awardsEveryRow(slice, task, plan.raw.length)) return { reason: 'limitedRewards' };
  if (effectiveGatheringModifier(task) < 0) return { reason: 'gatheringModifier' };
  return plan;
}

/** Row ids namespaced from the task and each result (its position when the id is missing or
 * repeated), suffixed until clear of kept rows, stored adjustment keys and each other. */
function convertedRowIds(taskId, rawResults, taken) {
  const seen = new Set();
  return rawResults.map((result, index) => {
    const own = stringOrNull(result?.id);
    const part = own && !seen.has(own) ? own : String(index + 1);
    if (own) seen.add(own);
    const base = `${taskId}-drop-${part}`;
    let id = base;
    let suffix = 2;
    while (taken.has(id)) {
      id = `${base}-${suffix}`;
      suffix += 1;
    }
    taken.add(id);
    return id;
  });
}

/** The converted task: one 100% row per result, then its earlier object rows kept but turned off;
 * a legacy `itemDrops` source is folded into `dropRows`. An entry that is not an object is left out,
 * since a normalizer would read it as an enabled empty row. */
function convertTask(task, taskId, { raw, normalized }, context) {
  const fromAlias = task.dropRows == null && Array.isArray(task.itemDrops);
  const source = fromAlias ? task.itemDrops : task.dropRows;
  if (source != null && !Array.isArray(source)) warnReplaced(context.owner, 'drop rows');
  const adjustmentKeys = context.adjustmentKeys();
  const stored = Array.isArray(source) ? source : [];
  const leftovers = stored.filter(isPlainObject);
  if (leftovers.length < stored.length) warnReplaced(context.owner, 'drop rows');
  const taken = new Set(adjustmentKeys.get(taskId));
  for (const row of leftovers) if (stringOrNull(row?.id)) taken.add(stringOrNull(row.id));
  const ids = convertedRowIds(taskId, raw, taken);
  const rows = normalized.map((result, index) => ({
    id: ids[index],
    name: result.label ?? '',
    componentId: result.componentId ?? '',
    itemUuid: result.itemUuid ?? '',
    quantity: result.quantity,
    dropRate: 100,
    conditionModifiers: structuredClone(EMPTY_CONDITION_MODIFIERS),
    characterModifiers: [],
    enabled: true,
  }));
  const live = (row) => row.enabled !== false;
  const kept = leftovers.map((row) => (live(row) ? { ...row, enabled: false } : row));
  const { itemDrops: _alias, ...rest } = task;
  return {
    task: { ...(fromAlias ? rest : task), dropRows: [...rows, ...kept] },
    leftoverRows: leftovers.filter(live).length,
  };
}

/** One task under the elected mode: kept, converted or switched off, without its own mode. */
function electTask(task, context) {
  const { resolutionMode: _authored, ...stripped } = task;
  const mode = authoredTaskMode(task);
  const legacyElected = context.mode === 'simple' ? 'straight' : context.mode;
  if (mode === legacyElected) return { task: stripped };
  const plan =
    mode === 'straight' && legacyElected === 'd100'
      ? conversionPlan(task, context.slice)
      : { reason: 'otherMode' };
  const taskId = composedTaskId(task);
  const named = {
    taskId,
    taskName: stringOrNull(task.name) ?? taskId,
    wasEnabled: task.enabled !== false && !switchOffMarkerOf(task),
  };
  if (plan.reason) {
    const modeSwitchOff = { mode, reason: plan.reason };
    return {
      task: { ...stripped, enabled: false, modeSwitchOff },
      switchedOff: { ...named, ...modeSwitchOff },
    };
  }
  const converted = convertTask(stripped, taskId, plan, context);
  return { task: converted.task, converted: { ...named, leftoverRows: converted.leftoverRows } };
}

/**
 * Elect one system: `{ system, slice, report }` with the report in the whole-world shape, or null
 * when `slice` already stores a valid mode. `environments` may hold every system's.
 */
export function applyGatheringModeElection({ system, slice = null, environments = [] }) {
  if (isGatheringSystemMode(slice?.resolutionMode)) return null;
  const systemId = String(system?.id ?? '');
  const owner = { systemId, systemName: stringOrNull(system?.name) ?? systemId };
  if (slice != null && !isPlainObject(slice)) warnReplaced(owner, 'a gathering library');
  const base = isPlainObject(slice) ? slice : {};
  const tasks = base.tasks;
  const { mode, counts, tie } = electGatheringMode(tasks);
  let adjustmentKeys = null;
  const context = {
    mode,
    owner,
    slice: base,
    adjustmentKeys: () => (adjustmentKeys ??= indexAdjustmentKeys(environments)),
  };
  const report = emptyReport();
  const electedTasks = Array.isArray(tasks)
    ? tasks.map((task) => {
        if (!isPlainObject(task)) return task;
        const result = electTask(task, context);
        if (result.converted) report.converted.push({ ...owner, ...result.converted });
        if (result.switchedOff) report.switchedOff.push({ ...owner, ...result.switchedOff });
        return result.task;
      })
    : tasks;
  const checkEnabled = mode !== 'simple';
  report.systems.push({ ...owner, mode, checkEnabled, tie, counts });
  // A check written where none was stored keeps the failure policy an absent one reads as, so the
  // `1.25.0` seed, which fills only a stored check, cannot change it on a later upcast.
  const check = isPlainObject(system?.gatheringCraftingCheck)
    ? system.gatheringCraftingCheck
    : { failureResultPolicy: normalizeFailureResultPolicy() };
  const { resolutionMode: _economyMode, ...economy } = isPlainObject(base.economy)
    ? base.economy
    : {};
  return {
    system: { ...system, gatheringCraftingCheck: { ...check, enabled: checkEnabled } },
    slice: withGatheringSystemMode(
      {
        ...base,
        ...(Object.hasOwn(base, 'tasks') && { tasks: electedTasks }),
        ...(isPlainObject(base.economy) && { economy }),
      },
      mode
    ),
    report,
  };
}

/** `record` with own key `key` set, safe for any key a stored id can be. */
function withOwnKey(record, key, value) {
  return Object.defineProperty(record, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

/** The whole-world pass: only the keys it changes, plus the transient `_gatheringModeReport`.
 * Every system in `data.systems` ends with a slice storing a mode; an orphan slice is left alone. */
export function migrateGatheringSystemModes(data) {
  const report = emptyReport();
  const systems = Array.isArray(data?.systems) ? data.systems : [];
  const unreadable = data?.gatheringConfig != null && !isPlainObject(data.gatheringConfig);
  const config = unreadable ? {} : (data?.gatheringConfig ?? {});
  const slices = isPlainObject(config.systems) ? config.systems : {};
  const nextSlices = { ...slices };
  let changed = false;
  const nextSystems = systems.map((system) => {
    const id = isPlainObject(system) && system.id ? String(system.id) : null;
    if (!id) return system;
    if (unreadable)
      warnReplaced({ systemId: id, systemName: system.name ?? id }, 'gathering settings');
    const slice = Object.hasOwn(slices, id) ? slices[id] : null;
    const elected = applyGatheringModeElection({ system, slice, environments: data.environments });
    if (!elected) return system;
    changed = true;
    withOwnKey(nextSlices, id, elected.slice);
    for (const [list, entries] of Object.entries(elected.report)) report[list].push(...entries);
    return elected.system;
  });
  if (!changed) return { _gatheringModeReport: report };
  return {
    systems: nextSystems,
    gatheringConfig: { ...config, systems: nextSlices },
    _gatheringModeReport: report,
  };
}
