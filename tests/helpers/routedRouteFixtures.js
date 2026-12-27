/**
 * One table of Routed gathering cases that every reader of a tier's sets is checked against: the
 * router, Save, the task inspector, the Results tab's tier list, the Journal's tier ladder and the
 * engine. Each case is a task stored by name, which the `1.39.0` pass gives ids, and its route is
 * the one names gave, so every reader is also checked to route by ids as names did. Each case
 * names its task's sets, the final tier as `{ id, name, success }`, the failure
 * result policy, and the route: its status, its refusal code, the sets it carries and the sets
 * the tier names.
 */

import { applyGatheringRoutedTierIds } from '../../src/migration/migrateGatheringRoutedTierIds.js';

const result = (id) => ({ id: `${id}-result`, componentId: 'cmp-moss', quantity: 1 });
const set = (id, name, extra = {}) => ({ id, name, results: [result(id)], ...extra });

const RICH = set('set-rich', 'Rich');
const RICH_TOO = set('set-rich-too', ' RICH ');
const POOR = set('set-poor', ' poor ');
const POOR_TOO = set('set-poor-too', 'Poor');
const BLANK = set('set-blank', '');
// A Failure set is no tier's set, whatever its name.
const FAILURE_NAMED_RICH = set('set-failure', 'Rich', { role: 'failure' });

const RICH_TIER = { id: 'tier-rich', name: 'Rich', success: true };
const POOR_TIER = { id: 'tier-poor', name: 'Poor', success: false };

export const ROUTED_ROUTE_CASES = Object.freeze([
  {
    name: 'a success tier naming one set',
    groups: [RICH, POOR, FAILURE_NAMED_RICH],
    tier: RICH_TIER,
    policy: 'perRecord',
    route: { status: 'succeeded', groups: ['set-rich'], matched: ['set-rich'] },
  },
  {
    name: 'a success tier naming none',
    groups: [POOR],
    tier: { id: 'tier-bountiful', name: 'Bountiful', success: true },
    policy: 'perRecord',
    route: { status: 'refused', code: 'ROUTED_TIER_UNROUTED', groups: [], matched: [] },
  },
  {
    name: 'a success tier naming two sets',
    groups: [RICH, RICH_TOO],
    tier: RICH_TIER,
    policy: 'perRecord',
    route: {
      status: 'refused',
      code: 'ROUTED_TIER_AMBIGUOUS',
      groups: [],
      matched: ['set-rich', 'set-rich-too'],
    },
  },
  {
    name: 'a failing tier naming one set, results on failure on',
    groups: [RICH, POOR],
    tier: POOR_TIER,
    policy: 'perRecord',
    route: { status: 'failed', groups: ['set-poor'], matched: ['set-poor'] },
  },
  {
    name: 'a failing tier naming one set, results on failure off',
    groups: [RICH, POOR],
    tier: POOR_TIER,
    policy: 'never',
    route: { status: 'failed', groups: ['set-poor'], matched: ['set-poor'] },
  },
  {
    name: 'a failing tier naming none',
    groups: [RICH],
    tier: { id: 'tier-bust', name: 'Bust', success: false },
    policy: 'perRecord',
    route: { status: 'failed', groups: [], matched: [] },
  },
  {
    name: 'a failing tier naming two sets, results on failure on',
    groups: [POOR, POOR_TOO],
    tier: POOR_TIER,
    policy: 'perRecord',
    route: {
      status: 'refused',
      code: 'ROUTED_TIER_AMBIGUOUS',
      groups: [],
      matched: ['set-poor', 'set-poor-too'],
    },
  },
  {
    name: 'a failing tier naming two sets, results on failure off',
    groups: [POOR, POOR_TOO],
    tier: POOR_TIER,
    policy: 'never',
    route: {
      status: 'refused',
      code: 'ROUTED_TIER_AMBIGUOUS',
      groups: [],
      matched: ['set-poor', 'set-poor-too'],
    },
  },
  {
    name: 'a success tier with no name, beside a set with no name',
    groups: [RICH, BLANK],
    tier: { id: 'tier-unnamed', name: '', success: true },
    policy: 'perRecord',
    route: { status: 'failed', groups: [], matched: [] },
  },
  {
    // A tier's id is no name to route by.
    name: 'a success tier with no name, beside a set named for its id',
    groups: [RICH, set('set-named-for-id', 'tier-unnamed')],
    tier: { id: 'tier-unnamed', name: '', success: true },
    policy: 'perRecord',
    route: { status: 'failed', groups: [], matched: [] },
  },
  {
    name: 'a failing tier with no name',
    groups: [RICH, BLANK],
    tier: { id: 'tier-unnamed', name: '', success: false },
    policy: 'perRecord',
    route: { status: 'failed', groups: [], matched: [] },
  },
  {
    name: 'a tier whose own name has outer spaces and another case',
    groups: [RICH],
    tier: { id: 'tier-rich', name: '  rich ', success: true },
    policy: 'perRecord',
    route: { status: 'succeeded', groups: ['set-rich'], matched: ['set-rich'] },
  },
  {
    name: 'a tier whose name differs from the set by an inner space',
    groups: [set('set-great', 'GreatSuccess')],
    tier: { id: 'tier-great', name: 'Great Success', success: true },
    policy: 'perRecord',
    route: { status: 'refused', code: 'ROUTED_TIER_UNROUTED', groups: [], matched: [] },
  },
  {
    name: 'a failing tier sharing its name with a success tier',
    groups: [RICH],
    tier: { id: 'tier-rich-failing', name: 'Rich', success: false },
    beside: RICH_TIER,
    policy: 'perRecord',
    route: { status: 'failed', groups: ['set-rich'], matched: ['set-rich'] },
  },
  {
    // The attempt's own tier is the final one, after any step.
    name: 'a final tier the roll did not land on',
    groups: [RICH, POOR],
    tier: RICH_TIER,
    beside: POOR_TIER,
    policy: 'perRecord',
    route: { status: 'succeeded', groups: ['set-rich'], matched: ['set-rich'] },
  },
  {
    name: 'a success tier of a fixed check naming one set',
    groups: [RICH, POOR],
    tier: RICH_TIER,
    list: 'fixed',
    policy: 'perRecord',
    route: { status: 'succeeded', groups: ['set-rich'], matched: ['set-rich'] },
  },
  {
    name: 'a failing tier of a fixed check naming two sets',
    groups: [POOR, POOR_TOO],
    tier: POOR_TIER,
    list: 'fixed',
    policy: 'perRecord',
    route: {
      status: 'refused',
      code: 'ROUTED_TIER_AMBIGUOUS',
      groups: [],
      matched: ['set-poor', 'set-poor-too'],
    },
  },
  {
    // Only the other list holds a tier the set is named after.
    name: 'a fixed tier naming none, beside a set named after a tier of the relative list',
    groups: [RICH],
    tier: { id: 'tier-bountiful', name: 'Bountiful', success: true },
    list: 'fixed',
    inactive: [RICH_TIER],
    policy: 'perRecord',
    route: { status: 'refused', code: 'ROUTED_TIER_UNROUTED', groups: [], matched: [] },
  },
  {
    // The other list holds the same id under another name.
    name: 'a success tier whose id a tier of the other list holds under another name',
    groups: [RICH, POOR],
    tier: RICH_TIER,
    inactive: [{ ...POOR_TIER, id: RICH_TIER.id }],
    policy: 'perRecord',
    route: { status: 'succeeded', groups: ['set-rich'], matched: ['set-rich'] },
  },
]);

/** The system a case's task belongs to: a Routed check whose `list` (relative unless the case
 * says fixed) holds the case's tier after the one `beside` it, and whose other list holds the
 * case's `inactive` tiers. */
export function routedCaseSystem({
  tier,
  beside = null,
  policy,
  list = 'relative',
  inactive = [],
}) {
  const tiers = beside ? [beside, tier] : [tier];
  const fixed = list === 'fixed';
  return {
    id: 'sys-routed',
    name: 'Herbalism',
    gatheringCraftingCheck: {
      enabled: true,
      failureResultPolicy: policy,
      routed: {
        type: list,
        rollFormula: '1d20',
        relativeOutcomes: fixed ? inactive : tiers,
        fixedOutcomes: fixed ? tiers : inactive,
      },
    },
  };
}

/** A case's task as it was stored before ids, Routed, holding its sets named for tiers. */
export const routedCaseNamedTask = ({ groups }) => ({
  id: 'task-forage',
  name: 'Forage',
  resolutionMode: 'routed',
  dropRows: [],
  resultGroups: structuredClone(groups),
});

/** A case's task as the `1.39.0` pass leaves it: each set lists the tiers named after it. */
export function routedCaseTask(entry) {
  const slice = { resolutionMode: 'routed', tasks: [routedCaseNamedTask(entry)] };
  return applyGatheringRoutedTierIds({ system: routedCaseSystem(entry), slice }).slice.tasks[0];
}

/** Whether the editor offers a set for a case's tier: a success tier, or any while results on
 * failure are on. */
export const offeredFor = ({ tier, policy }) => tier.success === true || policy !== 'never';

/** The ids of `groups`. */
export const idsOf = (groups) => (Array.isArray(groups) ? groups : []).map((group) => group?.id);
