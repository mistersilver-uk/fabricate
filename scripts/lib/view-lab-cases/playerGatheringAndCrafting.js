// ratchet-exempt(file-size): the cases of this registry stay beside their siblings; this round added the any-one-of tool frame of the crafting detail
/**
 * The player window: the Gathering tab and every crafting resolution mode.
 */

import {
  ANCHORED_POPOVER_SOURCES,
  COUNT_ADVANTAGE_FOOTER,
  CRAFTING_ITERATIVE,
  CRAFTING_PROGRESSIVE,
  CRAFTING_ROUTED_CHECK,
  CRAFTING_ROUTED_INGREDIENTS,
  CRAFTING_SHARED,
  PLAYER_DETAIL_HEADER,
  CRAFTING_SIMPLE,
} from './caseConstants.js';
import { playerCase, responsiveLayout } from './caseFactories.js';
import { playerAdditionalDicePromptCases } from './playerAdditionalDicePromptCases.js';
import { playerAdvantagePromptCases } from './playerAdvantagePromptCases.js';
import { playerCountResultCases } from './playerCountResultCases.js';

/** The single-subject roll prompt: Fabricate's own modal, mounted over the player window. */
const SINGLE_PROMPT = '.fabricate-app [data-manager-modal][data-roll-prompt="single"]';
/** The files a count prompt case is drawn from. */
const COUNT_PROMPT_SOURCES = Object.freeze([
  CRAFTING_SIMPLE,
  /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
  /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
]);

/** The iterative recipe's Crafting-tab frames: Ironworks as `workpiece`, Forge a Longsword open. */
const ironRecipe = (id, name) =>
  Object.freeze([
    { selector: '.crafting-browser-search input', fill: name },
    { selector: `.crafting-recipe-row[data-recipe-id="${id}"]` },
  ]);
const IRON_RECIPE = ironRecipe('iw-r-longsword', 'Forge a Longsword');
const ITERATIVE_FACE = (state) =>
  `[data-recipe-detail-mode="iterative"]:has([data-iterative-face="${state}"])`;
const iterativeCraftingCase = (entry) =>
  playerCase({
    reaches: 'beyond',
    smokeLabels: [],
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    kinds: ['player', 'crafting', 'iterative'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_ITERATIVE,
      PLAYER_DETAIL_HEADER,
      /^src\/ui\/svelte\/stores\/craftingStore/,
      /^src\/ui\/presenters\/(?:CraftingListingBuilder|summaryProjection)\.js$/,
      /^src\/ui\/presenters\/iterative\/(?:iterativeCraftingFace|iterativeWorkpieceKicker)\.js$/,
    ],
    ...entry,
  });

/** The player-rendering states: open the horseshoe and press Craft, prompting. */
const CRAFT_HORSESHOE = Object.freeze([
  { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
  { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
]);
/** Type a rolled situational bonus into the standing prompt, which the pre-roll row then states. */
const TYPE_ROLLED_BONUS = Object.freeze({
  selector: `${SINGLE_PROMPT} input[name="situationalBonus"]`,
  fill: '1d4',
});
const ROLL = Object.freeze({ selector: `${SINGLE_PROMPT} button[type="submit"]` });
/** Choose a roll mode on the standing prompt the way a player does, through the shared Select. */
const ROLL_MODE = (mode) => [
  { selector: `${SINGLE_PROMPT} .mode-field .fabricate-select-trigger` },
  { selector: `.fabricate-app > .fabricate-select-popover [data-popover-option="${mode}"]` },
];
const RESULT_BOX = '[data-crafting-run-summary] [data-recipe-section="roll-result"]';
const EVIDENCE_ROWS = (...ids) =>
  `[data-check-evidence-rows]${ids.map((id) => `:has([data-check-evidence="${id}"])`).join('')}`;
/** The result card a `chatLog=1` lab docks beside the window; it never whispers to hide a check. */
const CHAT_CARD = '.fabricate-craft-chat';
/** The lab's own docked log, asserted visibly rather than as UI the product emits. */
const LAB_CHAT = (visibility) =>
  `[data-view-lab-chat-log] > .chat-message[data-view-lab-chat-visibility="${visibility}"]`;
/** The gathering card's states: id suffix, label tail, and what the frame must show. */
const GATHERING_CHAT_CASES = [
  [
    'failed-reason',
    'a failed check that used up its bait, with its reason',
    '.fabricate-gather-chat [data-gather-chat-reason] ~ .fabricate-gather-chat__section--consumed',
  ],
  ['routed', 'a Routed outcome', '.fabricate-gather-chat .fabricate-gather-chat__result--success'],
  [
    'steps',
    'a Progressive attempt and its steps',
    '.fabricate-gather-chat [data-gather-chat-steps]',
  ],
  [
    'nothing-brought-back',
    'an event that voided the award, with nothing brought back',
    '.fabricate-gather-chat [data-gather-chat-reason] ~ .fabricate-gather-chat__section--empty',
  ],
  [
    'nothing-found',
    'a success that found nothing, on its empty line',
    '.fabricate-gather-chat--empty .fabricate-gather-chat__empty',
  ],
  [
    'blind',
    'a hidden place, which adds none of the run facts',
    '.fabricate-gather-chat:not(:has([data-gather-chat-reason], .fabricate-gather-chat__section--consumed))',
  ],
  [
    'award-pending',
    'a success that left a reward to pick',
    '.fabricate-gather-chat--success [data-reward-kind="awardChoice"]',
  ],
  [
    'award-pending-hidden',
    'a hidden place that left a reward to pick, which says nothing of it',
    '.fabricate-gather-chat--success:not(:has([data-reward-kind="awardChoice"]))',
  ],
];

const PROMPT_SOURCES = [
  CRAFTING_SIMPLE,
  /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
  /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
];
const RESULT_SOURCES = [
  CRAFTING_SHARED,
  CRAFTING_SIMPLE,
  /^src\/ui\/svelte\/apps\/crafting\/detail\/(?:RollResultBox|CheckEvidenceRows)\.svelte$/,
  /^src\/ui\/presenters\/check(?:Display|EvidenceRows)\.js$/,
  /^src\/ui\/svelte\/stores\/craftingStore/,
];
const DESCRIPTOR_SOURCES = [
  CRAFTING_SHARED,
  CRAFTING_SIMPLE,
  /^src\/ui\/presenters\/(?:CraftingListingBuilder|craftingFormulaDisplay|checkDescriptor)\.js$/,
];
const CHAT_SOURCES = [
  /^src\/ui\/presenters\/(?:CraftingChatCard|checkDisplay|checkEvidenceRows)\.js$/,
  /^src\/systems\/craftCardFields\.js$/,
];

/** What a canvas station changes: the chip, the station-aware Tool match and the grant that sets it. */
const CANVAS_STATION_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/gathering\//,
  /^src\/ui\/SvelteFabricateApp\.svelte\.js$/,
  /^src\/ui\/playerServices\.js$/,
  /^src\/ui\/svelte\/apps\/ActorSelectTopBar\.svelte$/,
  /^src\/ui\/presenters\/GatheringListingBuilder\.js$/,
  /^src\/gatheringToolRuntime\.js$/,
  /^src\/systems\/stationPresence\.js$/,
  /^src\/canvas\/(?:interactableGrant|regions\/interactableRegionActivation)\.js$/,
]);
/** The Cut Icecap Fronds task, which needs the alembic the lab actor lacks, selected in its inspector. */
const ICECAP_STEPS = Object.freeze([
  { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
  { selector: '.gathering-task-row[data-task-id="hb-task-icecap"] .gathering-task-summary' },
]);
const TOOL_STATE = (state) =>
  `[data-gathering-task-detail] [data-gathering-tool][data-tool-state="${state}"]`;
const STATION_CHIP = (text) =>
  `:has(.actor-bar-tool-chip .actor-bar-condition-label:text-is("${text}"))`;

/** A left-column page, opened by its row. The library's column holds only filters, so the way out is Workshop. */
const OPEN_PAGE = (id) => [
  { selector: '[data-crafting-page-link="workshop"]' },
  { selector: `[data-crafting-page-link="${id}"]` },
];
/** Bend Horseshoe opened and queued on the shopping list, the list opened, and its quantity raised to `times`. */
const QUEUE_CURRENCY_HORSESHOE = (times = 1) => [
  { selector: '.crafting-browser-search input', fill: 'Bend Horseshoe' },
  { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
  { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"] .crafting-recipe-row-add' },
  ...OPEN_PAGE('shopping'),
  ...Array.from({ length: times - 1 }, () => ({
    selector: '.crafting-shopping-recipe [data-stepper-increment]',
  })),
];
/** The currency tile in the requirement rail, in the state a case is named for. */
const CURRENCY_TILE = (state) =>
  `[data-recipe-section="requirement-rail"] [data-requirement-slot="s1-currency"][data-slot-state="${state}"]`;
/** What a currency cost's player-side surfaces are drawn from. `RequirementChooser` is a broad signal, which selects these frames already. */
const CURRENCY_SOURCES = Object.freeze([
  CRAFTING_SHARED,
  CRAFTING_SIMPLE,
  /^src\/ui\/svelte\/util\/(?:requirementSlots|shoppingListAggregator)\.js$/,
  /^src\/ui\/svelte\/stores\/craftingStore/,
]);

export const CASES = Object.freeze([
  playerCase({
    id: 'player-crafting-roll-prompt-basic',
    label: 'Player app — 2d6 crafting roll prompt',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'basic' },
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    expectSelector:
      `${SINGLE_PROMPT}:not(:has(button[data-action="advantage"]))` +
      ':has(.manager-modal-footer button[data-action="roll"][type="submit"])' +
      ':has(.manager-modal-subtitle:has-text("Bend Horseshoe"))' +
      ':has(.formula-content .formula:has-text("2d6 + 3"))' +
      ':has(.formula-content .manager-chip:has-text("DC 15 · meet or beat"))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SIMPLE,
      /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPromptHost\.js$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-roll-prompt-advantage',
    label: 'Player app — d20 crafting roll prompt',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'advantage' },
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    // Disadvantage and Advantage each state the keep rule under their label.
    expectSelector:
      SINGLE_PROMPT +
      ':has(.manager-modal-footer button[data-action="disadvantage"] .action-note:text-is("keep the worse"))' +
      ':has(.manager-modal-footer button[data-action="advantage"] .action-note:text-is("keep the better"))' +
      ':has(.manager-modal-subtitle:has-text("Bend Horseshoe"))' +
      ':has(.formula-content .formula:has-text("1d20 + 3"))' +
      ':has(.formula-content .manager-chip:has-text("DC 15 · meet or beat"))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SIMPLE,
      /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-roll-prompt-under',
    label: 'Player app — roll-under crafting roll prompt',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under' },
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    expectSelector:
      `${SINGLE_PROMPT}:has(button[data-action="advantage"])` +
      ':has(.manager-modal-subtitle:text-is("Sera Vane · Hard Work"))' +
      ':has(.formula-content .formula:text-is("1d20") + .formula-note:text-is("The dice are compared as rolled."))' +
      ':has(.target-row > .manager-chip[data-roll-prompt-target="under"]:has-text("Target 11 · stay at or under"))' +
      ':has(.target-row > .target-source:has-text("Sera Vane @skills")' +
      ':has-text("level 12 · Hard Work −2 · modifiers +1"))' +
      ':has(.static-modifiers .manager-chip:has-text("Steady hands +1"))' +
      ':has(.static-modifiers > .help:text-is("Each raises the target."))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SIMPLE,
      /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
    ],
  }),
  // The recipe detail behind that prompt: the bare roll, and no DC chip for a roll-under target.
  playerCase({
    id: 'player-crafting-check-under',
    label: 'Player app — roll-under crafting check in the recipe detail',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', rollPromptState: 'under' },
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
      { selector: '[data-recipe-section="check"]', scroll: true },
    ],
    expectSelector:
      '[data-recipe-section="check"][data-check-usable="true"]' +
      ':has([data-check-formula] .fabricate-info-strip-value:text-is("1d20"))' +
      ':not(:has([data-check-dc]))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/presenters\/(?:CraftingListingBuilder|craftingFormulaDisplay)\.js$/,
      /^src\/ui\/svelte\/stores\/craftingStore/,
    ],
  }),
  // A check that offers no situational bonus shows no field, and focus falls to Roll.
  playerCase({
    id: 'player-crafting-roll-prompt-under-bonus-off',
    label: 'Player app — roll-under crafting roll prompt with no bonus offer',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under-bonus-off' },
    steps: [...CRAFT_HORSESHOE],
    expectSelector:
      `${SINGLE_PROMPT}:has(.target-row > .manager-chip[data-roll-prompt-target="under"])` +
      ':not(:has(input[name="situationalBonus"])):not(:has(.bonus-group))',
    kinds: ['player', 'crafting'],
    sourceMatches: PROMPT_SOURCES,
  }),
  // Strictly under: the chip and its explanation name a target the total must stay under.
  playerCase({
    id: 'player-crafting-roll-prompt-under-strict',
    label: 'Player app — roll-under crafting roll prompt, strictly under the target',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under-strict' },
    steps: [...CRAFT_HORSESHOE],
    expectSelector:
      `${SINGLE_PROMPT} .target-row > .manager-chip[data-roll-prompt-target="under"]` +
      ':has-text("Target 11 · stay under")',
    kinds: ['player', 'crafting'],
    sourceMatches: PROMPT_SOURCES,
  }),
  // The player picks one of two modifiers, and the chip and its explanation follow the pick.
  playerCase({
    id: 'player-crafting-roll-prompt-under-picks',
    label: 'Player app — roll-under crafting roll prompt with a modifier to pick',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under-picks' },
    steps: [
      ...CRAFT_HORSESHOE,
      {
        selector: `${SINGLE_PROMPT} input[type="radio"][name="craftingModifier"][value="lab-mod-sure-grip"]`,
      },
    ],
    expectSelector:
      `${SINGLE_PROMPT}:has(input[type="radio"][name="craftingModifier"])` +
      ':has(.target-row > .manager-chip[data-roll-prompt-target="under"]:has-text("Target 12 · stay at or under"))',
    kinds: ['player', 'crafting'],
    sourceMatches: PROMPT_SOURCES,
  }),
  // A Tool +1 and a circumstance +2 raise the target (11 to 14), and the explanation names each.
  playerCase({
    id: 'player-crafting-roll-prompt-under-circumstance',
    label: 'Player app — roll-under crafting roll prompt with a tool and a circumstance bonus',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under-circumstance' },
    steps: [...CRAFT_HORSESHOE],
    expectSelector:
      `${SINGLE_PROMPT} .target-live[aria-live="polite"]:has-text("Circumstance +2")` +
      ':has(.target-row > .manager-chip[data-roll-prompt-target="under"]:has-text("Target 14 · stay at or under"))',
    kinds: ['player', 'crafting'],
    sourceMatches: PROMPT_SOURCES,
  }),
  // A typed rolled bonus is pending: the chip names it beside the settled target, never an average.
  playerCase({
    id: 'player-crafting-roll-prompt-under-rolled-bonus',
    label: 'Player app — roll-under crafting roll prompt with a rolled bonus typed',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under' },
    steps: [...CRAFT_HORSESHOE, TYPE_ROLLED_BONUS],
    expectSelector:
      `${SINGLE_PROMPT} .target-live[aria-live="polite"] .target-row` +
      ' > .manager-chip:has-text("Target 11 + 1d4 · stay at or under")',
    kinds: ['player', 'crafting'],
    sourceMatches: PROMPT_SOURCES,
  }),
  // A character-value target read over is a target to meet or beat, never a DC.
  playerCase({
    id: 'player-crafting-roll-prompt-over-attribute',
    label: 'Player app — roll-over crafting roll prompt against a character value',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'over-attribute' },
    steps: [...CRAFT_HORSESHOE],
    expectSelector: `${SINGLE_PROMPT} .formula-content .manager-chip:has-text("Target 10 · meet or beat")`,
    kinds: ['player', 'crafting'],
    sourceMatches: PROMPT_SOURCES,
  }),
  // The character-value prompt at the 1024x640 floor, its footer inside the window.
  playerCase({
    id: 'player-crafting-roll-prompt-under-compact',
    label: 'Player app — roll-under crafting roll prompt at 1024x640',
    smokeLabels: [],
    reaches: 'beyond',
    position: { width: 1024, height: 640 },
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under' },
    steps: [...CRAFT_HORSESHOE],
    expectSelector:
      `${SINGLE_PROMPT} .target-live[aria-live="polite"] .target-row` +
      ' > .manager-chip[data-roll-prompt-target="under"]:has-text("Target 11 · stay at or under")',
    expectContained: [
      { container: SINGLE_PROMPT, target: `${SINGLE_PROMPT} .manager-modal-footer` },
    ],
    kinds: ['player', 'crafting', 'responsive'],
    sourceMatches: PROMPT_SOURCES,
  }),
  // The recipe's check card names the target and its source fact, or why the target cannot be read.
  playerCase({
    id: 'player-crafting-check-descriptor-under-resolved',
    label: 'Player app — roll-under check card naming its character-value target',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', rollPromptState: 'under' },
    steps: [CRAFT_HORSESHOE[0], { selector: '[data-recipe-section="check"]', scroll: true }],
    expectSelector:
      '[data-recipe-section="check"]:not(:has([data-check-dc]))' +
      ':has([data-check-target="under"]:has-text("Target 11 · stay at or under"))' +
      ':has([data-check-target-source]:has-text("Sera Vane @skills")' +
      ':has-text("level 12 · Hard Work −2 · modifiers +1"))',
    kinds: ['player', 'crafting'],
    sourceMatches: DESCRIPTOR_SOURCES,
  }),
  playerCase({
    id: 'player-crafting-check-descriptor-under-unresolved',
    label: 'Player app — roll-under check card whose character value cannot be read',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', rollPromptState: 'under-unresolved' },
    steps: [CRAFT_HORSESHOE[0], { selector: '[data-recipe-section="check"]', scroll: true }],
    expectSelector:
      '[data-recipe-section="check"]:not(:has([data-check-target]))' +
      ' [data-check-target-unresolved]:has-text("could not read a number for its target")',
    kinds: ['player', 'crafting'],
    sourceMatches: DESCRIPTOR_SOURCES,
  }),
  // A formula the crafter cannot reduce to a number is a danger notice after the strip.
  playerCase({
    id: 'player-crafting-check-formula-unresolved',
    label: 'Player app — crafting check whose roll formula cannot be read for this character',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', rollPromptState: 'formula-unresolved' },
    steps: [CRAFT_HORSESHOE[0], { selector: '[data-recipe-section="check"]', scroll: true }],
    expectSelector:
      '[data-recipe-section="check"]' +
      ':has(.fabricate-info-strip [data-check-formula]:has-text("@skills.missing.level"))' +
      ' > .fabricate-info-strip + .fab-notice.is-danger[data-check-formula-error]',
    kinds: ['player', 'crafting'],
    sourceMatches: DESCRIPTOR_SOURCES,
  }),
  // The listing says the check cannot roll for this character instead of Ready to craft.
  playerCase({
    id: 'player-crafting-check-unrollable-status',
    label: 'Player app — a recipe whose check cannot roll for this character',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', rollPromptState: 'under-unresolved' },
    steps: [CRAFT_HORSESHOE[0]],
    position: { width: 1100, height: 760 },
    expectSelector:
      '.fabricate-app' +
      ':has(.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"][data-recipe-status="checkUnrollable"])' +
      ' [data-recipe-blocking]:has-text("roll for this character")',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/presenters\/(?:CraftingListingBuilder|craftingBrowseStatus|summaryProjection)\.js$/,
      /^src\/ui\/svelte\/util\/craftingRecipeStatus\.js$/,
      /^src\/systems\/craftingCheckRefusal\.js$/,
    ],
  }),
  // A recipe learned two days ago wears a New chip beside its name.
  playerCase({
    id: 'player-crafting-recipe-row-new',
    label: 'Player app — a recently learned recipe row marked New',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [{ selector: '.crafting-browser-search input', fill: 'Stillroom' }],
    position: { width: 1100, height: 760 },
    expectSelector:
      '.fabricate-app' +
      ':has(.crafting-recipe-row[data-recipe-id="hb-r-stillroom"] [data-recipe-new])',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      /^src\/ui\/svelte\/apps\/crafting\/RecipeListRow\.svelte$/,
      /^src\/systems\/learnedWorldTime\.js$/,
    ],
  }),
  // The player result box's Target, Pre-rolled and Margin rows for a passed and a failed roll-under.
  playerCase({
    id: 'player-crafting-roll-result-under-pass',
    label: 'Player app — roll-under crafting result box, passed, with its evidence rows',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under-evidence' },
    steps: [...CRAFT_HORSESHOE, TYPE_ROLLED_BONUS, ROLL, { selector: RESULT_BOX, scroll: true }],
    expectSelector:
      `${RESULT_BOX}[data-roll-success="true"]` +
      ':has([data-roll-summary]:text-is("The result set is produced.")) ' +
      EVIDENCE_ROWS('target', 'preRolled', 'margin'),
    kinds: ['player', 'crafting'],
    sourceMatches: RESULT_SOURCES,
  }),
  // The Target row names a circumstance's +2 beside the tool's, as a tier's step is named.
  playerCase({
    id: 'player-crafting-roll-result-under-circumstance',
    label: 'Player app — roll-under crafting result box, target raised by a circumstance bonus',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under-circumstance' },
    steps: [...CRAFT_HORSESHOE, ROLL, { selector: RESULT_BOX, scroll: true }],
    expectSelector:
      `${RESULT_BOX}[data-roll-success="true"] ` +
      '[data-check-evidence="target"]:has-text("Circumstance +2")',
    kinds: ['player', 'crafting'],
    sourceMatches: RESULT_SOURCES,
  }),
  playerCase({
    id: 'player-crafting-roll-result-under-fail',
    label: 'Player app — roll-under crafting result box, failed, with its evidence rows',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under-evidence-fail' },
    steps: [...CRAFT_HORSESHOE, TYPE_ROLLED_BONUS, ROLL, { selector: RESULT_BOX, scroll: true }],
    // The resolved-failure toast the player is shown, which the lab reports as a console warning.
    allowedConsoleErrors: [/Your crafting check failed/],
    expectSelector:
      `${RESULT_BOX}[data-roll-success="false"]` +
      ':has([data-roll-summary]:text-is("Nothing is produced; the failure policy applies.")) ' +
      EVIDENCE_ROWS('target', 'preRolled', 'margin'),
    kinds: ['player', 'crafting'],
    sourceMatches: RESULT_SOURCES,
  }),
  // The posted result card: public states its rows, private and blind neither a total nor rows.
  playerCase({
    id: 'player-crafting-chat-card-under-public',
    label: 'Player app — roll-under crafting result card, public roll, with its evidence rows',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under-evidence', chatLog: '1' },
    steps: [...CRAFT_HORSESHOE, TYPE_ROLLED_BONUS, ROLL],
    expectSelector:
      `${CHAT_CARD}:has(.fabricate-craft-chat__result):has(.fabricate-craft-chat__dice) ` +
      '.fabricate-craft-chat__evidence:has([data-check-evidence="preRolled"])',
    expectVisible: `${LAB_CHAT('public')} .fabricate-craft-chat__evidence`,
    kinds: ['player', 'crafting'],
    sourceMatches: CHAT_SOURCES,
  }),
  playerCase({
    id: 'player-crafting-chat-card-under-whispered',
    label:
      'Player app — roll-under crafting result card after a private GM roll, no total or evidence rows',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under-evidence', chatLog: '1' },
    steps: [...CRAFT_HORSESHOE, TYPE_ROLLED_BONUS, ...ROLL_MODE('gmroll'), ROLL],
    expectSelector:
      `${CHAT_CARD}:has(.fabricate-craft-chat__result):not(:has(.fabricate-craft-chat__roll))` +
      ':not(:has(.fabricate-craft-chat__dice)):not(:has(.fabricate-craft-chat__evidence))',
    expectVisible: LAB_CHAT('whisper'),
    kinds: ['player', 'crafting'],
    sourceMatches: CHAT_SOURCES,
  }),
  playerCase({
    id: 'player-crafting-chat-card-under-blind',
    label:
      'Player app — roll-under crafting result card after a blind roll, no total or evidence rows',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'under-evidence', chatLog: '1' },
    steps: [...CRAFT_HORSESHOE, TYPE_ROLLED_BONUS, ...ROLL_MODE('blindroll'), ROLL],
    expectSelector:
      `${CHAT_CARD}:has(.fabricate-craft-chat__result):not(:has(.fabricate-craft-chat__roll))` +
      ':not(:has(.fabricate-craft-chat__dice)):not(:has(.fabricate-craft-chat__evidence))',
    expectVisible: LAB_CHAT('blind'),
    kinds: ['player', 'crafting'],
    sourceMatches: CHAT_SOURCES,
  }),
  // A failed card's reason line, inked into the chat's own ink as the pill is.
  playerCase({
    id: 'player-crafting-chat-card-under-fail',
    label: 'Player app — failed roll-under crafting result card, with its failure reason',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'crafting',
      dialog: 'open',
      rollPromptState: 'under-evidence-fail',
      chatLog: '1',
    },
    steps: [...CRAFT_HORSESHOE, TYPE_ROLLED_BONUS, ROLL],
    allowedConsoleErrors: [/Your crafting check failed/],
    expectSelector: `${CHAT_CARD}.fabricate-craft-chat--failure:has(.fabricate-craft-chat__result) .fabricate-craft-chat__notice`,
    expectVisible: `${LAB_CHAT('public')} .fabricate-craft-chat__notice`,
    kinds: ['player', 'crafting'],
    sourceMatches: CHAT_SOURCES,
  }),
  // The GM-only card's needs-attention line, for a complication macro it cannot run.
  playerCase({
    id: 'player-crafting-chat-card-gm-complication-fault',
    label: 'Player app — GM-only complication card, with a macro that needs attention',
    smokeLabels: [],
    reaches: 'beyond',
    // The GM crafts, so the elected GM applies the delivery on its own client and whispers the card.
    query: { tab: 'crafting', viewer: 'gm', rollPromptState: 'complication-fault', chatLog: '1' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Reduce a Stillroom' },
      { selector: '.crafting-recipe-row[data-recipe-id="hb-r-stillroom"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    allowedConsoleErrors: [/names a macro that could not be resolved to a script macro/],
    expectSelector: '.fabricate-craft-chat--gm .fabricate-craft-chat__complication-fault',
    expectVisible: `${LAB_CHAT('whisper')} .fabricate-craft-chat__complication-fault`,
    kinds: ['player', 'crafting'],
    // The runtime builds this card, the router delivers it to the elected GM, and the presenter
    // escapes it beside the crafted card.
    sourceMatches: [
      /^src\/systems\/complicationRuntime\.js$/,
      /^src\/bootstrap\/socketRouter\.js$/,
      /^src\/ui\/presenters\/ComplicationChatCard\.js$/,
      /^src\/ui\/presenters\/CraftingChatCard\.js$/,
    ],
  }),
  // A card's credit, with its label, roll and reason, and its learned and already-known
  // grants, each a full-width row whose recipe name is never ellipsized away.
  playerCase({
    id: 'player-crafting-chat-card-rewards',
    label: 'Player app — crafting result card with a credit and two knowledge grants',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'crafting',
      rollPromptState: 'over-evidence',
      resultRowState: 'reward-craft',
      chatLog: '1',
    },
    steps: [...CRAFT_HORSESHOE],
    expectSelector:
      `${CHAT_CARD}:has([data-reward-kind="currency"] .fabricate-craft-chat__reward-reason)` +
      ':has([data-reward-kind="knowledge"])',
    expectVisible: `${LAB_CHAT('public')} [data-reward-kind="currency"]`,
    kinds: ['player', 'crafting'],
    sourceMatches: [...CHAT_SOURCES, /^src\/systems\/(?:resultKindAward|craftChatEntries)\.js$/],
  }),
  // A stage that left a reward to pick says on its public card where it is chosen.
  playerCase({
    id: 'player-crafting-chat-card-award-pending',
    label: 'Player app — crafting result card naming a reward still to be chosen',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'crafting',
      rollPromptState: 'over-evidence',
      resultRowState: 'reward-group',
      chatLog: '1',
    },
    steps: [...CRAFT_HORSESHOE],
    expectSelector: `${CHAT_CARD}:has([data-reward-kind="awardChoice"])`,
    expectVisible: `${LAB_CHAT('public')} [data-reward-kind="awardChoice"]`,
    kinds: ['player', 'crafting'],
    sourceMatches: CHAT_SOURCES,
  }),
  // The control: a sum/over fixed card gains the pill, dice line, and Needed and Margin rows.
  playerCase({
    id: 'player-crafting-chat-card-over-control',
    label: 'Player app — roll-over crafting result card, with its Needed and Margin rows',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', rollPromptState: 'over-evidence', chatLog: '1' },
    steps: [...CRAFT_HORSESHOE],
    expectSelector:
      `${CHAT_CARD}:has(.fabricate-craft-chat__result)` +
      ':has([data-check-evidence="needed"]):has([data-check-evidence="margin"])',
    kinds: ['player', 'crafting'],
    sourceMatches: CHAT_SOURCES,
  }),
  playerCase({
    id: 'player-crafting-roll-prompt-count',
    label: 'Player app — success-counting crafting roll prompt, modifiers add dice',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'count' },
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    expectSelector:
      SINGLE_PROMPT +
      COUNT_ADVANTAGE_FOOTER +
      ':has(.manager-modal-subtitle:text-is("Sera Vane · Fine Craft"))' +
      ':has(.formula-content .formula[data-roll-prompt-count="over"]:text-is("6d10 · each ≥ 8"))' +
      ':has(.formula-content .formula-note:text-is("Success on ≥ 8 · explodes on 10 · 1 cancels a success"))' +
      ':has(.formula-content .manager-chip[data-roll-prompt-required="2"]:has-text("2 successes needed"))' +
      ':has(.static-modifiers .manager-chip:has-text("Steady hands +1"))' +
      ':has(.static-modifiers > .help:text-is("Each adds dice."))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SIMPLE,
      /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-roll-prompt-count-threshold',
    label: 'Player app — success-counting crafting roll prompt, modifiers move the threshold',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'count-threshold' },
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    expectSelector:
      SINGLE_PROMPT +
      COUNT_ADVANTAGE_FOOTER +
      ':has(.manager-modal-subtitle:text-is("Sera Vane · Complex Work"))' +
      ':has(.formula-content .formula[data-roll-prompt-count="under"]:text-is("2d20 · each ≤ 14"))' +
      ':has(.formula-content .formula-note:text-is("Success on ≤ 14 (character value 13), moved +1 by modifiers"))' +
      ':has(.formula-content .manager-chip[data-roll-prompt-required="2"]:has-text("2 successes needed"))' +
      ':has(.static-modifiers .manager-chip:has-text("Steady hands +1"))' +
      ':has(.static-modifiers > .help:text-is("Each moves the threshold."))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SIMPLE,
      /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
    ],
  }),
  // The note names the faces actually authored, a from-face explosion and cancel.
  playerCase({
    id: 'player-crafting-roll-prompt-count-explode',
    label: 'Player app — success-counting crafting roll prompt naming its chosen faces',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'count-explode' },
    steps: [...CRAFT_HORSESHOE],
    expectSelector:
      SINGLE_PROMPT +
      COUNT_ADVANTAGE_FOOTER +
      ':has(.formula-content .formula[data-roll-prompt-count="over"]:text-is("6d10 · each ≥ 7"))' +
      ':has(.formula-content .formula-note:text-is("Success on ≥ 7 · explodes on 9 or above once · 2 or under cancels a success"))' +
      ':not(:has([data-roll-prompt-zero-pool]))' +
      ' .formula-content .manager-chip[data-roll-prompt-required="2"]',
    kinds: ['player', 'crafting'],
    sourceMatches: COUNT_PROMPT_SOURCES,
  }),
  playerCase({
    id: 'player-crafting-roll-prompt-count-explode-narrow',
    label: 'Player app — success-counting crafting roll prompt naming its chosen faces at 1024x640',
    smokeLabels: [],
    reaches: 'beyond',
    position: { width: 1024, height: 640 },
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'count-explode' },
    steps: [...CRAFT_HORSESHOE],
    expectSelector:
      SINGLE_PROMPT +
      ':has(.formula-content .formula[data-roll-prompt-count="over"]:text-is("6d10 · each ≥ 7"))' +
      ' .formula-content .manager-chip[data-roll-prompt-required="2"]',
    kinds: ['player', 'crafting', 'responsive'],
    sourceMatches: COUNT_PROMPT_SOURCES,
  }),
  // A pool reduced to zero warns that the roll fails, and the roll stays possible.
  playerCase({
    id: 'player-crafting-roll-prompt-count-zero',
    label: 'Player app — success-counting crafting roll prompt over a pool of no dice',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'count-zero' },
    steps: [...CRAFT_HORSESHOE],
    expectSelector:
      SINGLE_PROMPT +
      COUNT_ADVANTAGE_FOOTER +
      ':has(.formula-content .formula[data-roll-prompt-count="over"]:text-is("0d10 · each ≥ 7"))' +
      ':has(button[type="submit"]:not([disabled]):not([aria-disabled]))' +
      ':not(:has([data-roll-prompt-additional-dice-group]))' +
      ' .formula-content [data-roll-prompt-zero-pool]',
    kinds: ['player', 'crafting'],
    sourceMatches: COUNT_PROMPT_SOURCES,
  }),
  // The recipe detail behind the count prompt: the pool line in place of a formula, its successes
  // needed and no DC chip.
  playerCase({
    id: 'player-crafting-check-count',
    label: 'Player app — success-counting crafting check in the recipe detail',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', rollPromptState: 'count' },
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
      { selector: '[data-recipe-section="check"]', scroll: true },
    ],
    expectSelector:
      '[data-recipe-section="check"][data-check-usable="true"]' +
      ':has([data-check-formula] .fabricate-info-strip-value:text-is("5d10 · each ≥ 8"))' +
      ':has([data-check-successes-needed="2"]:has-text("2 successes needed"))' +
      ':not(:has([data-check-dc]))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/presenters\/(?:CraftingListingBuilder|craftingFormulaDisplay)\.js$/,
      /^src\/ui\/svelte\/stores\/craftingStore/,
    ],
  }),
  playerCase({
    id: 'player-crafting-roll-prompt-light',
    label: 'Player app — light frame crafting roll prompt',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'light', colorScheme: 'light' },
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    expectSelector:
      `${SINGLE_PROMPT}:not(:has(button[data-action="advantage"]))` +
      ':has(.manager-modal-footer button[data-action="roll"][type="submit"])' +
      ':has(.manager-modal-subtitle:has-text("Bend Horseshoe"))' +
      ':has(.formula-content .formula:has-text("2d6 + 3"))' +
      ':has(.formula-content .manager-chip:has-text("DC 15 · meet or beat"))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SIMPLE,
      /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
    ],
  }),
  playerCase({
    id: 'player-gathering-events',
    label: 'Player app — Gathering events',
    smokeLabels: ['player-gathering-events'],
    reaches: 'exact',
    query: { tab: 'gathering' },
    // The counterpart's own sequence, on the world's only environment that has an Events tab.
    steps: [
      { selector: '.gathering-env-card[data-environment-id="sm-env-mine"]' },
      { selector: '[data-gathering-detail-tab="events"]' },
    ],
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//, PLAYER_DETAIL_HEADER],
  }),
  // The stamina pool is an info strip under its kicker, the node legend a line after it.
  playerCase({
    id: 'player-gathering-economy-strip',
    label: 'Player app — Gathering stamina pool strip',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', rollPromptState: 'gathering-stamina' },
    steps: [{ selector: '.gathering-env-card[data-environment-id="sm-env-mine"]' }],
    expectSelector:
      '.fabricate-info-strip[data-gathering-economy-strip][data-economy-mode="both"]' +
      ':has([data-gathering-stamina-pool=""]:has-text("6/10"))' +
      ' + [data-gathering-nodes-legend]',
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//],
  }),
  playerCase({
    id: 'player-gathering-task-ready',
    label: 'Player app — Gathering task ready',
    smokeLabels: ['player-gathering-task-ready'],
    reaches: 'exact',
    query: { tab: 'gathering' },
    // The counterpart's condition is a selected task whose attempt is not blocked.
    steps: [
      { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
      { selector: '.gathering-task-row[data-task-id="hb-task-ridgemoss"] .gathering-task-summary' },
    ],
    // The find section states its one drop on the shared yield scale.
    expectSelector: '[data-gathering-drops-state="ready"] [data-yield-scale] [data-yield-entry]',
    // The borderless 26px mark.
    expectLayout: {
      containerSelector: '[data-gathering-drops] [data-yield-scale]',
      controls: [
        {
          selector: '[data-gathering-drops] [data-yield-entry="hb-ridgemoss-drop"] .fab-medallion',
          styles: 'width: 26px; border-width: 0',
        },
      ],
    },
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//, PLAYER_DETAIL_HEADER],
  }),
  playerCase({
    id: 'player-gathering-after-success',
    label: 'Player app — Gathering after success',
    smokeLabels: ['player-gathering-after-success'],
    // The gather runs end to end and the frame says so: `Nodes available: 2/3` against the ready state's 3/3.
    reaches: 'exact',
    query: { tab: 'gathering' },
    steps: [
      { selector: '.gathering-env-card[data-environment-id="sm-env-mine"]' },
      { selector: '.gathering-task-row[data-task-id="sm-task-prospect"] .gathering-task-summary' },
      { selector: '.gathering-task-detail-attempt' },
    ],
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//],
  }),
  // The posted result card's event section, re-inked for the chat's parchment.
  playerCase({
    id: 'player-gathering-chat-card-event',
    label: 'Player app — gathering result card, with the event that fired',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', rollPromptState: 'gathering-event', chatLog: '1' },
    steps: [
      { selector: '.gathering-env-card[data-environment-id="sm-env-mine"]' },
      { selector: '.gathering-task-row[data-task-id="sm-task-prospect"] .gathering-task-summary' },
      { selector: '.gathering-task-detail-attempt' },
    ],
    expectSelector:
      '.fabricate-gather-chat .fabricate-gather-chat__section--event .fabricate-gather-chat__heading',
    expectVisible: `${LAB_CHAT('public')} .fabricate-gather-chat__section--event`,
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/presenters\/GatheringChatCard\.js$/],
  }),
  // Each posts one of the Journal's seam records through the engine's own card, whatever the roll.
  ...GATHERING_CHAT_CASES.map(([state, label, expected]) =>
    playerCase({
      id: `player-gathering-chat-card-${state}`,
      label: `Player app — gathering result card, ${label}`,
      smokeLabels: [],
      reaches: 'beyond',
      query: { tab: 'gathering', rollPromptState: `gathering-chat-${state}`, chatLog: '1' },
      steps: [
        { selector: '.gathering-env-card[data-environment-id="sm-env-mine"]' },
        {
          selector: '.gathering-task-row[data-task-id="sm-task-prospect"] .gathering-task-summary',
        },
        { selector: '.gathering-task-detail-attempt' },
      ],
      expectSelector: expected,
      expectVisible: `${LAB_CHAT('public')} .fabricate-gather-chat`,
      kinds: ['player', 'gathering'],
      sourceMatches: [
        /^src\/ui\/presenters\/GatheringChatCard\.js$/,
        /^src\/systems\/gatheringChatModel\.js$/,
      ],
    })
  ),
  playerCase({
    id: 'player-gathering-drop-open',
    label: 'Player app — Gathering drop modifiers open',
    // The only state that draws the opened breakdown: the world's five-row drop table,
    // authored with coal last although its chance is second, so the scale shows authored order.
    reaches: 'beyond',
    smokeLabels: [],
    query: { tab: 'gathering' },
    steps: [
      { selector: '.gathering-env-card[data-environment-id="sm-env-mine"]' },
      { selector: '.gathering-task-row[data-task-id="sm-task-prospect"] .gathering-task-summary' },
      { selector: '[data-gathering-drops-disclosure]', scroll: true },
      // A scroll step short-circuits before the driver's activation branch, so opening is its own.
      { selector: '[data-gathering-drops-disclosure]', press: 'Enter' },
      { selector: ':nth-match([data-gathering-drop-modifiers], 1)', scroll: true },
    ],
    // The open disclosure and the breakdowns it names, so a toggle that only flipped its state fails.
    expectSelector:
      '[data-gathering-drops]' +
      ':has([data-gathering-drops-disclosure][aria-expanded="true"][aria-controls])' +
      ' [data-gathering-drop-modifiers]',
    // The borderless 26px mark on the five-row scale.
    expectLayout: {
      containerSelector: '[data-gathering-drops] [data-yield-scale]',
      controls: [
        {
          selector: '[data-gathering-drops] [data-yield-entry="row-1"] .fab-medallion',
          styles: 'width: 26px; border-width: 0',
        },
      ],
    },
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//],
  }),
  // The player window opened with a Tool-station grant, which the lab never set before.
  playerCase({
    id: 'player-gathering-station-tool-available',
    label:
      'Player app — Cut Icecap Fronds opened with the Glass Alembic station active: the chip Station tool: Glass Alembic in the actor bar, and the inspector’s Glass Alembic row Available although the actor holds no alembic',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', canvasStation: 'named' },
    steps: ICECAP_STEPS,
    expectSelector: `.fabricate-app${STATION_CHIP('Station tool: Glass Alembic')}:has(${TOOL_STATE('present')})`,
    kinds: ['player', 'gathering'],
    sourceMatches: CANVAS_STATION_SOURCES,
  }),
  playerCase({
    id: 'player-gathering-station-tool-unnamed',
    label:
      'Player app — the same task with a station that carries no Tool name: the chip falls back to Station tool: Active station tool, and the alembic row is Available',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', canvasStation: 'unnamed' },
    steps: ICECAP_STEPS,
    expectSelector: `.fabricate-app${STATION_CHIP('Station tool: Active station tool')}:has(${TOOL_STATE('present')})`,
    kinds: ['player', 'gathering'],
    sourceMatches: CANVAS_STATION_SOURCES,
  }),
  playerCase({
    id: 'player-gathering-station-tool-absent',
    label:
      'Player app — the same task with no station, for comparison: no chip in the actor bar, and the alembic row Missing because the actor holds no alembic',
    smokeLabels: [],
    reaches: 'beyond',
    // `none` names no station: the frame opens bare, and still reads the station module.
    query: { tab: 'gathering', canvasStation: 'none' },
    steps: ICECAP_STEPS,
    expectSelector: `.fabricate-app:not(:has(.actor-bar-tool-chip)):has(${TOOL_STATE('missing')})`,
    kinds: ['player', 'gathering'],
    sourceMatches: CANVAS_STATION_SOURCES,
  }),
  playerCase({
    id: 'player-gathering-tool-blocked',
    label: 'Player app — Gathering tool blocked',
    smokeLabels: ['player-gathering-tool-blocked'],
    reaches: 'exact',
    query: { tab: 'gathering' },
    // Blocked on the tool reason: the task wants the herbalist's alembic and the gathering actor is the smith.
    steps: [
      { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
      { selector: '.gathering-task-row[data-task-id="hb-task-icecap"] .gathering-task-summary' },
    ],
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//],
  }),
  playerCase({
    id: 'player-gathering-not-upgraded',
    label: 'Player app — Gathering unavailable until the world is upgraded',
    smokeLabels: [],
    reaches: 'beyond',
    // Below the 1.38.0 upgrade no slice stores a mode, so every task is blocked on that one reason,
    // drawn by the task row's blocked callout chip and the detail's Can't attempt callout.
    query: { tab: 'gathering', gatheringNotUpgraded: '1' },
    steps: [
      { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
      { selector: '.gathering-task-row[data-task-id="hb-task-ridgemoss"] .gathering-task-summary' },
    ],
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//],
  }),
  // A GM's refused Attempt on a task with no award step: the inspector lists each failing rule.
  playerCase({
    id: 'player-gathering-misconfigured-gm',
    label:
      'Player app — Gathering task refused as misconfigured, viewed by a GM: its failing rules',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', viewer: 'gm', gatheringTaskMode: 'progressive-empty' },
    steps: [
      { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
      { selector: '.gathering-task-row[data-task-id="hb-task-slowbloom"] .gathering-task-summary' },
      { selector: '.gathering-task-detail-attempt' },
    ],
    expectSelector:
      '[data-gathering-task-detail] [data-gathering-misconfiguration] .fab-notice-detail',
    // The refusal's own console log and notification, which a GM is meant to read.
    allowedConsoleErrors: [
      /Fabricate \| Gathering task needs configuration/,
      /Fabricate \| notification: Can't attempt/,
    ],
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//],
  }),
  playerCase({
    id: 'player-gathering-timed-ready',
    label: 'Player app — Gathering timed ready',
    smokeLabels: ['player-gathering-timed-ready'],
    reaches: 'exact',
    query: { tab: 'gathering' },
    // A timed task before it starts: unblocked, with the requirements panel naming the six hours it will wait.
    steps: [
      { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
      { selector: '.gathering-task-row[data-task-id="hb-task-slowbloom"] .gathering-task-summary' },
    ],
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//],
  }),
  playerCase({
    id: 'player-gathering-timed-active',
    label: 'Player app — Gathering timed active',
    smokeLabels: ['player-gathering-timed-active'],
    reaches: 'exact',
    query: { tab: 'gathering' },
    // The same task after its attempt has been started.
    steps: [
      { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
      { selector: '.gathering-task-row[data-task-id="hb-task-slowbloom"] .gathering-task-summary' },
      { selector: '.gathering-task-detail-attempt' },
    ],
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//],
  }),
  playerCase({
    id: 'player-gathering-blind',
    label: 'Player app — Gathering blind',
    smokeLabels: ['player-gathering-blind'],
    reaches: 'exact',
    query: { tab: 'gathering' },
    // A blind-selection environment redacts its task list; its one generic Attempt is the header's primary.
    steps: [{ selector: '.gathering-env-card[data-environment-id="hb-env-thicket"]' }],
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//, PLAYER_DETAIL_HEADER],
  }),
  playerCase({
    id: 'player-gathering-realm-locked',
    label: 'Player app — Gathering realm locked',
    smokeLabels: ['player-gathering-realm-locked'],
    reaches: 'exact',
    query: { tab: 'gathering' },
    // The one environment-card state selection cannot reach: a locked teaser with the not-in-current-realm alert.
    steps: [{ selector: '.gathering-env-card.is-locked', scroll: true }],
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//],
  }),
  playerCase({
    id: 'player-gathering-stacked',
    label: 'Player app — Gathering stacked',
    smokeLabels: ['player-gathering-stacked'],
    reaches: 'exact',
    query: { tab: 'gathering' },
    steps: [],
    position: { width: 1024, height: 860 },
    kinds: ['player', 'gathering', 'responsive'],
    expectLayout: responsiveLayout('.gathering-view-container', '.gathering-view-grid'),
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//],
  }),
  playerCase({
    id: 'player-crafting-simple',
    label: 'Player app — Crafting simple',
    smokeLabels: ['player-crafting-simple'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [{ selector: '.crafting-recipe-row' }],
    position: { width: 1100, height: 760 },
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      /^src\/ui\/svelte\/stores\/craftingStore/,
      PLAYER_DETAIL_HEADER,
    ],
  }),
  // The recipe library with no recipe open: one scrolling list, two columns on a wide page.
  ...[
    {
      suffix: '',
      label: 'Crafting recipe library',
      steps: [],
      position: { width: 1280, height: 800 },
    },
    {
      suffix: '-700',
      label: 'Crafting recipe library at 700px, one column',
      // A window cannot go below 1024px, so the layout's container is held at a 700px window's content width.
      steps: [{ selector: '.crafting-view-container', width: 628 }],
      position: { width: 1024, height: 800 },
    },
    {
      suffix: '-scrolled',
      label: 'Crafting recipe library scrolled to its last row',
      steps: [{ selector: '[data-crafting-browser-list] > :last-child', scroll: true }],
      position: { width: 1280, height: 800 },
    },
  ].map(({ suffix, label, steps, position }) =>
    playerCase({
      id: `player-crafting-library${suffix}`,
      label: `Player app — ${label}`,
      smokeLabels: [],
      reaches: 'beyond',
      query: { tab: 'crafting' },
      steps,
      position,
      expectTab: 'crafting',
      expectSelector: '[data-crafting-browser-list] .crafting-recipe-row',
      kinds: ['player', 'crafting', 'responsive'],
      sourceMatches: [
        CRAFTING_SHARED,
        /^src\/ui\/svelte\/stores\/craftingStore/,
        /^src\/ui\/svelte\/apps\/crafting\/recipeListWindow\.js$/,
      ],
    })
  ),
  // The Produces list previews a currency reward by its label and expression, and a
  // knowledge reward by the recipe it teaches, each with its kind's glyph.
  playerCase({
    id: 'player-crafting-results-kinds',
    label: 'Player app — Crafting outputs of every result kind',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'reward-kinds' },
    steps: [{ selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' }],
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector:
      '[data-io-group="outputs"]:has([data-io-output="component"])' +
      ':has([data-io-output="currency"]):has([data-io-output="knowledge"])',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/presenters\/(?:resultOutputRows|CraftingListingBuilder)\.js$/,
    ],
  }),
  // An any-one-of Tools requirement: its caption over each alternative, one held and one not.
  playerCase({
    id: 'player-crafting-detail-tool-any-one-of',
    label: 'Player app — Crafting Tools, an any-one-of requirement',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'tools-any-one-of' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Fold Steel Ingot' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-steel-ingot"]' },
      { selector: '[data-io-group="tools"]', scroll: true },
    ],
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector:
      '[data-io-group="tools"] [data-io-tool-group]:has([data-io-held="true"]):has([data-io-held="false"])',
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE],
  }),
  // An any-one-of Tools requirement holding two Tools needed together: the pair's well, each Tool's
  // own state and the pair's.
  playerCase({
    id: 'player-crafting-detail-tool-pair',
    label: 'Player app — Crafting Tools, an option of Tools needed together',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'tools-pair' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Fold Steel Ingot' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-steel-ingot"]' },
      { selector: '[data-io-group="tools"]', scroll: true },
    ],
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector:
      '[data-io-group="tools"] [data-io-tool-group] [data-io-tool-pair][data-io-held="false"]:has([data-io-tool-member][data-io-held="true"]):has([data-io-tool-member][data-io-held="false"])',
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE],
  }),
  // A Discovery Mode teaser that hides its ingredients: one Not yet discovered tile and its callout.
  playerCase({
    id: 'player-crafting-detail-undiscovered',
    label: 'Player app — Crafting details, a requirement not yet discovered',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'teaser-ingredients' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Fold Steel Ingot' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-steel-ingot"]' },
    ],
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector: '[data-requirement-undiscovered]',
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE],
  }),
  // The player side of a currency requirement. Bend Horseshoe costs gold under a
  // currency-enabled Smithing, and the four cases photograph the four states the rail and the
  // shopping list draw for it.
  playerCase({
    id: 'player-crafting-currency-affordable',
    label: 'Player app — Crafting currency cost the crafter can pay',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'currency-affordable' },
    steps: QUEUE_CURRENCY_HORSESHOE(),
    position: { width: 1280, height: 860 },
    expectTab: 'crafting',
    // A met tile with no have/need pip, and the queued recipe's shopping list drawing no currency chip.
    expectSelector:
      `.fabricate-app:has(${CURRENCY_TILE('met')}):not(:has([data-requirement-slot="s1-currency"] .fab-slot-pip))` +
      ':has([data-crafting-page] [data-shopping-entry="sm-r-horseshoe"]):has([data-crafting-detail])' +
      ':not(:has([data-shopping-chip^="currency"]))',
    kinds: ['player', 'crafting'],
    sourceMatches: CURRENCY_SOURCES,
  }),
  playerCase({
    id: 'player-crafting-currency-unaffordable',
    label: 'Player app — Crafting currency cost the crafter cannot pay',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'currency-unaffordable' },
    steps: QUEUE_CURRENCY_HORSESHOE(),
    position: { width: 1280, height: 860 },
    expectTab: 'crafting',
    expectSelector:
      `.fabricate-app:has(${CURRENCY_TILE('short')})` +
      ':has([data-shopping-acquire-components] [data-shopping-chip="currency"])',
    kinds: ['player', 'crafting'],
    sourceMatches: CURRENCY_SOURCES,
  }),
  playerCase({
    id: 'player-crafting-currency-unresolvable',
    label: 'Player app — Crafting currency cost the world setup cannot resolve',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'currency-unresolvable' },
    steps: QUEUE_CURRENCY_HORSESHOE(),
    position: { width: 1280, height: 860 },
    expectTab: 'crafting',
    // The rail's reason line and the warning chip, and no affordability claim anywhere.
    expectSelector:
      '.fabricate-app:has([data-requirement-rail-issue])' +
      ':has([data-shopping-acquire-components] [data-shopping-chip="currency-unavailable"])' +
      ':not(:has([data-shopping-chip="currency"]))',
    kinds: ['player', 'crafting'],
    sourceMatches: CURRENCY_SOURCES,
  }),
  playerCase({
    id: 'player-crafting-currency-repeated',
    label: 'Player app — Crafting currency cost queued more than once',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'currency-affordable' },
    steps: QUEUE_CURRENCY_HORSESHOE(2),
    position: { width: 1280, height: 860 },
    expectTab: 'crafting',
    // Queued twice, only one craft's affordability was ever checked, so the chip withholds a verdict.
    expectSelector: '[data-shopping-acquire-components] [data-shopping-chip="currency-unchecked"]',
    kinds: ['player', 'crafting'],
    sourceMatches: CURRENCY_SOURCES,
  }),
  // A group the player chooses from previews who chooses and how many over its
  // alternatives, one Well beneath the plain result.
  playerCase({
    id: 'player-crafting-results-choice-group',
    label: 'Player app — Crafting outputs with a reward the player chooses',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'reward-group' },
    steps: [{ selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' }],
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector:
      '[data-io-group="outputs"]:has([data-io-output="component"])' +
      ':has([data-io-output="group"] .fab-well [data-io-output="currency"])' +
      ':has([data-io-output="group"] [data-io-output="knowledge"])',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/presenters\/resultOutputRows\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/detail\/IoTable\.svelte$/,
    ],
  }),
  // Two groups drawn by roll preview who chooses and how many, each by roll.
  playerCase({
    id: 'player-crafting-results-rolled-group',
    label: 'Player app — Crafting outputs with two rewards drawn by roll',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'reward-group-rolled' },
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
      { selector: '[data-io-output="group"] + [data-io-output="group"]', scroll: true },
    ],
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector:
      '[data-io-group="outputs"]:has([data-io-output="group"] + [data-io-output="group"])',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/presenters\/resultOutputRows\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/detail\/IoTable\.svelte$/,
    ],
  }),
  // A craft that left a reward to pick names it and offers the run in the Journal.
  playerCase({
    id: 'player-crafting-outcome-award-pending',
    label: 'Player app — a craft outcome owing a reward the player picks in the Journal',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', rollPromptState: 'over-evidence', resultRowState: 'reward-group' },
    steps: [...CRAFT_HORSESHOE],
    expectTab: 'crafting',
    expectSelector: '[data-crafting-run-summary] [data-crafting-award-pending]',
    expectCenterHit: '[data-crafting-award-pending] button',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SIMPLE,
      /^src\/ui\/svelte\/apps\/crafting\/RunSummaryPanel\.svelte$/,
      /^src\/systems\/journalRunReply\.js$/,
    ],
  }),
  // A routed tier that pays a credit previews it as a reward, not as an Item.
  playerCase({
    id: 'player-crafting-routed-tier-reward',
    label: 'Player app — Crafting routed tier awarding a currency credit',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'reward-tiers' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Runeblade' },
      { selector: '.crafting-recipe-row[data-recipe-id="rw-r-blade"]' },
    ],
    expectTab: 'crafting',
    // One shared-ladder tier drawing both rows.
    expectSelector:
      '[data-recipe-section="outcome-tiers"]' +
      ' [data-outcome-tier]:has([data-award-kind="component"]):has([data-award-kind="currency"])',
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_ROUTED_CHECK],
  }),
  // Outcomes that offer picks: a result and a pick of one of a bar or an All-of pair in one tier,
  // a pick of up to two alone in the next.
  playerCase({
    id: 'player-crafting-routed-tier-choices',
    label: 'Player app — Crafting outcomes offering a pick, an All-of pair among them',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'routed-tier-choices' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Runeblade' },
      { selector: '.crafting-recipe-row[data-recipe-id="rw-r-blade"]' },
      { selector: '[data-recipe-section="outcome-tiers"]', scroll: true },
    ],
    expectTab: 'crafting',
    expectSelector:
      '[data-recipe-section="outcome-tiers"]' +
      ' [data-outcome-tier="rw-masterwork"] .fab-well [data-io-output="allOf"]',
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_ROUTED_CHECK],
  }),
  playerCase({
    id: 'player-crafting-results-sole-choice',
    label: 'Player app — Crafting outputs that are one pick of one',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'reward-sole-choose-one' },
    steps: [{ selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' }],
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector: '[data-io-group="outputs"]:has([data-io-output="group"]):not(:has(.fab-well))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/presenters\/resultOutputRows\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/detail\/IoTable\.svelte$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-results-up-to',
    label: 'Player app — Crafting outputs that are a pick of up to two',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'reward-sole-up-to' },
    steps: [{ selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' }],
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector: '[data-io-group="outputs"]:has([data-io-output="group"]):not(:has(.fab-well))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/presenters\/resultOutputRows\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/detail\/IoTable\.svelte$/,
    ],
  }),
  // The Crafting header withholds `Ready to craft` and leads the blocking callout with the authority's own reason.
  playerCase({
    id: 'player-crafting-authority-blocked',
    label: 'Player app — Crafting blocked by the run authority',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', journalCaseState: 'authority-unavailable' },
    steps: [{ selector: '.crafting-recipe-row' }],
    position: { width: 1100, height: 760 },
    expectTab: 'crafting',
    expectSelector: '[data-recipe-authority-blocked]',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      /^src\/ui\/svelte\/apps\/crafting\/RecipeDetailHeader\.svelte$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-category-filter-list',
    label: 'Player app — Crafting category filter list',
    smokeLabels: [],
    reaches: 'beyond',
    // The full-width panel, and the only player option list with a sentinel row.
    query: { tab: 'crafting' },
    position: { width: 1100, height: 760 },
    steps: [{ selector: '[data-crafting-category-filter]' }],
    expectSelector:
      '.fabricate-app > .fabricate-select-popover.fabricate-select-popover-ticked ' +
      '[data-popover-option="__unchanged__"]',
    expectContained: [{ container: '.fabricate-app', target: '.fabricate-select-popover' }],
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      /^src\/ui\/svelte\/stores\/craftingStore/,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  // The browser's two selected faces, a favourited recipe's star and Favourites ticked under
  // Show, listing only that recipe.
  playerCase({
    id: 'player-crafting-favourites',
    label: 'Player app — Crafting favourites filter on a favourited recipe',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [
      {
        selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"] .crafting-recipe-row-fav',
      },
      { selector: '[data-crafting-filter-trigger="show"]' },
      { selector: '[data-crafting-filter-option="favourites"]' },
      { selector: '[data-crafting-filter-trigger="show"]' },
    ],
    position: { width: 1100, height: 760 },
    expectTab: 'crafting',
    expectSelector:
      '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"] .crafting-recipe-row-fav[aria-pressed="true"]',
    expectAttributes: [
      {
        selector: '[data-crafting-filter-picker="show"]',
        name: 'data-crafting-filter-value',
        value: 'favourites',
      },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SIMPLE,
      /^src\/ui\/svelte\/apps\/crafting\/Recipe(?:Browser|ListRow)\.svelte$/,
      /^src\/ui\/svelte\/apps\/crafting\/CraftingFilter(?:s|Picker)\.svelte$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-sources-picker',
    label: 'Player app — Crafting component sources picker',
    // The panel thirty-three frames claim and none opens.
    reaches: 'beyond',
    smokeLabels: [],
    query: { tab: 'crafting' },
    steps: [{ selector: '[data-crafting-sources-add]' }],
    // The portaled form, as of the phase that routed this control onto the set picker.
    expectSelector:
      '.fabricate-picker-popover.fabricate-set-picker-popover ' +
      '.manager-travel-popover-options .fabricate-set-picker-option',
    kinds: ['player', 'crafting'],
    // `apps/crafting/ComponentSourcesBar.svelte` named explicitly rather than left to `CRAFTING_SHARED`.
    sourceMatches: [
      CRAFTING_SHARED,
      /^src\/ui\/svelte\/apps\/crafting\/ComponentSourcesBar\.svelte$/,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  playerCase({
    id: 'player-crafting-ingredient-routed',
    label: 'Player app — Crafting ingredient routed',
    smokeLabels: ['player-crafting-ingredient-routed'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [{ selector: '.crafting-recipe-row[data-recipe-id="jw-r-cast"]' }],
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_ROUTED_INGREDIENTS,
      /^src\/ui\/svelte\/stores\/craftingStore/,
    ],
  }),
  playerCase({
    id: 'player-crafting-routed-by-check',
    label: 'Player app — Crafting routed by check',
    smokeLabels: ['player-crafting-routed-by-check'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    // The crafting list pages at twelve rows, and the lab world now holds more recipes than
    // that ahead of the Runeblade alphabetically, so narrow the list first.
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Runeblade' },
      { selector: '.crafting-recipe-row[data-recipe-id="rw-r-blade"]' },
    ],
    // Results as full rows under their tier's coloured header.
    expectCenterHit:
      '[data-recipe-section="outcome-tiers"] [data-outcome-tier="rw-masterwork"] .fab-outcome-tier-name',
    expectContained: [
      {
        container:
          '[data-recipe-section="outcome-tiers"] [data-outcome-tier="rw-masterwork"] .fab-outcome-yields',
        target:
          '[data-recipe-section="outcome-tiers"] [data-outcome-tier="rw-masterwork"] [data-io-output]',
      },
    ],
    expectLayout: {
      controls: [
        {
          selector:
            '[data-recipe-section="outcome-tiers"] [data-outcome-tier="rw-masterwork"] .fab-outcome-tier-glyph',
          styles: 'font-size: 10px',
        },
      ],
    },
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_ROUTED_CHECK,
      /^src\/ui\/svelte\/stores\/craftingStore/,
    ],
  }),
  // After a live craft of the Runeblade, the tier its roll routed through is marked.
  playerCase({
    id: 'player-crafting-routed-reached',
    label: 'Player app — Crafting routed by check after its roll, the reached tier marked',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Runeblade' },
      { selector: '.crafting-recipe-row[data-recipe-id="rw-r-blade"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
      { selector: '[data-recipe-section="outcome-tiers"]', scroll: true },
    ],
    expectSelector:
      '[data-recipe-section="outcome-tiers"]' +
      ':has([data-outcome-tier="rw-masterwork"][data-outcome-rolled="true"] [data-outcome-reached])',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_ROUTED_CHECK,
      /^src\/systems\/(?:versionedCommandResults|journalRollFacts)\.js$/,
      /^src\/systems\/CraftingEngine\.js$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-run-summary',
    label: 'Player app — Crafting run summary',
    smokeLabels: ['player-crafting-run-summary'],
    // The counterpart waits on the right column swapping to the run summary, which needs a `lastRollResult` entry.
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Smelt Iron' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-iron-ingot"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/svelte\/stores\/craftingStore/,
      PLAYER_DETAIL_HEADER,
    ],
  }),
  playerCase({
    id: 'player-crafting-roll-result',
    label: 'Player app — Crafting roll result',
    smokeLabels: ['player-crafting-roll-result'],
    // The counterpart's condition is the `RollResultBox` inside the run summary, scrolled into frame.
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
      {
        selector: '[data-crafting-run-summary] [data-recipe-section="roll-result"]',
        scroll: true,
      },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-roll-prompt',
    label: 'Player app — Crafting roll prompt with modifier choice',
    smokeLabels: ['player-crafting-roll-prompt'],
    // The interactive check roll prompt, standing and unanswered, with the `playerPicks` fieldset.
    reaches: 'exact',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'pick-one' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Stillroom' },
      { selector: '.crafting-recipe-row[data-recipe-id="hb-r-stillroom"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    // The app route alone is satisfied by a prompt that never opened, so the prompt is asserted.
    expectSelector:
      `${SINGLE_PROMPT}:has(input[type="radio"][name="craftingModifier"])` +
      ':has(.manager-modal-subtitle:has-text("Reduce a Stillroom Batch"))' +
      ':has(.formula-content .formula:has-text("1d20 + 3"))' +
      ':not(:has(.formula-content .manager-chip))' +
      ':has(.modifier-choice span:has-text("Medicine") ~ span:last-child:has-text("+4"))' +
      ':has(.modifier-choice span:has-text("Nature") ~ span:last-child:has-text("+2"))' +
      ':has(.modifier-choice span:has-text("Herbalism kit") ~ span:last-child:has-text("+3"))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      // Narrow rather than `CRAFTING_SHARED`: `rollPrompt.js` builds this dialog end to end and nothing else does.
      /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPromptHost\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
      CRAFTING_PROGRESSIVE,
      /^src\/ui\/svelte\/stores\/craftingStore/,
      /^src\/ui\/svelte\/stores\/playerResultOrder/,
      /^src\/utils\/progressiveResultOrder\.js$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-roll-prompt-multipick',
    label: 'Player app — multipick crafting roll prompt',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Stillroom' },
      { selector: '.crafting-recipe-row[data-recipe-id="hb-r-stillroom"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    expectSelector:
      SINGLE_PROMPT +
      ':has(.manager-modal-subtitle:has-text("Reduce a Stillroom Batch"))' +
      ':has(.formula-content .formula:has-text("1d20 + 3"))' +
      ':not(:has(.formula-content .manager-chip))' +
      ':has(input[type="checkbox"][name="craftingModifier"][aria-label="Medicine +4"])' +
      ':has(input[type="checkbox"][name="craftingModifier"][aria-label="Nature +2"])',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_PROGRESSIVE,
      /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-roll-prompt-overflow',
    label: 'Player app — dense crafting roll prompt',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'overflow' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Stillroom' },
      { selector: '.crafting-recipe-row[data-recipe-id="hb-r-stillroom"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    expectSelector:
      SINGLE_PROMPT +
      ':has(.manager-modal-subtitle:has-text("Reduce a Stillroom Batch"))' +
      ':has(.formula-content .formula:has-text("1d20 + 3"))' +
      ':not(:has(.formula-content .manager-chip))' +
      ':has(.modifier-choice span:has-text("of the longest remembered herbalist tradition"))' +
      ':has(input[type="checkbox"][name="craftingModifier"][aria-label*="Medicine"][aria-label*="+4"])',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_PROGRESSIVE,
      /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-roll-prompt-compact',
    label: 'Player app — crafting roll prompt at its height cap',
    smokeLabels: [],
    reaches: 'beyond',
    // Enough long-named choices to meet the modal's height cap: the body scrolls, the footer stays.
    query: { tab: 'crafting', dialog: 'open', rollPromptState: 'compact' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Stillroom' },
      { selector: '.crafting-recipe-row[data-recipe-id="hb-r-stillroom"]' },
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    expectSelector:
      SINGLE_PROMPT +
      ':has(.manager-modal-subtitle:has-text("Reduce a Stillroom Batch"))' +
      ':has(.modifier-choice span:has-text("Field note 9"))',
    expectScrollable: `${SINGLE_PROMPT} .fabricate-roll-prompt`,
    expectContained: [
      { container: SINGLE_PROMPT, target: `${SINGLE_PROMPT} .manager-modal-footer` },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_PROGRESSIVE,
      /^src\/ui\/svelte\/apps\/crafting\/RollPrompt(?:Target|Footer)?\.svelte$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPrompt(?:Target)?\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/rollPromptHost\.js$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-essence-alternative',
    label: 'Player app — Crafting essence alternative',
    smokeLabels: ['player-crafting-essence-alternative'],
    // The counterpart wants an open choice slot whose essence alternative draws the glyph face.
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Quench in Fire' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-quenchoil"]' },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-alternatives',
    label: 'Player app — Crafting alternatives',
    smokeLabels: ['player-crafting-alternatives'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Forge Longsword' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-longsword"]' },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-essence-legacy',
    label: 'Player app — Crafting essence legacy',
    smokeLabels: ['player-crafting-essence-legacy'],
    // Window, and unreachable from fixture data: the legacy surface renders only from a set-level essences map.
    reaches: 'window',
    query: { tab: 'crafting' },
    steps: [{ selector: '.crafting-recipe-row' }],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-essence-ingredient',
    label: 'Player app — Crafting essence ingredient',
    smokeLabels: ['player-crafting-essence-ingredient'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [{ selector: '.crafting-recipe-row[data-recipe-id="sm-r-emberbrand"]' }],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-essence-shopping',
    label: 'Player app — Crafting essence shopping',
    smokeLabels: ['player-crafting-essence-shopping'],
    // The counterpart's condition is an essence tile inside the shopping list's acquire card.
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Rivet Chainmail' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-chainmail"]' },
      {
        selector: '.crafting-recipe-row[data-recipe-id="sm-r-chainmail"] .crafting-recipe-row-add',
      },
      ...OPEN_PAGE('shopping'),
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  // The shopping page with nothing queued: no stat boxes, and the way back to the recipes.
  playerCase({
    id: 'player-crafting-shopping-empty',
    label: 'Player app — Crafting shopping list, empty',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: OPEN_PAGE('shopping'),
    position: { width: 1280, height: 860 },
    expectTab: 'crafting',
    expectSelector: '[data-crafting-page] [data-crafting-shopping-empty] [data-shopping-browse]',
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  // Two queued recipes: what is still to find, what is in hand, and the tools to get or repair.
  playerCase({
    id: 'player-crafting-shopping-filled',
    label: 'Player app — Crafting shopping list, filled',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Rivet Chainmail' },
      {
        selector: '.crafting-recipe-row[data-recipe-id="sm-r-chainmail"] .crafting-recipe-row-add',
      },
      { selector: '.crafting-browser-search input', fill: 'Emberbrand' },
      {
        selector: '.crafting-recipe-row[data-recipe-id="sm-r-emberbrand"] .crafting-recipe-row-add',
      },
      ...OPEN_PAGE('shopping'),
    ],
    position: { width: 1280, height: 860 },
    expectTab: 'crafting',
    expectSelector:
      '.fabricate-app:has([data-crafting-page] [data-shopping-entry="sm-r-chainmail"]):has([data-shopping-entry="sm-r-emberbrand"]):has([data-shopping-acquire-components])',
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  // A recipe added from its row: the notice at the page's foot names it and offers View list and Undo.
  playerCase({
    id: 'player-crafting-undo-shopping',
    label: 'Player app - Crafting undo notice after adding to the shopping list',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Rivet Chainmail' },
      {
        selector: '.crafting-recipe-row[data-recipe-id="sm-r-chainmail"] .crafting-recipe-row-add',
      },
    ],
    position: { width: 1280, height: 860 },
    expectTab: 'crafting',
    expectSelector:
      '.fabricate-app [data-crafting-undo-region] [data-crafting-undo] [data-notice-second-action]',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/svelte\/stores\/(?:craftingStore|undoNotice)/,
    ],
  }),
  // A recipe one component short: the header names it, and its notice carries Add to shopping list
  // in place of the action row's.
  playerCase({
    id: 'player-crafting-detail-shortfall',
    label: 'Player app - Crafting details naming a shortfall',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Draw and Chase a Circlet' },
      { selector: '.crafting-recipe-row[data-recipe-id="jw-r-circlet"]' },
    ],
    position: { width: 1100, height: 760 },
    expectTab: 'crafting',
    expectSelector:
      '[data-recipe-detail-mode]:has([data-recipe-filed]):has([data-recipe-favourite])' +
      ':has([data-recipe-blocking] [data-notice-action] .fa-cart-plus)' +
      ':not(:has([data-recipe-add-to-list])):not(:has(.crafting-detail-pip))',
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_ROUTED_INGREDIENTS, PLAYER_DETAIL_HEADER],
  }),
  // A recipe short of several components: the muted kind reads as information, with its cube.
  playerCase({
    id: 'player-crafting-detail-several-short',
    label: 'Player app - Crafting details of a recipe short of several components',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [{ selector: '.crafting-recipe-row:has([data-status-kind="short"])' }],
    position: { width: 1100, height: 760 },
    expectTab: 'crafting',
    expectSelector:
      '[data-recipe-detail-mode]:has([data-status-kind="short"])' +
      ':has([data-recipe-blocking][data-notice-tone="info"] .fa-cube)',
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, PLAYER_DETAIL_HEADER],
  }),
  playerCase({
    id: 'player-crafting-slot-rail',
    label: 'Player app — Crafting slot rail',
    smokeLabels: ['player-crafting-slot-rail'],
    // The counterpart's three assertions reproduced: the rail's exact slot states, and exactly one chooser open.
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Temper a Tidebound' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-tidebound"]' },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-chooser-open',
    label: 'Player app — Crafting requirement chooser open on a choice slot',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    // The chooser opened by pressing the choice tile, not by auto-advance, on a slot the player has
    // picked from: the picked alternative is selected, and the other is short and still offered.
    // No fixture group pairs a met alternative with a short one, so both read short.
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Temper a Tidebound' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-tidebound"]' },
      { selector: '[data-requirement-slot][data-slot-kind="essence"]' },
      { selector: '[data-requirement-slot][data-slot-kind="choice"]' },
      {
        // The smoke walk's selector, so its shape is proven against the rendered chooser.
        selector:
          '[data-requirement-panel="sm-set-tidebound-g2"] ' +
          '[data-requirement-alternative].crafting-alt-option[data-option-index="1"] button',
      },
    ],
    expectSelector:
      '[data-recipe-section="requirement-rail"]' +
      ':has([data-requirement-slot][data-slot-kind="choice"][aria-expanded="true"])' +
      ':has(.crafting-alt-option[data-option-index="1"] [aria-pressed="true"])' +
      ':has(.crafting-alt-option.is-short[data-option-index="0"])',
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  // A tag slot matching two held stacks, one short, opens the held-stack picker.
  playerCase({
    id: 'player-crafting-stack-picker',
    label: 'Player app — Crafting held-stack picker on a tag slot',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', tagStacks: '1' },
    // Selecting the recipe opens its one choice slot, so pressing the tile would shut it.
    steps: [{ selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' }],
    expectSelector:
      '[data-recipe-section="stacks"][data-alt-kind="stack"] [role="radiogroup"]' +
      ':has([role="radio"][aria-checked="true"]:not(.is-short))' +
      ':has([role="radio"].is-short[aria-describedby]:not(:disabled))',
    // The borderless chip's 11px glyph, and a short stack dimming only its chip and
    // name, so its reading stays at full opacity.
    expectLayout: {
      controls: [
        {
          selector: '[data-recipe-section="stacks"] [aria-checked="true"] .fab-medallion',
          styles: 'border-width: 0; font-size: 11px',
        },
        {
          selector: '[data-recipe-section="stacks"] [role="radio"].is-short',
          styles: 'opacity: 1',
        },
        {
          selector: '[data-recipe-section="stacks"] .is-short .fab-choice-option-copy',
          styles: 'opacity: 1',
        },
        {
          selector: '[data-recipe-section="stacks"] .is-short .fab-choice-option-reading',
          styles: 'opacity: 1',
        },
      ],
    },
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-tag-unmatched',
    label: 'Player app — Crafting tag unmatched',
    smokeLabels: ['player-crafting-tag-unmatched'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    // The counterpart's three assertions reproduced: a tag tile draws its own glyph, and no chooser is open.
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Refine Silver' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-silver-ingot"]' },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-essence-pool',
    label: 'Player app — Crafting essence pool',
    smokeLabels: ['player-crafting-essence-pool'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [{ selector: '.crafting-recipe-row[data-recipe-id="sm-r-deepbind"]' }],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-unmet-by-allocation',
    label: 'Player app — Crafting recipe the player stepped below its need',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    // A ready recipe whose pool the player stepped down: Craft unavailable, no ready chip, and the
    // header states the missing materials.
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-deepbind"]' },
      {
        selector: '[data-essence-carrier="Item.sm-iron-ore"] .fab-stepper-input',
        fill: '0',
      },
    ],
    expectSelector:
      '[data-recipe-detail-mode]' +
      ':has([data-recipe-blocking][data-notice-tone="danger"])' +
      ':has(.player-detail-header-tile [data-crafting-status="missingMaterials"])' +
      ':has([data-crafting-craft][data-crafting-craft-disabled="true"])' +
      ':not(:has(.player-detail-header-meta [data-crafting-status]))',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      PLAYER_DETAIL_HEADER,
      /^src\/ui\/svelte\/stores\/craftingStore/,
    ],
  }),
  playerCase({
    id: 'player-crafting-essence-overshoot',
    label: 'Player app — Crafting essence pool funded past its need',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    // Four Steel Ingots give 8 Earth of 6 and 8 Fire of 3: one surplus sentence per essence.
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-deepbind"]' },
      {
        selector: '[data-essence-carrier="Item.sm-steel-ingot"] .fab-stepper-input',
        fill: '4',
      },
      { selector: '[data-essence-overshoot="fire"]', scroll: true },
    ],
    expectSelector:
      '[data-recipe-section="essence-pool"]' +
      ':has([data-essence-overshoot="earth"])' +
      ':has([data-essence-overshoot="fire"])',
    expectContained: [
      { container: '[data-crafting-detail-scroll]', target: '[data-essence-overshoot="fire"]' },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/svelte\/apps\/crafting\/detail\/essenceOvershoot\.js$/,
      /^src\/ui\/svelte\/stores\/craftingStore/,
    ],
  }),
  playerCase({
    id: 'player-crafting-pick-for-me',
    label: 'Player app — Crafting pick for me',
    smokeLabels: ['player-crafting-pick-for-me'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    // `Pick for me` restoring the resolver's suggestion after the player trimmed it, as the counterpart does.
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Rivet Chainmail' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-chainmail"]' },
      {
        selector: '[data-essence-carrier="Item.sm-coal"] .fab-stepper-input',
        fill: '0',
      },
      {
        selector: '[data-essence-carrier="Item.sm-ruby"] .fab-stepper-input',
        fill: '0',
      },
      { selector: '.requirement-rail-wand' },
    ],
    // The short, met and partial tiles' rings outside the tile, and the 16.4px pip.
    expectLayout: {
      controls: [
        {
          selector: '[data-requirement-slot="s1-g2"] .fab-slot-tile',
          styles: 'box-shadow: 0 0 0 1px var(--fab-border); border-width: 0',
        },
        {
          selector: '[data-requirement-slot="s1-g1"] .fab-slot-tile',
          styles: 'box-shadow: 0 0 0 1px var(--fab-danger-border)',
        },
        {
          selector: '[data-requirement-slot="s1-g3"] .fab-slot-tile',
          styles: 'box-shadow: 0 0 0 1px var(--fab-warning-border)',
        },
        { selector: '[data-requirement-slot="s1-g2"] .fab-slot-pip', styles: 'line-height: 1.6' },
      ],
    },
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-essence-pool-shared',
    label: 'Player app — Crafting essence pool shared',
    smokeLabels: ['player-crafting-essence-pool-shared'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    // The shared-pool proof: two essence requirements in one set, funded from one dual carrier.
    steps: [
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-deepbind"]' },
      {
        selector: '[data-essence-carrier="Item.sm-iron-ore"] .fab-stepper-input',
        fill: '0',
      },
      {
        selector: '[data-essence-carrier="Item.sm-iron-ingot"] .fab-stepper-input',
        fill: '0',
      },
      {
        selector: '[data-essence-carrier="Item.sm-steel-ingot"] .fab-stepper-input',
        fill: '2',
      },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-consumption-plan',
    label: 'Player app — Crafting consumption plan',
    smokeLabels: ['player-crafting-consumption-plan'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [{ selector: '.crafting-recipe-row[data-recipe-id="sm-r-shield"]' }],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-multistep',
    label: 'Player app — Crafting multistep',
    smokeLabels: ['player-crafting-multistep'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Forge a Pattern-Welded Blade' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-pattern-blade"]' },
      // Scroll to the second step to show its own coal-only cost rather than step 1's Steel Ingot and Coal.
      { selector: '[data-recipe-step]:nth-of-type(2)', scroll: true },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_SIMPLE, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  playerCase({
    id: 'player-crafting-routed-multistep',
    label: 'Player app — Crafting routed multistep with an empty first step',
    // The first step's routed group is authored EMPTY, so the selected set produces
    // nothing and the Produces row has to come from the TERMINAL step instead. `gl-r-lens` is the
    // world's only multi-step `routedByIngredients` recipe — Jewellery's feature is off by design.
    reaches: 'beyond',
    smokeLabels: [],
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Reading Lens' },
      { selector: '.crafting-recipe-row[data-recipe-id="gl-r-lens"]' },
      // The Produces row sits below the requirements and the alternatives, so the frame has to be
      // scrolled to it or it photographs everything except the thing it exists to show.
      { selector: '[data-io-group="outputs"]', scroll: true },
    ],
    // The routed body over a product row: without the terminal-step read the Output section is not
    // rendered at all, so this selector is satisfied only by the fixed behaviour.
    expectSelector:
      '[data-recipe-mode="routedByIngredients"] [data-io-group="outputs"] .crafting-io-output-name',
    // The PRODUCT NAME is what the frame has to make legible; `scrollIntoViewIfNeeded` leaves the
    // group itself flush against the scroll container's edge once the multi-step hint wraps.
    expectContained: [
      {
        container: '[data-crafting-detail-scroll]',
        target: '[data-io-group="outputs"] .crafting-io-output-name',
      },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_ROUTED_INGREDIENTS,
      /^src\/ui\/presenters\/CraftingListingBuilder\.js$/,
      /^src\/ui\/svelte\/stores\/craftingStore/,
    ],
  }),
  playerCase({
    id: 'player-crafting-progressive',
    label: 'Player app — Crafting progressive',
    smokeLabels: ['player-crafting-progressive'],
    // The reorderable stage list at rest, with grips, ordinals, per-stage difficulty and its thresholds.
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Reduce a Stillroom' },
      { selector: '.crafting-recipe-row[data-recipe-id="hb-r-stillroom"]' },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_PROGRESSIVE,
      /^src\/ui\/svelte\/stores\/craftingStore/,
      /^src\/ui\/svelte\/stores\/playerResultOrder/,
      /^src\/utils\/progressiveResultOrder\.js$/,
    ],
    // The crafting half of the complication band: `ProgressiveBody` passes `complications` unconditionally.
    expectSelector:
      '[data-recipe-mode="progressive"]' +
      ':has([data-recipe-section="progressive-stages"] ' +
      '[data-progressive-stage-complications][data-progressive-stage-complication-tense="forecast"] ' +
      '[data-progressive-stage-complication="hb-comp-dust-cloud"])' +
      ':not(:has([data-progressive-stage-complication="hb-comp-dust-spoiled"]))',
  }),
  playerCase({
    id: 'player-crafting-progressive-reordered',
    label: 'Player app — Crafting progressive reordered',
    smokeLabels: ['player-crafting-progressive-reordered'],
    // The same list after one downward move, the only state in which two of its invariants stop being vacuous.
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Reduce a Stillroom' },
      { selector: '.crafting-recipe-row[data-recipe-id="hb-r-stillroom"]' },
      { selector: '[data-progressive-stage] [data-sortable-move="down"]' },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_PROGRESSIVE,
      /^src\/ui\/svelte\/stores\/craftingStore/,
      /^src\/ui\/svelte\/stores\/playerResultOrder/,
      /^src\/utils\/progressiveResultOrder\.js$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-progressive-fixed',
    label: 'Player app — Crafting progressive fixed',
    smokeLabels: ['player-crafting-progressive-fixed'],
    // The GM-ordered variant, on its own recipe: `allowPlayerResultReorder` defaults true, so false must be authored.
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Set the Drying Kiln' },
      { selector: '.crafting-recipe-row[data-recipe-id="hb-r-kiln"]' },
    ],
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_PROGRESSIVE,
      /^src\/ui\/svelte\/stores\/craftingStore/,
      /^src\/ui\/svelte\/stores\/playerResultOrder/,
      /^src\/utils\/progressiveResultOrder\.js$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-progressive-stacked',
    label: 'Player app — Crafting progressive stacked',
    smokeLabels: ['player-crafting-progressive-stacked'],
    // The shared 960px boundary makes the stacked condition reachable at the 1024px player-window floor.
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Reduce a Stillroom' },
      { selector: '.crafting-recipe-row[data-recipe-id="hb-r-stillroom"]' },
    ],
    position: { width: 1024, height: 860 },
    kinds: ['player', 'crafting', 'responsive'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_PROGRESSIVE,
      /^src\/ui\/svelte\/stores\/craftingStore/,
      /^src\/ui\/svelte\/stores\/playerResultOrder/,
      /^src\/utils\/progressiveResultOrder\.js$/,
    ],
  }),
  playerCase({
    id: 'player-crafting-progressive-narrow',
    label: 'Player app — Crafting progressive narrow',
    smokeLabels: [],
    // The stage list at the narrowest two-column width, where the crafting name must ellipsize rather than collapse.
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Reduce a Stillroom' },
      { selector: '.crafting-recipe-row[data-recipe-id="hb-r-stillroom"]' },
    ],
    position: { width: 1064, height: 860 },
    kinds: ['player', 'crafting', 'responsive'],
    sourceMatches: [CRAFTING_PROGRESSIVE, /^src\/ui\/svelte\/stores\/craftingStore/],
    expectSelector: '[data-recipe-mode="progressive"] [data-recipe-section="progressive-stages"]',
  }),
  playerCase({
    id: 'player-crafting-stacked',
    label: 'Player app — Crafting stacked',
    smokeLabels: ['player-crafting-stacked'],
    reaches: 'exact',
    query: { tab: 'crafting' },
    steps: [{ selector: '.crafting-recipe-row' }],
    position: { width: 1024, height: 860 },
    kinds: ['player', 'crafting', 'responsive'],
    expectLayout: responsiveLayout('.crafting-view-container', '.crafting-view-grid'),
    // One pane shows: the page steps aside under the open recipe's details.
    expectSelector:
      '[data-crafting-page][inert] ~ [data-crafting-detail] [data-crafting-detail-pane]',
    sourceMatches: [
      CRAFTING_SHARED,
      /^src\/ui\/svelte\/stores\/craftingStore/,
      PLAYER_DETAIL_HEADER,
    ],
  }),
  // At a content width of 960px or less the left column is a drawer over the page.
  playerCase({
    id: 'player-crafting-drawer-open',
    label: 'Player app — Crafting drawer open',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [{ selector: '[data-crafting-browse]' }],
    position: { width: 1024, height: 860 },
    expectTab: 'crafting',
    expectLayout: responsiveLayout('.crafting-view-container', '.crafting-view-grid'),
    expectSelector: '[data-crafting-column]:not([inert]) ~ [data-crafting-scrim]',
    kinds: ['player', 'crafting', 'responsive'],
    sourceMatches: [CRAFTING_SHARED, /^src\/ui\/svelte\/stores\/craftingStore/],
  }),
  iterativeCraftingCase({
    id: 'player-crafting-iterative-not-started',
    label: 'Player app — Crafting an iterative recipe not yet started',
    query: { tab: 'crafting', iterative: 'workpiece' },
    steps: IRON_RECIPE,
    expectSelector: `${ITERATIVE_FACE('goal')}:has([data-crafting-craft])`,
  }),
  iterativeCraftingCase({
    id: 'player-crafting-iterative-started',
    label: 'Player app — Crafting an iterative recipe just started (a Spear)',
    query: { tab: 'crafting', iterative: 'workpiece' },
    steps: [
      ...ironRecipe('iw-r-spear', 'Forge a Spear'),
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    expectSelector: `${ITERATIVE_FACE('workpiece')}:has([data-crafting-continue]):not(:has([data-crafting-craft]))`,
  }),
  iterativeCraftingCase({
    id: 'player-crafting-iterative-in-progress',
    label: 'Player app — Crafting an iterative recipe in progress',
    reaches: 'window',
    smokeLabels: ['player-crafting-iterative-in-progress'],
    query: { tab: 'crafting', iterative: 'workpiece', journalCaseState: 'iterative-resume' },
    steps: IRON_RECIPE,
    expectSelector: `${ITERATIVE_FACE('workpiece')}:has([data-crafting-continue]):has([data-iterative-next-session])`,
    expectCenterHit: '[data-crafting-continue]',
  }),
  // The Spear requires Guild crafter, which the crafter is not, so nothing starts it.
  iterativeCraftingCase({
    id: 'player-crafting-iterative-requirements-unmet',
    label: 'Player app — Crafting an iterative recipe whose requirements are unmet',
    query: {
      tab: 'crafting',
      iterative: 'workpiece',
      journalCaseState: 'iterative-requirements-unmet',
    },
    steps: ironRecipe('iw-r-spear', 'Forge a Spear'),
    expectSelector: `${ITERATIVE_FACE('goal')}:has([data-crafting-status="requirementsUnmet"]):has([data-crafting-craft][data-crafting-craft-disabled="true"]):not(:has([data-recipe-blocking])) [data-iterative-requirements-unmet] .fab-notice.is-warning`,
  }),
  ...playerCountResultCases(),
  ...playerAdvantagePromptCases(),
  ...playerAdditionalDicePromptCases(),
]);
