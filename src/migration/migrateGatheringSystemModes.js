/**
 * The gathering system-mode election: each crafting system takes the mode most of its tasks use,
 * writes an explicit check flag, and every task in another mode is converted (a `straight` task
 * that awards the same items as 100% drop rows) or switched off with `modeSwitchOff`. Pure and
 * non-mutating; the world migration and import share `applyGatheringModeElection`.
 */
import { withGatheringSystemMode } from '../systems/gatheringResolutionMode.js';
import { normalizeGatheringResultGroups } from '../systems/gatheringResultGroups.js';
import { isGatheringSystemMode, legacyTaskMode } from '../systems/gatheringTaskModes.js';
import { isAllOfAlternative, isChoiceGroup } from '../utils/choiceGroupShape.js';
import { isPlainObject, stringOrNull } from '../utils/scalars.js';

/** Tie order, first wins; a `straight` win stores `simple` with the check off. */
const TIE_ORDER = Object.freeze(['d100', 'routed', 'progressive', 'straight']);

export const GATHERING_MODE_SWITCH_OFF_REASONS = Object.freeze([
  'otherMode',
  'limitedRewards',
  'gatheringModifier',
  'environmentDropRate',
  'choiceGroup',
  'unsupportedResult',
  'emptyResults',
  'severalResultSets',
]);

const EMPTY_CONDITION_MODIFIERS = Object.freeze({ timeOfDay: [], weather: [], biome: [] });

const emptyReport = () => ({ systems: [], converted: [], switchedOff: [] });

/** `{ mode, counts, tie }` over every plain-object task, disabled ones included. */
export function electGatheringMode(tasks) {
  const counts = Object.fromEntries(TIE_ORDER.map((mode) => [mode, 0]));
  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (isPlainObject(task)) counts[legacyTaskMode(task)] += 1;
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

/** Whether the system awards every drop that hits: its rules when the slice stores a rules
 * object, else the task's own legacy selection, as composition resolves an attempt's rules. */
function awardsAllDrops(slice, task) {
  return isPlainObject(slice.rules)
    ? slice.rules.rewardSelectionMode === 'allDrops'
    : task.itemSelectionMode === 'allDrops';
}

/** The modifier a d100 roll adds: a provider object's finite `value`, else nothing. */
function effectiveGatheringModifier(task) {
  const provider = task.gatheringModifier ?? task.modifier;
  if (!isPlainObject(provider)) return 0;
  const value = Number(provider.value);
  return Number.isFinite(value) ? value : 0;
}

/** A stored drop-rate adjustment as composition applies it: a non-zero integer from -100 to 100. */
function appliedAdjustment(value) {
  const number = Number(value);
  return Number.isInteger(number) && Math.abs(number) <= 100 ? number : 0;
}

/** Per task id: every stored adjustment key in any environment, and whether an environment of
 * `systemId` holds an enabled non-zero adjustment for it. */
function indexAdjustments(environments, systemId) {
  const index = new Map();
  for (const environment of Array.isArray(environments) ? environments : []) {
    const maps = environment?.taskDropRateAdjustments;
    if (!isPlainObject(maps)) continue;
    const ownSystem = String(environment.craftingSystemId ?? '') === systemId;
    const enabledMap = isPlainObject(environment.taskDropRateAdjustmentsEnabled)
      ? environment.taskDropRateAdjustmentsEnabled
      : {};
    for (const [taskId, rows] of Object.entries(maps)) {
      if (!isPlainObject(rows)) continue;
      const entry = index.get(taskId) ?? { keys: new Set(), blocking: false };
      index.set(taskId, entry);
      for (const [rowId, value] of Object.entries(rows)) {
        entry.keys.add(rowId).add(rowId.trim());
        if (ownSystem && enabledMap[taskId] !== false && rowId.trim() && appliedAdjustment(value)) {
          entry.blocking = true;
        }
      }
    }
  }
  return index;
}

/** Whether a normalized result is one a drop row holds: a plain component leaf with an integer
 * amount of at least one and nothing a row cannot carry. */
function fitsDropRow(result) {
  return (
    (result.kind ?? 'component') === 'component' &&
    Boolean(stringOrNull(result.componentId)) &&
    typeof result.quantity === 'number' &&
    Number.isInteger(result.quantity) &&
    result.quantity >= 1 &&
    ['quantityFormula', 'propertyMacroUuid', 'disclosure', 'unit', 'recipeId'].every(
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

/** Why a `straight` task in a d100 system cannot award the same items, or its results. */
function conversionPlan(task, slice, adjustments) {
  if (!awardsAllDrops(slice, task)) return { reason: 'limitedRewards' };
  if (effectiveGatheringModifier(task) !== 0) return { reason: 'gatheringModifier' };
  if (adjustments.get(stringOrNull(task.id) ?? '')?.blocking)
    return { reason: 'environmentDropRate' };
  return convertibleResults(task);
}

/** Row ids namespaced from the task and each result (its position when the id is missing or
 * repeated), suffixed until clear of kept rows, stored adjustment keys and each other. */
function convertedRowIds(taskKey, rawResults, taken) {
  const seen = new Set();
  return rawResults.map((result, index) => {
    const own = stringOrNull(result?.id);
    const part = own && !seen.has(own) ? own : String(index + 1);
    if (own) seen.add(own);
    const base = `${taskKey}-drop-${part}`;
    let id = base;
    for (let suffix = 2; taken.has(id); suffix += 1) id = `${base}-${suffix}`;
    taken.add(id);
    return id;
  });
}

function convertTask(task, taskKey, { raw, normalized }, adjustments) {
  const leftovers = Array.isArray(task.dropRows ?? task.itemDrops)
    ? (task.dropRows ?? task.itemDrops)
    : [];
  const taken = new Set(adjustments.get(stringOrNull(task.id) ?? '')?.keys);
  for (const row of leftovers) if (stringOrNull(row?.id)) taken.add(String(row.id));
  const ids = convertedRowIds(taskKey, raw, taken);
  const rows = normalized.map((result, index) => ({
    id: ids[index],
    name: result.label ?? '',
    componentId: result.componentId,
    itemUuid: result.itemUuid ?? '',
    quantity: result.quantity,
    dropRate: 100,
    conditionModifiers: structuredClone(EMPTY_CONDITION_MODIFIERS),
    characterModifiers: [],
    enabled: true,
  }));
  const live = (row) => isPlainObject(row) && row.enabled !== false;
  const kept = leftovers.map((row) => (live(row) ? { ...row, enabled: false } : row));
  return {
    task: { ...task, dropRows: [...rows, ...kept] },
    leftoverRows: leftovers.filter(live).length,
  };
}

/** One task under the elected mode: kept, converted or switched off, without its own mode. */
function electTask(task, position, context) {
  const { resolutionMode: _authored, ...stripped } = task;
  const mode = legacyTaskMode(task);
  const legacyElected = context.mode === 'simple' ? 'straight' : context.mode;
  if (mode === legacyElected) return { task: stripped };
  const plan =
    mode === 'straight' && legacyElected === 'd100'
      ? conversionPlan(task, context.slice, context.adjustments())
      : { reason: 'otherMode' };
  const named = {
    taskId: stringOrNull(task.id),
    taskName: stringOrNull(task.name) ?? stringOrNull(task.id),
  };
  if (plan.reason) {
    const modeSwitchOff = { mode, reason: plan.reason };
    return {
      task: { ...stripped, enabled: false, modeSwitchOff },
      switchedOff: { ...named, ...modeSwitchOff },
    };
  }
  const taskKey = stringOrNull(task.id) ?? String(position + 1);
  const { task: converted, leftoverRows } = convertTask(
    stripped,
    taskKey,
    plan,
    context.adjustments()
  );
  return { task: converted, converted: { ...named, leftoverRows } };
}

/**
 * Elect one system: `{ system, slice, report }` with the report in the whole-world shape, or null
 * when `slice` already stores a valid mode. `environments` may hold every system's.
 */
export function applyGatheringModeElection({ system, slice = null, environments = [] }) {
  if (isGatheringSystemMode(slice?.resolutionMode)) return null;
  const base = isPlainObject(slice) ? slice : {};
  const tasks = base.tasks;
  const { mode, counts, tie } = electGatheringMode(tasks);
  const systemId = String(system?.id ?? '');
  const owner = { systemId, systemName: stringOrNull(system?.name) ?? systemId };
  let adjustments = null;
  const context = {
    mode,
    slice: base,
    adjustments: () => (adjustments ??= indexAdjustments(environments, systemId)),
  };
  const report = emptyReport();
  const electedTasks = Array.isArray(tasks)
    ? tasks.map((task, position) => {
        if (!isPlainObject(task)) return task;
        const result = electTask(task, position, context);
        if (result.converted) report.converted.push({ ...owner, ...result.converted });
        if (result.switchedOff) report.switchedOff.push({ ...owner, ...result.switchedOff });
        return result.task;
      })
    : tasks;
  const checkEnabled = mode !== 'simple';
  report.systems.push({ ...owner, mode, checkEnabled, tie, counts });
  const check = isPlainObject(system?.gatheringCraftingCheck) ? system.gatheringCraftingCheck : {};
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
  const config = isPlainObject(data?.gatheringConfig) ? data.gatheringConfig : {};
  const slices = isPlainObject(config.systems) ? config.systems : {};
  const nextSlices = { ...slices };
  let changed = false;
  const nextSystems = systems.map((system) => {
    const id = isPlainObject(system) ? stringOrNull(system.id) : null;
    if (!id) return system;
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
