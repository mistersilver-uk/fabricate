/**
 * A Routed gathering task's Results and Validation at 1280, 1000 and 640: every outcome assigned,
 * a success outcome assigned to no set, an outcome the upgrade gave two sets and the second of
 * them, one with no name, Assign open on a set and on a second set while the outcome is on the
 * first, a check with no outcomes, a Failure set kept from Simple, the Validation row that
 * blocks Save, and the one that warns of a success outcome on a set with no results. Then the Results rail's try-out roll on Forage for Herbs: not rolled yet, a roll
 * that awards, one that fails, and one landing in an outcome no set is assigned to. Last, the
 * Results rail's "What each outcome yields" on Scrape Ridge Moss: six outcomes, one no set lists,
 * a long name, a dice amount and a set of three results, scrolled to them; at 1280 with the rail
 * at its top as well, and at 640 scrolled on to Try a roll beneath them.
 */

import { GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  GATHERING_ROUTE_MODEL_PATTERN,
  GATHERING_TASK_EDITOR_PATTERN,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/(?:Recipe(?:ResultGroupCard|ResultsSection)\.svelte|recipeRoutingModel\.js)$/,
  /^src\/systems\/gatheringRouted(?:Groups|TierErrors)\.js$/,
]);

const OPEN_SLOWBLOOM = Object.freeze([
  'Gathering',
  { selector: '#manager-gathering-nav-tasks' },
  {
    selector:
      '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
  },
]);
const ROW = (state) =>
  `[data-gathering-routed-tier-list] [data-routing-overview-row="lab-abundant"]${
    state ? `[data-routing-overview-blocked="${state}"]` : ':not([data-routing-overview-blocked])'
  }`;
const ASSIGN = '[data-recipe-result-set-id="lab-gathering-yield"] [data-route-sources-assign]';
const SECOND = '[data-recipe-result-set-id="lab-gathering-yield-too"]';
// The upgrade's own notice that it assigned one outcome to both sets named for it.
const SHARED_NOTICE = Object.freeze([/now awards by assigned outcome, not by set name/]);

/** Each state: the lab's task mode, the tab, what it scrolls to, then clicks, and its claim. */
const STATES = Object.freeze({
  mapped: { mode: 'routed', claim: ROW(null) },
  unassigned: { mode: 'routed-unmatched', claim: ROW('unassigned') },
  shared: {
    mode: 'routed-shared',
    claim: ROW('shared'),
    allowedConsoleErrors: SHARED_NOTICE,
  },
  'shared-sets': {
    mode: 'routed-shared',
    claim: `${SECOND} [data-route-sources-chip="lab-abundant"][data-route-sources-struck]`,
    allowedConsoleErrors: SHARED_NOTICE,
  },
  unnamed: { mode: 'routed-unnamed', claim: ROW('unnamed') },
  'assign-open': {
    mode: 'routed-unmatched',
    scrollTo: ASSIGN,
    end: [{ selector: ASSIGN }],
    claim: `${ASSIGN}[aria-expanded="true"]`,
  },
  'assign-moved': {
    mode: 'routed-second-set',
    scrollTo: SECOND,
    end: [{ selector: `${SECOND} [data-route-sources-assign]` }],
    claim: `${SECOND} [data-route-sources-assign][aria-expanded="true"]`,
  },
  'no-tiers': { mode: 'routed-no-tiers', claim: '[data-gathering-routed-no-tiers]' },
  'failure-held': {
    mode: 'routed-failure-held',
    claim: '[data-gathering-held-failure="routed"]',
  },
  // Abundant's set pays gold beside its Emberbloom: the row's kind is Currency.
  currency: {
    mode: 'routed-currency',
    claim: '[data-recipe-result-set-id="lab-gathering-yield"] [data-recipe-option-currency]',
  },
  validation: {
    mode: 'routed-unmatched',
    tab: 'validation',
    claim:
      '[data-gathering-task-panel="validation"] [data-gathering-task-validation-check="routedAssigned"]',
  },
  // A success outcome on a set with no results: a warning naming both, and Save stays open (#3886).
  'empty-validation': {
    mode: 'routed-empty',
    tab: 'validation',
    claim:
      '[data-gathering-task-panel="validation"] [data-gathering-task-validation-check="routedEmpty"]',
  },
});

const POSITIONS = Object.freeze({
  1280: null,
  1000: { width: 1000, height: 720 },
  640: { width: 640, height: 720 },
});

/** The case `id` names it: `manager-gathering-task-routed-<state>-<width>`. */
function routedCase({ id }) {
  const [, state, width] = /^manager-gathering-task-routed-(.+)-(\d+)$/.exec(id);
  const { mode, claim, scrollTo = claim, end = [], tab = 'results', ...rest } = STATES[state];
  const position = POSITIONS[width];
  return managerCase({
    id,
    label: `Manager — Routed gathering task, ${state.replaceAll('-', ' ')} at ${width}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringTaskMode: mode },
    ...(position && { position }),
    steps: [
      ...OPEN_SLOWBLOOM,
      { selector: `[data-gathering-task-tab="${tab}"]` },
      { selector: scrollTo, scroll: true },
      ...end,
    ],
    expectView: 'gathering-task-edit',
    expectSelector: `.fabricate-manager ${claim}`,
    kinds: ['manager', 'environments'],
    sourceMatches: SOURCES,
    ...rest,
  });
}

const TRY_SOURCES = Object.freeze([
  ...SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringInspectorRail\.svelte$/,
  /^src\/systems\/gatheringSandboxAttempt\.js$/,
]);
const RAIL = 'aside.manager-inspector [data-gathering-task-results-rail="routed"]';
const ROLL = Object.freeze({ selector: '[data-gathering-task-try-roll]' });
/**
 * Each try state: the lab's system seed, whether it rolls, and the chip state it reaches; the
 * Overview state is the same task's Overview rail, to compare the docked Results rail with.
 */
const TRY_STATES = Object.freeze({
  unrolled: { seed: 'routed-try', rolls: false, claim: `${RAIL} [data-gathering-task-try-roll]` },
  success: { seed: 'routed-try', claim: `${RAIL} [data-gathering-task-try-chip="granted"]` },
  failure: { seed: 'routed-try-failure', claim: `${RAIL} [data-gathering-task-try-chip="failed"]` },
  unassigned: {
    seed: 'routed-try-unassigned',
    claim: `${RAIL} [data-gathering-task-try-chip="refused"]`,
  },
  overview: {
    seed: 'routed-try',
    rolls: false,
    tab: 'overview',
    claim: 'aside.manager-inspector [data-gathering-task-player-preview]',
  },
});

/** The case `id` names it: `manager-gathering-task-routed-try-<state>-<width>`. */
function tryCase({ id }) {
  const [, state, width] = /^manager-gathering-task-routed-try-(.+)-(\d+)$/.exec(id);
  const { seed, rolls = true, tab = 'results', claim } = TRY_STATES[state];
  const position = POSITIONS[width];
  return managerCase({
    id,
    label: `Manager — Routed task try-out roll, ${state} at ${width}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    ...(position && { position }),
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-forage"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: `[data-gathering-task-tab="${tab}"]` },
      ...(rolls ? [ROLL] : []),
      ...(tab === 'results'
        ? [{ selector: `${RAIL} [data-gathering-task-try]`, scroll: true }]
        : []),
    ],
    expectView: 'gathering-task-edit',
    expectSelector: `.fabricate-manager ${claim}`,
    kinds: ['manager', 'environments'],
    sourceMatches: TRY_SOURCES,
  });
}

const TIER_SOURCES = Object.freeze([
  ...TRY_SOURCES,
  /^src\/ui\/svelte\/apps\/gathering\/gatheringRoutedLadder\.js$/,
]);

/** Where each rail-tiers frame scrolls: the tiers, the rail's top, or on to Try a roll. */
const RAIL_TIERS_SCROLL = Object.freeze({
  tiers: `${RAIL} [data-gathering-task-rail-tiers]`,
  top: RAIL,
  try: `${RAIL} [data-gathering-task-try]`,
});

/** The case `id` names it: `manager-gathering-task-routed-rail-tiers[-top|-try]-<width>`. */
function railTiersCase({ id }) {
  const [, at = 'tiers', width] =
    /^manager-gathering-task-routed-rail-tiers(?:-(top|try))?-(\d+)$/.exec(id);
  const position = POSITIONS[width];
  return managerCase({
    id,
    label: `Manager — Routed task Results rail, what each outcome yields, at the ${at} at ${width}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'routed-player-long' },
    ...(position && { position }),
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-ridgemoss"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: '[data-gathering-task-tab="results"]' },
      { selector: RAIL_TIERS_SCROLL[at], scroll: true },
    ],
    expectView: 'gathering-task-edit',
    expectSelector: `.fabricate-manager ${RAIL}:has([data-gathering-task-rail-tiers-refused]) [data-gathering-task-try-roll]`,
    kinds: ['manager', 'environments'],
    sourceMatches: TIER_SOURCES,
  });
}

export const CASES = Object.freeze([
  routedCase({
    id: 'manager-gathering-task-routed-mapped-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-mapped-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-mapped-640',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-unassigned-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-unassigned-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-unassigned-640',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-shared-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-shared-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-shared-640',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-shared-sets-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-shared-sets-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-shared-sets-640',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-unnamed-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-unnamed-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-unnamed-640',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-assign-open-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-assign-open-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-assign-open-640',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-assign-moved-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-assign-moved-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-assign-moved-640',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-no-tiers-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-no-tiers-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-no-tiers-640',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-failure-held-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-failure-held-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-failure-held-640',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-currency-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-currency-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-currency-640',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-validation-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-validation-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-validation-640',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-empty-validation-1280',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-empty-validation-1000',
  }),
  routedCase({
    id: 'manager-gathering-task-routed-empty-validation-640',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-unrolled-1280',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-unrolled-1000',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-unrolled-640',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-success-1280',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-success-1000',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-success-640',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-failure-1280',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-failure-1000',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-failure-640',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-unassigned-1280',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-unassigned-1000',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-unassigned-640',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-overview-1000',
  }),
  tryCase({
    id: 'manager-gathering-task-routed-try-overview-640',
  }),
  railTiersCase({
    id: 'manager-gathering-task-routed-rail-tiers-1280',
  }),
  railTiersCase({
    id: 'manager-gathering-task-routed-rail-tiers-1000',
  }),
  railTiersCase({
    id: 'manager-gathering-task-routed-rail-tiers-640',
  }),
  railTiersCase({
    id: 'manager-gathering-task-routed-rail-tiers-top-1280',
  }),
  railTiersCase({
    id: 'manager-gathering-task-routed-rail-tiers-try-640',
  }),
]);
