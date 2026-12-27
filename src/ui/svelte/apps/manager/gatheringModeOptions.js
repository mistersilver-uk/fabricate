/**
 * The gathering system modes as option cards, in `GATHERING_SYSTEM_MODES` order: each mode's
 * icon, label, description and "Changes:" line, keyed for `lang/en.json`. Every surface that
 * names a gathering system mode reads its words here.
 */
import { GATHERING_SYSTEM_MODES } from '../../../../systems/gatheringTaskModes.js';
import { fill } from '../../../../utils/fillPlaceholders.js';

const COPY = Object.freeze({
  simple: {
    icon: 'fas fa-dice',
    labelKey: 'FABRICATE.Admin.Manager.GatheringMode.Simple.Label',
    descKey: 'FABRICATE.Admin.Manager.GatheringMode.Simple.Description',
    changesKey: 'FABRICATE.Admin.Manager.GatheringMode.Simple.Changes',
  },
  d100: {
    icon: 'fas fa-dice-d20',
    labelKey: 'FABRICATE.Admin.Manager.GatheringMode.D100.Label',
    descKey: 'FABRICATE.Admin.Manager.GatheringMode.D100.Description',
    changesKey: 'FABRICATE.Admin.Manager.GatheringMode.D100.Changes',
  },
  routed: {
    icon: 'fas fa-code-branch',
    labelKey: 'FABRICATE.Admin.Manager.GatheringMode.Routed.Label',
    descKey: 'FABRICATE.Admin.Manager.GatheringMode.Routed.Description',
    changesKey: 'FABRICATE.Admin.Manager.GatheringMode.Routed.Changes',
  },
  progressive: {
    icon: 'fas fa-bars-progress',
    labelKey: 'FABRICATE.Admin.Manager.GatheringMode.Progressive.Label',
    descKey: 'FABRICATE.Admin.Manager.GatheringMode.Progressive.Description',
    changesKey: 'FABRICATE.Admin.Manager.GatheringMode.Progressive.Changes',
  },
});

export const gatheringModeOptions = Object.freeze(
  GATHERING_SYSTEM_MODES.map((value) => Object.freeze({ value, ...COPY[value] }))
);

/** The mode's icon, the same on its card, its check's callout and a task's results tab. */
export function gatheringModeIcon(mode) {
  return gatheringModeOptions.find(({ value }) => value === mode)?.icon;
}

/** The cards' options as final text: label, description, and the "Changes:" line as `example`. */
export function localizeGatheringModeOptions(text) {
  const line = text('FABRICATE.Admin.Manager.GatheringMode.ChangesLine');
  return gatheringModeOptions.map((option) => ({
    value: option.value,
    icon: option.icon,
    label: text(option.labelKey),
    description: text(option.descKey),
    example: fill(line, { changes: text(option.changesKey) }),
  }));
}

/** The mode's label, or the token itself for a mode the list does not offer. */
export function gatheringModeLabel(mode, text) {
  const option = gatheringModeOptions.find((candidate) => candidate.value === mode);
  return option ? text(option.labelKey) : String(mode ?? '');
}
