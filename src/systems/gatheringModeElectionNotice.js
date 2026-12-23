/** The GM notice for the gathering mode election: counts in the toast, escaped and capped names in
 * the console detail. Silent unless a task was converted or switched off; a permanent warning when
 * any task was switched off, informational otherwise. Pure. */
import { composeFindingsNotice, localizeNoticeClause } from '../migration/migrationNoticeDetail.js';
import { escapeHtml } from '../utils/html.js';

const PREFIX = 'FABRICATE.Migration.GatheringSystemModes';

/** How many entries one detail list names before "and N more". */
export const GATHERING_MODE_NOTICE_NAME_CAP = 20;

/** Each key's English copy, verbatim from `lang/en.json`. */
const COPY = Object.freeze({
  Converted:
    "Fabricate moved {count} gathering task(s) onto their crafting system's d100 roll. They award the same items.",
  ConvertedDetail:
    '{count} gathering task(s) now use the d100 roll and award the same items as before: {names}. They now offer the d100 roll, show it in chat and are recorded as d100. A negative bonus typed into the roll can make a drop miss.',
  LeftoverRowsDetail:
    '{count} of these task(s) already had d100 drop rows, which are kept but switched off: {names}.',
  SwitchedOff:
    "Fabricate switched off {count} gathering task(s) that do not fit their crafting system's gathering mode.",
  SwitchedOffDetail:
    "Fabricate switched off {count} gathering task(s) that do not fit their crafting system's gathering mode, and kept everything authored on them: {names}. Rebuild or delete them in each system's gathering tasks.",
  SystemsDetail:
    'Each crafting system now has one gathering mode, the one most of its tasks used: {names}.',
  SystemEntry: '{system}: {mode}',
  SystemEntryTie: '{system}: {mode} (a tie)',
  TaskEntry: '{task} ({system})',
  SwitchedOffEntry: '{task} ({system}: {reason})',
  Overflow: '…and {count} more',
  'Reason.otherMode': 'it was made for {mode}',
  'Reason.limitedRewards': 'the system awards only some of the drops that hit',
  'Reason.gatheringModifier': 'it adds a gathering modifier to the roll',
  'Reason.environmentDropRate': 'an environment changes its drop rates',
  'Reason.choiceGroup': 'it awards a choice',
  'Reason.unsupportedResult': 'it awards something a d100 drop cannot hold',
  'Reason.emptyResults': 'it awards nothing',
  'Reason.severalResultSets': 'it has more than one result set',
  'Mode.simple': 'Simple',
  'Mode.d100': 'd100',
  'Mode.routed': 'Routed',
  'Mode.progressive': 'Progressive',
  'Mode.straight': 'Direct (no roll)',
});

function arrayOf(value) {
  return Array.isArray(value) ? value : [];
}

function clause(localize, name, data) {
  return localizeNoticeClause(localize, `${PREFIX}.${name}`, data, COPY[name]);
}

/** `value` when `group.value` has copy, else `fallback`, so no unknown key is requested. */
const known = (group, value, fallback) => (COPY[`${group}.${value}`] ? value : fallback);

/** The first {@link GATHERING_MODE_NOTICE_NAME_CAP} descriptions, then "and N more". */
function cappedNames(entries, describe, localize) {
  const shown = entries.slice(0, GATHERING_MODE_NOTICE_NAME_CAP).map(describe).join(', ');
  const withheld = entries.length - GATHERING_MODE_NOTICE_NAME_CAP;
  return withheld > 0 ? `${shown} ${clause(localize, 'Overflow', { count: withheld })}` : shown;
}

/** `{ message, detail, severity }`; `message` is empty when no task changed. */
export function buildGatheringModeElectionNotice(report, localize) {
  const systems = arrayOf(report?.systems);
  const converted = arrayOf(report?.converted);
  const leftover = converted.filter((entry) => Number(entry?.leftoverRows) > 0);
  const switchedOff = arrayOf(report?.switchedOff);
  const mode = (value) => clause(localize, `Mode.${known('Mode', value, 'd100')}`, {});
  const named = (entry) => ({
    task: escapeHtml(entry?.taskName ?? entry?.taskId),
    system: escapeHtml(entry?.systemName ?? entry?.systemId),
  });
  const describeTask = (entry) => clause(localize, 'TaskEntry', named(entry));
  const describeSwitchOff = (entry) =>
    clause(localize, 'SwitchedOffEntry', {
      ...named(entry),
      reason: clause(localize, `Reason.${known('Reason', entry?.reason, 'otherMode')}`, {
        mode: mode(entry?.mode),
      }),
    });
  const describeSystem = (entry) =>
    clause(localize, entry?.tie ? 'SystemEntryTie' : 'SystemEntry', {
      system: escapeHtml(entry?.systemName ?? entry?.systemId),
      mode: mode(entry?.mode),
    });
  const finding = (key, entries, describe, toast = true) => ({
    ...(toast && { key: `${PREFIX}.${key}`, fallback: COPY[key] }),
    detailKey: `${PREFIX}.${key}Detail`,
    detailFallback: COPY[`${key}Detail`],
    when: entries.length > 0,
    data: { count: entries.length },
    detailData: { count: entries.length, names: cappedNames(entries, describe, localize) },
  });
  const changed = converted.length + switchedOff.length > 0;
  const notice = composeFindingsNotice(localize, [
    finding('SwitchedOff', switchedOff, describeSwitchOff),
    finding('Converted', converted, describeTask),
    finding('LeftoverRows', leftover, describeTask, false),
    finding('Systems', changed ? systems : [], describeSystem, false),
  ]);
  return { ...notice, severity: switchedOff.length > 0 ? 'warn' : 'info' };
}
