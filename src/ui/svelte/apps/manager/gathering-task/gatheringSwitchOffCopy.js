/**
 * The words for a task a mode conversion switched off: its chip, the reason its switch is
 * unavailable, the editor's callout, and the task library's notice. The callout names no elected
 * mode, only the one the system uses now, so it stays true after later changes.
 */
import { localizeOr } from '../../../util/localizeOr.js';
import { modeResultsSeparate } from '../gathering-settings/gatheringModeChangeWarning.js';
import { gatheringModeLabel } from '../gatheringModeOptions.js';

/** Why the conversion switched the task off, by reason. */
const REASON_KEYS = Object.freeze({
  otherMode: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.otherMode',
  limitedRewards: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.limitedRewards',
  gatheringModifier: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.gatheringModifier',
  choiceGroup: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.choiceGroup',
  unsupportedResult: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.unsupportedResult',
  emptyResults: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.emptyResults',
  severalResultSets: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.severalResultSets',
});
// What fixes each d100 conversion reason: the drop rows d100 validates, plus what the reason needs.
const D100_NEXT_KEYS = Object.freeze({
  limitedRewards: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Next.limitedRewards',
  gatheringModifier: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Next.gatheringModifier',
  choiceGroup: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Next.choiceGroup',
  unsupportedResult: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Next.unsupportedResult',
  emptyResults: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Next.emptyResults',
  severalResultSets: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Next.severalResultSets',
});
const KEYS = Object.freeze({
  chip: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Chip',
  lead: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Lead',
  now: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Now',
  ready: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Ready',
  unused: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Unused',
  addResults: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Next.addResults',
  fitResults: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Next.fitResults',
  waitingHint: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.WaitingHint',
  readyHint: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.ReadyHint',
  noticeOne: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.NoticeOne',
  noticeMany: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.NoticeMany',
  detailOne: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.NoticeDetailOne',
  detailMany: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.NoticeDetailMany',
  showOne: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.ShowIt',
  showMany: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.ShowThem',
});
export const SWITCH_OFF_REASONS = Object.freeze(Object.keys(REASON_KEYS));
// A marker may name the per-task mode a system mode replaced, which has no card of its own.
const LEGACY_LABELS = Object.freeze({
  straight: 'FABRICATE.Admin.Manager.Environment.Tasks.Resolution.Straight',
});

const say = (key, data = null) => localizeOr(key, undefined, data);

const translate = (key) => localizeOr(key);

function modeName(mode, text = translate) {
  return LEGACY_LABELS[mode] ? text(LEGACY_LABELS[mode]) : gatheringModeLabel(mode, text);
}

export const switchedOffChipLabel = () => say(KEYS.chip);

/** Why the task is off, in one sentence, or '' for a reason this list does not name. `text(key,
 * data)` localizes, the bridge by default. */
export function switchOffReason(marker, text = say) {
  if (!Object.hasOwn(REASON_KEYS, marker?.reason ?? '')) return '';
  return text(REASON_KEYS[marker.reason], { old: modeName(marker.mode, text) });
}

/** What would fix `marker` in `mode`: d100's own step per reason, else results that fit `mode`. */
function nextStep(marker, mode, data) {
  if (marker.reason !== 'otherMode') {
    return say(mode === 'd100' ? D100_NEXT_KEYS[marker.reason] : KEYS.fitResults, data);
  }
  return say(unusedIn(marker, mode) ? KEYS.addResults : KEYS.fitResults, data);
}

// Results "kept, unused" only where the mode pair reads separate results, as the confirmation says.
const unusedIn = (marker, mode) => marker.mode !== mode && modeResultsSeparate(marker.mode, mode);

/**
 * The editor callout: what happened and the mode the system uses now, then either that the task
 * can come back (`ready`) or why it is off and what would fix it.
 */
export function switchOffCallout({ taskName = '', systemName = '', mode = '', marker, ready }) {
  const data = { task: taskName, system: systemName, mode: modeName(mode) };
  const head = [say(KEYS.lead, data), say(KEYS.now, data)];
  if (ready) return [...head, say(KEYS.ready, data)].join(' ');
  const unused = marker.reason === 'otherMode' && unusedIn(marker, mode);
  return [
    ...head,
    switchOffReason(marker),
    unused && say(KEYS.unused),
    nextStep(marker, mode, data),
  ]
    .filter(Boolean)
    .join(' ');
}

/** The hint beside the editor's switch: why it is unavailable, or that it can come back now. */
export const switchOffSwitchHint = (ready) => say(ready ? KEYS.readyHint : KEYS.waitingHint);

/** The library notice for `count` switched-off tasks, or null when there are none. */
export function switchedOffNotice(count) {
  if (!Number.isFinite(count) || count <= 0) return null;
  const one = count === 1;
  return {
    title: one ? say(KEYS.noticeOne) : say(KEYS.noticeMany, { count }),
    detail: say(one ? KEYS.detailOne : KEYS.detailMany),
    actionLabel: say(one ? KEYS.showOne : KEYS.showMany),
  };
}
