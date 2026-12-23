/** The GM notice for the gathering mode election: counts of active tasks in the toast, escaped and
 * capped names in the console detail. Silent unless an active task was converted or switched off;
 * a permanent warning when one was switched off, informational otherwise. Pure. */
import { composeFindingsNotice, localizeNoticeClause } from '../migration/migrationNoticeDetail.js';
import { escapeHtml } from '../utils/html.js';
import { arrayOrEmpty } from '../utils/scalars.js';

const PREFIX = 'FABRICATE.Migration.GatheringSystemModes';

/** How many entries one detail list names before "and N more". */
export const GATHERING_MODE_NOTICE_NAME_CAP = 20;

/** Each key's English copy, verbatim from `lang/en.json`. */
const COPY = Object.freeze({
  Converted:
    "Fabricate moved {count} gathering task(s) onto their crafting system's d100 roll. They award the same items.",
  ConvertedDetail:
    '{count} gathering task(s) now use the d100 roll and award the same items as before: {names}. Their result is recorded as a d100 roll. A task with no wait now asks its player for the d100 roll, which shows in chat; a bonus typed into it also changes the chance of events, and a negative one can make a drop miss.',
  LeftoverRowsDetail:
    '{count} of these task(s) already had d100 drop rows, which are kept but switched off: {names}.',
  SwitchedOff:
    "Fabricate switched off {count} gathering task(s) that do not fit their crafting system's gathering mode.",
  SwitchedOffDetail:
    "Fabricate switched off {count} gathering task(s) that do not fit their crafting system's gathering mode, and kept everything authored on them: {names}. Rebuild or delete them in each system's gathering tasks.",
  SystemsDetail:
    'Each crafting system with tasks now has one gathering mode, the one most of its tasks used: {names}.',
  SystemEntry: '{system} ({mode})',
  SystemEntryTie: '{system} ({mode}, a tie)',
  TaskEntry: '{task} ({system})',
  TaskEntryInactive: '{task} ({system}, already inactive)',
  SwitchedOffEntry: '{task} ({system}: {reason})',
  SwitchedOffEntryInactive: '{task} ({system}: {reason}; already inactive)',
  Overflow: '…and {count} more',
  'Reason.otherMode': 'it was made for {mode}',
  'Reason.limitedRewards': "the system's reward rule would award fewer of its results",
  'Reason.gatheringModifier': 'its gathering modifier lowers the roll',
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

const hasTasks = (entry) => Object.values(entry?.counts ?? {}).some((count) => count > 0);

/** `{ message, detail, severity }`; `message` is empty when no active task changed. */
export function buildGatheringModeElectionNotice(report, localize) {
  const converted = arrayOrEmpty(report?.converted);
  const switchedOff = arrayOrEmpty(report?.switchedOff);
  const active = (entries) => entries.filter((entry) => entry?.wasEnabled !== false).length;
  const mode = (value) => clause(localize, `Mode.${known('Mode', value, 'd100')}`, {});
  const named = (entry) => ({
    task: escapeHtml(entry?.taskName ?? entry?.taskId),
    system: escapeHtml(entry?.systemName ?? entry?.systemId),
  });
  const inactive = (entry, name) => (entry?.wasEnabled === false ? `${name}Inactive` : name);
  const describeTask = (entry) => clause(localize, inactive(entry, 'TaskEntry'), named(entry));
  const describeSwitchOff = (entry) =>
    clause(localize, inactive(entry, 'SwitchedOffEntry'), {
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
  const finding = (key, entries, describe, toastCount = 0) => ({
    ...(toastCount > 0 && { key: `${PREFIX}.${key}`, fallback: COPY[key] }),
    detailKey: `${PREFIX}.${key}Detail`,
    detailFallback: COPY[`${key}Detail`],
    when: entries.length > 0,
    data: { count: toastCount },
    detailData: { count: entries.length, names: cappedNames(entries, describe, localize) },
  });
  const systems = arrayOrEmpty(report?.systems).filter(hasTasks);
  const notice = composeFindingsNotice(localize, [
    finding('SwitchedOff', switchedOff, describeSwitchOff, active(switchedOff)),
    finding('Converted', converted, describeTask, active(converted)),
    finding(
      'LeftoverRows',
      converted.filter((entry) => Number(entry?.leftoverRows) > 0),
      describeTask
    ),
    finding('Systems', systems, describeSystem),
  ]);
  return { ...notice, severity: active(switchedOff) > 0 ? 'warn' : 'info' };
}
