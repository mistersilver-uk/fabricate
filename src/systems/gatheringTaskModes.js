/** Every per-task resolution mode a task may author before the system mode: the legacy four. */
export const GATHERING_TASK_MODES = Object.freeze(['straight', 'd100', 'routed', 'progressive']);

/** The modes a crafting system's gathering slice may store as `resolutionMode`. */
export const GATHERING_SYSTEM_MODES = Object.freeze(['simple', 'd100', 'routed', 'progressive']);

/** Every mode a run may record: the system modes plus `straight`, which only older runs carry. */
export const GATHERING_RUN_MODES = Object.freeze([...GATHERING_SYSTEM_MODES, 'straight']);

const TASK_MODE_SET = new Set(GATHERING_TASK_MODES);
const SYSTEM_MODE_SET = new Set(GATHERING_SYSTEM_MODES);
const RUN_MODE_SET = new Set(GATHERING_RUN_MODES);

/** Whether `mode` is one of the four legacy per-task resolution modes. */
export function isGatheringTaskMode(mode) {
  return TASK_MODE_SET.has(mode);
}

export function isGatheringSystemMode(mode) {
  return SYSTEM_MODE_SET.has(mode);
}

export function isGatheringRunMode(mode) {
  return RUN_MODE_SET.has(mode);
}

/** A task's own authored mode from before the system mode, `d100` when absent or unknown. Only the
 * election and a run that started before the world's upgrade, with no snapshot, may read it. */
export function authoredTaskMode(task) {
  return isGatheringTaskMode(task?.resolutionMode) ? task.resolutionMode : 'd100';
}

/** Whether `mode` awards without any roll: Simple with its check off, and legacy `straight`. */
export function resolvesWithoutRoll(mode) {
  return mode === 'simple' || mode === 'straight';
}
