/**
 * The gathering check's Active state for the Checks rail and off pane. Under a stored system mode,
 * d100 is locked on while its stored check is on and Simple is locked off, so neither offers a
 * switch; an off check the mode needs blocks every task, and the off pane and rail say so. A
 * system with no stored mode keeps d100 locked on and every other mode switchable, as before.
 */
import { localizeOr } from '../../../util/localizeOr.js';
import { gatheringModeLabel } from '../gatheringModeOptions.js';

/**
 * The lock a mode puts on the switch: `'on'`, `'off'` or null for a live switch. It reads the
 * stored flag, never the staged one, so staging a stored-off d100 on leaves the switch live.
 */
function lockOf(mode, stored, fromSystem) {
  if (mode === 'd100') return !fromSystem || stored ? 'on' : null;
  return fromSystem && mode === 'simple' ? 'off' : null;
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
  if (locked === 'off')
    return localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SwitchOffSimple');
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

/** `active` is the staged flag and `stored` the saved one, which defaults to the staged. */
export function gatheringActivation({ mode, active = true, stored = active, fromSystem = false }) {
  const enabled = mode !== 'simple' && active;
  const locked = lockOf(mode, stored, fromSystem);
  const blocked = fromSystem && !enabled && !locked;
  return {
    mode,
    optional: mode === 'd100',
    enabled,
    locked,
    fromSystem,
    hint: switchHint({ mode, enabled, locked, fromSystem }),
    // d100 has no formula and Simple rolls nothing, so neither rail draws a preview panel; d100
    // also has no digest, while Simple's says it has no roll.
    previews: mode !== 'd100' && mode !== 'simple',
    digest: mode !== 'd100',
    ...(blocked && blockedCopy(mode)),
    // Simple's locked-off check has no roll, which is all the rail's digest says of it.
    ...(locked === 'off' && {
      offDigest: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleDigest'),
    }),
  };
}
