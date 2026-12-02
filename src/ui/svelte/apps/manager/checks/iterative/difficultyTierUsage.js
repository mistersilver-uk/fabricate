/**
 * Which library actions, recipe overrides and recipe Check tiers name a difficulty tier, and the
 * copy the iterative tiers card and Difficulty card draw over the routed check's tiers. "Not used
 * yet" therefore holds only when nothing names the tier, so it is true before a delete.
 */
import { difficultyField } from '../../../../../../systems/iterative/actionDifficulty.js';
import { arrayOrEmpty } from '../../../../../../utils/scalars.js';
import { localizeOr } from '../../../../util/localizeOr.js';

const KEY = 'FABRICATE.Admin.Manager.Checks.Iterative.';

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

const counted = (count, name, one, other) =>
  count === 1
    ? localizeOr(`${KEY}${name}One`, one, { count })
    : localizeOr(`${KEY}${name}Other`, other, { count });

/** "Used by {actions}, {n} recipe overrides and {m} recipe Check tiers", or "Not used yet". */
export function tierUsageText({ actions = [], overrides = 0, checkTiers = 0 }) {
  const parts = [
    ...(actions.length > 0 ? [actions.join(', ')] : []),
    ...(overrides > 0
      ? [counted(overrides, 'UsageOverride', '{count} recipe override', '{count} recipe overrides')]
      : []),
    ...(checkTiers > 0
      ? [
          counted(
            checkTiers,
            'UsageCheckTier',
            '{count} recipe Check tier',
            '{count} recipe Check tiers'
          ),
        ]
      : []),
  ];
  if (parts.length === 0) return localizeOr(`${KEY}NotUsed`, 'Not used yet');
  const list =
    parts.length === 1
      ? parts[0]
      : localizeOr(`${KEY}UsageAnd`, '{rest} and {last}', {
          rest: parts.slice(0, -1).join(', '),
          last: parts.at(-1),
        });
  return localizeOr(`${KEY}UsedBy`, 'Used by {list}', { list });
}

const LEADS = Object.freeze({
  dc: [
    'TiersLead',
    'An action picks one of these, and its DC replaces the base above. A recipe can override the pick for any of its actions.',
  ],
  adjustment: [
    'TiersLeadAdjustment',
    'An action picks one of these, and its adjustment replaces the base above. A recipe can override the pick for any of its actions.',
  ],
  successes: [
    'TiersLeadSuccesses',
    'An action picks one of these, and its successes replace the base above. A recipe can override the pick for any of its actions.',
  ],
});

/**
 * The tiers card's `{ title, lead, emptyText, usage }` and the Difficulty card's lead, over the
 * staged `routed` check; `recipes()` is read per row, so the usage is current when it draws.
 */
export function difficultyTierCopy({ routed, actions = [], recipes = () => [] }) {
  const [leadKey, leadFallback] = LEADS[difficultyField(routed)];
  return {
    tiers: {
      title: localizeOr(`${KEY}TiersTitle`, 'Action difficulty tiers'),
      lead: localizeOr(`${KEY}${leadKey}`, leadFallback),
      emptyText: localizeOr(
        `${KEY}TiersEmpty`,
        'No difficulty tiers yet. Every action uses the base unless it sets its own.'
      ),
      usage: (tier) =>
        tierUsageText(difficultyTierUsage(tier?.id, { actions, recipes: recipes() })),
    },
    difficultyLead: localizeOr(
      `${KEY}DifficultyLead`,
      'Each action is measured against the base, or against the difficulty tier it picks.'
    ),
  };
}
