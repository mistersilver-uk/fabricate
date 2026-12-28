/**
 * The player window's Journal, with the generated lifecycle, history and blind-run frames.
 */

import {
  ANCHORED_POPOVER_SOURCES,
  COUNT_ADVANTAGE_FOOTER,
  JOURNAL_SOURCES,
  PLAYER_DETAIL_HEADER,
  PLAYER_VIEW_STATE,
} from './caseConstants.js';
import { playerCase, responsiveLayout } from './caseFactories.js';
import { journalAwardChoiceCases } from './journalAwardChoiceCases.js';
import { journalBlindRunCases } from './journalBlindRunCases.js';
import { journalGatheringFactsCases } from './journalGatheringFactsCases.js';
import { journalHistoryBatchCases, journalHistoryDataCases } from './journalHistoryCases.js';
import { journalLifecycleCases } from './journalLifecycleCases.js';

/** A keep rule's footer: each outer button names the die it keeps. */
const KEEP_FOOTER =
  ':has(.manager-modal-footer button[data-action="disadvantage"] .action-note:text-is("keep the worse"))' +
  ':has(.manager-modal-footer button[data-action="advantage"] .action-note:text-is("keep the better"))';

/** The Journal's prepared prompt offering additional dice. */
const JOURNAL_ADDITIONAL_DICE_SOURCES = Object.freeze([
  /^src\/systems\/journalPreparedCheck\.js$/,
  /^src\/systems\/preparedDecisionPolicy\.js$/,
  /^src\/ui\/svelte\/apps\/crafting\/RollPromptAdditionalDice\.svelte$/,
]);

/** A routed ladder tier's band: a bare mono figure, named by its tone and inked by it. */
const ROUTED_BAND = (tier, tone, ink) => ({
  selector: `[data-journal-detail] [data-outcome-tier="${tier}"] [data-outcome-band="${tone}"]`,
  styles: `font-size: 10px; border-width: 0; color: var(${ink})`,
});

const JOURNAL_COIN_BAND = '[data-journal-stage-band="rw-set-coin-claimed-g2"]';

export const CASES = Object.freeze([
  playerCase({
    id: 'player-alchemy-chooser',
    label: 'Player app — Alchemy chooser',
    smokeLabels: ['player-alchemy-chooser'],
    // The world remembers a discipline, so the tab opens on the workbench and `[data-alchemy-switch]` returns.
    reaches: 'exact',
    query: { tab: 'alchemy' },
    steps: [{ selector: '[data-alchemy-switch]' }],
    kinds: ['player', 'alchemy'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/alchemy\//],
  }),
  playerCase({
    id: 'player-alchemy-workbench',
    label: 'Player app — Alchemy workbench',
    smokeLabels: ['player-alchemy-workbench'],
    reaches: 'exact',
    query: { tab: 'alchemy' },
    steps: [],
    kinds: ['player', 'alchemy'],
    // The alchemy end of the repair `player-inventory` carries: `showSourcesBar`'s third tab.
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/alchemy\//,
      /^src\/ui\/svelte\/apps\/crafting\/ComponentSourcesBar\.svelte$/,
      PLAYER_VIEW_STATE,
    ],
  }),
  playerCase({
    id: 'player-alchemy-brew-enabled',
    label: 'Player app — Alchemy workbench with Brew enabled',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'alchemy' },
    // One component on the bench is an experiment, which Brew offers: the view's one primary, live.
    steps: [{ selector: '[data-alchemy-inventory-row="al-sulphur"]' }],
    expectSelector:
      '.alchemy-workbench:has([data-alchemy-chip]) [data-alchemy-brew]:not([disabled])',
    kinds: ['player', 'alchemy'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/alchemy\//],
  }),
  playerCase({
    id: 'player-alchemy-known-recipe',
    label: 'Player app — Alchemy known recipe selected',
    smokeLabels: [],
    reaches: 'beyond',
    // The alchemy journal state grants the player one recipe, so Known recipes draws a row; choosing
    // it presses the row and loads the bench, which the bench then matches.
    query: { tab: 'alchemy', journalCaseState: 'alchemy' },
    steps: [{ selector: '[data-alchemy-recipe="al-r-fire"]' }],
    expectSelector: '[data-alchemy-recipe="al-r-fire"].is-selected.is-match',
    kinds: ['player', 'alchemy'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/alchemy\//],
  }),
  playerCase({
    id: 'player-alchemy-missing',
    label: 'Player app — Alchemy still-needed ingredients',
    smokeLabels: [],
    reaches: 'beyond',
    // Taking one ingredient back off the loaded recipe leaves the bench assembling toward it, so the
    // info well lists what it still needs.
    query: { tab: 'alchemy', journalCaseState: 'alchemy' },
    steps: [
      { selector: '[data-alchemy-recipe="al-r-fire"]' },
      { selector: '[data-alchemy-chip-remove="al-flask"]' },
    ],
    expectSelector: '[data-alchemy-missing] .alchemy-missing-chip',
    kinds: ['player', 'alchemy'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/alchemy\//],
  }),
  playerCase({
    id: 'player-alchemy-chip-focus',
    label: 'Player app — Alchemy bench chip focused',
    smokeLabels: [],
    reaches: 'beyond',
    // Adding through the chip itself leaves focus inside it, which reveals both removes.
    query: { tab: 'alchemy' },
    steps: [
      { selector: '[data-alchemy-inventory-row="al-sulphur"]' },
      { selector: '[data-alchemy-chip="al-sulphur"]' },
    ],
    expectSelector: '.alchemy-chip:focus-within [data-alchemy-chip-remove-one]',
    kinds: ['player', 'alchemy'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/alchemy\//],
  }),
  playerCase({
    id: 'player-alchemy-stacked',
    label: 'Player app — Alchemy stacked',
    smokeLabels: ['player-alchemy-stacked'],
    reaches: 'exact',
    query: { tab: 'alchemy' },
    steps: [],
    position: { width: 1024, height: 860 },
    kinds: ['player', 'alchemy', 'responsive'],
    expectLayout: responsiveLayout('.alchemy-view-container', '.alchemy-view-grid'),
    sourceMatches: [/^src\/ui\/svelte\/apps\/alchemy\//],
  }),
  playerCase({
    id: 'player-journal-stacked',
    label: 'Player app — Journal stacked',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'journal' },
    steps: [],
    position: { width: 1024, height: 860 },
    kinds: ['player', 'journal', 'responsive'],
    expectLayout: responsiveLayout('.journal-view-container', '.journal-view-grid'),
    sourceMatches: [JOURNAL_SOURCES, /^src\/ui\/svelte\/stores\/journalStore/],
  }),
  playerCase({
    id: 'player-journal-sort-list',
    label: 'Player app — Journal sort list',
    smokeLabels: [],
    reaches: 'beyond',
    // The panel that has to escape its column.
    query: { tab: 'journal' },
    steps: [{ selector: '[data-journal-sort="active"]' }],
    expectSelector:
      '.fabricate-app > .fabricate-select-popover.fabricate-select-popover-ticked ' +
      '[data-popover-option="newest"]',
    expectContained: [{ container: '.fabricate-app', target: '.fabricate-select-popover' }],
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/svelte\/stores\/journalStore/,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  playerCase({
    id: 'fabricate-journal',
    label: 'Player app — Journal',
    smokeLabels: ['fabricate-journal'],
    reaches: 'exact',
    query: { tab: 'journal' },
    steps: [],
    // The Finished list's time is the mono log line, in secondary ink on a failed entry to clear the danger fill.
    expectLayout: {
      controls: [
        {
          selector: '[data-history-run-id="lab-run-failed"] .fab-log-list-when',
          styles:
            'font-family: var(--fab-font-mono); font-size: 9.5px; text-overflow: ellipsis; color: var(--fab-text-secondary)',
        },
        {
          selector: '.fab-log-list-entry:has([data-history-run-id="lab-run-failed"])',
          styles: 'box-sizing: border-box; height: 44px',
        },
      ],
    },
    kinds: ['player', 'journal'],
    sourceMatches: [JOURNAL_SOURCES, /^src\/ui\/svelte\/stores\/journalStore/, PLAYER_VIEW_STATE],
  }),
  playerCase({
    id: 'player-journal-no-crafting-sessions',
    label: 'Player app — Journal with no iterative system, so only the world clock',
    smokeLabels: [],
    reaches: 'beyond',
    // The default world holds no iterative-mode system, so its top bar draws no sessions chip.
    query: { tab: 'journal' },
    steps: [],
    expectSelector:
      '.fabricate-app-topbar .fabricate-app-journal-clock:not(:has([data-iterative-supply])) [data-world-clock]',
    kinds: ['player', 'journal'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/journal\/JournalTopBarChips\.svelte$/],
  }),
  playerCase({
    id: 'fabricate-journal-craft-detail',
    label: 'Player app — Journal craft detail',
    smokeLabels: ['fabricate-journal-craft-detail'],
    // The counterpart selects a history crafting run, so its recorded stage facts are on screen.
    reaches: 'exact',
    query: { tab: 'journal' },
    steps: [
      { selector: '[data-history-run-id="lab-run-succeeded-multi"]' },
      {
        selector:
          '[data-journal-detail][data-run-key*="lab-run-succeeded-multi"] [data-stage-card]',
        scroll: true,
      },
    ],
    expectSelector:
      '[data-journal-detail][data-run-key*="lab-run-succeeded-multi"]:has([data-history-stages]):not(:has([data-stage-nav]))',
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/svelte\/stores\/journalStore/,
      PLAYER_DETAIL_HEADER,
    ],
  }),
  playerCase({
    id: 'player-journal-check-roll-prompt',
    label: 'Player Journal — versioned check roll prompt',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'journal', journalCaseState: 'journal-check-prompt', dialog: 'open' },
    steps: [
      { selector: '[data-run-id="lab-v1-journal-check-prompt"]' },
      { selector: '[data-journal-detail] [data-run-action="primary"]' },
    ],
    expectTab: 'journal',
    expectSelector:
      '.fabricate-app [data-manager-modal][data-roll-prompt="single"]' +
      KEEP_FOOTER +
      ':has(.manager-modal-subtitle:has-text("Brenna Karrunsdottir · Inscribe a Runeblade"))' +
      ':has(.formula-content .formula:text-is("1d20 + 3"))' +
      ':not(:has(.formula-content .manager-chip))' +
      ':has(.static-modifiers .manager-chip:has-text("Rune lore +3"))' +
      ':has(.static-modifiers .manager-chip:has-text("Etching hand +0"))' +
      ':has(.static-modifiers .manager-chip:has-text("Inscriber’s chisel +3"))',
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/bootstrap\/journalOperations\.js$/,
      /^src\/systems\/CraftingEngine\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/(?:RollPrompt(?:Target|Footer)?\.svelte|rollPrompt(?:Target)?\.js)$/,
    ],
  }),
  // The versioned prompt's notes come from the offer the stage check prepared.
  playerCase({
    id: 'player-journal-check-roll-prompt-bonus',
    label: 'Player Journal — versioned check roll prompt offering a bonus die',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'journal',
      journalCaseState: 'journal-check-prompt',
      rollPromptState: 'journal-bonus',
      dialog: 'open',
    },
    steps: [
      { selector: '[data-run-id="lab-v1-journal-check-prompt"]' },
      { selector: '[data-journal-detail] [data-run-action="primary"]' },
    ],
    expectTab: 'journal',
    expectSelector:
      '.fabricate-app [data-manager-modal][data-roll-prompt="single"]' +
      ':has(.manager-modal-subtitle:has-text("Brenna Karrunsdottir · Inscribe a Runeblade"))' +
      ':has(.manager-modal-footer button[data-action="disadvantage"] .action-note:text-is("−(1d8 + 1) to the total"))' +
      ' .manager-modal-footer button[data-action="advantage"] .action-note:text-is("+(1d8 + 1) to the total")',
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/bootstrap\/journalOperations\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/(?:RollPrompt(?:Footer)?\.svelte|rollPrompt\.js)$/,
    ],
  }),
  playerCase({
    id: 'player-gathering-journal-check-roll-prompt',
    label: 'Player Journal — versioned gathering roll-under check prompt',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'journal',
      journalCaseState: 'gathering-journal-check-prompt',
      gatheringTaskMode: 'routed-under',
      dialog: 'open',
    },
    steps: [
      { selector: '[data-run-id="lab-v1-gathering-journal-check-prompt"]' },
      { selector: '[data-journal-detail] [data-run-action="primary"]' },
    ],
    expectTab: 'journal',
    expectSelector:
      '.fabricate-app [data-manager-modal][data-roll-prompt="single"]' +
      KEEP_FOOTER +
      ':has(.manager-modal-subtitle:has-text("Brenna Karrunsdottir · Tend the Slow Bloom"))' +
      ':has(.formula-content .formula:text-is("1d20"))' +
      ':has(.target-row > .manager-chip[data-roll-prompt-target="under"]:has-text("Target 7 · stay at or under"))',
    kinds: ['player', 'journal', 'gathering'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/bootstrap\/journalOperations\.js$/,
      /^src\/systems\/GatheringEngine\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/(?:RollPrompt(?:Target|Footer)?\.svelte|rollPrompt(?:Target)?\.js)$/,
    ],
  }),
  // A matured gathering run on the Tool-gated Cut Icecap Fronds, whose alembic Brenna lacks.
  playerCase({
    id: 'player-journal-gathering-needs-tools',
    label:
      'Player Journal — a ready gathering run whose Tool the actor lacks: Cut Icecap Fronds, with Needs tools on its row and in its header and the resolve control disabled',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'journal', journalCaseState: 'gathering-needs-tools' },
    steps: [{ selector: '[data-run-id="lab-v1-gathering-needs-tools"]' }],
    expectTab: 'journal',
    expectSelector:
      '.journal-view-container' +
      ':has([data-run-id="lab-v1-gathering-needs-tools"] [data-run-attention="tools"])' +
      ':has([data-journal-detail] [data-run-attention="tools"])' +
      ':has([data-journal-detail] [data-run-action="primary"]:disabled)',
    kinds: ['player', 'journal', 'gathering'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/bootstrap\/journalGatheringTools\.js$/,
      /^src\/ui\/presenters\/RunJournalBuilder\.js$/,
    ],
  }),
  // The same run with the Glass Alembic station active, which supplies the Tool.
  playerCase({
    id: 'player-journal-gathering-station-tool',
    label:
      'Player Journal — the same Cut Icecap Fronds run with the Glass Alembic station active: the chip Station tool: Glass Alembic in the actor bar, no Needs tools on its row or in its header, and the resolve control enabled',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'journal', journalCaseState: 'gathering-needs-tools', canvasStation: 'named' },
    steps: [{ selector: '[data-run-id="lab-v1-gathering-needs-tools"]' }],
    expectTab: 'journal',
    expectSelector:
      '.fabricate-app:has(.actor-bar-tool-chip .actor-bar-condition-label:text-is("Station tool: Glass Alembic"))' +
      ':has([data-run-id="lab-v1-gathering-needs-tools"])' +
      ':not(:has([data-run-attention="tools"]))' +
      ':has([data-journal-detail] [data-run-action="primary"]:not(:disabled))',
    kinds: ['player', 'journal', 'gathering'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/bootstrap\/journalGatheringTools\.js$/,
      /^src\/ui\/SvelteFabricateApp\.svelte\.js$/,
      /^src\/ui\/playerServices\.js$/,
      /^src\/ui\/svelte\/apps\/ActorSelectTopBar\.svelte$/,
      /^src\/gatheringToolRuntime\.js$/,
      /^src\/systems\/stationPresence\.js$/,
      /^src\/ui\/presenters\/RunJournalBuilder\.js$/,
      /^src\/bootstrap\/journalFacade\.js$/,
    ],
  }),
  // A Journal-prompted count check opens the same count prompt, its faces named.
  playerCase({
    id: 'player-journal-check-roll-prompt-count',
    label: 'Player Journal — versioned gathering success-counting check prompt',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'journal',
      journalCaseState: 'gathering-journal-check-prompt',
      gatheringTaskMode: 'routed-count',
      dialog: 'open',
    },
    steps: [
      { selector: '[data-run-id="lab-v1-gathering-journal-check-prompt"]' },
      { selector: '[data-journal-detail] [data-run-action="primary"]' },
    ],
    expectTab: 'journal',
    expectSelector:
      '.fabricate-app [data-manager-modal][data-roll-prompt="single"]' +
      COUNT_ADVANTAGE_FOOTER +
      ':has(.manager-modal-subtitle:has-text("Brenna Karrunsdottir · Tend the Slow Bloom"))' +
      ':has(.formula-content .formula[data-roll-prompt-count="over"]:text-is("10d10 · each ≥ 7"))' +
      ':has(.formula-content .formula-note:text-is("Success on ≥ 7 · explodes on 9 or above once"))' +
      ' .formula-content .manager-chip[data-roll-prompt-required="2"]',
    kinds: ['player', 'journal', 'gathering'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/bootstrap\/journalOperations\.js$/,
      /^src\/systems\/GatheringEngine\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/(?:RollPrompt(?:Target|Footer)?\.svelte|rollPrompt(?:Target)?\.js)$/,
    ],
  }),
  // The entitled prepared count prompt carries the additional-dice control.
  playerCase({
    id: 'player-journal-check-roll-prompt-count-additional',
    label: 'Player Journal — versioned success-counting check prompt offering additional dice',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'journal',
      journalCaseState: 'journal-check-prompt',
      runeworkCheckMode: 'routed-count',
      rollPromptState: 'journal-count-additional',
      dialog: 'open',
    },
    steps: [
      { selector: '[data-run-id="lab-v1-journal-check-prompt"]' },
      { selector: '[data-journal-detail] [data-run-action="primary"]' },
    ],
    expectTab: 'journal',
    expectSelector:
      '.fabricate-app [data-manager-modal][data-roll-prompt="single"]' +
      ':has(.manager-modal-subtitle:has-text("Brenna Karrunsdottir · Inscribe a Runeblade"))' +
      ':has([data-roll-prompt-additional-dice-resource]:text-is("Momentum 2 available"))' +
      ' input[data-roll-prompt-additional-dice]:not(:disabled)',
    kinds: ['player', 'journal'],
    sourceMatches: JOURNAL_ADDITIONAL_DICE_SOURCES,
  }),
  // A recipe the player cannot see is redacted, so the prompt states only what can be spent.
  playerCase({
    id: 'player-journal-check-roll-prompt-count-additional-secret',
    label: 'Player Journal — a redacted check prompt offering additional dice',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'journal',
      journalCaseState: 'journal-check-prompt',
      runeworkCheckMode: 'routed-count',
      rollPromptState: 'journal-count-additional-unentitled',
      dialog: 'open',
    },
    steps: [
      { selector: '[data-run-id="lab-v1-journal-check-prompt"]' },
      { selector: '[data-journal-detail] [data-run-action="primary"]' },
    ],
    expectTab: 'journal',
    expectSelector:
      '.fabricate-app [data-manager-modal][data-roll-prompt="single"]' +
      ':not(:has(.formula-content .manager-chip[data-roll-prompt-required]))' +
      ':has([data-roll-prompt-additional-dice-resource]:text-is("Momentum 2 available"))' +
      ':not(:has([data-roll-prompt-additional-dice-message]))' +
      ':not(:has([data-roll-prompt-block-note]))' +
      ' .manager-modal-footer button[data-action="normal"]:not([aria-disabled])',
    kinds: ['player', 'journal'],
    sourceMatches: JOURNAL_ADDITIONAL_DICE_SOURCES,
  }),
  // A fixed roll-under ladder states `≤` bands, in ladder order.
  playerCase({
    id: 'player-journal-routed-bands-under',
    label: 'Player Journal — roll-under routed gathering ladder bands',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'journal',
      journalCaseState: 'gathering-journal-check-prompt',
      gatheringTaskMode: 'routed-under-fixed',
    },
    steps: [{ selector: '[data-run-id="lab-v1-gathering-journal-check-prompt"]' }],
    expectTab: 'journal',
    expectSelector:
      '[data-journal-detail] [data-outcome-ladder]' +
      ':has([data-outcome-tier="lab-abundant"] [data-outcome-band]:text-is("≤15"))' +
      ':has([data-outcome-tier="lab-failed"] [data-outcome-band]:text-is(">15"))',
    // Each band a bare mono figure, inked by its tier.
    expectLayout: {
      controls: [
        ROUTED_BAND('lab-abundant', 'neutral', '--fab-text-secondary'),
        ROUTED_BAND('lab-failed', 'danger', '--fab-danger-text'),
      ],
    },
    kinds: ['player', 'journal', 'gathering'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/presenters\/RunJournalBuilder\.js$/,
      /^src\/systems\/runJournalOutcomeBands\.js$/,
    ],
  }),
  // The crafting ladder, the labelled character-value and Otherwise chips,
  // and the executed roll-under roll line, each on the surface it changes.
  ...[
    [
      'player-journal-routed-bands-under-crafting',
      { journalCaseState: 'journal-check-prompt', runeworkCheckMode: 'routed-under' },
      'lab-v1-journal-check-prompt',
      ':has([data-outcome-tier="rw-masterwork"] [data-outcome-band]:text-is("≤7"))' +
        ':has([data-outcome-tier="rw-ruined"] [data-outcome-band]:text-is(">12"))',
    ],
    [
      'player-journal-routed-bands-under-attribute',
      { journalCaseState: 'gathering-journal-check-prompt', gatheringTaskMode: 'routed-under' },
      'lab-v1-gathering-journal-check-prompt',
      ':has([data-outcome-tier="lab-failed"] [data-outcome-band]:text-is("Failed · −15"))',
    ],
    [
      'player-journal-routed-bands-under-multiply',
      { journalCaseState: 'journal-check-prompt', runeworkCheckMode: 'routed-under-multiply' },
      'lab-v1-journal-check-prompt',
      ':has([data-outcome-tier="rw-ruined"] [data-outcome-band]:text-is("Ruined · Otherwise"))' +
        ':has([data-outcome-tier="rw-standard"] [data-outcome-band]:text-is("Standard · ×½"))',
    ],
  ].map(([id, query, runId, ladder]) =>
    playerCase({
      id,
      label: `Player Journal — ${id.replace('player-journal-', '').replaceAll('-', ' ')}`,
      smokeLabels: [],
      reaches: 'beyond',
      query: { tab: 'journal', ...query },
      steps: [{ selector: `[data-run-id="${runId}"]` }],
      expectTab: 'journal',
      expectSelector: `[data-journal-detail] [data-outcome-ladder]${ladder}`,
      kinds: ['player', 'journal'],
      sourceMatches: [
        JOURNAL_SOURCES,
        /^src\/ui\/presenters\/RunJournalBuilder\.js$/,
        /^src\/systems\/runJournalOutcomeBands\.js$/,
      ],
    })
  ),
  playerCase({
    id: 'player-journal-roll-line-under',
    label: 'Player Journal — past stage rolled roll-under, target and margin',
    smokeLabels: [],
    reaches: 'beyond',
    // Its live check rolls under a character value too, so the header names no DC.
    query: { tab: 'journal', journalCaseState: 'past-stage-under', rollPromptState: 'under' },
    steps: [
      { selector: '[data-run-id="lab-v1-stage-browser"]' },
      { selector: '[data-stage-nav-index="0"]' },
    ],
    expectTab: 'journal',
    expectSelector:
      '[data-journal-detail]:has(.player-detail-header-meta span:text-is("Standard check"))' +
      ':has-text("1d20 = 11 · target 14 · margin +3")',
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/presenters\/(?:RunJournalBuilder|journalCheckText)\.js$/,
    ],
  }),
  // A future stage under a roll-under crafting check names its Target, never a DC.
  playerCase({
    id: 'player-journal-future-stage-under',
    label: 'Player Journal — future stage step label under a roll-under crafting check',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'journal', journalCaseState: 'future-stage-under' },
    steps: [
      { selector: '[data-run-id="lab-v1-stage-browser"]' },
      { selector: '[data-stage-nav-index="2"]' },
    ],
    expectTab: 'journal',
    expectSelector:
      '[data-journal-detail] [data-stage-card="2"][data-stage-state="future"]' +
      ' [data-stage-fact="check"]' +
      ':has-text("1d20 + @abilities.int.mod · Target 15 · stay at or under"):not(:has-text("DC"))',
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/presenters\/(?:RunJournalBuilder|journalCheckText)\.js$/,
    ],
  }),
  // A counting ladder in net successes, its Botch row beside the least demanding tier
  // while cancelling is on, and the step's successes-needed label.
  playerCase({
    id: 'player-journal-routed-bands-count',
    label: 'Player Journal — success-counting routed crafting ladder and step label',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'journal',
      journalCaseState: 'journal-check-prompt',
      runeworkCheckMode: 'routed-count',
    },
    steps: [{ selector: '[data-run-id="lab-v1-journal-check-prompt"]' }],
    expectTab: 'journal',
    expectSelector:
      '[data-journal-detail]' +
      ':has([data-journal-summary-card="check"]:has-text("2 successes needed · d10s"))' +
      ' [data-outcome-ladder]' +
      ':has([data-outcome-tier="count-botch"] [data-outcome-band]:text-is("<0"))' +
      ':has([data-outcome-tier="rw-masterwork"] [data-outcome-band]:text-is("4+"))' +
      ':has([data-outcome-tier="rw-standard"] [data-outcome-band]:text-is("2–3"))' +
      ':has([data-outcome-tier="rw-ruined"] [data-outcome-band]:text-is("0–1"))' +
      // In ladder order: a best-first ladder closes on its Botch row.
      ':has([data-outcome-tier="rw-masterwork"] ~ [data-outcome-tier="rw-ruined"] + [data-outcome-tier="count-botch"])',
    expectLayout: {
      controls: [
        ROUTED_BAND('rw-masterwork', 'neutral', '--fab-text-secondary'),
        ROUTED_BAND('rw-ruined', 'danger', '--fab-danger-text'),
      ],
    },
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/presenters\/(?:RunJournalBuilder|journalCheckText)\.js$/,
      /^src\/systems\/runJournalOutcomeBands\.js$/,
    ],
  }),
  // Tiers authored out of order (Standard 0, Ruined −2, Masterwork +1 from three
  // needed), so the Botch row sits beside Ruined, the least demanding tier, not at an end.
  playerCase({
    id: 'player-journal-routed-bands-count-unordered',
    label: 'Player Journal — success-counting ladder authored out of order, Botch beside Ruined',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'journal',
      journalCaseState: 'journal-check-prompt',
      runeworkCheckMode: 'routed-count-unordered',
    },
    steps: [{ selector: '[data-run-id="lab-v1-journal-check-prompt"]' }],
    expectTab: 'journal',
    expectSelector:
      '[data-journal-detail] [data-outcome-ladder]' +
      ':has([data-outcome-tier="rw-standard"] [data-outcome-band]:text-is("3"))' +
      ':has([data-outcome-tier="count-botch"] [data-outcome-band]:text-is("<0"))' +
      ':has([data-outcome-tier="rw-ruined"] [data-outcome-band]:text-is("0–2"))' +
      ':has([data-outcome-tier="rw-masterwork"] [data-outcome-band]:text-is("4+"))' +
      ':has([data-outcome-tier="rw-standard"] + [data-outcome-tier="count-botch"]' +
      ' + [data-outcome-tier="rw-ruined"] + [data-outcome-tier="rw-masterwork"])',
    expectLayout: { controls: [ROUTED_BAND('rw-standard', 'neutral', '--fab-text-secondary')] },
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/presenters\/RunJournalBuilder\.js$/,
      /^src\/systems\/runJournalOutcomeBands\.js$/,
    ],
  }),
  // The executed count's roll line on a past stage: its net against the required count it cleared,
  // under a counting check whose header names no DC.
  playerCase({
    id: 'player-journal-roll-line-count',
    label: 'Player Journal — past stage that counted successes, net and successes needed',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'journal',
      journalCaseState: 'past-stage-count',
      checkPreviewState: 'dice-pool',
      rollPromptState: 'count',
    },
    steps: [
      { selector: '[data-run-id="lab-v1-stage-browser"]' },
      { selector: '[data-stage-nav-index="0"]' },
    ],
    expectTab: 'journal',
    expectSelector:
      '[data-journal-detail]:has(.player-detail-header-meta span:text-is("Standard check"))' +
      ':has-text("3 successes, 2 needed")',
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/presenters\/(?:RunJournalBuilder|journalCheckText)\.js$/,
      /^src\/ui\/svelte\/apps\/journal\/runDetailPresentation\.js$/,
    ],
  }),
  // A routed count's line states the check's own two needed, never its total less the
  // margin its matched Masterwork tier recorded.
  playerCase({
    id: 'player-journal-roll-line-routed-count',
    label: 'Player Journal — finished routed count run, net and its check successes needed',
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'journal',
      journalCaseState: 'finished-routed-count',
      runeworkCheckMode: 'routed-count',
    },
    steps: [{ selector: '[data-history-run-id="lab-v1-finished-routed-count"]' }],
    expectTab: 'journal',
    expectSelector:
      '[data-journal-detail]:has(.player-detail-header-meta span:text-is("Routed by Check"))' +
      ' [data-journal-history-detail]:has-text("6 successes, 2 needed")',
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/presenters\/(?:RunJournalBuilder|journalCheckText)\.js$/,
      /^src\/ui\/svelte\/apps\/journal\/runDetailPresentation\.js$/,
    ],
  }),
  // A pick that went stale leaves its slot on the open face, drawn as the empty ring.
  playerCase({
    id: 'fabricate-journal-lifecycle-stale-choice',
    label: 'Player Journal — stale choice',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'journal', journalCaseState: 'stale-choice' },
    steps: [{ selector: '[data-run-id="lab-v1-stale-choice"]' }],
    expectTab: 'journal',
    expectSelector:
      '[data-journal-detail][data-run-key*="lab-v1-stale-choice"]' +
      ' [data-slot-row] [data-slot-state="open"] .fab-slot-tile' +
      ' i.fa-regular.fa-circle:not(.fas):not(.fa-solid)',
    kinds: ['player', 'journal'],
    sourceMatches: [JOURNAL_SOURCES, /^src\/ui\/svelte\/stores\/journalStore/],
  }),
  // A coin band opened on 10 gp, met, its 30 gp frame short beside the 30 gp fee above it, and
  // that frame described by its "used above" detail.
  playerCase({
    id: 'fabricate-journal-lifecycle-waiting-coin-claimed-above',
    label: 'Player Journal — waiting coin claimed above',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'journal', journalCaseState: 'waiting-coin-claimed-above' },
    steps: [
      { selector: '[data-run-id="lab-v1-waiting-coin-claimed-above"]', scroll: true },
      { selector: JOURNAL_COIN_BAND, scroll: true },
    ],
    expectTab: 'journal',
    expectSelector: `[data-journal-detail][data-run-key*="lab-v1-waiting-coin-claimed-above"]${[
      '[data-choice-band-frame="0"][data-frame-state="short"][aria-checked="false"][aria-describedby]',
      '[data-choice-band-frame="1"][data-frame-state="ready"][aria-checked="true"]',
    ]
      .map((frame) => `:has(${JOURNAL_COIN_BAND} ${frame})`)
      .join('')}`,
    expectContained: [
      { container: JOURNAL_COIN_BAND, target: `${JOURNAL_COIN_BAND} [data-choice-band-frame]` },
    ],
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/svelte\/stores\/journalStore/,
      /^src\/ui\/presenters\/(?:RunJournalBuilder|runJournalChoiceAvailability|runJournalOptionPresentation|choiceBandFrames)\.js$/,
      /^src\/systems\/recipeBandDisplay\.js$/,
    ],
  }),
  ...journalBlindRunCases(),
  // A matured Simple gathering run whose own check is on: its detail labelled as a DC check, and
  // the roll prompt its primary action opens, beside the routed run's frames.
  ...[
    [
      'player-journal-gathering-simple-check',
      'Player Journal — a matured Simple gathering run that rolls its own DC check',
      {},
      [],
      '[data-journal-detail]:has-text("Standard (DC)")' +
        ' [data-run-action="primary"]:not([aria-disabled="true"])',
    ],
    [
      'player-journal-gathering-simple-check-prompt',
      'Player Journal — the roll prompt of a Simple gathering run with its check on',
      { dialog: 'open' },
      [{ selector: '[data-journal-detail] [data-run-action="primary"]' }],
      '.fabricate-app [data-manager-modal][data-roll-prompt="single"]' +
        ':has(.manager-modal-subtitle:has-text("Tend the Slow Bloom"))' +
        ':has(.formula-content .formula:text-is("1d20"))',
    ],
  ].map(([id, label, extra, steps, expectSelector]) =>
    playerCase({
      id,
      label,
      smokeLabels: [],
      reaches: 'beyond',
      query: {
        tab: 'journal',
        journalCaseState: 'gathering-journal-check-prompt',
        gatheringTaskMode: 'routed',
        gatheringSystemMode: 'simple-check-on',
        ...extra,
      },
      steps: [{ selector: '[data-run-id="lab-v1-gathering-journal-check-prompt"]' }, ...steps],
      expectTab: 'journal',
      expectSelector,
      kinds: ['player', 'journal', 'gathering'],
      sourceMatches: [
        JOURNAL_SOURCES,
        /^src\/systems\/gatheringSimpleCheck\.js$/,
        /^src\/ui\/presenters\/gatheringRunYield\.js$/,
      ],
    })
  ),
  ...journalLifecycleCases(),
  ...journalHistoryBatchCases(),
  ...journalHistoryDataCases(),
  ...journalGatheringFactsCases(),
  ...journalAwardChoiceCases(),
]);
