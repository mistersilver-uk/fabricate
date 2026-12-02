/**
 * Which library actions, recipe overrides and recipe Check tiers name a difficulty tier, and the
 * copy the iterative tiers card and Difficulty card draw over the routed check's tiers. "Not used
 * yet" therefore holds only when nothing names the tier, so it is true before a delete.
 */
import { activeCheckEvaluation } from '../../../../../../systems/checkTarget.js';
import { difficultyField } from '../../../../../../systems/iterative/actionDifficulty.js';
import { arrayOrEmpty } from '../../../../../../utils/scalars.js';
import { formatList } from '../../../../util/foundryBridge.js';
import { localizeOr } from '../../../../util/localizeOr.js';

/** `{ actions, overrides, checkTiers }`: action labels, and counts of recipes naming `tierId`. */
export function difficultyTierUsage(tierId, { actions = [], recipes = [] } = {}) {
  const names = (difficulty) => difficulty?.tierId === tierId;
  const overridden = (recipe) =>
    arrayOrEmpty(recipe?.iterative?.actionDifficulty).some((entry) => names(entry?.difficulty));
  return {
    actions: arrayOrEmpty(actions)
      .filter((action) => names(action?.difficulty))
      .map((action) => action.label || action.id),
    overrides: arrayOrEmpty(recipes).filter(overridden).length,
    checkTiers: arrayOrEmpty(recipes).filter((recipe) => recipe?.checkTierId === tierId).length,
  };
}

// Every key is a literal, so the lang-key scans see each one.
const counted = (count, [oneKey, one], [otherKey, other]) =>
  count === 1 ? localizeOr(oneKey, one, { count }) : localizeOr(otherKey, other, { count });
const OVERRIDES = [
  ['FABRICATE.Admin.Manager.Checks.Iterative.UsageOverrideOne', '{count} recipe overrides it'],
  ['FABRICATE.Admin.Manager.Checks.Iterative.UsageOverrideOther', '{count} recipes override it'],
];
const CHECK_TIERS = [
  ['FABRICATE.Admin.Manager.Checks.Iterative.UsageCheckTierOne', '{count} recipe Check tier'],
  ['FABRICATE.Admin.Manager.Checks.Iterative.UsageCheckTierOther', '{count} recipe Check tiers'],
];

/**
 * "Used by {actions}, {n} recipes override it and {m} recipe Check tiers", or "Not used yet"; the
 * list is joined by the language's own list rule.
 */
export function tierUsageText({ actions = [], overrides = 0, checkTiers = 0 }) {
  const parts = [
    ...actions,
    ...(overrides > 0 ? [counted(overrides, ...OVERRIDES)] : []),
    ...(checkTiers > 0 ? [counted(checkTiers, ...CHECK_TIERS)] : []),
  ];
  if (parts.length === 0)
    return localizeOr('FABRICATE.Admin.Manager.Checks.Iterative.NotUsed', 'Not used yet');
  return localizeOr('FABRICATE.Admin.Manager.Checks.Iterative.UsedBy', 'Used by {list}', {
    list: formatList(parts),
  });
}

const LEADS = Object.freeze({
  target: [
    'FABRICATE.Admin.Manager.Checks.Iterative.TiersLeadTarget',
    'An action picks one of these, and its target replaces the base above. A recipe can override the pick for any of its actions.',
  ],
  dc: [
    'FABRICATE.Admin.Manager.Checks.Iterative.TiersLead',
    'An action picks one of these, and its DC replaces the base above. A recipe can override the pick for any of its actions.',
  ],
  adjustment: [
    'FABRICATE.Admin.Manager.Checks.Iterative.TiersLeadAdjustment',
    'An action picks one of these, and its adjustment replaces the base above. A recipe can override the pick for any of its actions.',
  ],
  successes: [
    'FABRICATE.Admin.Manager.Checks.Iterative.TiersLeadSuccesses',
    'An action picks one of these, and its successes replace the base above. A recipe can override the pick for any of its actions.',
  ],
});

/**
 * The tiers card's `{ title, lead, emptyText, usage }` and the Difficulty and Formula cards' leads,
 * over the staged `routed` check; `recipes()` is read per row, so the usage is current when it draws.
 */
export function difficultyTierCopy({ routed, actions = [], recipes = () => [] }) {
  const field = difficultyField(routed);
  const lead =
    field === 'dc' && activeCheckEvaluation(routed).direction === 'under' ? 'target' : field;
  const [leadKey, leadFallback] = LEADS[lead];
  return {
    tiers: {
      title: localizeOr(
        'FABRICATE.Admin.Manager.Checks.Iterative.TiersTitle',
        'Action difficulty tiers'
      ),
      lead: localizeOr(leadKey, leadFallback),
      emptyText: localizeOr(
        'FABRICATE.Admin.Manager.Checks.Iterative.TiersEmpty',
        'No difficulty tiers yet. Every action uses the base unless it sets its own.'
      ),
      usage: (tier) =>
        tierUsageText(difficultyTierUsage(tier?.id, { actions, recipes: recipes() })),
    },
    formulaLead: localizeOr(
      'FABRICATE.Admin.Manager.Checks.Iterative.FormulaLead',
      'Rolled once per session by any action that rolls the check.'
    ),
    difficultyLead: localizeOr(
      'FABRICATE.Admin.Manager.Checks.Iterative.DifficultyLead',
      'Each action is measured against the base, or against the difficulty tier it picks.'
    ),
  };
}
