// What the player's gathering task row draws beyond its own fields, shared with the manager's
// player preview so the preview speaks the row's own words. `localize` is injected.
import { toPercent } from '../../util/gatheringFormat.js';

import { calloutFor } from './gatheringBlockedReasons.js';

/** The reasons the row draws as chips: until the world upgrade, Pending alone. */
function chipReasons(task) {
  const reasons = Array.isArray(task?.blockedReasons) ? task.blockedReasons : [];
  return reasons.some((reason) => reason?.code === 'GATHERING_NOT_UPGRADED')
    ? reasons.filter((reason) => reason?.code === 'GATHERING_NOT_UPGRADED')
    : reasons;
}

/**
 * One callout per blocking code, with no two of the same label. The linked-scene gate is the
 * environment's, said once above the list, so it is never a task's callout.
 */
export function taskRowCallouts(task, localize) {
  const seen = new Set();
  const out = [];
  for (const reason of chipReasons(task)) {
    const code = reason?.code;
    if (!code || code === 'SCENE_TOKEN_BLOCKED' || seen.has(code)) continue;
    seen.add(code);
    const callout = calloutFor(code, localize);
    if (out.every(({ label }) => label !== callout.label)) out.push(callout);
  }
  return out;
}

/** A Simple task's check, which only a task with no chance carries, or null. A Routed or
 *  Progressive check, graded against a `ladder`, is the inspector's alone. */
export function taskRowCheck(task) {
  if (task?.check?.ladder) return null;
  return (task?.successChance ?? null) == null && task?.check ? task.check : null;
}

/** The check strip's value: Pass / fail for a check that rolls, else No roll; '' with no check. */
export function taskRowCheckValue(task, localize) {
  const check = taskRowCheck(task);
  if (!check) return '';
  return localize(
    check.rolls === true
      ? 'FABRICATE.App.Gathering.Detail.CheckPassFail'
      : 'FABRICATE.App.Gathering.Detail.CheckNoRoll'
  );
}

/**
 * The row's spoken name: the visible name, then every state the row only draws, the callouts,
 * the chance or the check, and the lock, whose generic sentence closes it.
 */
export function taskRowAccessibleName(task, localize) {
  const successChance = task?.successChance ?? null;
  return [
    String(task?.name ?? task?.label ?? ''),
    ...taskRowCallouts(task, localize).map((callout) => callout.label),
    successChance != null &&
      localize('FABRICATE.App.Gathering.Detail.SuccessChance', { x: toPercent(successChance) }),
    taskRowCheck(task) &&
      localize('FABRICATE.App.Gathering.Detail.CheckSummary', {
        value: taskRowCheckValue(task, localize),
      }),
    task?.attemptable !== true && localize('FABRICATE.App.Gathering.Detail.Blocked'),
  ]
    .filter(Boolean)
    .join(', ');
}
