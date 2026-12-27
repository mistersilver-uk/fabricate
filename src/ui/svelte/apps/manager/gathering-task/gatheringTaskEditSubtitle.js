/**
 * The gathering task editor's header subline: the task's duration as the engine reads it, its
 * stamina cost while the system spends stamina, and its mode's count, such as
 * "2 hr · 4 stamina · 5 drop rules".
 */
import { taskModeCountLabel, taskStaminaLabel } from '../gatheringTasksBrowserModel.js';

import { readTaskDuration } from './gatheringTaskDurationModel.js';

/** Null with no task, so the header keeps the editor's own sentence. */
export function gatheringTaskEditSubtitle(task, studio) {
  if (!task) return null;
  return [
    readTaskDuration(task.timeRequirement).label,
    ...(studio?.staminaOn ? [taskStaminaLabel(task)] : []),
    taskModeCountLabel(task, studio?.mode, studio),
  ].join(' · ');
}
