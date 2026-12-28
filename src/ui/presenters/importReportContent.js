/**
 * Pure assembly of the post-import reference report (Q4). Foundry-free: takes the
 * import `summary` plus an injected `localize(key, data?)` and returns a plain
 * data structure (headline, per-kind grouped reported rows, handled counts,
 * empty-state flag). The DialogV2 in the app shell only renders this output (and
 * owns HTML-escaping); keeping assembly pure makes it unit-testable without a
 * smoke run.
 */

import {
  gatheringRuleName,
  gatheringRuleValueName,
} from '../../systems/gatheringSystemRulesNotice.js';
import { switchOffReason } from '../svelte/apps/manager/gathering-task/gatheringSwitchOffCopy.js';

const L = 'FABRICATE.Admin.ImportReport';

/** Stable display order for reference kinds. */
const KIND_ORDER = [
  'sourceItem',
  'scene',
  'sceneRegion',
  'macro',
  'dropRowItem',
  'componentLink',
  'taskLink',
  'eventLink',
  'recipeItem',
];

/**
 * @param {object} summary - CompendiumImporter summary (`unresolvedReferences[]`)
 * @param {(key: string, data?: object) => string} localize
 * @returns {{
 *   title: string,
 *   headline: string,
 *   hasReported: boolean,
 *   reportedCount: number,
 *   handledCount: number,
 *   emptyStateLabel: string,
 *   groups: Array<{ kind: string, kindLabel: string, issueLabel: string, count: number, rows: Array<object> }>,
 *   changedCount: number,
 *   changedGroups: Array<object>,
 *   changedHeading: string,
 *   handledLine: string
 * }}
 *
 * A `changed` reference, a gathering task the import converted, is told in `changedGroups` and
 * needs no attention. A row whose reference is a sentence, not an id, carries `sentence: true`.
 */
export function buildImportReportContent(summary, localize) {
  const t = typeof localize === 'function' ? localize : (key) => key;
  const references = Array.isArray(summary?.unresolvedReferences)
    ? summary.unresolvedReferences
    : [];

  const reported = references.filter((ref) => ref.disposition === 'reported');
  const changed = references.filter((ref) => ref.disposition === 'changed');
  const handled = references.filter(
    (ref) => ref.disposition !== 'reported' && ref.disposition !== 'changed'
  );
  const groups = groupReferences(reported, t);
  const changedGroups = groupReferences(changed, t);

  const reportedCount = reported.length;
  const handledCount = handled.length;
  const hasReported = reportedCount > 0;

  const headline = hasReported
    ? t(`${L}.HeadlineNeedsAttention`, { count: reportedCount })
    : t(`${L}.HeadlineAllResolved`);

  return {
    title: t(`${L}.Title`),
    headline,
    hasReported,
    reportedCount,
    handledCount,
    emptyStateLabel: t(`${L}.EmptyState`),
    groups,
    changedCount: changed.length,
    changedGroups,
    changedHeading: t(`${L}.ChangedHeading`),
    handledLine: t(`${L}.HandledLine`, { count: handledCount }),
  };
}

/** The references grouped by kind, in the stable kind order, each row localized. */
function groupReferences(references, t) {
  const groupsByKind = new Map();
  for (const ref of references) {
    const kind = ref.kind || 'unknown';
    if (!groupsByKind.has(kind)) groupsByKind.set(kind, []);
    // Every grouped row is a `reported` ref, so a per-row disposition label
    // would be a zero-information repeat under a headline that already says so —
    // it is intentionally omitted here.
    const sentence = gatheringSentence(ref, t);
    groupsByKind.get(kind).push({
      ownerType: ref.ownerType || '',
      ownerTypeLabel: t(`${L}.OwnerType.${ref.ownerType || 'unknown'}`),
      ownerName: ref.ownerName || '',
      referenceValue: sentence || ref.referenceValue || '',
      ...(sentence && { sentence: true }),
    });
  }

  const orderedKinds = [
    ...KIND_ORDER.filter((kind) => groupsByKind.has(kind)),
    ...[...groupsByKind.keys()].filter((kind) => !KIND_ORDER.includes(kind)),
  ];

  return orderedKinds.map((kind) => {
    const rows = groupsByKind.get(kind);
    return {
      kind,
      kindLabel: t(`${L}.Kind.${kind}`),
      issueLabel: t(`${L}.Issue.${kind}`),
      count: rows.length,
      rows,
    };
  });
}

/** A gathering mode report row as a sentence, its reason in the task editor's words; '' otherwise. */
function gatheringSentence(ref, t) {
  if (ref.kind === 'gatheringTaskConverted') return t(`${L}.Gathering.Converted`);
  if (ref.kind === 'gatheringRoutedSetUnmatched') {
    return t(`${L}.Gathering.RoutedSetUnmatched`, { set: ref.routedSet ?? '' });
  }
  if (ref.kind === 'gatheringRoutedTierShared') {
    return t(`${L}.Gathering.RoutedTierShared`, {
      tier: ref.routedTier ?? '',
      sets: ref.routedSets ?? '',
    });
  }
  if (ref.kind === 'gatheringRuleSettled') {
    const { rule, from, to } = ref.settledRule ?? {};
    return t(`${L}.Gathering.RuleSettled`, {
      rule: gatheringRuleName(t, rule),
      from: gatheringRuleValueName(t, rule, from),
      to: gatheringRuleValueName(t, rule, to),
    });
  }
  if (!ref.modeSwitchOff) return '';
  return t(`${L}.Gathering.SwitchedOff`, { reason: switchOffReason(ref.modeSwitchOff, t) });
}
