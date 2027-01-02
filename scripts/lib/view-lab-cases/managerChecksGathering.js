/**
 * Checks › Gathering in each stored gathering mode: `gatheringSystemMode` seeds Herbalism's mode.
 * d100's The roll sets its failure rule and Modifier mode, Outcomes reads each task's odds, with
 * several tasks, two pages, none, one without drops, a certain drop, the failure rule on and a
 * narrow window, and d100's Modifiers is a callout with the button that opens The roll; Triggers in every mode
 * (presets, an open row with its world effects, a disabled margin, limits off, a fired row, 640px); Routed
 * draws its formula and outcome tiers, with and without any, and its off pane under the callout; Simple's check on, its two
 * outcomes with and without results on failure, no formula, one that cannot evaluate, and a narrow
 * window; one DC for every attempt on Simple and Routed, and Routed's fixed bands; the task
 * difficulty tiers on Routed and Simple, at 1000px, and stored but hidden under one DC; a Simple task's
 * Results tab; Progressive's The roll with its step comparison, its award cards on Outcomes, and
 * its Triggers and Modifiers tabs. On failure in d100, Simple and Progressive, stamina and nodes on;
 * half the stamina spent with the node switch on; and both limitations off, each a strip. Simple's Modifiers
 * under Highest keeping two. A DC changed elsewhere while the GM edits it: held, after a save of the
 * rest, and named by the leave prompt, at 1280, 1000 and 640.
 */

import { GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase, previewAsActor } from './caseFactories.js';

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

// The Triggers list draws the shared trigger editor; `RuleRow` is a broad signal already.
const TRIGGER_SOURCES = Object.freeze([
  ...SIMPLE_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/checks\/(?:CheckTriggers|CheckTriggerCondition|CheckTriggerTierStep)\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/checks\/checkTriggerSummary\.js$/,
]);
const NARROWEST = Object.freeze({ width: 640, height: 820 });
// The held-setting frames draw the Notice and its words beside Simple's editor; the header is the shell's.
const CLASH_SOURCES = Object.freeze([
  ...SIMPLE_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/checks\/(?:ChecksClashNotice\.svelte|checksClashCopy\.js|checkSettingFields\.js|checksLeavePrompt\.js|checkDraftSlot\.svelte\.js)$/,
  /^src\/utils\/stagedChanges\.js$/,
]);
const CLASH_STATES = Object.freeze({
  held: 'held with the chip and the Notice',
  partial: 'held after Save checks wrote the rest',
  leave: 'named by the leave prompt',
});
const TRIGGER = (id) => `[data-trigger="hb-trig-${id}"]`;
/** Triggers under `seed`, with the row `open` disclosed and `after` steps after it. */
const triggersCase = ({ id, seed, label, open, after = [], expect, ...rest }) =>
  gatheringCheckCase({
    id,
    seed,
    section: 'triggers',
    label: `Triggers: ${label}`,
    sourceMatches: TRIGGER_SOURCES,
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-gathering' },
      { selector: '#checks-section-triggers' },
      ...(open ? [{ selector: `${TRIGGER(open)} [data-rule-row-disclosure]` }] : []),
      ...after,
    ],
    expect,
    ...(rest.position && { expectNoHorizontalOverflow: '[data-check-triggers]' }),
    ...rest,
  });
const RAIL = '.fabricate-manager [data-checks-rail="gathering"]';
const WORLD = (id) => `${TRIGGER(id)} [data-gathering-trigger-world]`;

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
  d100Tab('modifiers'),
  triggersCase({
    id: 'manager-checks-gathering-simple-triggers',
    seed: 'simple-triggers',
    label: 'Simple, its presets and a bad roll open with every world effect',
    open: 'bad',
    after: [{ selector: WORLD('bad'), scroll: true }],
    expect: `${WORLD('bad')} [data-gathering-trigger-stamina-amount]`,
  }),
  triggersCase({
    id: 'manager-checks-gathering-routed-triggers',
    seed: 'routed-triggers',
    label: 'Routed, a margin trigger open with its tier step',
    open: 'margin',
    after: [{ selector: WORLD('margin'), scroll: true }],
    expect: `${TRIGGER('margin')} [data-trigger-tier-step] ~ [data-gathering-trigger-world]`,
  }),
  triggersCase({
    id: 'manager-checks-gathering-routed-fixed-margin',
    seed: 'routed-fixed-triggers',
    label: 'Routed on fixed bands, the margin disabled with its reason',
    open: 'margin',
    after: [{ selector: `${TRIGGER('margin')} [data-trigger-condition-type]` }],
    expect: `${TRIGGER('margin')} [data-trigger-condition-type][aria-expanded="true"]`,
    expectSelector: '[role="option"][aria-disabled="true"]',
  }),
  triggersCase({
    id: 'manager-checks-gathering-progressive-triggers',
    seed: 'progressive-triggers',
    label: 'Progressive, an applied-modifier trigger open',
    open: 'modifier',
    expect: WORLD('modifier'),
  }),
  triggersCase({
    id: 'manager-checks-gathering-d100-triggers',
    seed: 'd100-triggers',
    label: 'd100, a shift of 20 open',
    open: 'hundred',
    expect: `${TRIGGER('hundred')} [data-gathering-trigger-shift]`,
  }),
  triggersCase({
    id: 'manager-checks-gathering-triggers-empty',
    seed: 'simple-check-on',
    label: 'none yet, the presets above the empty state',
    expect: '[data-check-trigger-presets] ~ [data-check-triggers] [data-triggers-empty]',
  }),
  triggersCase({
    id: 'manager-checks-gathering-triggers-limits-off',
    seed: 'simple-triggers-limits-off',
    label: 'stamina and nodes off, each effect saying it does nothing',
    open: 'bad',
    after: [{ selector: WORLD('bad'), scroll: true }],
    expect: `${TRIGGER('bad')} [data-gathering-trigger-stamina-note]`,
  }),
  triggersCase({
    id: 'manager-checks-gathering-triggers-fired',
    seed: 'simple-triggers',
    label: 'a held sandbox attempt marking the trigger it fired',
    after: [...previewAsActor('lab-actor-idrin'), { selector: '[data-checks-simulator-roll]' }],
    expect: `${TRIGGER('any')} [data-rule-row-status]`,
  }),
  ...[null, NARROWEST].map((position) =>
    triggersCase({
      id: position
        ? 'manager-checks-gathering-triggers-no-events-640'
        : 'manager-checks-gathering-triggers-no-events',
      seed: 'simple-triggers-no-events',
      label: `no events in the library, the event list off and saying where to add them${position ? ' at 640x820' : ''}`,
      open: 'any',
      after: [{ selector: WORLD('any'), scroll: true }],
      expect: `${TRIGGER('any')} [data-gathering-trigger-events-note]`,
      ...(position && { position }),
    })
  ),
  ...[
    ['simple', 'simple-triggers', null, 'the fired note and What happens'],
    ['simple', 'simple-triggers', NARROW, 'the fired note and What happens at 1000x720'],
    ['simple', 'simple-triggers', NARROWEST, 'the fired note and What happens at 640x820'],
    ['d100', 'd100-triggers', null, 'the face, the drop rules hit and missed, and What happens'],
  ].map(([mode, seed, position, label]) =>
    triggersCase({
      id: `manager-checks-gathering-sandbox-${mode}${position ? `-${position.width}` : ''}`,
      seed,
      label: `the rail's sandbox attempt, ${label}`,
      after: [
        ...previewAsActor('lab-actor-idrin'),
        { selector: '[data-checks-simulator-roll]' },
        { selector: `${RAIL} [data-checks-simulator-panel]`, scroll: true },
      ],
      expect: '[data-check-triggers]',
      expectSelector: `${RAIL} ${mode === 'd100' ? '[data-checks-simulator-drop]' : '[data-checks-simulator-note="fired"]'}`,
      ...(position && { position }),
    })
  ),
  // Each mode's held attempt beside the prototype's, a refusal, and a task no environment holds.
  // `again` rolls a second time, so d100's narrow frame reads a later face, which misses a rule.
  ...[
    [
      'routed',
      'routed-sandbox',
      null,
      false,
      'Routed, the tier it reached',
      '[data-checks-simulator-band="success"]',
    ],
    [
      'progressive',
      'progressive-triggers',
      'hb-task-ridgemoss',
      false,
      "Progressive, the engine's award",
      '[data-checks-simulator-readout]',
    ],
    [
      'refused',
      'routed-triggers',
      null,
      false,
      'a Routed tier with no result set, refused with the reason',
      '[data-checks-simulator-band="refused"]',
    ],
    [
      'no-place',
      'd100-idle',
      null,
      false,
      'd100 on a task no environment holds',
      '[data-checks-sandbox-place="none"]',
    ],
    [
      'd100-640',
      'd100-triggers',
      null,
      true,
      'd100 at 640x820, rolled again, a rule missed',
      '[data-checks-simulator-drop="miss"]',
    ],
  ].map(([name, seed, task, again, label, shows]) =>
    triggersCase({
      id: `manager-checks-gathering-sandbox-${name}`,
      seed,
      label: `the rail's sandbox attempt, ${label}`,
      after: [
        ...previewAsActor('lab-actor-idrin'),
        ...(task
          ? [
              { selector: `${RAIL} [data-checks-sandbox-task]` },
              { selector: `[data-popover-option="${task}"]` },
            ]
          : []),
        { selector: '[data-checks-simulator-roll]' },
        ...(again ? [{ selector: '[data-checks-simulator-roll]' }] : []),
        { selector: `${RAIL} [data-checks-simulator-panel]`, scroll: true },
      ],
      expect: '[data-check-triggers]',
      expectSelector: `${RAIL} ${shows}`,
      ...(name.endsWith('640') && { position: NARROWEST }),
    })
  ),
  ...[
    ['routed', 'routed-triggers', 'margin', NARROW, '1000x720'],
    ['routed', 'routed-triggers', 'margin', NARROWEST, '640x820'],
    ['d100', 'd100-triggers', 'hundred', NARROWEST, '640x820'],
    ['simple', 'simple-triggers', 'bad', NARROWEST, '640x820'],
  ].map(([mode, seed, open, position, size]) =>
    triggersCase({
      id: `manager-checks-gathering-${mode}-triggers-${position.width}`,
      seed,
      label: `${mode} at ${size}, a row open and its controls wrapping`,
      open,
      after: [{ selector: TRIGGER(open), scroll: true }],
      expect: `${TRIGGER(open)}.is-expanded`,
      position,
    })
  ),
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
    label:
      'd100 roll at 1000x720: the failure rule and its bar in one track, the rail with no odds',
    position: NARROW,
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-gathering' },
      { selector: '[data-gathering-percentile-bar]', scroll: true },
    ],
    expect: '[data-gathering-percentile-roll]',
    expectSelector:
      '.fabricate-manager:has([data-checks-preview-as]):not(:has([data-checks-odds]))' +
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
  // A DC the GM edited while another client saved a different one (`checksElsewhere`): held, with
  // the chip and the Notice above the tabs; then after Save checks wrote the formula beside it; and
  // the leave prompt naming it, with Keep editing the default. Each at 1280, 1000 and 640.
  ...[
    ['', null],
    ['-1000', NARROW],
    ['-640', NARROWEST],
  ].flatMap(([suffix, position]) =>
    [
      ['held', [], '[data-checks-clash-notice="held"]'],
      ['partial', [{ selector: '[data-checks-save]' }], '[data-checks-clash-notice="partial"]'],
      ['leave', ['Gathering'], '[data-checks-clash-notice]'],
    ].map(([state, after, notice]) =>
      gatheringCheckCase({
        id: `manager-checks-gathering-clash-${state}${suffix}`,
        seed: 'simple-check-on',
        label: `A DC changed elsewhere, ${CLASH_STATES[state]}${position ? ` at ${position.width}px` : ''}`,
        query: {
          system: 'lab-herbalism',
          gatheringSystemMode: 'simple-check-on',
          checksElsewhere: 'dc',
          ...(state === 'leave' && { dialog: 'open' }),
        },
        sourceMatches: CLASH_SOURCES,
        steps: [
          'Checks',
          { selector: '#manager-checks-nav-gathering' },
          { selector: '[data-check-roll-formula]', fill: '2d10' },
          { selector: '[data-check-dc]', fill: '14' },
          // The DC field scrolled the page; the Notice heads it again.
          { selector: '[data-checks-clash-notice]', scroll: true },
          ...after,
        ],
        expect: '[data-check-dc]',
        expectSelector:
          state === 'leave'
            ? '.application.dialog:has(button[data-action="cancel"][autofocus])'
            : `.fabricate-manager:has([data-checks-clash-chip]) .manager-checks-clash:has(${notice}) ~ [data-checks-sections]`,
        ...(position && { position, expectNoHorizontalOverflow: '[data-checks-clash-notice]' }),
      })
    )
  ),
]);
