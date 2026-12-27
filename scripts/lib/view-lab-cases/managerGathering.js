// ratchet-exempt(file-size): the task difficulty tier states of the task check override cases this file's taskOverrideCase factory builds
/**
 * System scope: environments, gathering tasks, their editors and gathering events.
 */

import {
  ANCHORED_POPOVER_SOURCES,
  BROWSER_LIST_STATE_MATCH,
  ENVIRONMENT_BROWSE_FILES,
  ENVIRONMENT_DIR_EXCEPT_VALIDATION_TAB,
  ENVIRONMENT_EDITOR_STATE_MATCHES,
  GATHERING_ROUTE_MODEL_PATTERN,
  GATHERING_TASK_EDITOR_PATTERN,
  TYPEAHEAD_COMBOBOX_SOURCE,
} from './caseConstants.js';
import {
  chooseSelectOption,
  gatheringTab,
  managerCase,
  previewAsActor,
  taskLibrary,
} from './caseFactories.js';

/** The store module whose errors the task editor's blocking Validation rows read. */
const TASK_RESULT_VALIDATION_PATTERN =
  /^src\/ui\/svelte\/stores\/adminGatheringResultValidation\.js$/;

/** Open a task's editor from the Tasks library. */
const openTask = (id) =>
  Object.freeze([
    { selector: '#manager-gathering-nav-tasks' },
    { selector: `[data-gathering-task-id="${id}"] .fabricate-icon-button[aria-label^="Edit"]` },
  ]);
/**
 * The gathering task check override, one per state of the approved prototype,
 * on Smithing's Prospect task under `checkOverride`. `sees` is the Player sees
 * state, null where the card draws none; a `resolved` case chooses a character in the task's own Preview-as picker, and `claim`
 * adds the field's own state. `count` is one successes needed Stepper, no presets.
 */
const OPEN_PROSPECT_TASK = openTask('sm-task-prospect');
const TASK_PREVIEW = '[data-gathering-task-dc] [data-override-preview-actor]';
/** A click on one of the task editor's tabs; Overview is where it opens. */
const taskTab = (tab) => ({ selector: `[data-gathering-task-tab="${tab}"]` });
const OPEN_SLOWBLOOM_TASK = openTask('hb-task-slowbloom');
// The Overview rail's player preview, with its note for `mode`.
const PLAYER_PREVIEW = (mode) =>
  `aside.manager-inspector [data-gathering-task-player-preview] [data-gathering-task-preview-note="${mode}"]`;
const PLAYER_TASK_ROW_PATTERN = /^src\/ui\/svelte\/apps\/gathering\/GatheringTaskRow\.svelte$/;
/** Blanks the task's name, the one Overview error the Validation tab can draw. */
const BLANK_NAME = Object.freeze([{ selector: '[data-gathering-task-field="name"]', fill: '' }]);

/** Select Slowbloom's drop by focusing its chance field: focus entering a rule's row selects it. */
const SELECT_SLOWBLOOM_DROP = Object.freeze({
  selector: '[data-gathering-task-drop-id="hb-slowbloom-drop"] .manager-drop-rate-percent input',
});
const AVAILABLE_SPRING_ROW = '[data-section="available-to-add"] [data-record-id="hb-task-spring"]';
/** A straight task's result rows; a step or a single-element check reads the first. */
const STRAIGHT_RESULT = '[data-gathering-task-results="straight"] [data-recipe-result-item]';
const DURATION_UNIT = (unit) =>
  `[data-gathering-task-duration] [data-recipe-duration-unit="${unit}"]`;

const taskOverrideCase = ({ id, label, field, frame, sees, claim = '', state, position }) =>
  managerCase({
    id,
    label: `Manager — Gathering task check override, ${label} (prototype state ${frame})`,
    reaches: 'beyond',
    smokeLabels: [],
    query: {
      system: 'lab-smithing',
      checkOverride: state ?? id.slice('manager-gathering-task-editor-check-'.length),
    },
    ...(position && { position }),
    steps: [
      'Gathering',
      ...OPEN_PROSPECT_TASK,
      { selector: '[data-gathering-task-dc]', scroll: true },
      ...(sees === 'resolved' ? previewAsActor('lab-actor-idrin', TASK_PREVIEW) : []),
    ],
    expectView: 'gathering-task-edit',
    expectSelector: `.fabricate-manager [data-gathering-task-dc][data-gathering-task-override-field="${field}"]${claim}${sees ? ` [data-override-player-sees="${sees}"]` : ''}`,
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_TASK_EDITOR_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/component\/(OverridePlayerSees\.svelte|overridePlayerSees\.js)$/,
      /^src\/ui\/svelte\/apps\/manager\/checks\/PreviewAsPicker\.svelte$/,
    ],
  });

export const CASES = Object.freeze([
  // The state it would show is reached by flipping an inherit switch, and in the View Lab that write never reaches the screen.
  managerCase({
    id: 'manager-environments-browse-normal',
    label: 'Manager — Environments browse normal',
    smokeLabels: ['manager-environments-browse-normal'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: ['Gathering'],
    expectView: 'environments',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/Environment/,
      /^src\/ui\/svelte\/apps\/manager\/Gathering(Economy|EventEditView|EventsBrowserView|MapLinksTab|PartiesTab|RealmsTab|TaskEditView|TasksBrowserView)/,
      ENVIRONMENT_BROWSE_FILES,
      BROWSER_LIST_STATE_MATCH,
    ],
  }),
  managerCase({
    // The load-failure form: the environment store's read throws.
    id: 'manager-environments-load-error',
    label: 'Manager — Environments load error',
    // `beyond`: the smoke's environment store never fails.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', environmentsError: '1' },
    steps: ['Gathering'],
    expectView: 'environments',
    // The danger notice in the list body under the kept filter bar, with no empty panel and no
    // `{shown} of {total}` chip.
    expectSelector:
      '.fabricate-manager .manager-environments-toolbar:not(:has(.manager-chip))' +
      ' ~ .manager-table-scroll:not(:has(.manager-empty))' +
      ' > [data-environments-error][role="status"][data-notice-tone="danger"]',
    kinds: ['manager', 'environments'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/EnvironmentsBrowserView\.svelte$/],
  }),
  managerCase({
    id: 'manager-environments-browse-stacked',
    label: 'Manager — Environments browse stacked',
    smokeLabels: ['manager-environments-browse-stacked'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: ['Gathering'],
    expectView: 'environments',
    position: { width: 1000, height: 700 },
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/Environment/,
      /^src\/ui\/svelte\/apps\/manager\/Gathering(Economy|EventEditView|EventsBrowserView|MapLinksTab|PartiesTab|RealmsTab|TaskEditView|TasksBrowserView)/,
      // This case stacks the browse column above the rail, so it is the frame that proves the
      // list geometry survives a change to the rail even though the rail itself clips below the
      // 700px fold here; the default-width browse case is the one that photographs the column.
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringInspectorRail\.svelte$/,
    ],
  }),
  // The narrow frame shows how the rows wrap, stamina fact included, so only the row's sources select it.
  ...[['normal'], ['narrow', { width: 1000, height: 720 }]].map(([suffix, position]) =>
    managerCase({
      id: `manager-gathering-tasks-browse-${suffix}`,
      label: `Manager — Gathering tasks browse ${position ? 'at 1000x720' : 'normal'}`,
      ...(position && { position }),
      // Beyond the smoke: `screenshotCaptureMap.js` carries no label for the library.
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism' },
      // The tasks library is a section of the environments route, so the route key stays `environments`.
      steps: taskLibrary({ stamina: Boolean(position) }),
      expectView: 'environments',
      // `selectedGatheringTaskId` falls back to the declaration-ordered library, so the browse opens on `hb-task-forage`.
      expectSelector: `.fabricate-manager [data-gathering-task-${position ? 'meta="stamina"' : 'fact="environments"'}]`,
      kinds: ['manager', 'environments'],
      sourceMatches: position
        ? [
            /^src\/ui\/svelte\/apps\/manager\/(?:GatheringTasksBrowserView|GatheringTaskBrowserRow)\.svelte$/,
          ]
        : [
            GATHERING_ROUTE_MODEL_PATTERN,
            /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader|GatheringTasksBrowserView|GatheringTaskBrowserRow)\.svelte|headerBreadcrumbs\.js|gatheringTasksBrowserModel\.js)$/,
            // The browsed task's inspector, its model and the rail that renders it.
            /^src\/ui\/svelte\/apps\/manager\/environment\/(?:(?:GatheringTaskBrowseInspector|GatheringInspectorRail)\.svelte|gatheringTaskInspectorModel\.js)$/,
            BROWSER_LIST_STATE_MATCH,
          ],
    })
  ),
  // The gathering toolbars' open-panel frame, on the tightest of their six lists:
  // `Any time/weather` is 93px of the 108 a ticked row leaves at the `toolbar` band's 160px floor.
  // No filter in these bars carries an `aria-label`: the caption id that names it is the address.
  managerCase({
    id: 'manager-gathering-tasks-availability-filter-list',
    label: 'Manager — Gathering tasks availability filter list',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    // Stops on the trigger and clicks no row, so the list is still open when the frame is taken.
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-tasks-browser] .fabricate-select-trigger[aria-labelledby$="-availability-filter"]',
      },
    ],
    expectView: 'environments',
    // Two claims a closed frame cannot make: the panel exists and it is the ticked availability list.
    expectSelector:
      '.fabricate-manager .fabricate-select-popover.fabricate-select-popover-ticked' +
      ' [data-popover-option="any"] .fabricate-select-label',
    expectContained: [{ container: '.fabricate-manager', target: '.fabricate-select-popover' }],
    kinds: ['manager', 'environments'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:GatheringTasksBrowserView|GatheringTaskBrowserRow)\.svelte$/,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-gathering-task-editor-normal',
    label: 'Manager — Gathering task editor normal',
    smokeLabels: ['manager-gathering-task-editor-normal'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    // The rail's gathering group is a submenu, so reaching the task library takes two clicks.
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
    ],
    // Hearth & Herb, the palette where the control outline is weakest.
    themeVariants: ['hearth-herb'],
    expectView: 'gathering-task-edit',
    // Overview keeps the rail, which shows the task as the player's gathering list draws it.
    expectSelector:
      `.fabricate-manager:has(${PLAYER_PREVIEW('d100')})` +
      ' [data-gathering-task-panel="overview"] [data-gathering-task-biomes]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      PLAYER_TASK_ROW_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/Environment/,
      /^src\/ui\/svelte\/apps\/manager\/Gathering(Economy|EventEditView|EventsBrowserView|MapLinksTab|PartiesTab|RealmsTab|TaskEditView|TasksBrowserView)/,
      GATHERING_TASK_EDITOR_PATTERN,
    ],
  }),
  // A d100 task's Results, the one tab whose rail holds the selected-drop editor, wide and narrow.
  ...[
    ['results', null],
    ['results-narrow', { width: 1000, height: 720 }],
  ].map(([suffix, position]) =>
    managerCase({
      id: `manager-gathering-task-editor-${suffix}`,
      label: `Manager — Gathering task editor ${suffix.replace('-', ' tab, ')}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism' },
      ...(position && { position }),
      steps: ['Gathering', ...OPEN_SLOWBLOOM_TASK, taskTab('results')],
      expectView: 'gathering-task-edit',
      // The d100 callout leads the panel; the wide frame's rail holds the selected-drop editor.
      expectSelector: position
        ? '.fabricate-manager [data-gathering-task-panel="results"] > [data-tab-heading] > [data-checks-mode-callout="gathering:d100"]'
        : '.fabricate-manager:not([data-gathering-task-layout])' +
          ':has([data-gathering-task-panel="results"] > [data-tab-heading] > [data-checks-mode-callout="gathering:d100"])' +
          ' aside.manager-inspector [data-gathering-task-drop-inspector]',
      expectCenterHit: '[data-gathering-task-tab="results"]',
      kinds: ['manager', 'environments'],
      sourceMatches: [GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN],
    })
  ),
  // Overview in each rolled or no-roll mode, with no mode picker; each standing statement and
  // warning the editor routes to a Callout or a Notice, on the tab that draws it; and a
  // Progressive system's task's ordered steps on Results.
  ...[
    ...['simple', 'routed', 'progressive'].map((mode) => [
      `overview-${mode}`,
      mode === 'simple' ? 'straight' : mode,
      'overview',
      `:has(${PLAYER_PREVIEW(mode)}) [data-gathering-task-panel="overview"]:not(:has([data-gathering-task-resolution])) [data-gathering-task-core-editor]`,
    ]),
    // Results under Routed, led by its mode callout; Simple's is `managerChecksGathering`'s case.
    [
      'routed-results',
      'routed',
      'results',
      '[data-gathering-task-panel="results"] > [data-tab-heading] > [data-checks-mode-callout="gathering:routed"]',
    ],
    [
      'progressive-results',
      'progressive',
      'results',
      '[data-gathering-task-panel="results"] [data-gathering-task-results="progressive"] [data-recipe-result-row]',
    ],
    [
      'routed-no-tiers',
      'routed-no-tiers',
      'results',
      '[data-notice-position="stack"] [data-gathering-routed-no-tiers]',
    ],
    [
      'reward-rule',
      'reward-rule',
      'results',
      '[data-notice-position="stack"] [data-gathering-task-reward-rule-notice]',
    ],
  ].map(([suffix, mode, tab, claim]) =>
    managerCase({
      id: `manager-gathering-task-editor-${suffix}`,
      label: `Manager — Gathering task editor, ${suffix.replaceAll('-', ' ')}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism', gatheringTaskMode: mode },
      steps: ['Gathering', ...OPEN_SLOWBLOOM_TASK, ...(tab === 'overview' ? [] : [taskTab(tab)])],
      expectView: 'gathering-task-edit',
      expectSelector: `.fabricate-manager${claim.startsWith(':') ? '' : ' '}${claim}`,
      expectCenterHit: `[data-gathering-task-tab="${tab}"]`,
      kinds: ['manager', 'environments'],
      sourceMatches: [
        GATHERING_ROUTE_MODEL_PATTERN,
        GATHERING_TASK_EDITOR_PATTERN,
        ...(tab === 'overview' ? [PLAYER_TASK_ROW_PATTERN] : []),
      ],
    })
  ),
  // The player preview at 1000 and 640, where the rail stacks beneath the editor.
  ...[
    ['1000', { width: 1000, height: 720 }],
    ['640', { width: 640, height: 720 }],
  ].map(([width, position]) =>
    managerCase({
      id: `manager-gathering-task-editor-overview-${width}`,
      label: `Manager — Gathering task editor, overview at ${width}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism' },
      position,
      steps: ['Gathering', ...OPEN_SLOWBLOOM_TASK],
      expectView: 'gathering-task-edit',
      expectSelector: `.fabricate-manager ${PLAYER_PREVIEW('d100')}`,
      expectVisible: '[data-gathering-task-preview-row]',
      expectNoHorizontalOverflow: '[data-gathering-task-player-preview]',
      kinds: ['manager', 'environments'],
      sourceMatches: [GATHERING_TASK_EDITOR_PATTERN, PLAYER_TASK_ROW_PATTERN],
    })
  ),
  // The preview's own controls, never written: Forage's never-regenerating pool stepped to 0,
  // which the player's row reads as exhausted, and Icecap's required alembic switched off. And
  // what blocks every character: a required tool the library lost, drawn with no switch, and
  // Routed with the system's check off.
  ...[
    [
      'preview-nodes',
      { gatheringSystemMode: 'd100-economy' },
      'hb-task-forage',
      Array.from({ length: 3 }, () => ({
        selector: '[data-gathering-task-preview-nodes] [data-stepper-decrement]',
      })),
    ],
    [
      'preview-tool-off',
      {},
      'hb-task-icecap',
      [{ selector: '[data-gathering-task-preview-tool="hb-tool-alembic"] button' }],
    ],
    ['preview-tool-removed', { gatheringSystemMode: 'd100-removed-tool' }, 'hb-task-icecap', []],
    [
      'preview-routed-check-off',
      { gatheringSystemMode: 'routed-check-off' },
      'hb-task-slowbloom',
      [],
    ],
  ].map(([suffix, seed, task, edits]) =>
    managerCase({
      id: `manager-gathering-task-editor-${suffix}`,
      label: `Manager — Gathering task editor, ${suffix.replaceAll('-', ' ')}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism', ...seed },
      steps: ['Gathering', ...openTask(task), ...edits],
      expectView: 'gathering-task-edit',
      expectSelector:
        '.fabricate-manager aside.manager-inspector [data-gathering-task-preview-row] [data-blocked="true"]',
      kinds: ['manager', 'environments'],
      sourceMatches: [GATHERING_TASK_EDITOR_PATTERN, PLAYER_TASK_ROW_PATTERN],
    })
  ),
  // Simple with its check off rolls nothing: no Task DC and no Check modifiers card.
  managerCase({
    id: 'manager-gathering-task-editor-overview-simple-check-off',
    label: 'Manager — Gathering task editor, overview with Simple`s check off',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'simple' },
    steps: [
      'Gathering',
      ...OPEN_SLOWBLOOM_TASK,
      { selector: '[data-gathering-task-required-tools]', scroll: true },
    ],
    expectView: 'gathering-task-edit',
    expectSelector:
      '.fabricate-manager [data-gathering-task-panel="overview"]' +
      ':not(:has([data-gathering-task-dc], [data-gathering-task-check-modifiers])) ' +
      '[data-gathering-task-required-tools]',
    kinds: ['manager', 'environments'],
    sourceMatches: [GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN],
  }),
  // The Duration card after one edit (Slow Bloom's 6 hr stepped to 7), over a value stored as
  // weeks and a fractional hour, which it warns about and leaves as stored, and over a non-numeric
  // hour, which reads Invalid duration on the chip and the header; that last also at 1000 and at
  // 640, where the units wrap inside the card rather than widening it.
  ...[
    ['duration', {}, [{ selector: `${DURATION_UNIT('hours')} [data-stepper-increment]` }], ''],
    ['duration-odd', { oddDuration: '1' }, [], ':has([data-gathering-task-duration-odd])'],
    ...[
      ['', null],
      ['-1000', { width: 1000, height: 720 }],
      ['-640', { width: 640, height: 720 }],
    ].map(([width, position]) => [
      `duration-invalid${width}`,
      { oddDuration: 'invalid' },
      [],
      ':has([data-gathering-task-duration-odd])',
      position,
    ]),
  ].map(([suffix, seed, edits, claim, position]) =>
    managerCase({
      id: `manager-gathering-task-editor-${suffix}`,
      label: `Manager — Gathering task editor, ${suffix.replaceAll('-', ' ')}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism', ...seed },
      ...(position && { position }),
      steps: [
        'Gathering',
        ...OPEN_SLOWBLOOM_TASK,
        { selector: '[data-gathering-task-duration]', scroll: true },
        ...edits,
      ],
      expectView: 'gathering-task-edit',
      expectSelector: `.fabricate-manager [data-gathering-task-duration]${claim} [data-gathering-task-duration-summary]`,
      expectVisible: '[data-gathering-task-duration]',
      expectNoHorizontalOverflow: '[data-gathering-task-duration]',
      kinds: ['manager', 'environments'],
      sourceMatches: [GATHERING_TASK_EDITOR_PATTERN],
    })
  ),
  // The task browser with Slow Bloom's non-numeric duration selected: its row and the inspector
  // read Invalid duration.
  managerCase({
    id: 'manager-gathering-tasks-duration-invalid',
    label: 'Manager — Gathering tasks, a duration players cannot start',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', oddDuration: 'invalid' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      { selector: '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-list-row-open' },
    ],
    expectView: 'environments',
    expectSelector:
      '.fabricate-manager:has([data-gathering-task-inspector])' +
      ' [data-gathering-task-id="hb-task-slowbloom"] [data-gathering-task-duration="invalid"]',
    kinds: ['manager', 'environments'],
    sourceMatches: [GATHERING_ROUTE_MODEL_PATTERN],
  }),
  // The Biomes card at the narrow width with three rows, one an id the system no longer holds.
  managerCase({
    id: 'manager-gathering-task-biomes-narrow',
    label: 'Manager — Gathering task Biomes card, unknown biome, narrow',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', taskBiomes: 'unknown' },
    position: { width: 1000, height: 720 },
    steps: [
      'Gathering',
      ...OPEN_SLOWBLOOM_TASK,
      { selector: '[data-gathering-task-biomes]', scroll: true },
    ],
    expectView: 'gathering-task-edit',
    expectSelector:
      '.fabricate-manager [data-gathering-task-biomes]:has([data-gathering-task-biome="forest"])' +
      ' [data-gathering-task-biome="sunken-grove"] [data-gathering-task-biome-unknown]',
    expectNoHorizontalOverflow: '[data-gathering-task-biomes]',
    expectContained: [
      { container: '.manager-main', target: '[data-gathering-task-biome="sunken-grove"]' },
    ],
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: [GATHERING_TASK_EDITOR_PATTERN],
  }),
  // The Validation tab's three verdicts, full width on a d100 and a routed task: a
  // clean d100 task, a d100 task warned of a repeated component, and a routed task whose blank
  // name and unmatched tier block Save, at the normal and the narrow width, and a duration players
  // cannot start, which blocks under Overview.
  ...[
    ['validation', {}, [], 'pass', null],
    ['validation-warnings', { gatheringTaskMode: 'reward-rule' }, [], 'warn', null],
    ['validation-duplicate-result', { gatheringTaskMode: 'straight-duplicate' }, [], 'block', null],
    ['validation-duration-invalid', { oddDuration: 'invalid' }, [], 'block', null],
    ['validation-blocking', { gatheringTaskMode: 'routed-unmatched' }, BLANK_NAME, 'block', null],
    [
      'validation-narrow',
      { gatheringTaskMode: 'routed-unmatched' },
      BLANK_NAME,
      'block',
      { width: 1000, height: 720 },
    ],
  ].map(([suffix, flags, edits, verdict, position]) =>
    managerCase({
      id: `manager-gathering-task-editor-${suffix}`,
      label: `Manager — Gathering task editor, ${suffix.replaceAll('-', ' ')}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism', ...flags },
      ...(position && { position }),
      steps: ['Gathering', ...OPEN_SLOWBLOOM_TASK, ...edits, taskTab('validation')],
      expectView: 'gathering-task-edit',
      expectSelector: `.fabricate-manager[data-gathering-task-layout="full"] [data-gathering-task-panel="validation"] [data-editor-validation-summary="${verdict}"]`,
      expectCenterHit: '[data-gathering-task-tab="validation"]',
      kinds: ['manager', 'environments'],
      sourceMatches: [
        GATHERING_ROUTE_MODEL_PATTERN,
        GATHERING_TASK_EDITOR_PATTERN,
        TASK_RESULT_VALIDATION_PATTERN,
      ],
    })
  ),
  ...[
    { suffix: 'normal', width: 1280, height: 820 },
    { suffix: 'narrow', width: 1000, height: 720 },
  ].map(({ suffix, width, height }) =>
    managerCase({
      id: `manager-gathering-task-node-interval-${suffix}`,
      label: `Manager — Gathering resource node interval ${suffix}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-smithing' },
      position: { width, height },
      // Herbalism disables nodes. Prospecting reaches the actual paired-control layout.
      steps: [
        'Gathering',
        { selector: '#manager-gathering-nav-tasks' },
        {
          selector:
            '[data-gathering-task-id="sm-task-prospect"] .fabricate-icon-button[aria-label^="Edit"]',
        },
        ...chooseSelectOption('[data-gathering-task-node-respawn]', 'overTime'),
        { selector: '[data-gathering-task-node-interval]', fill: '1440' },
        { selector: '[data-gathering-task-nodes]', scroll: true },
      ],
      expectView: 'gathering-task-edit',
      // A trigger has no `:checked` and the row click shuts the panel, so the claim rides what the
      // choice unlocks: the interval row renders only under `overTime`.
      expectSelector:
        '.manager-task-node-interval-row .fabricate-select-trigger[data-gathering-task-node-interval-unit]',
      expectVisible: '[data-gathering-task-node-interval]',
      expectCenterHit: '[data-gathering-task-node-interval]',
      expectNoHorizontalOverflow: '[data-gathering-task-nodes]',
      expectContained: [
        '[data-gathering-task-node-count]',
        '.manager-task-node-interval-row .fab-stepper',
        '[data-gathering-task-node-interval]',
        '[data-gathering-task-node-interval-unit]',
      ].map((target) => ({ container: '[data-gathering-task-nodes]', target })),
      kinds: ['manager', 'environments', 'responsive'],
      sourceMatches: [GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN],
    })
  ),
  // The depleted-marker art picker: the art and its pencil, and the empty slot.
  ...[
    ['filled', { depletedImage: '1' }, '[data-gathering-task-depleted-image]'],
    ['empty', {}, '[data-gathering-task-depleted-image]'],
  ].map(([state, flags, hit]) =>
    managerCase({
      id: `manager-gathering-task-depleted-image-${state}`,
      label: `Manager — Gathering task depleted marker image, ${state}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-smithing', ...flags },
      steps: [
        'Gathering',
        ...OPEN_PROSPECT_TASK,
        { selector: '[data-gathering-task-depleted-behavior]', scroll: true },
      ],
      expectView: 'gathering-task-edit',
      expectSelector: `.fabricate-manager [data-gathering-task-depleted-image]${state === 'filled' ? ' img' : ':not(:has(img))'}`,
      expectCenterHit: hit,
      kinds: ['manager', 'environments'],
      sourceMatches: [GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN],
    })
  ),
  // The gathering studio's first open-panel frame, and the only way to photograph a
  // converted control's list: it exists only while the panel is open, and an open panel cannot
  // double as the route's closed-state frame. This one is unticked, unlike the checks studio's.
  managerCase({
    id: 'manager-gathering-task-node-respawn-list',
    label: 'Manager — Gathering resource node respawn list',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-smithing' },
    // Stops on the trigger and clicks no row, so the list is still open when the frame is taken.
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="sm-task-prospect"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: '[data-gathering-task-node-respawn]' },
    ],
    expectView: 'gathering-task-edit',
    // Three claims a closed frame cannot make: the panel exists, it is the unticked list, and it
    // names the policy in the GM's words rather than the `overTime` the model stores.
    expectSelector:
      '.fabricate-manager .fabricate-select-popover:not(.fabricate-select-popover-ticked)' +
      ' [data-popover-option="overTime"] .fabricate-select-label',
    // The panel sits inside the application root rather than clipped by the card it opened from.
    expectContained: [{ container: '.fabricate-manager', target: '.fabricate-select-popover' }],
    kinds: ['manager', 'environments'],
    sourceMatches: [GATHERING_TASK_EDITOR_PATTERN, ...ANCHORED_POPOVER_SOURCES],
  }),
  // The stamina row's modifier picker reached no frame at all until this case, and it is
  // the only converted control in this editor whose panel is TICKED. The row exists only under
  // the stamina economy, so the state is driven: enable the mode in Settings, then author a row.
  managerCase({
    id: 'manager-gathering-task-stamina-modifier-list',
    label: 'Manager — Gathering task stamina modifier list',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    // Stops on the trigger and clicks no row, so the list is still open when the frame is taken.
    steps: [
      ...taskLibrary({ stamina: true }),
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: '[data-gathering-add-stamina-modifier]' },
      { selector: '[data-gathering-stamina-modifier-select]' },
    ],
    expectView: 'gathering-task-edit',
    // Three claims a closed frame cannot make: the panel exists, it is the ticked list, and the
    // world's longest modifier name renders whole in it rather than ellipsised.
    expectSelector:
      '.fabricate-manager .fabricate-select-popover.fabricate-select-popover-ticked' +
      ' [data-popover-option="hb-mod-weather"] .fabricate-select-label',
    expectContained: [{ container: '.fabricate-manager', target: '.fabricate-select-popover' }],
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      GATHERING_TASK_EDITOR_PATTERN,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  // One authored stamina row, closed, wide and narrow: its Decrease switch and the summary caption.
  ...[
    ['', null],
    ['-narrow', { width: 640, height: 720 }],
  ].map(([suffix, position]) =>
    managerCase({
      id: `manager-gathering-task-stamina-modifier-row${suffix}`,
      label: `Manager — Gathering task stamina modifier row${suffix.replace('-', ', ')}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism' },
      ...(position && { position }),
      steps: [
        ...taskLibrary({ stamina: true }),
        {
          selector:
            '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
        },
        { selector: '[data-gathering-add-stamina-modifier]' },
        { selector: '[data-gathering-task-stamina]', scroll: true },
      ],
      expectView: 'gathering-task-edit',
      expectSelector:
        '.fabricate-manager [data-gathering-task-stamina]' +
        ':has([data-gathering-stamina-modifier-operator="-"] input:checked)' +
        ' [data-gathering-task-stamina-summary]',
      kinds: ['manager', 'environments'],
      sourceMatches: [GATHERING_TASK_EDITOR_PATTERN],
    })
  ),
  ...[
    { suffix: 'normal', width: 1280, height: 820 },
    { suffix: 'narrow', width: 1000, height: 720 },
  ].flatMap(({ suffix, width, height }) =>
    ['task-availability', 'task-tools', 'event-availability'].map((state) => {
      const kind = state.startsWith('task') ? 'task' : 'event';
      const tools = state === 'task-tools';
      const availability = `[data-gathering-${kind}-availability]`;
      const toolCard = '[data-gathering-task-required-tools]';
      const toolPill = `${toolCard} [data-recipe-group-id="single:hb-tool-mortar"]`;
      const focus = tools ? toolCard : availability;
      // A task's biomes are a list card of its own; its weather and time keep the menus.
      const fields =
        kind === 'task' ? ['timeOfDay', 'weather'] : ['biomes', 'timeOfDay', 'weather'];
      const emptyFields = fields.map(
        (field) => `[data-gathering-${kind}-availability-pills="${field}"] .manager-empty.is-field`
      );
      // The task's emptied Biomes card sits above the scrolled-to card, so it is claimed, not contained.
      const claimed =
        kind === 'task' ? [...emptyFields, '[data-gathering-task-biomes-empty]'] : emptyFields;
      return managerCase({
        id: `manager-gathering-${state}-feedback-${suffix}`,
        label: `Manager — Gathering ${state} feedback ${suffix}`,
        reaches: 'beyond',
        smokeLabels: [],
        query: { system: 'lab-herbalism' },
        position: { width, height },
        steps: [
          'Gathering',
          { selector: `#manager-gathering-nav-${kind === 'task' ? 'tasks' : 'encounters'}` },
          {
            selector:
              `[data-gathering-${kind}-id="${kind === 'task' ? 'hb-task-slowbloom' : 'hb-event-wolves'}"]` +
              ' .fabricate-icon-button[aria-label^="Edit"]',
          },
          ...(kind === 'task'
            ? [
                { selector: '[data-gathering-task-biome-remove]' },
                { selector: `${toolCard} [data-recipe-add="tool"]` },
                { selector: `${toolCard} [data-recipe-option-search]`, fill: 'Mortar' },
                { selector: '[data-recipe-option-suggestion="hb-tool-mortar"]' },
              ]
            : []),
          ...fields.flatMap((field) => [
            {
              selector: `[data-gathering-${kind}-field="${field}"] .manager-condition-menu-button`,
            },
            { selector: `[data-gathering-${kind}-availability-option="${field}"]`, press: 'Enter' },
            {
              selector: `[data-gathering-${kind}-availability-pill="${field}"] [data-chip-remove]`,
              press: 'Space',
            },
          ]),
          { selector: focus, scroll: true },
        ],
        expectView: `gathering-${kind}-edit`,
        expectSelector:
          `.fabricate-manager${claimed.map((selector) => `:has(${selector})`).join('')}` +
          (kind === 'task' ? `:has(${toolPill})` : ''),
        expectVisible: focus,
        expectCenterHit: tools ? `${toolPill} [data-recipe-remove]` : null,
        expectNoHorizontalOverflow: focus,
        expectContained: (tools ? [toolPill, `${toolPill} [data-recipe-remove]`] : emptyFields).map(
          (target) => ({ container: '.manager-main', target })
        ),
        kinds: ['manager', 'environments', 'responsive'],
        sourceMatches: [
          // One dirty-draft frame per editor stands for the route model, and the Required Tools
          // frame for the task's tool-reference handlers.
          ...(suffix === 'normal' ? [GATHERING_ROUTE_MODEL_PATTERN] : []),
          /^src\/ui\/svelte\/apps\/manager\/Gathering(TaskEditView|EventEditView)\.svelte$/,
          ...(kind === 'task' ? [GATHERING_TASK_EDITOR_PATTERN] : []),
        ],
      });
    })
  ),
  managerCase({
    id: 'manager-gathering-task-editor-straight',
    label: 'Manager — Gathering task Direct yields',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-herbalism', gatheringTaskMode: 'straight' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      taskTab('results'),
      { selector: '[data-gathering-task-results]', scroll: true },
    ],
    expectView: 'gathering-task-edit',
    expectSelector: '[data-gathering-task-results="straight"] [data-recipe-result-item]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader|GatheringTaskEditView)\.svelte|headerBreadcrumbs\.js)$/,
      GATHERING_TASK_EDITOR_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/recipe\/Recipe(ResultGroupCard|ResultsSection)\.svelte$/,
    ],
  }),
  // A Direct task's result on Rolled beside a second on Fixed: the gathering surface of
  // the result row.
  managerCase({
    id: 'manager-gathering-task-editor-straight-rolled',
    label: 'Manager — Gathering task Direct yields, a rolled amount',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-herbalism', gatheringTaskMode: 'straight' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      taskTab('results'),
      { selector: '[data-gathering-task-results]', scroll: true },
      { selector: `${STRAIGHT_RESULT} [data-recipe-option-amount-mode="rolled"]` },
      { selector: `${STRAIGHT_RESULT} [data-recipe-option-formula]`, fill: '1d4+1' },
      { selector: '[data-gathering-task-results="straight"] [data-recipe-add="result-item"]' },
      { selector: '.manager-travel-option:has-text("Moonleaf")' },
    ],
    expectView: 'gathering-task-edit',
    expectSelector: `${STRAIGHT_RESULT} [data-recipe-option-formula]:not([aria-invalid])`,
    expectLayout: {
      containerSelector: '[data-gathering-task-results="straight"]',
      oneLineRows: STRAIGHT_RESULT,
      alignedRight: `${STRAIGHT_RESULT} .manager-recipe-option-remove`,
      alignedLeft: `${STRAIGHT_RESULT} [role="radiogroup"]`,
    },
    expectContained: [
      { container: STRAIGHT_RESULT, target: `${STRAIGHT_RESULT} .manager-recipe-option-remove` },
    ],
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_TASK_EDITOR_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/recipe\/Recipe(ResultGroupCard|ResultsSection)\.svelte$/,
    ],
  }),
  ...['straight', 'routed'].map((mode) =>
    managerCase({
      id: `manager-gathering-task-editor-${mode}-narrow`,
      label: `Manager — Gathering task ${mode}, narrow`,
      smokeLabels: [],
      reaches: 'beyond',
      position: { width: 1000, height: 720 },
      query: { system: 'lab-herbalism', gatheringTaskMode: mode },
      steps: [
        'Gathering',
        { selector: '#manager-gathering-nav-tasks' },
        {
          selector:
            '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
        },
        taskTab('results'),
        { selector: '[data-gathering-task-results]', scroll: true },
      ],
      expectView: 'gathering-task-edit',
      expectSelector: `[data-gathering-task-results="${mode}"]`,
      kinds: ['manager', 'environments', 'responsive'],
      sourceMatches: [
        GATHERING_ROUTE_MODEL_PATTERN,
        /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader|GatheringTaskEditView)\.svelte|headerBreadcrumbs\.js)$/,
        GATHERING_TASK_EDITOR_PATTERN,
        /^src\/ui\/svelte\/apps\/manager\/recipe\/Recipe(ResultGroupCard|ResultsSection)\.svelte$/,
      ],
    })
  ),
  managerCase({
    id: 'manager-gathering-task-editor-routed',
    label: 'Manager — Gathering task Matched check yields',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-herbalism', gatheringTaskMode: 'routed' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      taskTab('results'),
      { selector: '[data-gathering-task-results]', scroll: true },
    ],
    expectView: 'gathering-task-edit',
    expectSelector: '[data-gathering-routed-tier-status="lab-abundant"][data-match-count="1"]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader|GatheringTaskEditView)\.svelte|headerBreadcrumbs\.js)$/,
      GATHERING_TASK_EDITOR_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/recipe\/Recipe(ResultGroupCard|ResultsSection)\.svelte$/,
    ],
  }),
  managerCase({
    id: 'manager-gathering-task-editor-routed-unmatched',
    label: 'Manager — Gathering task Unmatched check yields',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-herbalism', gatheringTaskMode: 'routed-unmatched' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      taskTab('results'),
      { selector: '[data-gathering-task-results]', scroll: true },
    ],
    expectView: 'gathering-task-edit',
    expectSelector: '[data-gathering-routed-tier-status="lab-abundant"][data-match-count="0"]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader|GatheringTaskEditView)\.svelte|headerBreadcrumbs\.js)$/,
      GATHERING_TASK_EDITOR_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/recipe\/Recipe(ResultGroupCard|ResultsSection)\.svelte$/,
    ],
  }),
  managerCase({
    id: 'manager-gathering-task-availability-menu',
    label: 'Manager — Gathering task Add biome picker open',
    // Beyond the smoke: no smoke routine opens an availability menu, so there is no counterpart frame.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    // `hb-task-slowbloom` authors one of four biomes, so the picker opens on the three unselected ones.
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: '[data-gathering-task-biomes]', scroll: true },
      { selector: '[data-gathering-task-biome-add]' },
    ],
    expectView: 'gathering-task-edit',
    // The portaled panel and an option inside it: either alone is satisfied by a state this case is not about.
    expectSelector: '.fabricate-manager .manager-travel-popover [data-gathering-task-biome-option]',
    // A field-sized panel keeps its own padding when the hero's moves.
    expectLayout: {
      controls: [
        {
          selector: '[data-gathering-task-availability-pills="weather"] .manager-empty.is-field',
          styles: 'padding: 4px 8px',
        },
      ],
    },
    kinds: ['manager', 'environments'],
    sourceMatches: [
      // The biome options are the modifier handlers' vocabulary read.
      GATHERING_ROUTE_MODEL_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/Gathering(EventEditView|TaskEditView)\.svelte$/,
      GATHERING_TASK_EDITOR_PATTERN,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  // A d100 task's Results tab at the stacking width: the side rail stays, and the drop
  // rail stacks beneath the editor, so the tab bar sits where Overview left it.
  managerCase({
    id: 'manager-gathering-task-editor-stacked',
    label: 'Manager — Gathering task editor stacked, Results',
    smokeLabels: ['manager-gathering-task-editor-stacked'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: ['Gathering', ...OPEN_SLOWBLOOM_TASK, taskTab('results')],
    expectView: 'gathering-task-edit',
    expectSelector:
      '.fabricate-manager:not([data-gathering-task-layout]) .manager-body > aside.manager-inspector [data-gathering-task-drop-inspector]',
    expectCenterHit: '[data-gathering-task-tab="results"]',
    // 1000x720, the width its smoke counterpart stacks at; 1280x820 was the normal geometry.
    position: { width: 1000, height: 720 },
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/Environment/,
      /^src\/ui\/svelte\/apps\/manager\/Gathering(Economy|EventEditView|EventsBrowserView|MapLinksTab|PartiesTab|RealmsTab|TaskEditView|TasksBrowserView)/,
      GATHERING_TASK_EDITOR_PATTERN,
    ],
  }),
  // The ranked drop rules at the intermediate width: the ordered list's numbers, grips and move
  // buttons over two rows, each a picker row that wraps rather than scrolls.
  managerCase({
    id: 'manager-gathering-task-drops-ranked-narrow',
    label: 'Manager — Gathering task drop rules, ranked, at the intermediate width',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringTaskMode: 'reward-rule' },
    steps: [
      'Gathering',
      ...OPEN_SLOWBLOOM_TASK,
      taskTab('results'),
      { selector: '[data-gathering-task-drop-rules]', scroll: true },
    ],
    position: { width: 1180, height: 1000 },
    expectView: 'gathering-task-edit',
    expectSelector: '.fabricate-manager [data-gathering-task-drop-rules] [data-sortable-ordinal]',
    expectCenterHit: '[data-gathering-task-drop-rules] [data-sortable-move="down"]:not([disabled])',
    expectNoHorizontalOverflow: '[data-gathering-task-drop-rules]',
    // Two lines a row, each at one left edge on every row: the subject and its band, then the
    // chance and the amount.
    expectLayout: {
      containerSelector: '[data-gathering-task-drop-rules]',
      wrappedRows: {
        rows: '[data-gathering-task-drop-rules] [data-recipe-option]',
        lines: [
          [
            '.manager-recipe-option-lead',
            '.manager-recipe-option-name-field',
            '[data-gathering-drop-rarity]',
          ],
          ['.manager-gathering-drop-chance', '[data-recipe-option-amount-mode]'],
        ],
      },
      alignedLeft: '[data-gathering-task-drop-rules] .manager-gathering-drop-odds',
    },
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: [GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN],
  }),
  managerCase({
    id: 'manager-environment-edit-placeholder',
    label: 'Manager — Environment edit placeholder',
    smokeLabels: ['manager-environment-edit-placeholder'],
    // The environment editor's Overview tab, with the summary, linked-scene, validation and runtime inspector beside it.
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: [
      'Gathering',
      {
        selector:
          '.manager-environment-row[data-environment-id="hb-env-grove"] .fabricate-icon-button[aria-label^="Edit"]',
      },
    ],
    expectView: 'environment-edit',
    // The unchecked composition segment owns its pointer target.
    expectCenterHit: '[data-composition-mode-option="manual"]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/EnvironmentEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/environment\/(?:EnvironmentOverviewTab|CompositionModeControl)\.svelte$/,
      GATHERING_ROUTE_MODEL_PATTERN,
      ...ENVIRONMENT_EDITOR_STATE_MATCHES,
    ],
  }),
  ...[
    { suffix: 'normal', width: 1280, height: 820 },
    { suffix: 'narrow', width: 1000, height: 720 },
  ].map(({ suffix, width, height }) => {
    const fields = [
      '[data-environment-field="includedRealmIds"]',
      '.manager-environment-context-biomes',
    ];
    const emptyFields = fields.map((field) => `${field} .manager-empty.is-field`);
    // Both add controls are `<Select>` triggers, and neither carries a hook of its
    // own, so each is addressed by the trigger class inside its own field.
    const addTriggers = fields.map((field) => `${field} .fabricate-select-trigger`);
    const context = '[data-overview-section="context"]';
    return managerCase({
      id: `manager-environment-empty-membership-${suffix}`,
      label: `Manager — Environment empty realms and biomes ${suffix}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism' },
      position: { width, height },
      // Herbalism opts out of realms; enable participation through the existing settings UI.
      steps: [
        'System Overview',
        { selector: '#system-tab-settings' },
        { selector: '[data-gathering-realm-toggle]', press: 'Space' },
        'Gathering',
        {
          selector:
            '.manager-environment-row[data-environment-id="hb-env-grove"] .fabricate-icon-button[aria-label^="Edit"]',
        },
        ...[
          ['realm', 'hb-realm-verdant'],
          ['biome', 'forest'],
        ].flatMap(([kind, id], index) => {
          const remove = `[data-environment-${kind}-pill="${id}"] [data-chip-remove]`;
          return [
            { selector: remove, press: 'Space' },
            ...chooseSelectOption(addTriggers[index], id),
            { selector: remove, press: 'Space' },
          ];
        }),
        { selector: context, scroll: true },
      ],
      expectView: 'environment-edit',
      expectSelector: `.fabricate-manager${emptyFields.map((selector) => `:has(${selector})`).join('')}`,
      expectVisible: context,
      expectNoHorizontalOverflow: context,
      expectContained: [...emptyFields, ...addTriggers].map((target) => ({
        container: '.manager-main',
        target,
      })),
      kinds: ['manager', 'environments', 'responsive'],
      sourceMatches: [
        GATHERING_ROUTE_MODEL_PATTERN,
        /^src\/ui\/svelte\/apps\/manager\/environment\/EnvironmentOverviewTab\.svelte$/,
      ],
    });
  }),
  // The environment editor's first open-panel frame, and its ticked list, so the tick
  // gutter's bite out of the panel width is read against a six-level vocabulary.
  managerCase({
    id: 'manager-environment-danger-level-list',
    label: 'Manager — Environment danger level list',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    // Stops on the trigger and clicks no row, so the list is still open when the frame is taken.
    steps: [
      'Gathering',
      {
        selector:
          '.manager-environment-row[data-environment-id="hb-env-grove"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: '[data-environment-field="dangerLevel"]' },
    ],
    expectView: 'environment-edit',
    // Three claims a closed frame cannot make: the panel exists, it is the ticked list, and it
    // names the level in the GM's words rather than the `hazardous` the model stores.
    expectSelector:
      '.fabricate-manager .fabricate-select-popover.fabricate-select-popover-ticked' +
      ' [data-popover-option="hazardous"] .fabricate-select-label',
    // The panel sits inside the application root rather than clipped by the card it opened from.
    expectContained: [{ container: '.fabricate-manager', target: '.fabricate-select-popover' }],
    kinds: ['manager', 'environments'],
    sourceMatches: [
      // The danger levels are the modifier handlers' vocabulary read.
      GATHERING_ROUTE_MODEL_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/environment\/EnvironmentOverviewTab\.svelte$/,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-environment-edit-events',
    label: 'Manager — Environment edit Events tab',
    smokeLabels: ['manager-environment-edit-events'],
    // `exact`: the smoke's own walk clicks this tab and photographs it without selecting anything.
    reaches: 'exact',
    // No fixture change.
    query: { system: 'lab-herbalism' },
    steps: [
      'Gathering',
      {
        selector:
          '.manager-environment-row[data-environment-id="hb-env-grove"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: '#environment-tab-events' },
    ],
    expectView: 'environment-edit',
    // The route survives a tab click that did nothing, so the assertion names the tab panel and the inspector.
    expectSelector:
      '.fabricate-manager:has([data-environment-tab="events"] .manager-environment-comp-entry.is-selected)' +
      ' [data-record-inspector="event"]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      ENVIRONMENT_DIR_EXCEPT_VALIDATION_TAB,
      /^src\/ui\/svelte\/apps\/manager\/EnvironmentEditView\.svelte$/,
      ...ENVIRONMENT_EDITOR_STATE_MATCHES,
    ],
  }),
  // A composition row's overrides open in place in that row, and the scene link is
  // authored on the Overview tab's own card, so the rail beside both is read-only.
  ...[
    { suffix: 'normal', width: 1280, height: 820 },
    { suffix: 'narrow', width: 1000, height: 720 },
  ].flatMap(({ suffix, width, height }) =>
    [
      ['task', 'lab-smithing', 'sm-env-mine', 'tasks', 'sm-task-prospect'],
      ['event', 'lab-herbalism', 'hb-env-grove', 'events', 'hb-event-storm'],
    ].map(([kind, system, environment, tab, record]) => {
      const row = `[data-environment-tab="${tab}"] .fabricate-sortable-list-row.is-expanded[data-record-id="${record}"]`;
      const input = `${row} [data-drop-rate-adjustment-input]`;
      return managerCase({
        id: `manager-environment-edit-${kind}-row-open-${suffix}`,
        label: `Manager — Environment edit ${kind} row overrides open ${suffix}`,
        reaches: 'beyond',
        smokeLabels: [],
        query: { system },
        position: { width, height },
        steps: [
          'Gathering',
          {
            selector: `.manager-environment-row[data-environment-id="${environment}"] .fabricate-icon-button[aria-label^="Edit"]`,
          },
          { selector: `#environment-tab-${tab}` },
          { selector: `[data-sortable-disclosure="${record}"]` },
          { selector: input, scroll: true },
        ],
        expectView: 'environment-edit',
        expectSelector: `.fabricate-manager ${row} [data-composition-override-body="${kind}"]`,
        expectNoHorizontalOverflow: `[data-environment-tab="${tab}"]`,
        expectCenterHit: input,
        kinds: ['manager', 'environments', ...(suffix === 'narrow' ? ['responsive'] : [])],
        sourceMatches: [
          GATHERING_ROUTE_MODEL_PATTERN,
          ENVIRONMENT_DIR_EXCEPT_VALIDATION_TAB,
          /^src\/ui\/svelte\/apps\/manager\/EnvironmentEditView\.svelte$/,
        ],
      });
    })
  ),
  ...[
    ['linked', 'hb-env-grove', { width: 1280, height: 820 }, '[data-overview-scene-unlink]'],
    [
      'unlinked-narrow',
      'hb-env-ridge',
      { width: 1000, height: 720 },
      '[data-overview-section="scene"] [data-manager-item-drop-zone]',
    ],
  ].map(([state, environment, position, hit]) =>
    managerCase({
      id: `manager-environment-edit-scene-${state}`,
      label: `Manager — Environment edit Linked scene card, ${state}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism' },
      position,
      steps: [
        'Gathering',
        {
          selector: `.manager-environment-row[data-environment-id="${environment}"] .fabricate-icon-button[aria-label^="Edit"]`,
        },
        { selector: '[data-overview-section="scene"]', scroll: true },
      ],
      expectView: 'environment-edit',
      expectSelector:
        state === 'linked'
          ? '.fabricate-manager [data-overview-section="scene"] [data-overview-scene-linked]'
          : '.fabricate-manager [data-overview-section="scene"] [data-item-drop-zone="scene"]:not([data-overview-scene-linked])',
      expectNoHorizontalOverflow: '[data-overview-section="scene"]',
      expectCenterHit: hit,
      kinds: ['manager', 'environments', ...(state === 'linked' ? [] : ['responsive'])],
      sourceMatches: [
        GATHERING_ROUTE_MODEL_PATTERN,
        ENVIRONMENT_DIR_EXCEPT_VALIDATION_TAB,
        /^src\/ui\/svelte\/apps\/manager\/EnvironmentEditView\.svelte$/,
      ],
    })
  ),
  // A row outside the ordered list opens the same body through its own grid track, at the floor.
  managerCase({
    id: 'manager-environment-edit-available-row-open-narrow',
    label: 'Manager — Environment edit Available-to-add row overrides open narrow',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    position: { width: 1000, height: 720 },
    steps: [
      'Gathering',
      {
        selector:
          '.manager-environment-row[data-environment-id="hb-env-thicket"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: '#environment-tab-tasks' },
      { selector: '[data-composition-disclosure="hb-task-spring"]' },
      { selector: `${AVAILABLE_SPRING_ROW} [data-drop-rate-adjustment-input]`, scroll: true },
    ],
    expectView: 'environment-edit',
    expectSelector: `.fabricate-manager ${AVAILABLE_SPRING_ROW} [data-composition-override-body="task"]`,
    expectNoHorizontalOverflow: '[data-environment-tab="tasks"]',
    expectCenterHit: `${AVAILABLE_SPRING_ROW} [data-drop-rate-adjustment-input]`,
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      ENVIRONMENT_DIR_EXCEPT_VALIDATION_TAB,
      /^src\/ui\/svelte\/apps\/manager\/EnvironmentEditView\.svelte$/,
    ],
  }),
  // The ranked event strip's 94px lead: the grip, the badge and the disclosure over each row.
  managerCase({
    id: 'manager-environment-edit-events-ranked',
    label: 'Manager — Environment edit Events tab, highest-ranked event selection',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      ...gatheringTab('rules'),
      ...chooseSelectOption('#manager-gathering-rule-events', 'highestRankedDrop'),
      { selector: '#manager-gathering-nav-environments' },
      {
        selector:
          '.manager-environment-row[data-environment-id="hb-env-grove"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: '#environment-tab-events' },
    ],
    expectView: 'environment-edit',
    expectSelector:
      '.fabricate-manager [data-environment-tab="events"] .manager-environment-comp-head.has-rank-controls',
    expectCenterHit: '[data-environment-tab="events"] [data-sortable-grip]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      ENVIRONMENT_DIR_EXCEPT_VALIDATION_TAB,
      /^src\/ui\/svelte\/apps\/manager\/EnvironmentEditView\.svelte$/,
    ],
  }),
  managerCase({
    id: 'manager-gathering-events-normal',
    label: 'Manager — Gathering events normal',
    smokeLabels: ['manager-gathering-events-normal'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    // `encounters`, not `events`: the nav item's id is the route key, and only the label says Events.
    steps: ['Gathering', { selector: '#manager-gathering-nav-encounters' }],
    // The events library is a section of the environments route, so the second step moves the section.
    expectView: 'environments',
    // The inspector fact is the only evidence that the event browser calls `activeEnvironmentsForRecord` correctly.
    expectSelector: '.fabricate-manager [data-gathering-event-fact="environments"]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/Environment/,
      /^src\/ui\/svelte\/apps\/manager\/Gathering(Economy|EventEditView|EventsBrowserView|MapLinksTab|PartiesTab|RealmsTab|TaskEditView|TasksBrowserView)/,
      // The facts this case exists to show are computed and rendered here.
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      // And drawn by the leaf they moved into.
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringEventInspector\.svelte$/,
      // The "Used in environments" card the event inspector mounts.
      /^src\/ui\/svelte\/apps\/manager\/environment\/EnvironmentUsageCard\.svelte$/,
      // And the rail that renders that leaf, since it moved out of the root too.
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringInspectorRail\.svelte$/,
      BROWSER_LIST_STATE_MATCH,
    ],
  }),
  managerCase({
    id: 'manager-gathering-event-editor-normal',
    label: 'Manager — Gathering event editor normal',
    smokeLabels: ['manager-gathering-event-editor-normal'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-encounters' },
      {
        selector:
          '[data-gathering-event-id="hb-event-wolves"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      // The danger pills into frame.
      { selector: '[data-gathering-event-danger-pills]', scroll: true },
    ],
    expectView: 'gathering-event-edit',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/Environment/,
      /^src\/ui\/svelte\/apps\/manager\/Gathering(Economy|EventEditView|EventsBrowserView|MapLinksTab|PartiesTab|RealmsTab|TaskEditView|TasksBrowserView)/,
      // This is the only frame that draws the event half of the shared modifier panel, and neither
      // pattern above reaches `environment/`.
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringModifierEditor\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringEventInspector\.svelte$/,
      // And the rail that renders that leaf, since it moved out of the root too.
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringInspectorRail\.svelte$/,
    ],
  }),
  managerCase({
    id: 'manager-gathering-task-drop-modifiers-normal',
    label: 'Manager — Gathering task drop modifiers normal',
    // Beyond the smoke: its walk never selects a drop, so no existing frame draws this column.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    // The rail's gathering group is a submenu, so the task library is two clicks; the drop row is
    // the third, and the drop panel is the aside's third track.
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      taskTab('results'),
      SELECT_SLOWBLOOM_DROP,
      { selector: '[data-gathering-drop-condition-modifiers="biome"]', scroll: true },
    ],
    expectView: 'gathering-task-edit',
    // The drop half of the shared modifier panel, which no other case in the registry reaches.
    expectSelector:
      '.fabricate-manager .manager-inspector [data-gathering-drop-condition-modifiers="biome"]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_ROUTE_MODEL_PATTERN,
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringModifierEditor\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringTaskInspector\.svelte$/,
      // And the rail that renders that leaf, since it moved out of the root too.
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringInspectorRail\.svelte$/,
      // Its drop row sits on the Results tab.
      GATHERING_TASK_EDITOR_PATTERN,
    ],
  }),
  // The two compact typeaheads' lists open, which no case drew: the component browser's
  // tag filter and the drop's character-modifier search, each a `Typeahead` over the search field.
  managerCase({
    id: 'manager-gathering-task-component-tag-suggestions',
    label: 'Manager — Gathering task component browser, the tag list open',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Gathering',
      ...OPEN_SLOWBLOOM_TASK,
      taskTab('results'),
      { selector: '[data-gathering-component-tag-search]', scroll: true },
      { selector: '[data-gathering-component-tag-search] input', fill: 'p' },
    ],
    expectView: 'gathering-task-edit',
    expectSelector:
      '.fabricate-manager > .fabricate-typeahead-list[data-gathering-component-tag-suggestions]' +
      ' [data-gathering-component-tag-suggestion]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      GATHERING_TASK_EDITOR_PATTERN,
      TYPEAHEAD_COMBOBOX_SOURCE,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-gathering-task-drop-modifier-suggestions',
    label: 'Manager — Gathering task drop, the character-modifier list open',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Gathering',
      ...OPEN_SLOWBLOOM_TASK,
      taskTab('results'),
      SELECT_SLOWBLOOM_DROP,
      { selector: '[data-gathering-drop-character-modifiers]', scroll: true },
      { selector: '[data-gathering-drop-character-modifier-search] input', fill: 'i' },
    ],
    expectView: 'gathering-task-edit',
    expectSelector:
      '.fabricate-manager > .fabricate-typeahead-list[data-gathering-drop-character-modifier-suggestions]' +
      ' [data-gathering-drop-character-modifier-suggestion]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringModifierEditor\.svelte$/,
      TYPEAHEAD_COMBOBOX_SOURCE,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-gathering-task-drop-condition-modifier-attached',
    label: 'Manager — Gathering task drop with an attached condition modifier',
    // Beyond the smoke: it attaches a biome modifier, so a condition modifier's one-line rule row
    // is on screen, which the empty card above never draws.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      taskTab('results'),
      SELECT_SLOWBLOOM_DROP,
      {
        selector: '[data-gathering-drop-condition-modifier-picker="biome"] .fabricate-icon-button',
      },
      { selector: '[data-gathering-drop-condition-modifiers="biome"]', scroll: true },
    ],
    expectView: 'gathering-task-edit',
    expectSelector:
      '.fabricate-manager .manager-inspector [data-gathering-drop-condition-modifiers="biome"] [data-gathering-drop-modifier-id]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringModifierEditor\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringTaskInspector\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringInspectorRail\.svelte$/,
      GATHERING_TASK_EDITOR_PATTERN,
    ],
  }),
  managerCase({
    id: 'manager-gathering-task-drop-character-modifier-attached',
    label: 'Manager — Gathering task drop with an attached character modifier',
    // Beyond the smoke: it attaches a library modifier, so the reference row's operator select
    // and its sign tone are on screen, which no other frame draws.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      taskTab('results'),
      { selector: '[data-gathering-task-drop-id="hb-slowbloom-drop"]' },
      { selector: '[data-gathering-drop-character-modifier-search] input', fill: 'Herb' },
      {
        selector: '[data-gathering-drop-character-modifier-suggestion="hb-mod-herbalism-training"]',
      },
      { selector: '[data-gathering-drop-character-modifier-ref]', scroll: true },
    ],
    expectView: 'gathering-task-edit',
    expectSelector:
      '.fabricate-manager .manager-inspector [data-gathering-drop-character-modifier-ref]' +
      ' .manager-character-modifier-operator-select.is-positive .fabricate-select-trigger',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringModifierEditor\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringTaskInspector\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringInspectorRail\.svelte$/,
      GATHERING_TASK_EDITOR_PATTERN,
    ],
  }),
  taskOverrideCase({
    id: 'manager-gathering-task-editor-check-fixed-over',
    label: 'higher is better, fixed DC',
    field: 'dcOverride',
    frame: 23,
    sees: 'fixed',
  }),
  taskOverrideCase({
    id: 'manager-gathering-task-editor-check-fixed-under',
    label: 'lower is better, fixed target',
    field: 'dcOverride',
    frame: 23,
    sees: 'fixed',
  }),
  taskOverrideCase({
    id: 'manager-gathering-task-editor-check-add',
    label: 'character value, added adjustment, a character chosen',
    field: 'adjustmentOverride',
    frame: 24,
    sees: 'resolved',
  }),
  taskOverrideCase({
    id: 'manager-gathering-task-editor-check-multiply',
    label: 'character value, multiplied adjustment, a character chosen',
    field: 'adjustmentOverride',
    frame: 24,
    sees: 'resolved',
  }),
  taskOverrideCase({
    id: 'manager-gathering-task-editor-check-default',
    label: 'character value, system default, no character chosen',
    field: 'adjustmentOverride',
    frame: 24,
    sees: 'no-character',
  }),
  // A kind switch left this kept override invalid; the field itself names it.
  taskOverrideCase({
    id: 'manager-gathering-task-editor-check-invalid',
    label: 'character value, a kept override invalid for its kind',
    field: 'adjustmentOverride',
    frame: 24,
    sees: 'adjustment-invalid',
  }),
  taskOverrideCase({
    id: 'manager-gathering-task-editor-check-count',
    label: 'counting successes, one successes needed stepper',
    field: 'successesOverride',
    frame: 25,
    sees: 'count',
    claim:
      ':has([data-gathering-task-successes-override][placeholder="System default"])' +
      ':has([data-gathering-task-override-kept])',
  }),
  // The check reads no override, so the card says so and keeps the field.
  ...[
    ['dc-system', 'one DC for every attempt', 'system'],
    ['fixed-bands', 'fixed roll bands', 'fixed'],
  ].map(([state, what, ignored]) =>
    taskOverrideCase({
      id: `manager-gathering-task-editor-check-${state}`,
      label: `${what}, the override kept and ignored`,
      field: 'dcOverride',
      frame: 23,
      // Fixed bands grade by range, so the card draws no Player sees line.
      sees: state === 'fixed-bands' ? null : 'fixed',
      claim: `[data-gathering-task-override-ignored="${ignored}"]:has([data-gathering-task-override-ignored-note])`,
    })
  ),
  // The task picks one of its check's difficulty tiers, and one since deleted from the check.
  ...[
    ['tier', 'a difficulty tier chosen', 'chosen'],
    ['tier-missing', 'a deleted difficulty tier, warned', 'missing'],
  ].map(([state, what, tier]) =>
    taskOverrideCase({
      id: `manager-gathering-task-editor-check-${state}`,
      label: what,
      field: 'dcOverride',
      frame: 23,
      sees: 'fixed',
      claim:
        ':has([data-gathering-task-dc-source="tier"] input:checked)' +
        `:has([data-gathering-task-check-tier-field="${tier}"])`,
    })
  ),
  // The task's own DC over its chosen tier: the switch's Override side and its stepper, wide and
  // narrow, where the one row wraps.
  ...[
    ['', undefined],
    ['-narrow', { width: 1000, height: 720 }],
  ].map(([suffix, position]) =>
    taskOverrideCase({
      id: `manager-gathering-task-editor-check-override${suffix}`,
      label: `its own DC over a chosen tier${suffix.replace('-', ', ')}`,
      state: 'override',
      position,
      field: 'dcOverride',
      frame: 23,
      sees: 'fixed',
      claim:
        ':has([data-gathering-task-dc-source="override"] input:checked)' +
        ':has([data-gathering-task-dc-override-hint])' +
        ':not(:has([data-gathering-task-check-tier-field]))',
    })
  ),
]);
