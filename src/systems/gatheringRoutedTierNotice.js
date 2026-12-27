/** The GM notice for the routed tier ids pass: counts in the toast and capped plain names in the
 * console detail of each Routed set named after no outcome and each outcome several sets are
 * named after. Silent when there are none; a permanent warning when an outcome is assigned to
 * several sets, which refuses a roll on it, informational otherwise. Pure. */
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
  Lead: 'Routed gathering now awards by assigned outcome, not by set name.',
  UnmatchedOne: '1 result set has no outcome assigned, so it is never awarded.',
  UnmatchedMany: '{count} result sets have no outcome assigned, so they are never awarded.',
  SharedOne: '1 outcome is assigned to several result sets, so a roll on it is refused.',
  SharedMany: '{count} outcomes are assigned to several result sets, so a roll on them is refused.',
  LeadDetail:
    'Each check outcome was assigned to every result set named after it, so every task awards what it did before.',
  UnmatchedOneDetail:
    '1 result set is named after no outcome of its gathering check, so it has no outcome assigned and is never awarded. Open its task’s Results and assign an outcome to it: {names}.',
  UnmatchedManyDetail:
    '{count} result sets are named after no outcome of their gathering check, so they have no outcome assigned and are never awarded. Open each task’s Results and assign an outcome to each: {names}.',
  SharedOneDetail:
    '1 outcome had several result sets named after it, so it is assigned to all of them and a roll on it is still refused. Open its task’s Results and assign it to one set only: {names}.',
  SharedManyDetail:
    '{count} outcomes had several result sets named after them, so each is assigned to all of them and a roll on them is still refused. Open each task’s Results and assign each to one set only: {names}.',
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
