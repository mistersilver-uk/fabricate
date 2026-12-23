/** Every gathering task resolution mode: the one list behind each "all four modes" check. */
export const GATHERING_TASK_MODES = Object.freeze(['straight', 'd100', 'routed', 'progressive']);

const TASK_MODE_SET = new Set(GATHERING_TASK_MODES);

/** Whether `mode` is one of the four task resolution modes. */
export function isGatheringTaskMode(mode) {
  return TASK_MODE_SET.has(mode);
}
