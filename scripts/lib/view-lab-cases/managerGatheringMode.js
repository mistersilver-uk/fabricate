/**
 * Gathering settings' tabs and its resolution mode cards, hosted for a system whose gathering slice
 * stores a mode: `gatheringSystemMode` seeds Herbalism's stored mode and check switch. The Readiness
 * cases frame each mode Current with its findings, the blocked findings with their Open buttons and
 * the narrow window's headline; Rules, Economy and Conditions frame their tabs, and Rules each mode's
 * own rules, with Component Studio's pill once Progressive's complications are off. Progressive's
 * Events switch and Readiness's events-off finding are framed at 1280, 1000 and 640. `gatheringNotUpgraded`
 * holds the world below the upgrade, where settings and a task's Results draw the callout instead.
 * Two frame a Progressive task's steps: emptied, which blocks Save, and a component complication
 * whose one-line sentence names a check trigger. The last four frame the browsed task's inspector
 * in Simple, Routed and Progressive, and its empty list.
 */

import { GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { chooseSelectOption, gatheringTab, managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\/(?:GatheringResolutionModeSection\.svelte|gatheringModeRoute\.svelte\.js|gatheringModeChangeWarning\.js)$/,
  /^src\/ui\/svelte\/apps\/manager\/(?:gatheringModeOptions\.js|modeCardBadges\.js|ModeChangePanel\.svelte)$/,
  /^src\/ui\/svelte\/stores\/adminGatheringModeActions\.js$/,
  /^src\/systems\/manager\/gatheringModeChange\.js$/,
]);

// The tab shell and the headline above every tab, which every settings tab case frames.
const TAB_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\/(?:GatheringSettingsView|GatheringSnapshotHeadline)\.svelte$/,
]);
// The open tab's state, which the frames off Readiness, or headed by its headline, show.
const TAB_STATE =
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\/gatheringSettingsTab\.svelte\.js$/;
// The Readiness findings, which the Readiness cases frame.
const FINDINGS_SOURCES = Object.freeze([
  ...TAB_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\/(?:GatheringReadinessFindings\.svelte|gatheringReadinessFindings\.js)$/,
]);
const SETTINGS = ['Gathering', { selector: '#manager-gathering-nav-settings' }];
const READINESS = '.fabricate-manager [data-gathering-settings-panel="readiness"]';
const REMOVE_STEP =
  '[data-gathering-task-results="progressive"] .fabricate-sortable-list-remove:not([disabled])';
const SECTION = '.fabricate-manager [data-gathering-mode-section]';
const MOSS = 'hb-task-ridgemoss';
const OPTION = (mode) => `[data-gathering-mode-option="${mode}"]`;
// The section once no change is staged.
const CLOSED = `${SECTION}:not(:has([data-gathering-mode-change]))`;
const PANEL = (mode) => `${SECTION} [data-gathering-mode-change="${mode}"]`;

/** One frame of the hosted section; a `press`ed mode is staged and scrolled to its buttons, then
 * the `end` steps run. */
function modeCase({ id, seed, label, press = null, end = [], ...rest }) {
  const scroll = press
    ? [{ selector: `${PANEL(press)} [data-mode-change-apply]`, scroll: true }]
    : [];
  return managerCase({
    id,
    label: `Manager — Gathering settings resolution mode: ${label}`,
    // Beyond the smoke: no smoke world stores a system mode yet.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    steps: [
      ...SETTINGS,
      ...(press ? [{ selector: `${SECTION} ${OPTION(press)}` }] : []),
      ...scroll,
      ...end,
    ],
    ...(press && { position: Object.freeze({ width: 1280, height: 1000 }) }),
    expectView: 'environments',
    kinds: ['manager', 'environments'],
    sourceMatches: SOURCES,
    ...rest,
  });
}

/** One frame of a Gathering settings tab for a seeded mode; `end` steps run after the tab opens. */
function tabCase({ id, seed, tab = 'readiness', label, end = [], ...rest }) {
  return managerCase({
    id,
    label: `Manager — Gathering settings ${tab} tab: ${label}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    steps: [...gatheringTab(tab), ...end],
    expectView: 'environments',
    kinds: ['manager', 'environments'],
    sourceMatches: tab === 'readiness' ? FINDINGS_SOURCES : [...TAB_SOURCES, TAB_STATE],
    ...rest,
  });
}

// The Rules tab, its cards and its rule definitions; the d100 frame alone also claims the tab state.
const RULES_SOURCES = Object.freeze([
  ...TAB_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\/(?:GatheringRulesTab\.svelte|GatheringRuleCard\.svelte|GatheringRuleLimitStepper\.svelte|gatheringRuleDefs\.js)$/,
]);
const RULES = '.fabricate-manager [data-gathering-settings-panel="rules"]';
// The saved mode's own rules, which each mode's frame scrolls to.
const MODE_RULES_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\/(?:GatheringModeRules\.svelte|GatheringModeToggleCard\.svelte|gatheringModeToggles\.js)$/,
]);
const MODE_RULES = (mode) => `${RULES} [data-gathering-mode-rules="${mode}"]`;

/** One frame of a mode's own rules on the Rules tab, scrolled to its section. */
function modeRulesCase({ id, seed, mode, label, own, ...rest }) {
  return tabCase({
    id,
    seed,
    tab: 'rules',
    label,
    end: [{ selector: MODE_RULES(mode), scroll: true }],
    expectSelector: `${MODE_RULES(mode)} ${own}`,
    sourceMatches: [...TAB_SOURCES, ...MODE_RULES_SOURCES],
    ...rest,
  });
}

// Progressive's Events switch, and the Readiness finding that opens it, at each width. The switch
// frames claim the switch's reading and the read-only event rules; the mode section's own frame,
// which draws the switch beside Component complications, is `…-rules-progressive-complications`.
const EVENTS_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\/(?:GatheringRulesTab\.svelte|gatheringModeToggles\.js)$/,
]);
const EVENTS_SWITCH = '#manager-gathering-rule-progressive-events';
const EVENTS_FINDING = `${READINESS} [data-gathering-readiness-finding="progressiveEventsOff"]`;
const WIDTHS = Object.freeze([
  ['', undefined],
  ['-1000', Object.freeze({ width: 1000, height: 820 })],
  ['-640', Object.freeze({ width: 640, height: 820 })],
]);
const PROGRESSIVE_EVENTS_CASES = WIDTHS.flatMap(([suffix, position]) => [
  modeRulesCase({
    id: `manager-gathering-settings-rules-progressive-events-off${suffix}`,
    seed: 'progressive-events-off',
    mode: 'progressive',
    label: `Progressive’s Events switch off, beside Component complications${suffix}`,
    own: `${EVENTS_SWITCH}[aria-checked="false"]`,
    sourceMatches: EVENTS_SOURCES,
    ...(position && { position }),
  }),
  tabCase({
    id: `manager-gathering-settings-readiness-progressive-events${suffix}`,
    seed: 'progressive-events-off',
    label: `the optional events-off finding with its Open${suffix}`,
    end: [{ selector: EVENTS_FINDING, scroll: true }],
    expectSelector: `${EVENTS_FINDING} [data-gathering-readiness-open="rules"]`,
    ...(position && { position }),
  }),
]);

export const CASES = Object.freeze([
  modeCase({
    id: 'manager-gathering-mode-cards',
    seed: 'd100',
    label: 'the four cards above Limitation mode, d100 roll Current, and the shared callout',
    expectSelector: `${SECTION} ${OPTION('d100')}.is-active [data-radio-card-badge]`,
  }),
  modeCase({
    id: 'manager-gathering-mode-simple-current',
    seed: 'simple',
    label: 'Simple stored and badged Current, its check-off note beneath its head',
    expectSelector: `${SECTION} ${OPTION('simple')}.is-active [data-gathering-mode-simple-note]`,
  }),
  modeCase({
    id: 'manager-gathering-mode-change-routed',
    seed: 'd100',
    press: 'routed',
    label: 'Routed by check staged from d100 roll, tasks named and a run in progress',
    expectSelector: `${PANEL('routed')} [data-mode-change-row="runs"]`,
    expectCenterHit: ['[data-mode-change-keep]', '[data-mode-change-apply]'],
  }),
  modeCase({
    id: 'manager-gathering-mode-change-to-simple',
    seed: 'd100',
    press: 'simple',
    label: 'Simple staged from d100 roll: the check row says the check is turned off',
    expectSelector: `${PANEL('simple')} [data-mode-change-row="check"].is-info`,
  }),
  modeCase({
    id: 'manager-gathering-mode-change-check-off-warning',
    seed: 'routed-check-off',
    press: 'progressive',
    label: 'Progressive staged from Routed by check with the check off: the blocking check row',
    expectSelector: `${PANEL('progressive')} [data-mode-change-row="check"].is-warning`,
  }),
  modeCase({
    id: 'manager-gathering-mode-change-narrow',
    seed: 'd100',
    press: 'routed',
    label: 'the Routed by check change in a 1000x720 window, scrolled to its buttons',
    position: Object.freeze({ width: 1000, height: 720 }),
    expectSelector: `${PANEL('routed')} [data-mode-change-apply]`,
    expectCenterHit: ['[data-mode-change-apply]'],
  }),
  modeCase({
    id: 'manager-gathering-mode-long-system-name',
    seed: 'd100-long',
    press: 'routed',
    label: 'a long system name wrapping in the intro and the confirmation title',
    expectSelector: `${PANEL('routed')} [data-mode-change-row="needs"]`,
  }),
  modeCase({
    id: 'manager-gathering-mode-switched',
    seed: 'd100',
    press: 'routed',
    end: [{ selector: `${PANEL('routed')} [data-mode-change-apply]` }],
    label: 'Switch pressed: Routed by check saved and badged Current, the panel closed',
    expectSelector: `${CLOSED} ${OPTION('routed')}.is-active [data-radio-card-badge]`,
  }),
  modeCase({
    id: 'manager-gathering-mode-kept',
    seed: 'd100',
    press: 'routed',
    end: [{ selector: `${PANEL('routed')} [data-mode-change-keep]` }],
    label: 'Keep pressed: d100 roll still Current, the panel closed',
    expectSelector: `${CLOSED} ${OPTION('d100')}.is-active [data-radio-card-badge]`,
  }),
  tabCase({
    id: 'manager-gathering-settings-readiness-routed',
    seed: 'routed-check-on',
    label: 'Routed by check Current, above its findings',
    expectSelector: `${READINESS}:has(${OPTION('routed')}.is-active) [data-gathering-readiness-findings]`,
  }),
  tabCase({
    id: 'manager-gathering-settings-readiness-progressive',
    seed: 'progressive-events-on',
    label: 'Progressive Current with its events on, above its findings',
    expectSelector: `${READINESS}:has(${OPTION('progressive')}.is-active) [data-gathering-readiness-findings]`,
  }),
  tabCase({
    id: 'manager-gathering-settings-readiness-blocked',
    seed: 'routed-check-off',
    label: 'the check off and a task switched off: a critical and warning findings, each to open',
    end: [{ selector: `${READINESS} [data-gathering-readiness-findings]`, scroll: true }],
    expectSelector: `${READINESS}:has([data-gathering-readiness-severity="warning"] [data-gathering-readiness-open="task"]) [data-gathering-readiness-severity="critical"] [data-gathering-readiness-open="check"]`,
  }),
  tabCase({
    id: 'manager-gathering-settings-readiness-narrow',
    seed: 'routed-check-off',
    label: 'the 1000x720 window: the headline leads the tab, the rail draws none',
    position: Object.freeze({ width: 1000, height: 720 }),
    expectSelector: `${READINESS} [data-gathering-snapshot-headline-placement="page"] [data-gathering-snapshot-headline="danger"]`,
    sourceMatches: [...FINDINGS_SOURCES, TAB_STATE],
  }),
  tabCase({
    id: 'manager-gathering-settings-economy-narrow',
    seed: 'routed-check-off',
    tab: 'economy',
    label: 'the 1000x720 window: the Blocked headline and Show findings lead Economy too',
    position: Object.freeze({ width: 1000, height: 720 }),
    expectSelector:
      '.fabricate-manager [data-gathering-settings-panel="economy"] [data-gathering-snapshot-headline-placement="page"] [data-gathering-snapshot-show-findings]',
  }),
  tabCase({
    id: 'manager-gathering-settings-rules-d100',
    seed: 'd100',
    tab: 'rules',
    label: 'the rules every mode shares, then d100 roll’s Rewards under its heading',
    expectSelector: `${RULES} [data-gathering-mode-rules="d100"] #manager-gathering-rule-rewards`,
    sourceMatches: [...RULES_SOURCES, TAB_STATE],
  }),
  tabCase({
    id: 'manager-gathering-settings-rules-progressive',
    seed: 'progressive-limited-rarest',
    tab: 'rules',
    label:
      'events off: the Events rule and its limit read-only, saying why, and the other two editable',
    expectSelector: `${RULES} [data-gathering-rule-stepper="eventLimit"] button[disabled]`,
    sourceMatches: RULES_SOURCES,
  }),
  tabCase({
    id: 'manager-gathering-settings-rules-events-limited-rarest',
    seed: 'd100-limited-rarest',
    tab: 'rules',
    label: 'Events keeps the two rarest hits, with its limit stepper',
    expectSelector: `${RULES} [data-gathering-rule-stepper="eventLimit"]`,
    sourceMatches: RULES_SOURCES,
  }),
  // An environment's events under a rarest rule, which orders by chance, so no rank controls.
  managerCase({
    id: 'manager-environment-edit-events-rarest',
    label: 'Manager — Environment edit Events tab, rarest event selection',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      ...gatheringTab('rules'),
      ...chooseSelectOption('#manager-gathering-rule-events', 'rarestDrop'),
      { selector: '#manager-gathering-nav-environments' },
      {
        selector:
          '.manager-environment-row[data-environment-id="hb-env-grove"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: '#environment-tab-events' },
    ],
    expectView: 'environment-edit',
    expectSelector:
      '.fabricate-manager [data-environment-tab="events"] .manager-environment-comp-head:not(.has-rank-controls)',
    kinds: ['manager', 'environments'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/environment\/CompositionList\.svelte$/],
  }),
  tabCase({
    id: 'manager-gathering-settings-rules-limited-rarest',
    seed: 'd100-limited-rarest',
    tab: 'rules',
    label: 'Rewards and Events keep the two rarest hits, each with its limit stepper',
    end: [{ selector: MODE_RULES('d100'), scroll: true }],
    expectSelector: `${MODE_RULES('d100')} [data-gathering-rule-stepper="rewardLimit"]`,
    sourceMatches: [...RULES_SOURCES, ...MODE_RULES_SOURCES],
  }),
  modeRulesCase({
    id: 'manager-gathering-settings-rules-routed',
    seed: 'routed-failure-tiers',
    mode: 'routed',
    label: 'Routed by check’s Map failure tiers, on with the check’s failure result',
    own: '#manager-gathering-rule-failure-tiers[aria-checked="true"]',
  }),
  modeRulesCase({
    id: 'manager-gathering-settings-rules-simple',
    seed: 'simple',
    mode: 'simple',
    label: 'Simple’s results on failure, unavailable with its reason while the check is off',
    own: '#manager-gathering-rule-simple-failure[aria-disabled="true"]',
  }),
  modeRulesCase({
    id: 'manager-gathering-settings-rules-simple-check-on',
    seed: 'simple-check-on',
    mode: 'simple',
    label: 'Simple’s results on failure, a live switch while the check is on',
    own: '#manager-gathering-rule-simple-failure:not([aria-disabled="true"])',
  }),
  ...PROGRESSIVE_EVENTS_CASES,
  modeRulesCase({
    id: 'manager-gathering-settings-rules-progressive-events-on',
    seed: 'progressive-events-on',
    mode: 'progressive',
    label: 'Progressive’s Events switch on, the event rules above editable',
    own: `${EVENTS_SWITCH}[aria-checked="true"]`,
    sourceMatches: EVENTS_SOURCES,
  }),
  tabCase({
    id: 'manager-gathering-settings-readiness-progressive-events-open',
    seed: 'progressive-events-off',
    label: 'the events-off finding’s Open: Rules, the Events switch focused',
    end: [{ selector: `${EVENTS_FINDING} [data-gathering-readiness-open="rules"]` }],
    expectSelector: `${RULES} ${EVENTS_SWITCH}:focus`,
    sourceMatches: [...FINDINGS_SOURCES, TAB_STATE],
  }),
  modeRulesCase({
    id: 'manager-gathering-settings-rules-progressive-complications',
    seed: 'progressive',
    mode: 'progressive',
    label: 'Progressive’s Component complications switch, on',
    own: '#manager-gathering-rule-complications[aria-checked="true"]',
  }),
  // Component Studio for the same system: its gathering pill reads off, not active.
  managerCase({
    id: 'manager-component-complications-gathering-off',
    label: 'Manager — Component complications with gathering’s complications switched off',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'progressive-complications-off' },
    steps: [
      { selector: '#manager-nav-component-rules' },
      {
        selector:
          '.manager-component-row[data-component-id="hb-mortar-dust"] [data-component-edit]',
      },
      { selector: '[data-complications-section]', scroll: true },
    ],
    expectView: 'component-edit',
    expectSelector:
      '.fabricate-manager [data-complications-section] [data-complications-activity-pill="gathering"].is-muted',
    kinds: ['manager', 'components', 'complications'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/component\/complicationActivityCopy\.js$/],
  }),
  tabCase({
    id: 'manager-gathering-settings-economy',
    seed: 'd100',
    tab: 'economy',
    label: 'the limitation economy',
    expectSelector:
      '.fabricate-manager [data-gathering-settings-panel="economy"] [data-economy-mode-card]',
    sourceMatches: [
      ...TAB_SOURCES,
      /^src\/ui\/svelte\/apps\/manager\/GatheringEconomyView\.svelte$/,
    ],
  }),
  tabCase({
    id: 'manager-gathering-settings-conditions',
    seed: 'd100',
    tab: 'conditions',
    label: 'the note above the time of day, weather and biome panels',
    expectSelector:
      '.fabricate-manager [data-gathering-settings-panel="conditions"] [data-gathering-conditions-note] + .manager-gathering-settings [data-gathering-condition-panel="timeOfDay"]',
  }),
  modeCase({
    id: 'manager-gathering-mode-staged-across-tabs',
    seed: 'd100',
    press: 'routed',
    end: [
      { selector: '#manager-gathering-settings-tab-economy' },
      { selector: '#manager-gathering-settings-tab-readiness' },
      { selector: `${PANEL('routed')} [data-mode-change-apply]`, scroll: true },
    ],
    label: 'Routed by check staged, Economy opened and Readiness again: still staged',
    expectSelector: `${PANEL('routed')} [data-mode-change-row="runs"]`,
    sourceMatches: [...SOURCES, ...TAB_SOURCES, TAB_STATE],
  }),
  modeCase({
    id: 'manager-gathering-mode-staged-seen-from-economy',
    seed: 'd100',
    press: 'routed',
    end: [{ selector: '#manager-gathering-settings-tab-economy' }],
    label: 'Routed by check staged, seen from Economy: the Readiness tab carries its mark',
    expectSelector:
      '.fabricate-manager [role="tab"][aria-selected="false"] [data-gathering-settings-tab-dot="readiness"]',
    sourceMatches: [...SOURCES, ...TAB_SOURCES, TAB_STATE],
  }),
  managerCase({
    id: 'manager-gathering-mode-task-editor',
    label: 'Manager — Gathering task editor for a system that stores its mode: no mode picker',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'd100' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
    ],
    expectView: 'gathering-task-edit',
    expectSelector:
      '[data-gathering-task-panel="overview"]:not(:has([data-gathering-task-resolution])) [data-gathering-task-core-editor]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/gathering-task\/GatheringTaskOverviewTab\.svelte$/,
    ],
  }),
  // Below the 1.38.0 upgrade no slice stores a mode: the GM sees why, never a blank place.
  managerCase({
    id: 'manager-gathering-mode-not-upgraded',
    label: 'Manager — Gathering settings in a world not yet upgraded: the callout, no mode cards',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringNotUpgraded: '1' },
    steps: SETTINGS,
    expectView: 'environments',
    expectSelector: `${SECTION}:not(:has(${OPTION('d100')})) [data-gathering-not-upgraded]`,
    kinds: ['manager', 'environments'],
    sourceMatches: SOURCES,
  }),
  managerCase({
    id: 'manager-gathering-task-results-not-upgraded',
    label: 'Manager — Gathering task Results in a world not yet upgraded: the callout, no editor',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringNotUpgraded: '1' },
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
    expectSelector:
      '[role="tabpanel"]:not(:has([data-gathering-task-results])) [data-gathering-not-upgraded]',
    kinds: ['manager', 'environments'],
    sourceMatches: [GATHERING_TASK_EDITOR_PATTERN],
  }),
  managerCase({
    id: 'manager-gathering-task-editor-validation-progressive-empty',
    label:
      'Manager — Gathering task Validation for a Progressive task whose steps were all removed',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringTaskMode: 'progressive' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: '[data-gathering-task-tab="results"]' },
      ...Array.from({ length: 3 }, () => ({ selector: REMOVE_STEP })),
      { selector: '[data-gathering-task-tab="validation"]' },
    ],
    expectView: 'gathering-task-edit',
    expectSelector:
      '.fabricate-manager [data-gathering-task-panel="validation"] [data-editor-validation-summary="block"]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_TASK_EDITOR_PATTERN,
      /^src\/ui\/svelte\/stores\/adminGatheringResultValidation\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-component-complications-trigger-sentence',
    label: 'Manager — Component complication head naming a check trigger in its sentence',
    // Collapsed, so the head's sentence joins the partial stage and the trigger's own clause.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-runework', runeworkCheckMode: 'salvage-triggers', w: '1280', h: '820' },
    steps: [
      { selector: '#manager-nav-component-rules' },
      { selector: '.manager-component-row[data-component-id="rw-bar"] [data-component-edit]' },
      { selector: '[data-complication="rw-comp-cross-thread"]', scroll: true },
    ],
    expectView: 'component-edit',
    expectSelector: '.fabricate-manager [data-complication="rw-comp-cross-thread"]',
    kinds: ['manager', 'components', 'complications'],
    sourceMatches: [
      /^src\/ui\/model\/complicationSummary\.js$/,
      /^src\/ui\/svelte\/apps\/manager\/complicationVocabularies\.js$/,
      /^src\/ui\/svelte\/apps\/manager\/checks\/checkTriggerSummary\.js$/,
    ],
  }),
  // The browsed task's inspector in each mode past d100, Scrape Ridge Moss's one-result Success set
  // listed as a result set, marked No tier in Routed, or as Progressive's one award step; and Forage
  // under Simple, which has no result set, so the list says it is empty.
  ...[
    ...[
      ['simple', 'simple', 'Simple'],
      ['routed', 'routed-tiers', 'Routed'],
      ['progressive', 'progressive', 'Progressive'],
    ].map(([mode, seed, label]) => [
      mode,
      seed,
      label,
      'selected',
      MOSS,
      'Scrape Ridge Moss selected',
    ]),
    ['simple', 'simple', 'Simple', 'empty', 'hb-task-forage', 'Forage, no result set'],
  ].map(([mode, seed, label, state, taskId, what]) =>
    managerCase({
      id: `manager-gathering-tasks-browse-${mode}-${state}`,
      label: `Manager — Gathering tasks browse, ${label}, ${what}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism', gatheringSystemMode: seed },
      steps: [
        'Gathering',
        { selector: '#manager-gathering-nav-tasks' },
        { selector: `[data-gathering-task-id="${taskId}"] .fabricate-list-row-open` },
      ],
      expectView: 'environments',
      expectSelector: `.fabricate-manager [data-gathering-task-list="${mode}"] ${
        state === 'empty' ? '[data-gathering-task-list-empty]' : '[data-gathering-task-list-row]'
      }`,
      kinds: ['manager', 'environments'],
      sourceMatches: [
        /^src\/ui\/svelte\/apps\/manager\/environment\/(?:(?:GatheringTaskBrowseInspector|GatheringInspectorRail)\.svelte|gatheringTaskInspectorModel\.js)$/,
      ],
    })
  ),
]);
