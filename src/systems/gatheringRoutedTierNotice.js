/** The GM notice for the routed tier ids pass: counts in the toast and capped plain names in the
 * console detail of each Routed set no outcome names and each outcome that names several sets.
 * Silent when there are none; a permanent warning when an outcome names several sets, which
 * refuses a roll on it, informational otherwise. Pure. */
import { composeFindingsNotice, localizeNoticeClause } from '../migration/migrationNoticeDetail.js';
import { arrayOrEmpty } from '../utils/scalars.js';

/** Each notice key, as a full literal. */
const KEYS = Object.freeze({
  Lead: 'FABRICATE.Migration.GatheringRoutedTiers.Lead',
  UnmatchedOne: 'FABRICATE.Migration.GatheringRoutedTiers.UnmatchedOne',
  UnmatchedMany: 'FABRICATE.Migration.GatheringRoutedTiers.UnmatchedMany',
  SharedOne: 'FABRICATE.Migration.GatheringRoutedTiers.SharedOne',
  SharedMany: 'FABRICATE.Migration.GatheringRoutedTiers.SharedMany',
  LeadDetail: 'FABRICATE.Migration.GatheringRoutedTiers.LeadDetail',
  UnmatchedOneDetail: 'FABRICATE.Migration.GatheringRoutedTiers.UnmatchedOneDetail',
  UnmatchedManyDetail: 'FABRICATE.Migration.GatheringRoutedTiers.UnmatchedManyDetail',
  SharedOneDetail: 'FABRICATE.Migration.GatheringRoutedTiers.SharedOneDetail',
  SharedManyDetail: 'FABRICATE.Migration.GatheringRoutedTiers.SharedManyDetail',
  SetEntry: 'FABRICATE.Migration.GatheringRoutedTiers.SetEntry',
  TierEntry: 'FABRICATE.Migration.GatheringRoutedTiers.TierEntry',
  Overflow: 'FABRICATE.Migration.GatheringRoutedTiers.Overflow',
});

/** How many entries one detail list names before "and N more". */
export const ROUTED_TIER_NOTICE_NAME_CAP = 20;

/** Each notice key's English copy, verbatim from `lang/en.json`. */
const COPY = Object.freeze({
  Lead: 'Routed gathering result sets now follow the outcomes they list, not their names.',
  UnmatchedOne: '1 result set is on no outcome, so it is never awarded.',
  UnmatchedMany: '{count} result sets are on no outcome, so they are never awarded.',
  SharedOne: '1 outcome is on several result sets, so a roll on it is refused.',
  SharedMany: '{count} outcomes are on several result sets, so rolls on them are refused.',
  LeadDetail:
    'Each outcome of a gathering check was listed on every result set named after it, so every task awards what it did.',
  UnmatchedOneDetail:
    '1 result set is named after no outcome of its gathering check, as before, and is listed on none. Open its task’s Results to list an outcome on it: {names}.',
  UnmatchedManyDetail:
    '{count} result sets are named after no outcome of their gathering check, as before, and are listed on none. Open each task’s Results to list an outcome on them: {names}.',
  SharedOneDetail:
    '1 outcome names more than one result set, as before, so a roll on it is still refused. Open its task’s Results and keep it on one set: {names}.',
  SharedManyDetail:
    '{count} outcomes name more than one result set, as before, so a roll on them is still refused. Open each task’s Results and keep each on one set: {names}.',
  SetEntry: '{set} in {task} ({system})',
  TierEntry: '{tier} in {task} ({system}): {sets}',
  Overflow: '…and {count} more',
});

function clause(localize, name, data) {
  return localizeNoticeClause(localize, KEYS[name], data, COPY[name]);
}

const counted = (name, count) => `${name}${count === 1 ? 'One' : 'Many'}`;

/** The first {@link ROUTED_TIER_NOTICE_NAME_CAP} descriptions, then "and N more". */
function cappedNames(entries, describe, localize) {
  const shown = entries.slice(0, ROUTED_TIER_NOTICE_NAME_CAP).map(describe).join('; ');
  const withheld = entries.length - ROUTED_TIER_NOTICE_NAME_CAP;
  return withheld > 0 ? `${shown} ${clause(localize, 'Overflow', { count: withheld })}` : shown;
}

/** `{ message, detail, severity }`; `message` is empty when nothing needs the GM. */
export function buildGatheringRoutedTierNotice(report, localize) {
  const unmatched = arrayOrEmpty(report?.unmatchedSets);
  const shared = arrayOrEmpty(report?.sharedTiers);
  if (unmatched.length + shared.length === 0) return { message: '', detail: '', severity: 'info' };
  const owner = (entry) => ({
    task: String(entry?.taskName || entry?.taskId || ''),
    system: String(entry?.systemName || entry?.systemId || ''),
  });
  const describeSet = (entry) =>
    clause(localize, 'SetEntry', { ...owner(entry), set: entry?.setName || entry?.setId || '' });
  const describeTier = (entry) =>
    clause(localize, 'TierEntry', {
      ...owner(entry),
      tier: entry?.tierName || entry?.tierId || '',
      sets: arrayOrEmpty(entry?.setNames).join(', '),
    });
  const finding = (name, entries, describe) => ({
    key: KEYS[counted(name, entries.length)],
    fallback: COPY[counted(name, entries.length)],
    detailKey: KEYS[`${counted(name, entries.length)}Detail`],
    detailFallback: COPY[`${counted(name, entries.length)}Detail`],
    when: entries.length > 0,
    data: { count: entries.length },
    detailData: { count: entries.length, names: cappedNames(entries, describe, localize) },
  });
  const notice = composeFindingsNotice(localize, [
    {
      key: KEYS.Lead,
      fallback: COPY.Lead,
      detailKey: KEYS.LeadDetail,
      detailFallback: COPY.LeadDetail,
      when: true,
    },
    finding('Shared', shared, describeTier),
    finding('Unmatched', unmatched, describeSet),
  ]);
  return { ...notice, severity: shared.length > 0 ? 'warn' : 'info' };
}

/** The notice copy, exposed read-only for the fallback-agreement test. */
export function gatheringRoutedTierNoticeCopy() {
  return COPY;
}
