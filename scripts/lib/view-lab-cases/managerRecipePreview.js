/**
 * System scope: the iterative recipe editor's Preview tab (issue 3013), a dry run of the staged
 * draft over the `workpiece` Ironworks and its Preview recipes, or its `materials` state, whose
 * `stoke` and `normalise` use up Action Materials (issue 3070). There is no `-materials` ready case:
 * every ready face shows the Used up strip, so `-materials-cards` is the frame that proves the state.
 */

import { managerCase, previewAsActor } from './caseFactories.js';

const EDIT_VIEW = /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/;
const PREVIEW_FOLDER = /^src\/ui\/svelte\/apps\/manager\/recipe\/iterative\/preview\//;
/** Every Preview case claims the editor and the Preview's own folder. */
const PREVIEW_SOURCES = Object.freeze([EDIT_VIEW, PREVIEW_FOLDER]);
/** The Preview's sources and the Setup card's character picker. */
export const ITERATIVE_PREVIEW_SOURCES = Object.freeze([
  ...PREVIEW_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/checks\/PreviewAsPicker\.svelte$/,
]);
/** The running face's shared components, claimed by `-rolled`. */
const RUN_SOURCES = Object.freeze([
  ...PREVIEW_SOURCES,
  /^src\/ui\/svelte\/apps\/journal\/iterative\/(ActionCard|AttemptTable|AttemptLedger)\.svelte$/,
  /^src\/ui\/presenters\/iterative\/attemptCheckKind\.js$/,
  /^src\/ui\/svelte\/apps\/crafting\/detail\/CheckEvidenceRows\.svelte$/,
]);
/** The cards and the ledger a material case draws (issue 3070), claimed without the check's rows. */
const MATERIAL_SOURCES = Object.freeze([
  ...PREVIEW_SOURCES,
  /^src\/ui\/svelte\/apps\/journal\/iterative\/(ActionCard|AttemptLedger)\.svelte$/,
]);
/** The tab strip that offers the Preview, and the tab ids it shares with the editor. */
const PREVIEW_TAB_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeEditorTabs\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/recipeEditTabs\.js$/,
]);

const PREVIEW = '[data-iterative-preview]';
/** The Preview's linked and missing result-macro lines, each one element (issue 3020). */
const MACRO_LINKED = `${PREVIEW} [data-iterative-preview-macro-line]:not([data-iterative-preview-macro-missing])`;
const MACRO_MISSING = `${PREVIEW} [data-iterative-preview-macro-missing]`;
const START = `${PREVIEW} [data-iterative-preview-start]`;
const RESTART = `${PREVIEW} [data-iterative-preview-restart]`;
const CHARACTER = '[data-iterative-preview-character]';
const NO_ACTOR = previewAsActor('no-actor', CHARACTER);
const NEXT = `${PREVIEW} [data-iterative-preview-next]`;
const CARD = (actionId) =>
  `${PREVIEW} [data-iterative-action="${actionId}"] .fabricate-list-row-open`;
const MODE = (mode) => `${PREVIEW} [data-iterative-preview-mode-option="${mode}"]`;
/** An outcome button of the open chooser, which is portaled out of the Preview (issue 3144). */
const OUTCOME = (outcome) => `.fabricate-popover [data-iterative-preview-outcome="${outcome}"]`;
const CHOOSER_BODY = '.fabricate-popover-body';
const FIRST_OUTCOME = `${CHOOSER_BODY} > :first-child`;
const LAST_OUTCOME = `${CHOOSER_BODY} > :nth-last-child(2)`;
const CANCEL = `${CHOOSER_BODY} > :last-child`;
/**
 * The dialog inside the app window, every outcome inside the dialog, and the last outcome and Cancel
 * inside its body, so the body never scrolls (containment is geometric: a clipped control fails).
 */
const chooserFits = (outcomes) => [
  { container: '.fabricate-manager', target: '.fabricate-popover' },
  ...outcomes.map((outcome) => ({ container: '.fabricate-popover', target: OUTCOME(outcome) })),
  { container: CHOOSER_BODY, target: LAST_OUTCOME },
  { container: CHOOSER_BODY, target: CANCEL },
];
const NARROW = Object.freeze({ width: 880, height: 1000 });
/** Back to the tab strip, so `-long-names` shows the clamped trigger, the step card and Counters. */
const TO_TOP = Object.freeze({ selector: '#recipe-tab-preview', scroll: true });
/** Down to the Actions heading, so an 880 frame shows the mode row and the card grid. */
const ACTIONS = Object.freeze({
  selector: `${PREVIEW} [data-iterative-preview-actions]`,
  scroll: true,
});
/** The running face at 880: the mode row wraps inside its card, and the Roll segment is whole. */
const ACTIONS_FIT = Object.freeze([
  `${PREVIEW} .iterative-preview-actions-row`,
  `${PREVIEW} [data-iterative-preview-mode-option="roll"]`,
]);
/** Back up to the Used up strip, so `-used` shows the total over the last session's ledger. */
const USED_STRIP = `${PREVIEW} [data-iterative-preview-used]`;
const TO_USED = Object.freeze({ selector: USED_STRIP, scroll: true });
const PAGER = `${PREVIEW} [data-iterative-sessions] [data-pagination-next]`;
const SESSIONS = `${PREVIEW} [data-iterative-sessions]`;
const CIRCUMSTANCE = `${PREVIEW} [data-iterative-preview-circumstance]`;
/** Opens the head's circumstance picker and picks `id`, each its own click. */
const PICK_CIRCUMSTANCE = (id) => [
  { selector: CIRCUMSTANCE },
  { selector: `.fabricate-picker-popover [data-popover-option="${id}"]` },
];

const id = (row) => `manager-recipe-edit-iterative-preview-${row}`;
const HIT = Object.freeze({ action: 'hammer', outcome: 'success' });
const MISS = Object.freeze({ action: 'hammer', outcome: 'failure' });

/**
 * Each press case's presses after Start, in order: `{ action, outcome }`, an `outcome` pressed in
 * Choose mode, or `'next'`, which takes the next step and starts it before a later press.
 */
export const PREVIEW_PRESS_SCRIPTS = Object.freeze({
  [id('result')]: [{ action: 'stoke' }],
  [id('rolled')]: [{ action: 'hammer' }],
  [id('choose')]: [HIT],
  [id('busy')]: [{ action: 'hammer' }],
  [id('refusal')]: [{ action: 'warp' }],
  [id('sessions')]: Array.from({ length: 6 }, () => ({ action: 'stoke' })),
  [id('step-done')]: [HIT, HIT],
  [id('rest-end')]: [HIT, HIT],
  [id('next-ready')]: [HIT, HIT, 'next'],
  [id('finished')]: [HIT, HIT, 'next', HIT, HIT],
  [id('failed')]: [MISS, MISS, MISS],
  // Issue 3184: Sear ends step 1 leaving Molten at 1 session; one Grind then ends step 2 in failure.
  [id('failed-carried')]: [{ action: 'sear' }, 'next', { action: 'grind' }],
  [id('narrow')]: [HIT, HIT, 'next', HIT],
  [id('used')]: [{ action: 'stoke' }, { action: 'stoke' }],
  [id('statuses')]: [{ action: 'stoke' }, { action: 'stoke' }],
  [id('every-session')]: [{ action: 'stoke' }],
  [id('check-off-last')]: [{ action: 'stoke' }],
  [id('against')]: [{ action: 'stoke' }],
  [id('circumstance-bonus')]: [{ action: 'hammer' }],
  [id('circumstance-log')]: [{ action: 'stoke' }, { action: 'stoke' }],
  // Issue 3020: two Hammer successes end each step, the second on Longsword's fine edge.
  [id('macro')]: [HIT, HIT, 'next', HIT, HIT],
  [id('macro-off')]: [HIT, HIT, 'next', HIT, HIT],
  [id('macro-missing')]: [HIT, HIT, 'next', HIT, HIT],
  [id('macro-many')]: [HIT, HIT, 'next', HIT, HIT],
  // Issue 3088: Stoke under the Bellows Modifier.
  [id('modifier')]: [{ action: 'stoke' }],
  // Issue 3088: step 1 treated as met, then two Hammer successes and Next.
  [id('requirements-later-step')]: [HIT, HIT, 'next'],
});

/** One press's clicks: its mode when that changes, its card, then the outcome it asks for. */
function pressSteps({ action, outcome }, mode) {
  const wanted = outcome ? 'choose' : 'roll';
  return [
    ...(wanted === mode ? [] : [{ selector: MODE(wanted) }]),
    { selector: CARD(action) },
    ...(outcome ? [{ selector: OUTCOME(outcome) }] : []),
  ];
}

/** Start, then each scripted press; `next` takes the next step, and a later press starts it. */
function scriptSteps(script) {
  const steps = [{ selector: START }];
  let mode = 'roll';
  for (const [index, entry] of script.entries()) {
    if (entry === 'next') {
      steps.push({ selector: NEXT });
      if (index < script.length - 1) steps.push({ selector: START });
      continue;
    }
    steps.push(...pressSteps(entry, mode));
    mode = entry.outcome ? 'choose' : 'roll';
  }
  return steps;
}

/** One Preview frame: `recipeId` open on the Preview tab, then `steps`. */
function previewCase({
  id,
  recipeId,
  recipes = 'preview',
  iterative = 'workpiece',
  flags = {},
  steps = [],
  ...entry
}) {
  return managerCase({
    id,
    // `beyond`: the smoke walk never builds an iterative system.
    reaches: 'beyond',
    smokeLabels: [],
    position: { width: 1280, height: 900 },
    query: {
      system: 'lab-ironworks',
      iterative,
      ...(recipes && { iterativeRecipes: recipes }),
      ...flags,
    },
    steps: [
      'Crafting',
      { selector: `[data-recipe-edit="${recipeId}"]` },
      { selector: '#recipe-tab-preview' },
      ...steps,
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes', 'iterative'],
    sourceMatches: PREVIEW_SOURCES,
    ...entry,
  });
}

/** A press case's steps: its press script, then any `after` steps. */
const script = (row, after = []) => [...scriptSteps(PREVIEW_PRESS_SCRIPTS[id(row)]), ...after];

/** Idrin, the lab character who is no guild crafter, and the unmet row's Treat as met (issue 3088). */
const AS_IDRIN = previewAsActor('lab-actor-idrin', CHARACTER);
const TREAT = `${PREVIEW} [data-iterative-preview-requirement][data-met="false"] [data-iterative-preview-treat]`;

export const CASES = Object.freeze([
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-ready',
    label: 'Manager — Recipe edit iterative preview, ready',
    recipeId: 'iw-r-longsword',
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="ready"][data-iterative-preview-steps="2"]`,
    expectCenterHit: ['#recipe-tab-preview', RESTART, START, CHARACTER],
    sourceMatches: [...ITERATIVE_PREVIEW_SOURCES, ...PREVIEW_TAB_SOURCES],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-single',
    label: 'Manager — Recipe edit iterative preview, single step',
    recipeId: 'iw-r-spear',
    expectSelector: `${PREVIEW}[data-iterative-preview-steps="1"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-blocked',
    label: 'Manager — Recipe edit iterative preview, Start blocked',
    recipeId: 'iw-r-tongs',
    expectSelector: `${PREVIEW} [data-iterative-preview-start-note="blocked"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-no-actor',
    label: 'Manager — Recipe edit iterative preview, no actor',
    recipeId: 'iw-r-longsword',
    steps: NO_ACTOR,
    expectSelector: `${PREVIEW}[data-iterative-preview-actor="none"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-start-refused',
    label: 'Manager — Recipe edit iterative preview, Start refused',
    recipeId: 'iw-r-rivet',
    steps: [...NO_ACTOR, { selector: START }],
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="ready"] [data-iterative-preview-last="refusal"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-character',
    label: 'Manager — Recipe edit iterative preview, character picker open',
    recipeId: 'iw-r-longsword',
    steps: [{ selector: CHARACTER }],
    expectSelector:
      `.fabricate-manager:has(${CHARACTER}[aria-expanded="true"]) ` +
      '.fabricate-picker-popover [data-popover-option="no-actor"]',
    sourceMatches: ITERATIVE_PREVIEW_SOURCES,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-mid-run',
    label: 'Manager — Recipe edit iterative preview, workpieces in progress',
    recipeId: 'iw-r-blade',
    iterative: 'populated',
    recipes: 'midRun',
    expectSelector:
      '[data-recipe-editor]:has([data-iterative-preview]):not(:has([data-notice-position]))',
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-running',
    label: 'Manager — Recipe edit iterative preview, running',
    recipeId: 'iw-r-spear',
    steps: [{ selector: START }],
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="running"] [data-iterative-preview-last="idle"]`,
    expectCenterHit: [CARD('hammer'), MODE('roll'), MODE('choose')],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-cards',
    label: 'Manager — Recipe edit iterative preview, action cards',
    recipeId: 'iw-r-longsword',
    steps: [{ selector: START }],
    // The key line stands because Hammer and Planish take the same outcomes.
    expectSelector: `${PREVIEW}:has(.iterative-preview-fx-key) [data-iterative-action="planish"][data-iterative-card-state="disabled"]`,
    expectCenterHit: [CARD('hammer'), CARD('stoke')],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-no-actions',
    label: 'Manager — Recipe edit iterative preview, no actions allowed',
    recipeId: 'iw-r-spear',
    recipes: 'previewNoActions',
    steps: [{ selector: START }],
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="running"] [data-iterative-preview-no-actions]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-no-check',
    label: 'Manager — Recipe edit iterative preview, no usable check',
    recipeId: 'iw-r-rivet',
    recipes: 'previewNoCheck',
    steps: [{ selector: START }],
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="running"]:not(:has([role="radiogroup"]))`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-result',
    steps: script('result'),
    label: 'Manager — Recipe edit iterative preview, no-check result',
    recipeId: 'iw-r-longsword',
    expectSelector: `${PREVIEW} [data-iterative-preview-last="result"][data-iterative-preview-check="none"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-rolled',
    steps: script('rolled'),
    label: 'Manager — Recipe edit iterative preview, rolled check',
    recipeId: 'iw-r-longsword',
    expectSelector: `${PREVIEW} [data-iterative-preview-check="rolled"] [data-check-evidence-rows]`,
    sourceMatches: RUN_SOURCES,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-choose',
    steps: script('choose'),
    label: 'Manager — Recipe edit iterative preview, chosen outcome',
    recipeId: 'iw-r-longsword',
    expectSelector: `${PREVIEW}[data-iterative-preview-mode="choose"] [data-iterative-preview-check="chosen"]`,
    expectCenterHit: [MODE('roll'), MODE('choose'), CARD('hammer')],
  }),
  // Issue 3144: Choose asks on each click, so these frames hold the dialog open on a card.
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-choose-tiers',
    label: 'Manager — Recipe edit iterative preview, the outcome chooser open on Hammer',
    recipeId: 'iw-r-longsword',
    steps: [{ selector: START }, { selector: MODE('choose') }, { selector: CARD('hammer') }],
    expectSelector: `.fabricate-manager:has(${PREVIEW}[data-iterative-preview-mode="choose"]) ${OUTCOME('success')}`,
    expectCenterHit: [FIRST_OUTCOME, LAST_OUTCOME, CANCEL],
    expectContained: chooserFits(['failure', 'success', 'greatSuccess']),
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-choose-own-tier',
    label:
      'Manager — Recipe edit iterative preview, the chooser lists the pressed action’s own outcomes',
    recipeId: 'iw-r-hinge',
    iterative: 'checkPerActionTiers',
    recipes: null,
    steps: [{ selector: START }, { selector: MODE('choose') }, { selector: CARD('strike') }],
    // Strike takes Short, which Stoke and Set the pin cannot, so the cards name their own outcomes.
    expectSelector: `.fabricate-manager:not(:has(.iterative-preview-fx-key)) ${OUTCOME('short')}`,
    expectCenterHit: [FIRST_OUTCOME, LAST_OUTCOME, CANCEL],
    expectContained: chooserFits(['short', 'pass', 'great']),
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-many-tiers',
    label: 'Manager — Recipe edit iterative preview, five outcomes in the chooser',
    recipeId: 'iw-r-longsword',
    recipes: 'previewManyTiers',
    steps: [{ selector: START }, { selector: MODE('choose') }, { selector: CARD('hammer') }],
    expectSelector: `.fabricate-manager:has(${PREVIEW}[data-iterative-preview-mode="choose"]) ${OUTCOME('masterwork')}`,
    expectCenterHit: [FIRST_OUTCOME, LAST_OUTCOME, CANCEL],
    expectContained: chooserFits(['botch', 'failure', 'success', 'greatSuccess', 'masterwork']),
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-many-tiers-narrow',
    label: 'Manager — Recipe edit iterative preview, five outcomes in the chooser at 880',
    recipeId: 'iw-r-longsword',
    recipes: 'previewManyTiers',
    position: NARROW,
    steps: [{ selector: START }, { selector: MODE('choose') }, { selector: CARD('hammer') }],
    expectSelector: `.fabricate-manager:has(${PREVIEW}[data-iterative-preview-mode="choose"]) ${OUTCOME('botch')}`,
    expectCenterHit: [FIRST_OUTCOME, LAST_OUTCOME, CANCEL],
    expectContained: chooserFits(['botch', 'failure', 'success', 'greatSuccess', 'masterwork']),
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-busy',
    steps: script('busy'),
    label: 'Manager — Recipe edit iterative preview, roll pending',
    recipeId: 'iw-r-longsword',
    flags: { labRollPending: '1' },
    expectSelector: `${PREVIEW} [data-iterative-card-state="busy"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-refusal',
    steps: script('refusal'),
    label: 'Manager — Recipe edit iterative preview, refused action',
    recipeId: 'iw-r-dagger',
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="running"] [data-iterative-preview-last="refusal"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-sessions',
    steps: script('sessions', [{ selector: PAGER, scroll: true }]),
    label: 'Manager — Recipe edit iterative preview, paged sessions',
    recipeId: 'iw-r-longsword',
    expectSelector: `${PREVIEW} [data-iterative-sessions][data-iterative-rows="6"]`,
    expectCenterHit: [PAGER],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-step-done',
    steps: script('step-done'),
    label: 'Manager — Recipe edit iterative preview, step succeeded',
    recipeId: 'iw-r-longsword',
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="ended"]:has([data-iterative-preview-next])`,
    expectCenterHit: [NEXT],
  }),
  // Issue 3081: Longsword's first step rests as "Tempering", which its End states.
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-rest-end',
    steps: script('rest-end', [
      { selector: `${PREVIEW} [data-iterative-preview-end]`, scroll: true },
    ]),
    label: 'Manager — Recipe edit iterative preview, a success that rests',
    recipeId: 'iw-r-longsword',
    recipes: 'previewRest',
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="ended"] [data-iterative-preview-rest]`,
    expectCenterHit: [NEXT],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-next-ready',
    steps: script('next-ready'),
    label: 'Manager — Recipe edit iterative preview, step 2 ready',
    recipeId: 'iw-r-longsword',
    expectSelector: `${PREVIEW}[data-iterative-preview-step="1"][data-iterative-preview-phase="ready"]`,
    expectCenterHit: [START],
  }),
  // Issue 3211: step 2 running, Produces marking its success and its failure set Now.
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-next-running',
    steps: script('next-ready', [
      { selector: START },
      { selector: `${PREVIEW} [data-outcome-ladder]`, scroll: true },
    ]),
    label: 'Manager — Recipe edit iterative preview, step 2 running',
    recipeId: 'iw-r-longsword',
    expectSelector:
      `${PREVIEW}[data-iterative-preview-step="1"][data-iterative-preview-phase="running"] ` +
      '[data-outcome-ladder]:has(.is-failure[data-outcome-rolled]) ' +
      '[data-outcome-rolled]:not(.is-failure)',
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-finished',
    steps: script('finished', [
      { selector: `${PREVIEW} [data-iterative-preview-produced]`, scroll: true },
    ]),
    label: 'Manager — Recipe edit iterative preview, finished',
    recipeId: 'iw-r-longsword',
    expectSelector: `${PREVIEW} [data-iterative-preview-produced] [data-list-row]`,
    sourceMatches: [
      ...PREVIEW_SOURCES,
      /^src\/ui\/svelte\/apps\/journal\/iterative\/AttemptTable\.svelte$/,
      /^src\/ui\/presenters\/iterative\/attemptCheckKind\.js$/,
    ],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-failed',
    steps: script('failed'),
    label: 'Manager — Recipe edit iterative preview, failed',
    recipeId: 'iw-r-dagger',
    expectSelector: `${PREVIEW} [data-iterative-preview-end="failure"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-failed-carried',
    steps: script('failed-carried'),
    label: 'Manager — Recipe edit iterative preview, step 2 failed on a status that ran out',
    recipeId: 'iw-r-longsword',
    recipes: 'previewMoltenEnd',
    expectSelector: `${PREVIEW} [data-iterative-preview-end="failure"]:has-text("Molten")`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-reset',
    label: 'Manager — Recipe edit iterative preview, terms reset',
    recipeId: 'iw-r-longsword',
    steps: [
      { selector: START },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-field="name"]', fill: 'Forge a Sabre' },
      { selector: '#recipe-tab-preview' },
    ],
    expectSelector: `${PREVIEW} [data-iterative-preview-reset]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-focus',
    label: 'Manager — Recipe edit iterative preview, focus after a keyboard Start',
    recipeId: 'iw-r-longsword',
    steps: [{ selector: START, press: 'Enter' }],
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="running"] [data-iterative-action]:has(:focus-visible)`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-long-names',
    label: 'Manager — Recipe edit iterative preview, long names at 880',
    recipeId: 'iw-r-longsword',
    recipes: 'previewLongNames',
    position: NARROW,
    steps: [{ selector: START }, TO_TOP],
    expectSelector: `${PREVIEW} [data-iterative-action="longName"]`,
    expectCenterHit: [CHARACTER, RESTART],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-long-names-actions',
    label: 'Manager — Recipe edit iterative preview, long names on the running face at 880',
    recipeId: 'iw-r-longsword',
    recipes: 'previewLongNames',
    position: NARROW,
    // The 60-character card sits four rows under the mode row at 880, so the frame centres the card;
    // `-narrow` hits the mode row.
    steps: [{ selector: START }, { selector: CARD('longName'), scroll: true }],
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="running"] [data-iterative-action="longName"]`,
    expectCenterHit: [CARD('longName')],
    expectNoHorizontalOverflow: ACTIONS_FIT,
    expectContained: [
      { container: '.iterative-preview-cards', target: '[data-iterative-action="longName"]' },
    ],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-narrow',
    steps: script('narrow', [ACTIONS]),
    label: 'Manager — Recipe edit iterative preview, stacked at 880',
    recipeId: 'iw-r-longsword',
    position: NARROW,
    expectSelector: `${PREVIEW}[data-iterative-preview-step="1"][data-iterative-preview-phase="running"]`,
    expectCenterHit: [MODE('roll'), MODE('choose')],
    expectNoHorizontalOverflow: [...ACTIONS_FIT, USED_STRIP],
    expectContained: [{ container: PREVIEW, target: '.iterative-preview-controls' }],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-materials-cards',
    label: 'Manager — Recipe edit iterative preview, cards say what they use',
    recipeId: 'iw-r-longsword',
    iterative: 'materials',
    steps: [{ selector: START }],
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="running"] [data-iterative-action="stoke"] [data-iterative-preview-uses]`,
    expectCenterHit: [CARD('stoke')],
    sourceMatches: MATERIAL_SOURCES,
  }),
  // Issue 3089: the active statuses under Counters, and "· then" in the sessions.
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-statuses',
    steps: script('statuses', [{ selector: `${PREVIEW} [data-iterative-statuses]`, scroll: true }]),
    label: 'Manager — Recipe edit iterative preview, active statuses',
    recipeId: 'iw-r-longsword',
    recipes: 'previewStatuses',
    expectSelector: `${PREVIEW} [data-iterative-statuses] [data-iterative-status-chip="roaring"]`,
    sourceMatches: [
      ...PREVIEW_SOURCES,
      /^src\/ui\/svelte\/apps\/journal\/iterative\/WorkpieceStatusRow\.svelte$/,
    ],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-every-session',
    steps: script('every-session', [
      { selector: `${PREVIEW} [data-iterative-sessions]`, scroll: true },
    ]),
    label: 'Manager — Recipe edit iterative preview, every session then',
    recipeId: 'iw-r-longsword',
    recipes: 'previewStatuses',
    expectSelector: `${PREVIEW} [data-iterative-sessions] [data-iterative-session-then]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-used',
    steps: script('used', [TO_USED]),
    position: { width: 1280, height: 1000 },
    label: 'Manager — Recipe edit iterative preview, used up totals',
    recipeId: 'iw-r-longsword',
    iterative: 'materials',
    expectSelector: `${PREVIEW}:has([data-iterative-ledger-used]) [data-iterative-preview-used="counted"]`,
    sourceMatches: MATERIAL_SOURCES,
  }),
  // Issue 3087: the Preview over the iterative check lab states, on Tempered Blade and Heavy Hinge.
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-check-off',
    label: 'Manager — Recipe edit iterative preview, check off',
    recipeId: 'iw-r-blade',
    iterative: 'checkOff',
    recipes: null,
    expectSelector: `${PREVIEW} [data-iterative-preview-check-sentence][data-iterative-preview-check="off"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-check-off-last',
    steps: script('check-off-last'),
    label: 'Manager — Recipe edit iterative preview, a landed session with the check off',
    recipeId: 'iw-r-hinge',
    iterative: 'checkOff',
    recipes: null,
    expectSelector: `${PREVIEW} [data-iterative-preview-last][data-check-landed]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-against',
    steps: script('against'),
    label: 'Manager — Recipe edit iterative preview, a roll against its difficulty',
    recipeId: 'iw-r-hinge',
    iterative: 'checkTiered',
    recipes: null,
    expectSelector: `${PREVIEW} [data-iterative-preview-against]`,
  }),
  // Issue 3090: the head's circumstance picker, a rolled check's bonus and the log's circumstance.
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-circumstance',
    label: 'Manager — Recipe edit iterative preview, circumstance picker',
    recipeId: 'iw-r-longsword',
    recipes: 'previewCircumstances',
    steps: [{ selector: START }, { selector: CIRCUMSTANCE, scroll: true }],
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="running"] [data-iterative-preview-circumstance]`,
    expectCenterHit: [CIRCUMSTANCE],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-circumstance-bonus',
    label: 'Manager — Recipe edit iterative preview, a rolled check in a Good session',
    recipeId: 'iw-r-longsword',
    recipes: 'previewCircumstances',
    steps: [{ selector: START }, ...PICK_CIRCUMSTANCE('good'), { selector: CARD('hammer') }],
    expectSelector: `${PREVIEW} [data-iterative-ledger-bonus]`,
    sourceMatches: RUN_SOURCES,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-circumstance-log',
    steps: script('circumstance-log', [{ selector: SESSIONS, scroll: true }]),
    label: 'Manager — Recipe edit iterative preview, each session’s circumstance in the log',
    recipeId: 'iw-r-longsword',
    recipes: 'previewCircumstances',
    expectSelector: `${PREVIEW} [data-iterative-session-circumstance]`,
    sourceMatches: [
      ...PREVIEW_SOURCES,
      /^src\/ui\/svelte\/apps\/journal\/iterative\/AttemptTable\.svelte$/,
      /^src\/ui\/presenters\/iterative\/attemptCheckKind\.js$/,
    ],
  }),
  // Issue 3020: the ended step's result-macro line over Longsword's fine edge.
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-macro',
    steps: script('macro'),
    label: 'Manager — Recipe edit iterative preview, a result macro line',
    recipeId: 'iw-r-longsword',
    recipes: 'previewMacro',
    expectSelector: `${PREVIEW}:has([data-iterative-preview-end-items]) [data-iterative-preview-macro-line]`,
    expectCenterHit: ['[data-iterative-preview-macro-line]'],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-macro-off',
    steps: script('macro-off'),
    label: 'Manager — Recipe edit iterative preview, result macros off',
    recipeId: 'iw-r-longsword',
    recipes: 'previewMacroOff',
    expectSelector: `${PREVIEW}:has([data-iterative-preview-end-items]):not(:has([data-iterative-preview-macro-line]))`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-macro-missing',
    steps: script('macro-missing'),
    label: 'Manager — Recipe edit iterative preview, result macro missing',
    recipeId: 'iw-r-longsword',
    recipes: 'previewMacroMissing',
    expectSelector: `${PREVIEW} [data-iterative-preview-end-items] ~ [data-iterative-preview-macro-line][data-iterative-preview-macro-missing]`,
    expectCenterHit: [MACRO_MISSING],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-macro-many',
    steps: script('macro-many'),
    label: 'Manager — Recipe edit iterative preview, two result macros at 880',
    recipeId: 'iw-r-longsword',
    recipes: 'previewMacroMany',
    position: NARROW,
    expectSelector: `${PREVIEW} [data-iterative-preview-end-items] ~ [data-iterative-preview-macro-line]:not([data-iterative-preview-macro-missing]) ~ [data-iterative-preview-macro-missing]`,
    expectNoHorizontalOverflow: [MACRO_LINKED, MACRO_MISSING],
    expectContained: [
      { container: PREVIEW, target: MACRO_LINKED },
      { container: PREVIEW, target: MACRO_MISSING },
    ],
  }),
  // Issue 3088: the step start's contributions, then a Modifier applied when its action is taken.
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-start-rules',
    label: 'Manager — Recipe edit iterative preview, the step start’s contributions',
    recipeId: 'iw-r-longsword',
    recipes: 'previewStartRules',
    steps: [{ selector: START }],
    expectSelector: `${PREVIEW} [data-iterative-preview-started] [data-start-part="heat"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-modifier',
    steps: script('modifier'),
    label: 'Manager — Recipe edit iterative preview, an Action Adjustment applied to a session',
    recipeId: 'iw-r-longsword',
    recipes: 'previewModifier',
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="running"] [data-iterative-preview-last="result"] [data-iterative-ledger-adjusted]`,
    sourceMatches: MATERIAL_SOURCES,
  }),
  // Issue 3088: the Setup card's Requirements row for Idrin, who is no guild crafter.
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-requirements-none',
    label: 'Manager — Recipe edit iterative preview, no requirements',
    recipeId: 'iw-r-longsword',
    expectSelector: `${PREVIEW} [data-iterative-preview-requirements="none"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-requirements',
    label: 'Manager — Recipe edit iterative preview, an unmet requirement',
    recipeId: 'iw-r-longsword',
    recipes: 'previewRequirements',
    steps: AS_IDRIN,
    expectSelector: `${PREVIEW} [data-iterative-preview-requirement][data-met="false"] [data-iterative-preview-treat][aria-pressed="false"]`,
    expectCenterHit: [TREAT],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-requirements-treated',
    label: 'Manager — Recipe edit iterative preview, a requirement treated as met',
    recipeId: 'iw-r-longsword',
    recipes: 'previewRequirements',
    steps: [...AS_IDRIN, { selector: TREAT }],
    expectSelector: `${PREVIEW} [data-iterative-preview-requirement][data-treated] [data-iterative-preview-treat][aria-pressed="true"]`,
    expectCenterHit: [TREAT],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-requirements-start-blocked',
    label: 'Manager — Recipe edit iterative preview, Start blocked by a requirement',
    recipeId: 'iw-r-longsword',
    recipes: 'previewRequirements',
    steps: AS_IDRIN,
    expectSelector: `${PREVIEW}:has([data-iterative-preview-requirement][data-met="false"]:not([data-treated])) [data-iterative-preview-start-note="blocked"]`,
    expectCenterHit: [START, `${PREVIEW} [data-iterative-preview-start-note="blocked"]`, TREAT],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-requirements-later-step',
    label: 'Manager — Recipe edit iterative preview, requirements on step 2',
    recipeId: 'iw-r-longsword',
    recipes: 'previewRequirements',
    steps: [...AS_IDRIN, { selector: TREAT }, ...script('requirements-later-step')],
    expectSelector: `${PREVIEW}[data-iterative-preview-step="1"][data-iterative-preview-phase="ready"] [data-iterative-preview-requirement]`,
  }),
  // Issue 3088: Stoke's card names the prerequisite Idrin fails, with no Treat as met for it.
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-prerequisite-card',
    label: 'Manager — Recipe edit iterative preview, a card needing a prerequisite',
    recipeId: 'iw-r-longsword',
    recipes: 'previewRequirementsCard',
    steps: [...AS_IDRIN, { selector: START }],
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="running"] [data-iterative-action="stoke"][data-iterative-card-note="prerequisite"]`,
  }),
]);
