/**
 * The Sessions screen's reads, as pure functions: the library's live supply policy, each
 * character's sessions at the roster's world time plus the GM's unsaved change, the table search,
 * and the mode sentences. Every key is a literal, because `lang-keys-no-orphans` cannot see a built one.
 */
import {
  readSupplyEntry,
  readSupplyPolicy,
  supplyView,
} from '../../../../../systems/iterative/sessionSupply.js';
import {
  normalizeSessionSupply,
  SESSION_SUPPLY_DEFAULTS,
} from '../../../../../systems/normalize/iterativeSessionSupply.js';
import { durationToSeconds } from '../../../../presenters/runJournalActions.js';
import { interpolate } from '../checks/checksCopy.js';

/** The modes whose characters the GM grants sessions to, so the table's rows are editable. */
export const GRANTED_SESSION_MODES = Object.freeze(['gm', 'both']);
/** The modes whose characters gain sessions from game time, so the Game time well is live. */
export const TIMED_SESSION_MODES = Object.freeze(['time', 'both']);

/**
 * `{ readable, fields, policy }`: whether the policy can be read, the six fields the controls
 * show (the defaults while none is authored) and the policy every count is read under.
 */
export function sessionsPolicy(library) {
  const policy = readSupplyPolicy(library, durationToSeconds);
  if (!policy.readable) return { readable: false, fields: null, policy };
  const fields = normalizeSessionSupply(library?.sessionSupply) ?? { ...SESSION_SUPPLY_DEFAULTS };
  return { readable: true, fields, policy };
}

/** The sessions a character holds at `now`: accrued under a limit, else the stored count. */
export function effectiveSessions(row, policy, now) {
  const view = supplyView(row.entry, policy, now, row.derived);
  return view.available ?? readSupplyEntry(row.entry, policy).available;
}

/** Each roster row with `effective`, its unsaved `delta`, the `count` drawn and `dirty`. */
export function sessionRows(roster, policy, deltas = {}) {
  return roster.rows.map((row) => {
    const effective = effectiveSessions(row, policy, roster.now);
    const delta = deltas[row.actorId] ?? 0;
    return { ...row, effective, delta, count: Math.max(0, effective + delta), dirty: delta !== 0 };
  });
}

/** The rows whose character or player name holds `term`, ignoring case and surrounding space. */
export function searchSessionRows(rows, term) {
  const needle = String(term ?? '')
    .trim()
    .toLowerCase();
  if (needle === '') return rows;
  return rows.filter((row) =>
    [row.name, row.playerName].some((name) => name.toLowerCase().includes(needle))
  );
}

/** "hour", "hours", "day" or "days" for `count` of `unit`. */
function unitWord(unit, count, text) {
  if (unit === 'days') {
    return count === 1
      ? text('FABRICATE.Admin.Manager.Iterative.Sessions.UnitDay', 'day')
      : text('FABRICATE.Admin.Manager.Iterative.Sessions.UnitDays', 'days');
  }
  return count === 1
    ? text('FABRICATE.Admin.Manager.Iterative.Sessions.UnitHour', 'hour')
    : text('FABRICATE.Admin.Manager.Iterative.Sessions.UnitHours', 'hours');
}

/** The sentence under the source switch, saying what the chosen mode does. */
export function sessionsModeSummary(fields, text) {
  const values = {
    every: fields.every,
    unit: unitWord(fields.unit, fields.every, text),
    bankLimit: fields.bankLimit,
  };
  const banked = fields.bankLimited;
  const sentences = {
    none: () =>
      text(
        'FABRICATE.Admin.Manager.Iterative.Sessions.SummaryNone',
        'Characters can complete as many sessions as they like.'
      ),
    gm: () =>
      text(
        'FABRICATE.Admin.Manager.Iterative.Sessions.SummaryGm',
        'Characters only get sessions when you grant them.'
      ),
    time: () =>
      banked
        ? text(
            'FABRICATE.Admin.Manager.Iterative.Sessions.SummaryTimeBanked',
            'Each character gains 1 session every {every} {unit} of game time, and can bank up to {bankLimit}.'
          )
        : text(
            'FABRICATE.Admin.Manager.Iterative.Sessions.SummaryTime',
            'Each character gains 1 session every {every} {unit} of game time.'
          ),
    both: () =>
      banked
        ? text(
            'FABRICATE.Admin.Manager.Iterative.Sessions.SummaryBothBanked',
            'Each character gains 1 session every {every} {unit} of game time (banking up to {bankLimit}), and you can grant more.'
          )
        : text(
            'FABRICATE.Admin.Manager.Iterative.Sessions.SummaryBoth',
            'Each character gains 1 session every {every} {unit} of game time, and you can grant more.'
          ),
  };
  return interpolate((sentences[fields.mode] ?? sentences.none)(), values);
}

/** The table's note on what the mode lets the GM do with a character's count. */
export function sessionsModeNote(mode, text) {
  if (GRANTED_SESSION_MODES.includes(mode)) {
    return text(
      'FABRICATE.Admin.Manager.Iterative.Sessions.NoteGranted',
      'Adjust any character’s sessions, then save. Adding can go past the bank limit.'
    );
  }
  if (mode === 'time') {
    return text(
      'FABRICATE.Admin.Manager.Iterative.Sessions.NoteTime',
      'Sessions come only from game time. Switch to GM grants or Both to change them by hand.'
    );
  }
  return text(
    'FABRICATE.Admin.Manager.Iterative.Sessions.NoteNone',
    'Sessions aren’t limited, so there’s nothing to track.'
  );
}
