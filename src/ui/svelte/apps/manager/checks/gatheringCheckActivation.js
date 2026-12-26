/**
 * The gathering check's Active state for the Checks rail and off pane. Under a stored system mode,
 * d100 is locked on while its stored check is on, so it offers no switch; Simple's check is
 * optional, and every other mode needs its check, so an off one blocks every task and the off pane
 * and rail say so. A system with no stored mode keeps d100 locked on and every other mode
 * switchable, as before.
 */
import { localizeOr } from '../../../util/localizeOr.js';
import { gatheringModeLabel } from '../gatheringModeOptions.js';

/**
 * The lock a mode puts on the switch: `'on'` for d100, else null for a live switch. It reads the
 * stored flag, never the staged one, so staging a stored-off d100 on leaves the switch live.
 */
function lockOf(mode, stored, fromSystem) {
  return mode === 'd100' && (!fromSystem || stored) ? 'on' : null;
}

/** The blocker, off pane and rail copy of an off check that the stored mode needs. */
function blockedCopy(mode) {
  const title = localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.OffBlockedTitle');
  const detail = localizeOr(
    'FABRICATE.Admin.Manager.Checks.Gathering.OffBlockedDetail',
    undefined,
    {
      mode: gatheringModeLabel(mode, localizeOr),
    }
  );
  return {
    blocker: { title, detail },
    // The off pane's usual words say attempts succeed without a roll, which is untrue here.
    offCopy: {
      title: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.OffBlockedPaneTitle'),
      hint: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.OffBlockedPaneHint'),
    },
    // The rail's digest says what the blocker says.
    offDigest: title,
  };
}

/** The rail's switch sentence: what an attempt does with the switch as it stands. */
function switchHint({ mode, enabled, locked, fromSystem }) {
  if (mode === 'simple' && !enabled) {
    return localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SwitchOffSimple');
  }
  if (enabled || locked === 'on') {
    return localizeOr(
      mode === 'd100'
        ? 'FABRICATE.Admin.Manager.Checks.Gathering.SwitchOnD100'
        : 'FABRICATE.Admin.Manager.Checks.Gathering.SwitchOn'
    );
  }
  return fromSystem
    ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SwitchOffBlocked')
    : undefined;
}

const TRIGGERS_LEADS = Object.freeze({
  simple: 'FABRICATE.Admin.Manager.Checks.Gathering.TriggersLead',
  progressive: 'FABRICATE.Admin.Manager.Checks.Gathering.TriggersLeadProgressive',
});

/** `active` is the staged flag and `stored` the saved one, which defaults to the staged. */
export function gatheringActivation({ mode, active = true, stored = active, fromSystem = false }) {
  const enabled = active;
  const locked = lockOf(mode, stored, fromSystem);
  const simpleOff = mode === 'simple' && !enabled;
  const blocked = fromSystem && !enabled && !locked && mode !== 'simple';
  return {
    mode,
    optional: mode === 'd100' || mode === 'simple',
    enabled,
    locked,
    fromSystem,
    hint: switchHint({ mode, enabled, locked, fromSystem }),
    // The Triggers lead names the facts this mode's conditions read; d100 draws no pane lead.
    triggersLead: localizeOr(TRIGGERS_LEADS[mode] ?? TRIGGERS_LEADS.simple),
    // d100's rail tries an attempt and keeps its digest, but has no formula for a chance chart.
    odds: mode !== 'd100',
    ...(mode === 'd100' && {
      rollDigest: localizeOr('FABRICATE.Admin.Manager.Checks.Mode.StateFixedD100'),
    }),
    ...(blocked && blockedCopy(mode)),
    ...(simpleOff && {
      offCopy: {
        title: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleOffTitle'),
        hint: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleOffHint'),
      },
      offDigest: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleDigest'),
    }),
  };
}
