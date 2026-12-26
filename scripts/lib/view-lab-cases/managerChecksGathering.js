/**
 * Checks › Gathering in each stored gathering mode: `gatheringSystemMode` seeds Herbalism's mode.
 * d100's The roll sets its failure rule and Modifier mode, Outcomes reads each task's odds, with
 * several tasks, two pages, none, one without drops, a certain drop, the failure rule on and a
 * narrow window, and d100's Triggers and Modifiers are a callout with the button that opens The roll; Routed
 * draws its formula and outcome tiers, with and without any, and its off pane under the callout; Simple's check on, its two
 * outcomes with and without results on failure, no formula, one that cannot evaluate, and a narrow
 * window; one DC for every attempt on Simple and Routed, and Routed's fixed bands; the task
 * difficulty tiers on Routed and Simple, at 1000px, and stored but hidden under one DC; a Simple task's
 * Results tab; Progressive's The roll with its step comparison, its award cards on Outcomes, and
 * its Triggers and Modifiers tabs. On failure in d100, Simple and Progressive, stamina and nodes on;
 * half the stamina spent with the node switch on; and both limitations off, each a strip. Simple's Modifiers
 * under Highest keeping two.
 */

import { GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/checks\/gathering\//,
  /^src\/ui\/svelte\/apps\/manager\/checks\/(?:gatheringCheckActivation\.js|CheckModeCallout\.svelte|checkModeCallout\.js|ChecksRightMenu\.svelte)$/,
]);
// Simple's frames also draw its editor and the off pane.
const SIMPLE_SOURCES = Object.freeze([
  ...SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/checks\/(?:SimpleCraftingCheckEditor|ChecksOffPane)\.svelte$/,
]);
// The task difficulty tier list is the shared tier editor inside the shared check editors.
const TIER_SOURCES = Object.freeze([
  ...SIMPLE_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/checks\/(?:CheckRecipeTiers|CraftingCheckEditor|CheckDifficultyCard)\.svelte$/,
]);
const NARROW = Object.freeze({ width: 1000, height: 720 });
const PANEL = '.fabricate-manager [role="tabpanel"]';
const CALLOUT = (mode) => `[data-checks-mode-callout="gathering:${mode}"]`;

/** One tab of Checks › Gathering under the stored `seed`, opened through the section strip. */
function gatheringCheckCase({ id, seed, section = 'roll', label, expect, scrollTo, ...rest }) {
  return managerCase({
    id,
    label: `Manager — Checks gathering, ${label}`,
    // Beyond the smoke: no smoke world stores a system mode yet.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-gathering' },
      ...(section === 'roll' ? [] : [{ selector: `#checks-section-${section}` }]),
      ...(scrollTo ? [{ selector: scrollTo, scroll: true }] : []),
    ],
    expectView: 'checks-gathering',
    expectSelector: `${PANEL}:has(${CALLOUT(seed.split('-', 1)[0])}) ${expect}`,
    kinds: rest.position ? ['manager', 'checks', 'responsive'] : ['manager', 'checks'],
    sourceMatches: SOURCES,
    ...rest,
  });
}

const d100Tab = (section) =>
  gatheringCheckCase({
    id: `manager-checks-gathering-d100-${section}`,
    seed: 'd100',
    section,
    label: `d100 ${section}: the callout and the button that opens The roll`,
    expect: `[data-gathering-percentile-callout="${section}"] [data-gathering-percentile-open="roll"]`,
  });

const STAMINA = (choice) => `[data-gathering-failure-stamina="${choice}"]`;
const NODE = (state) => `[data-gathering-failure-node="${state}"]`;
/** On failure under `seed`: `expect` is its result, its costs and the cards after them. Routed's
 * three result cards push the costs down, so its frames are scrolled to them. */
const onFailure = (id, seed, label, expect, rest = {}) =>
  gatheringCheckCase({
    id: `manager-checks-gathering-${id}`,
    seed,
    section: 'on-failure',
    label: `On failure: ${label}`,
    ...(seed.startsWith('simple') && { sourceMatches: SIMPLE_SOURCES }),
    ...(seed.startsWith('routed') && { scrollTo: '[data-gathering-failure-tool-note]' }),
    expect: `${expect} ~ [data-gathering-failure-tool-note] ~ [data-gathering-failure-outcome]`,
    ...rest,
  });
const ON_FAILURE_NARROW = Object.freeze({ width: 1000, height: 820 });

const ODDS = '[data-gathering-odds] table';
const ODDS_TASK = (id) => `tr[data-gathering-odds-task="hb-task-${id}"]`;
/** d100's Outcomes under `seed`: the odds table, in the state `expect` names. */
const d100Odds = (state, seed, label, expect, rest = {}) =>
  gatheringCheckCase({
    id: `manager-checks-gathering-d100-outcomes${state ? `-${state}` : ''}`,
    seed,
    section: 'outcomes',
    label: `d100 outcomes: ${label}`,
    expect,
    ...rest,
  });

/** d100's The roll under `seed`: its failure rule card, as `expect` names it, and Modifier mode. */
const d100Roll = (rule, seed, expect, rest = {}) =>
  gatheringCheckCase({
    id: `manager-checks-gathering-d100-roll-${rule}`,
    seed,
    label: `d100 roll: the failure rule ${rule} and Modifier mode`,
    expect: `[data-gathering-percentile-roll]:has([data-gathering-percentile-modifier-mode]) ${expect}`,
    ...rest,
  });

/** The five outcome tiers `routed-tiers` seeds, each by its row. */
const FIVE_TIERS = ['barren', 'meagre', 'steady', 'rich', 'bountiful']
  .map((tier) => `:has([data-outcome-row="hb-tier-${tier}"])`)
  .join('');

const progressiveTab = (section, expect) =>
  gatheringCheckCase({
    id: `manager-checks-gathering-progressive-${section}`,
    seed: 'progressive',
    section,
    label: `Progressive ${section}`,
    expect,
  });

/** Progressive's Outcomes under `seed`: the chosen award card, its worked example and footer. */
const progressiveAward = (card, seed, label, rest = {}) =>
  gatheringCheckCase({
    id: `manager-checks-gathering-progressive-outcomes-${card}`,
    seed,
    section: 'outcomes',
    label: `Progressive outcomes: ${label}`,
    ...rest,
    expect: `[data-gathering-award-mode="${card}"]:has([data-gathering-award-example] ~ [data-gathering-award-footer])`,
  });

export const CASES = Object.freeze([
  d100Odds(
    '',
    'd100',
    'the odds by task',
    `${ODDS} ${ODDS_TASK('forage')} ~ ${ODDS_TASK('fungi')}`
  ),
  d100Odds('no-tasks', 'd100-empty', 'no task yet', '[data-gathering-odds="0"] table'),
  d100Odds(
    'task-without-drops',
    'd100-bare-task',
    'a task with no drop rule, first',
    `${ODDS} ${ODDS_TASK('spring')}:first-child`
  ),
  d100Odds(
    'certain-drop',
    'd100',
    'a certain drop, last, and the chance spread',
    `${ODDS} ${ODDS_TASK('ridgemoss')}:last-child`,
    { scrollTo: '[data-gathering-odds-spread]' }
  ),
  d100Odds(
    'failure-rule',
    'd100-threshold',
    'under a failure rule',
    `${ODDS} ${ODDS_TASK('ridgemoss')}`
  ),
  d100Odds(
    'paged',
    'd100-many-tasks',
    'ten tasks, turned to the second page',
    `${ODDS} ${ODDS_TASK('ridgemoss-again')}`,
    {
      steps: [
        'Checks',
        { selector: '#manager-checks-nav-gathering' },
        { selector: '#checks-section-outcomes' },
        { selector: '[data-gathering-odds] [data-pagination-next]' },
        { selector: '[data-gathering-odds-spread]', scroll: true },
      ],
    }
  ),
  d100Odds(
    'narrow',
    'd100',
    'at 1000x720, stacked below the nav',
    `${ODDS} ${ODDS_TASK('forage')}`,
    {
      position: NARROW,
      scrollTo: '[data-gathering-odds] table',
    }
  ),
  d100Tab('triggers'),
  d100Tab('modifiers'),
  onFailure(
    'd100-on-failure',
    'd100-on-failure',
    "d100's callout, full stamina and the node switch off",
    `[data-gathering-percentile-callout="on-failure"] ~ ${STAMINA('full')} ~ ${NODE('off')}`
  ),
  d100Roll('none', 'd100', '[data-gathering-percentile-failing="0"]'),
  d100Roll('natural1', 'd100-natural1', '[data-gathering-percentile-failing="1"]'),
  d100Roll('threshold', 'd100-threshold', '[data-gathering-percentile-bar="15"]'),
  // A bar typed past 99 is held at 99 once the field is left.
  d100Roll('threshold-clamped', 'd100-threshold', '[data-gathering-percentile-bar="99"]', {
    label: 'd100 roll: a bar typed outside 2 to 99, held at the nearest end',
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-gathering' },
      { selector: '[data-gathering-percentile-bar-input]', fill: '150' },
      { selector: '[data-gathering-percentile-bar-input]', press: 'Tab' },
    ],
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-d100-roll-narrow',
    seed: 'd100-threshold',
    label: 'd100 roll at 1000x720: the failure rule and its bar in one track, with no preview',
    position: NARROW,
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-gathering' },
      { selector: '[data-gathering-percentile-bar]', scroll: true },
    ],
    expect: '[data-gathering-percentile-roll]',
    expectSelector:
      '.fabricate-manager:has([data-checks-active="gathering"]):not(:has([data-checks-preview-as]))' +
      ` [role="tabpanel"]:has(${CALLOUT('d100')}) [data-gathering-percentile-roll]`,
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-routed-roll',
    seed: 'routed-tiers',
    label: 'Routed roll: the formula and the difficulty',
    expect: '[data-crafting-check-editor] [data-check-roll-formula]',
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-routed-difficulty',
    seed: 'routed-tiers',
    label: 'Routed roll scrolled to its Difficulty card, each task’s own difficulty',
    scrollTo: '[data-check-difficulty-card]',
    expect:
      '[data-crafting-check-editor] [data-check-difficulty-card]:not(:has([data-dc-mode-option])) [data-gathering-dc-scope="task"]',
  }),
  // One DC for every attempt, chosen at the top of the Difficulty card.
  ...[
    ['routed-dc-system', '[data-crafting-check-editor]', 'Routed'],
    ['simple-dc-system', '[data-simple-check-editor]', 'Simple'],
  ].map(([seed, editor, mode]) =>
    gatheringCheckCase({
      id: `manager-checks-gathering-${seed}`,
      seed,
      label: `${mode} roll: one DC for every attempt`,
      ...(mode === 'Simple' && { sourceMatches: SIMPLE_SOURCES }),
      scrollTo: '[data-check-difficulty-card]',
      expect: `${editor} [data-check-difficulty-card]:not(:has([data-dc-mode-option])) [data-gathering-dc-scope="system"]`,
    })
  ),
  // The task difficulty tiers a task picks from, drawn below the Difficulty card.
  ...[
    ['routed-tiers', 'routed', '[data-crafting-check-editor] [data-routed-tiers]', null],
    ['simple-tiers', 'simple', '[data-simple-check-editor] [data-static-dc]', null],
    ['routed-tiers-narrow', 'routed', '[data-crafting-check-editor] [data-routed-tiers]', NARROW],
  ].map(([suffix, mode, list, position]) =>
    gatheringCheckCase({
      id: `manager-checks-gathering-${suffix}`,
      seed: `${mode}-difficulty-tiers`,
      label: `${mode === 'routed' ? 'Routed' : 'Simple'} roll: six task difficulty tiers${position ? ' at 1000x720' : ''}`,
      sourceMatches: TIER_SOURCES,
      scrollTo: list,
      expect: `${list} [data-tier-row="hb-difficulty-legendary"]`,
      ...(position && { position, expectNoHorizontalOverflow: list }),
    })
  ),
  gatheringCheckCase({
    id: 'manager-checks-gathering-dc-system-no-tiers',
    seed: 'routed-dc-system-difficulty-tiers',
    label: 'Routed roll: one DC for every attempt, its stored tiers not listed',
    sourceMatches: TIER_SOURCES,
    scrollTo: '[data-check-difficulty-card]',
    expect:
      '[data-crafting-check-editor]:not(:has([data-routed-tiers])) [data-gathering-dc-scope="system"]',
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-routed-fixed',
    seed: 'routed-fixed',
    label: 'Routed roll on fixed bands: no Difficulty card, a note naming the bands',
    scrollTo: '[data-gathering-fixed-bands]',
    expect: '[data-gathering-fixed-bands]',
    expectSelector: `${PANEL}:has(${CALLOUT('routed')}):not(:has([data-check-difficulty-card])) [data-gathering-fixed-bands]`,
  }),
  // A trigger forcing an event no environment can reach: its warning on Triggers, then on Validation.
  gatheringCheckCase({
    id: 'manager-checks-gathering-forced-event-notice',
    seed: 'routed-forced-event',
    section: 'triggers',
    label: 'Routed triggers warning that a forced event can never happen',
    expect:
      '[data-checks-section-notices="triggers"] > [data-checks-section-notice="unreachableForcedEvent"][data-notice-tone="warning"]',
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-forced-event-validation',
    seed: 'routed-forced-event',
    label: 'Validation listing the forced event that can never happen',
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-gathering' },
      { selector: '#manager-checks-nav-validation' },
      { selector: '[data-issue="unreachableForcedEvent"]', scroll: true },
    ],
    expectView: 'checks-validation',
    expectSelector:
      '.fabricate-manager [data-checks-panel="validation"] [data-issue="unreachableForcedEvent"]',
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-routed-outcomes',
    seed: 'routed-tiers',
    section: 'outcomes',
    label: 'Routed outcomes: five outcome tiers',
    expect: `[data-outcome-bands]${FIVE_TIERS}`,
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-routed-no-tiers',
    seed: 'routed-check-on',
    section: 'outcomes',
    label: 'Routed outcomes with no outcome tiers yet',
    expect: '[data-outcome-bands]:has([data-outcomes-empty]):not(:has([data-outcome-row]))',
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-routed-off',
    seed: 'routed-check-off',
    label: 'Routed with the check off: the mode callout above the blocking off pane',
    expect: '[data-checks-off] [data-checks-turn-on]',
    expectSelector: `${PANEL} [data-tab-heading] ${CALLOUT('routed')}`,
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-simple-roll',
    seed: 'simple-check-on',
    label: 'Simple roll: its own formula, with the rail previewing it',
    sourceMatches: SIMPLE_SOURCES,
    expect: '[data-simple-check-editor] [data-check-roll-formula]',
  }),
  ...[
    ['simple-outcomes', 'simple-check-on', 'pass awards Success, fail awards Failure'],
    ['simple-outcomes-failure-off', 'simple-failure-off', 'results on failure off'],
  ].map(([suffix, seed, what]) =>
    gatheringCheckCase({
      id: `manager-checks-gathering-${suffix}`,
      seed,
      section: 'outcomes',
      label: `Simple outcomes: the two-band strip, ${what}`,
      sourceMatches: SIMPLE_SOURCES,
      expect:
        '[data-simple-band-strip] ~ .manager-checks-flag-list [data-simple-outcome="failure"]',
    })
  ),
  ...['no-formula', 'bad-formula'].map((state) =>
    gatheringCheckCase({
      id: `manager-checks-gathering-simple-${state}`,
      seed: `simple-${state}`,
      section: 'outcomes',
      label: `Simple outcomes with ${state.replace('-', ' ')}: a note, never a strip`,
      sourceMatches: SIMPLE_SOURCES,
      expect: '[data-band-strip-fallback]',
    })
  ),
  gatheringCheckCase({
    id: 'manager-checks-gathering-simple-difficulty',
    seed: 'simple-check-on',
    label: 'Simple roll scrolled to its Difficulty card, the DC the strip edits',
    sourceMatches: SIMPLE_SOURCES,
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-gathering' },
      { selector: '[data-check-difficulty-card]', scroll: true },
    ],
    expect: '[data-simple-check-editor] [data-check-difficulty-card]',
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-simple-narrow',
    seed: 'simple-check-on',
    section: 'outcomes',
    label: 'Simple outcomes at 1000x720, the rail stacked below',
    sourceMatches: SIMPLE_SOURCES,
    position: NARROW,
    expect: '[data-simple-band-strip]',
    expectNoHorizontalOverflow: '[data-simple-check-editor]',
  }),
  ...[
    ['simple-results', 'simple-check-on', 'failure'],
    ['simple-results-failure-off', 'simple-failure-off', 'noFailure'],
    // An older task's several success sets keep their list, above the Failure set.
    [
      'simple-results-several-sets',
      'simple-several-sets',
      'failure',
      '[data-recipe-set-role="failure"]',
    ],
  ].map(([suffix, seed, award, claim = '[data-recipe-set-role="success"]']) =>
    managerCase({
      id: `manager-gathering-task-editor-${suffix}`,
      label: `Manager — Gathering task editor, a Simple task's Results with award ${award}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism', gatheringSystemMode: seed },
      steps: [
        'Gathering',
        { selector: '#manager-gathering-nav-tasks' },
        {
          selector:
            '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
        },
        { selector: '[data-gathering-task-tab="results"]' },
      ],
      expectView: 'gathering-task-edit',
      expectSelector: `.fabricate-manager [data-gathering-simple-award="${award}"] ${claim}`,
      expectCenterHit: '[data-gathering-task-tab="results"]',
      kinds: ['manager', 'environments'],
      sourceMatches: [GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN],
    })
  ),
  gatheringCheckCase({
    id: 'manager-checks-gathering-progressive-roll',
    seed: 'progressive',
    label: 'Progressive roll: the formula and the step comparison',
    scrollTo: '[data-gathering-award-comparison]',
    expect: '[data-progressive-check-editor] ~ [data-gathering-award-comparison="equal"]',
  }),
  progressiveAward('all', 'progressive', 'every step met, Meets or beats'),
  // Scrolled to the footer, under the worked example whose cheaper steps read Skipped.
  progressiveAward('highest', 'progressive-highest', 'the highest step only, Must beat', {
    scrollTo: '[data-gathering-award-footer]',
  }),
  progressiveAward('partial', 'progressive-partial', 'a partial award'),
  gatheringCheckCase({
    id: 'manager-checks-gathering-progressive-roll-partial',
    seed: 'progressive-partial',
    label: 'Progressive roll under a partial award: the comparison unavailable, with its reason',
    scrollTo: '[data-gathering-award-comparison]',
    expect: '[data-gathering-award-comparison="partial"] [data-gathering-award-comparison-reason]',
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-progressive-outcomes-narrow',
    seed: 'progressive-highest',
    section: 'outcomes',
    label: 'Progressive outcomes at 1000x720: the award cards and the worked example',
    position: NARROW,
    scrollTo: '[data-gathering-award-mode]',
    expect: '[data-gathering-award-mode="highest"] [data-gathering-award-example]',
  }),
  progressiveTab('triggers', '[data-progressive-check-editor]'),
  progressiveTab('modifiers', '[data-crafting-modifier-catalogue="gathering"]'),
  onFailure(
    'progressive-on-failure',
    'progressive-on-failure',
    "Progressive's note, full stamina and the node switch off",
    `[data-gathering-failure-result="progressive"] ~ ${STAMINA('full')} ~ ${NODE('off')}`
  ),
  onFailure(
    'simple-on-failure',
    'simple-on-failure',
    "Simple's switch off with its button to Rules, full stamina and the node switch off",
    `[data-gathering-failure-result="simple"]:has([data-gathering-failure-open-rules]) ~ ${STAMINA('full')} ~ ${NODE('off')}`
  ),
  onFailure(
    'on-failure-half-node',
    'routed-failure-half',
    'half the stamina spent and the node switch on',
    `[data-failure-result-policy="gathering"] ~ ${STAMINA('half')} ~ ${NODE('on')}`
  ),
  onFailure(
    'on-failure-limits-off',
    'routed-check-on',
    'stamina and nodes off, each a strip that opens Economy',
    '[data-gathering-failure-stamina-off] ~ [data-gathering-failure-node-off]:has([data-gathering-failure-open-economy])'
  ),
  onFailure(
    'on-failure-narrow',
    'routed-failure-half',
    'at 1000x820, half the stamina spent and the node switch on',
    `[data-failure-result-policy="gathering"] ~ ${STAMINA('half')} ~ ${NODE('on')}`,
    { position: ON_FAILURE_NARROW }
  ),
  onFailure(
    'on-failure-limits-off-narrow',
    'routed-failure-half-off',
    'at 1000x820, stamina and nodes off, each strip naming the value it keeps',
    '[data-gathering-failure-stamina-off] ~ [data-gathering-failure-node-off]:has([data-gathering-failure-open-economy])',
    { position: ON_FAILURE_NARROW }
  ),
  // Highest keeping two: the count row under the rule grid, and the rule and intro naming it, at
  // the GM window and at 1000px, where the row's hint wraps beside the stepper.
  ...[
    ['', null],
    ['-narrow', NARROW],
  ].map(([suffix, position]) =>
    gatheringCheckCase({
      id: `manager-checks-gathering-modifiers-highest-n${suffix}`,
      seed: 'simple-check-on',
      label: `Simple modifiers: Highest with How many apply at 2${position ? ' at 1000x720' : ''}`,
      sourceMatches: [
        ...SIMPLE_SOURCES,
        /^src\/ui\/svelte\/apps\/manager\/checks\/(?:CraftingModifierCatalogueCard\.svelte|modifierPolicyCopy\.js)$/,
      ],
      steps: [
        'Checks',
        { selector: '#manager-checks-nav-gathering' },
        { selector: '#checks-section-modifiers' },
        { selector: '[data-crafting-modifier-policy-option="highest"] input' },
        { selector: '[data-crafting-modifier-highest-count-input]', fill: '2' },
        { selector: '[data-crafting-modifier-highest-count-block]', scroll: true },
      ],
      expect:
        '[data-crafting-modifier-policy-card]:has([data-crafting-modifier-highest-count="2"])',
      ...(position && { position }),
    })
  ),
]);
