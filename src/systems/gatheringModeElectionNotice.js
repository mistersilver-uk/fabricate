/** The GM notice for the gathering mode election: counts of active tasks in the toast, the
 * conversions only when nothing was switched off, and plain capped names in the console detail.
 * Silent unless an active task was converted or switched off; a permanent warning when one was
 * switched off, informational otherwise. Mode names and switch-off reasons are the task editor's
 * own keys, so every surface words them alike. Pure. */
import { composeFindingsNotice, localizeNoticeClause } from '../migration/migrationNoticeDetail.js';
import { arrayOrEmpty } from '../utils/scalars.js';

const PREFIX = 'FABRICATE.Migration.GatheringSystemModes';

/** How many entries one detail list names before "and N more". */
export const GATHERING_MODE_NOTICE_NAME_CAP = 20;

/** Each notice key's English copy, verbatim from `lang/en.json`. */
const COPY = Object.freeze({
  Lead: 'Each crafting system now has one gathering mode.',
  SwitchedOffOne:
    '1 task made for another mode was switched off; players can’t use it until you switch it back on.',
  SwitchedOffMany:
    '{count} tasks made for another mode were switched off; players can’t use them until you switch them back on.',
  ConvertedOne: '1 gathering task now uses the d100 roll and awards the same items.',
  ConvertedMany: '{count} gathering tasks now use the d100 roll and award the same items.',
  SystemsDetail:
    'Each crafting system with tasks took the gathering mode most of its tasks used: {names}.',
  SwitchedOffOneDetail:
    '1 gathering task made for another mode was switched off and keeps everything authored on it. In that system’s gathering tasks, choose Show it, open the task to see why, then switch it back on. {names}',
  SwitchedOffManyDetail:
    '{count} gathering tasks made for another mode were switched off and keep everything authored on them. In that system’s gathering tasks, choose Show them, open a task to see why, then switch it back on. {names}',
  ConvertedOneDetail:
    '1 gathering task now uses the d100 roll and awards the same items as before: {names}. Its result is recorded as a d100 roll. A task with no wait now asks its player for the d100 roll, which shows in chat; a bonus typed into it also changes the chance of events, and a negative one can make a drop miss.',
  ConvertedManyDetail:
    '{count} gathering tasks now use the d100 roll and award the same items as before: {names}. Their results are recorded as d100 rolls. A task with no wait now asks its player for the d100 roll, which shows in chat; a bonus typed into it also changes the chance of events, and a negative one can make a drop miss.',
  LeftoverRowsOneDetail:
    '1 of these tasks already had d100 drop rows, which are kept but turned off: {names}.',
  LeftoverRowsManyDetail:
    '{count} of these tasks already had d100 drop rows, which are kept but turned off: {names}.',
  SystemEntry: '{system} ({mode})',
  SystemEntryTie: '{system} ({mode}, a tie)',
  TaskEntry: '{task} ({system})',
  TaskEntryInactive: '{task} ({system}, already inactive)',
  SwitchedOffEntry: '{task} ({system}): {reason}',
  SwitchedOffEntryInactive: '{task} ({system}, already inactive): {reason}',
  Overflow: '…and {count} more',
});

/** Each mode's name: its card label, or the editor's label for the retired `straight`. */
const MODE_NAMES = Object.freeze({
  simple: ['FABRICATE.Admin.Manager.GatheringMode.Simple.Label', 'Simple'],
  d100: ['FABRICATE.Admin.Manager.GatheringMode.D100.Label', 'd100 roll'],
  routed: ['FABRICATE.Admin.Manager.GatheringMode.Routed.Label', 'Routed by check'],
  progressive: ['FABRICATE.Admin.Manager.GatheringMode.Progressive.Label', 'Progressive'],
  straight: ['FABRICATE.Admin.Manager.Environment.Tasks.Resolution.Straight', 'Direct'],
});

/** Each switch-off reason: the editor callout's key and sentence, naming the task's own mode. */
const REASONS = Object.freeze({
  otherMode: [
    'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.otherMode',
    'It was authored for {old}.',
  ],
  limitedRewards: [
    'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.limitedRewards',
    'It awarded every item with no roll, and d100 awards only the drops its reward rule allows, so converting it would have changed what players get.',
  ],
  gatheringModifier: [
    'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.gatheringModifier',
    'Its gathering modifier lowers the d100 roll, so a converted drop could have missed.',
  ],
  choiceGroup: [
    'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.choiceGroup',
    'Its results offer a choice of rewards, which a drop row can’t hold.',
  ],
  unsupportedResult: [
    'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.unsupportedResult',
    'One of its results is a kind a drop row can’t hold.',
  ],
  emptyResults: [
    'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.emptyResults',
    'It had no results to convert.',
  ],
  severalResultSets: [
    'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.severalResultSets',
    'It has more than one result set, and one drop table can’t keep them apart.',
  ],
});

function clause(localize, name, data) {
  return localizeNoticeClause(localize, `${PREFIX}.${name}`, data, COPY[name]);
}

const counted = (name, count) => `${name}${count === 1 ? 'One' : 'Many'}`;

function modeName(localize, mode) {
  const [key, fallback] = MODE_NAMES[Object.hasOwn(MODE_NAMES, mode ?? '') ? mode : 'd100'];
  return localizeNoticeClause(localize, key, {}, fallback);
}

function reasonText(localize, entry) {
  const reason = Object.hasOwn(REASONS, entry?.reason ?? '') ? entry.reason : 'otherMode';
  const [key, fallback] = REASONS[reason];
  return localizeNoticeClause(localize, key, { old: modeName(localize, entry?.mode) }, fallback);
}

/** The first {@link GATHERING_MODE_NOTICE_NAME_CAP} descriptions, then "and N more". */
function cappedNames(entries, describe, localize, separator = ', ') {
  const shown = entries.slice(0, GATHERING_MODE_NOTICE_NAME_CAP).map(describe).join(separator);
  const withheld = entries.length - GATHERING_MODE_NOTICE_NAME_CAP;
  return withheld > 0 ? `${shown} ${clause(localize, 'Overflow', { count: withheld })}` : shown;
}

const hasTasks = (entry) => Object.values(entry?.counts ?? {}).some((count) => count > 0);

/** `{ message, detail, severity }`; `message` is empty when no active task changed. */
export function buildGatheringModeElectionNotice(report, localize) {
  const converted = arrayOrEmpty(report?.converted);
  const switchedOff = arrayOrEmpty(report?.switchedOff);
  const active = (entries) => entries.filter((entry) => entry?.wasEnabled !== false).length;
  const named = (entry) => ({
    task: String(entry?.taskName ?? entry?.taskId ?? ''),
    system: String(entry?.systemName ?? entry?.systemId ?? ''),
  });
  const inactive = (entry, name) => (entry?.wasEnabled === false ? `${name}Inactive` : name);
  const describeTask = (entry) => clause(localize, inactive(entry, 'TaskEntry'), named(entry));
  const describeSwitchOff = (entry) =>
    clause(localize, inactive(entry, 'SwitchedOffEntry'), {
      ...named(entry),
      reason: reasonText(localize, entry),
    });
  const describeSystem = (entry) =>
    clause(localize, entry?.tie ? 'SystemEntryTie' : 'SystemEntry', {
      system: String(entry?.systemName ?? entry?.systemId ?? ''),
      mode: modeName(localize, entry?.mode),
    });
  const finding = (key, entries, describe, { toastCount = 0, separator } = {}) => ({
    ...(toastCount > 0 && {
      key: `${PREFIX}.${counted(key, toastCount)}`,
      fallback: COPY[counted(key, toastCount)],
    }),
    detailKey: `${PREFIX}.${counted(key, entries.length)}Detail`,
    detailFallback: COPY[`${counted(key, entries.length)}Detail`],
    when: entries.length > 0,
    data: { count: toastCount },
    detailData: {
      count: entries.length,
      names: cappedNames(entries, describe, localize, separator),
    },
  });
  const systems = arrayOrEmpty(report?.systems).filter(hasTasks);
  const told = active(switchedOff) + active(converted) > 0;
  const notice = composeFindingsNotice(localize, [
    {
      key: `${PREFIX}.Lead`,
      fallback: COPY.Lead,
      detailKey: `${PREFIX}.SystemsDetail`,
      detailFallback: COPY.SystemsDetail,
      when: told,
      detailData: { names: cappedNames(systems, describeSystem, localize) },
    },
    finding('SwitchedOff', switchedOff, describeSwitchOff, {
      toastCount: active(switchedOff),
      separator: ' ',
    }),
    // A conversion needs no action, so the toast names it only when nothing was switched off.
    finding('Converted', converted, describeTask, {
      toastCount: active(switchedOff) > 0 ? 0 : active(converted),
    }),
    finding(
      'LeftoverRows',
      converted.filter((entry) => Number(entry?.leftoverRows) > 0),
      describeTask
    ),
  ]);
  if (!told) return { message: '', detail: '', severity: 'info' };
  return { ...notice, severity: active(switchedOff) > 0 ? 'warn' : 'info' };
}
