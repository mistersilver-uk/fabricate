/**
 * The gathering rows: Gathering settings' mode cards and the task editor, for Wildwood, which
 * stores a mode. They walk last, so no earlier row sees the systems their seed adds; the seed runs
 * once, before the first of them. A staged card writes nothing, and the one row that saves a mode
 * restores the stored one after it is recorded. The player row (`playerGatheringRows.mjs`) follows
 * them, and the switched-off rows (`switchedOffRows.mjs`) follow it, on systems of their own, then the upgrade rows (`upgradeRows.mjs`), led by the rows
 * that show a system awaiting its upgrade (`awaitingRows.mjs`), and last the progressive results
 * row (`progressiveRows.mjs`).
 */

import { AWAITING_ROWS } from './awaitingRows.mjs';
import { BIOME_CHECK_TERM_ROWS } from './biomeCheckTermRow.mjs';
import { BIOME_TERM_EDITOR_ROWS } from './biomeTermEditorRow.mjs';
import { CHAT_FACTS_ROWS } from './chatFactsRow.mjs';
import {
  CHECK_SCREEN_ROWS,
  D100_ODDS_ROWS,
  D100_ROLL_ROWS,
  DC_SCOPE_ROWS,
  DIFFICULTY_TIER_ROWS,
  ON_FAILURE_ROWS,
  PROGRESSIVE_AWARD_ROWS,
  SIMPLE_CHECK_ROWS,
} from './checkScreenRows.mjs';
import { CHECKS_TRIGGER_ROWS } from './checksTriggerRows.mjs';
import { CHOICE_AWARD_ROWS } from './choiceAwardRows.mjs';
import { CHOICE_EDITOR_ROWS } from './choiceEditorRow.mjs';
import { CHOICE_PLAYER_ROWS } from './choicePlayerRow.mjs';
import { COMPANION_ROWS } from './companionPaysRow.mjs';
import { CONSUMED_ROWS } from './consumedRow.mjs';
import { CRAFTING_ORDER_ROWS } from './craftingOrderRow.mjs';
import { CURRENCY_AWARD_ROWS } from './currencyAwardRow.mjs';
import { D100_DICE_AMOUNT_ROWS } from './d100DiceAmountRow.mjs';
import { D100_DROP_RULES_ROWS } from './d100DropRulesRow.mjs';
import { D100_FAILED_CARD_ROWS } from './d100FailedCardRow.mjs';
import { D100_FAILURE_AWARD_ROWS } from './d100FailureAwardRow.mjs';
import { D100_FAILURE_EVENTS_ROWS } from './d100FailureEventsRow.mjs';
import { D100_FAILURE_TAB_ROWS } from './d100FailureTabRow.mjs';
import { D100_TRY_ROLL_ROWS } from './d100TryRollRow.mjs';
import { FAILURE_COST_ROWS } from './failureCostRow.mjs';
import {
  NARROW_SIZE,
  M,
  OVERVIEW,
  SPEC,
  gatheringSection as section,
  restoring,
  seeded,
  shown,
  stoodStill,
  taskEditor as editor,
} from './gatheringNav.mjs';
import { GATHERING_SYSTEM, restoreGatheringMode } from './gatheringSeed.mjs';
import { GM_SIZE, MANAGER, sizeApp } from './nav.mjs';
import { NODE_POOL_ROWS } from './nodePoolRows.mjs';
import { PLAYER_GATHERING_ROWS } from './playerGatheringRows.mjs';
import { PROGRESSIVE_EVENTS_ROWS } from './progressiveEventsRows.mjs';
import { PROGRESSIVE_ORDER_ROWS } from './progressiveOrderRow.mjs';
import { PROGRESSIVE_REORDER_SWITCH_ROWS } from './progressiveReorderSwitchRow.mjs';
import { PROGRESSIVE_ROWS } from './progressiveRows.mjs';
import { PROGRESSIVE_TRY_ROLL_ROWS } from './progressiveTryRollRow.mjs';
import { ROUTED_ASSIGN_ROWS } from './routedAssignRows.mjs';
import { ROUTED_TIER_ID_ROWS } from './routedTierIdsRow.mjs';
import { ROUTED_TRY_ROLL_ROWS } from './routedTryRollRow.mjs';
import { expectState } from './rowState.mjs';
import { SANDBOX_RAIL_ROWS } from './sandboxRailRows.mjs';
import { SIMPLE_CURRENCY_SAVE_ROWS } from './simpleCurrencySaveRow.mjs';
import { SIMPLE_FAILURE_SAVE_ROWS } from './simpleFailureSaveRow.mjs';
import { STAGE_ORDER_RESET_ROWS } from './stageOrderResetRow.mjs';
import { SWITCHED_OFF_ROWS } from './switchedOffRows.mjs';
import { SYSTEM_RULES_ROWS } from './systemRulesRow.mjs';
import { TASK_BROWSER_ROWS } from './taskBrowserRows.mjs';
import { TASK_DC_ROWS } from './taskDcRow.mjs';
import { TASK_DURATION_ROWS } from './taskDurationRow.mjs';
import { TASK_PREVIEW_ROWS } from './taskPreviewRow.mjs';
import { TOOL_ALTERNATIVE_EDITOR_ROWS } from './toolAlternativeRows.mjs';
import { upgradeRows } from './upgradeRows.mjs';

export { NARROW_SIZE } from './gatheringNav.mjs';

const SECTION = `${M} [data-gathering-mode-section]`;
const OPTION = (mode) => `[data-gathering-mode-option="${mode}"]`;
const PANEL = (mode) => `${SECTION} [data-gathering-mode-change="${mode}"]`;
const SETTINGS_PANEL = `${M} #manager-gathering-settings-panel-readiness`;

/** Wildwood, seeded once, as `{ id, name }`. */
async function wildwood(c) {
  const { systemId } = await seeded(c);
  return { id: systemId, name: GATHERING_SYSTEM };
}

/** Open one Gathering settings tab. */
const openTab = (c, tab) =>
  c.gm.locator(`${M} #manager-gathering-settings-tab-${tab}`).first().click();

/**
 * Gathering settings, with any `press`ed card staged and its confirmation open. The window is sized
 * before the press, so the record shows where the confirmation's own scroll leaves the page.
 */
async function settings(c, { press = null, size = GM_SIZE } = {}) {
  await section(c, await wildwood(c), 'settings');
  // The screen reopens on the tab an earlier row left, so every row starts from Readiness.
  await openTab(c, 'readiness');
  await expectState(c.gm, SETTINGS_PANEL, 'Gathering settings');
  if (press) {
    await sizeApp(c.gm, MANAGER, size);
    await c.gm
      .locator(`${SECTION} ${OPTION(press)}`)
      .first()
      .click();
    await expectState(c.gm, PANEL(press), `the ${press} change confirmation`);
    // The confirmation scrolls itself into view: record it where the scroll leaves it.
    await c.gm.evaluate(stoodStill, { selector: PANEL(press) });
  }
}

/** A Gathering settings row: `expect` is what makes it the state it is named for. */
const settingsRow = (id, { expect, what, size = GM_SIZE, ...options }) => ({
  id,
  app: 'gm',
  setup: seeded,
  async drive(c) {
    await settings(c, { ...options, size });
    await expectState(c.gm, expect, what);
    return shown(c, null, size);
  },
});

/** A Gathering settings tab row: `tab` is opened from Readiness, and `expect` makes it the state. */
const tabRow = (id, { tab, expect, what, mode = 'd100' }) => ({
  id,
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const after = () => restoreGatheringMode(c.gm, { systemId, mode: 'd100' });
    return restoring(c, after, async () => {
      if (mode !== 'd100') await restoreGatheringMode(c.gm, { systemId, mode });
      await settings(c);
      await openTab(c, tab);
      await expectState(c.gm, `${M} #manager-gathering-settings-panel-${tab} ${expect}`, what);
      return shown(c, null);
    });
  },
});

/** A task editor row on its Overview: `expect` makes it the state. */
const taskRow = (id, { taskId, expect, what }) => ({
  id,
  app: 'gm',
  setup: seeded,
  async drive(c) {
    await editor(c, await wildwood(c), taskId);
    await expectState(c.gm, expect, what);
    return shown(c, null);
  },
});

/** Simple saved through the confirmation, as a GM switches; `after` stores d100 again. */
const simpleCurrentRow = {
  id: 'GA05',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const after = () => restoreGatheringMode(c.gm, { systemId, mode: 'd100' });
    return restoring(c, after, async () => {
      await settings(c, { press: 'simple' });
      await c.gm
        .locator(`${PANEL('simple')} [data-mode-change-apply]`)
        .first()
        .click();
      await expectState(
        c.gm,
        `${SECTION}:not(:has([data-gathering-mode-change])) ${OPTION('simple')}.is-active [data-gathering-mode-simple-note]`,
        'Simple saved as the current mode'
      );
      return shown(c, null);
    });
  },
};

const MODE_CARD_ROWS = [
  settingsRow('GA01', {
    expect: `${SECTION} ${OPTION('d100')}.is-active [data-radio-card-badge]`,
    what: 'd100 roll badged Current',
  }),
  settingsRow('GA02', {
    press: 'routed',
    expect: `${PANEL('routed')} [data-mode-change-row="runs"]`,
    what: 'the Routed confirmation naming the waiting run',
  }),
  settingsRow('GA03', {
    press: 'progressive',
    expect: `${PANEL('progressive')} [data-mode-change-row="formula"].is-warning`,
    what: 'the missing-formula warning',
  }),
  settingsRow('GA04', {
    press: 'routed',
    size: NARROW_SIZE,
    expect: `${PANEL('routed')} [data-mode-change-apply]`,
    what: 'the Routed confirmation in the narrow window',
  }),
  simpleCurrentRow,
  tabRow('GA39', {
    tab: 'economy',
    expect: '[data-economy-mode-card]',
    what: 'the Economy tab with its limitation economy',
  }),
  tabRow('GA40', {
    tab: 'conditions',
    expect:
      '[data-gathering-conditions-note] + .manager-gathering-settings [data-gathering-condition-panel="timeOfDay"]',
    what: 'the Conditions tab with its note above the condition panels',
  }),
  ...CHECK_SCREEN_ROWS,
  tabRow('GA44', {
    tab: 'rules',
    expect: '[data-gathering-mode-rules="d100"] #manager-gathering-rule-rewards',
    what: "the Rules tab with d100's own rules",
  }),
  tabRow('GA45', {
    tab: 'rules',
    mode: 'progressive',
    expect: '#manager-gathering-rule-events:not([aria-disabled="true"])',
    what: 'the Rules tab with its event rules in use under Progressive',
  }),
  tabRow('GA46', {
    tab: 'rules',
    mode: 'routed',
    expect: '[data-gathering-mode-rules="routed"] #manager-gathering-rule-failure-tiers',
    what: "the Rules tab with Routed by check's Map failure tiers",
  }),
  tabRow('GA47', {
    tab: 'rules',
    mode: 'simple',
    expect: '#manager-gathering-rule-simple-failure:not([aria-disabled="true"])',
    what: "the Rules tab with Simple's results on failure, live while its check is on",
  }),
  ...D100_ROLL_ROWS,
  ...SIMPLE_CHECK_ROWS,
  ...PROGRESSIVE_AWARD_ROWS,
  ...D100_ODDS_ROWS,
  ...DC_SCOPE_ROWS,
  ...DIFFICULTY_TIER_ROWS,
  ...TASK_DC_ROWS,
  ...TASK_DURATION_ROWS,
  ...TASK_PREVIEW_ROWS,
  ...TOOL_ALTERNATIVE_EDITOR_ROWS,
  ...ON_FAILURE_ROWS,
  ...FAILURE_COST_ROWS,
  ...CONSUMED_ROWS,
  ...COMPANION_ROWS,
  ...D100_DICE_AMOUNT_ROWS,
  ...D100_FAILURE_AWARD_ROWS,
  ...D100_FAILURE_EVENTS_ROWS,
  ...D100_FAILURE_TAB_ROWS,
  ...D100_TRY_ROLL_ROWS,
  ...D100_FAILED_CARD_ROWS,
  ...PROGRESSIVE_TRY_ROLL_ROWS,
  ...D100_DROP_RULES_ROWS,
  ...SIMPLE_FAILURE_SAVE_ROWS,
  ...CURRENCY_AWARD_ROWS,
  ...SIMPLE_CURRENCY_SAVE_ROWS,
  taskRow('GA06', {
    taskId: SPEC.timedTaskId,
    // Every task editor row checks its Overview draws no mode picker as it opens it.
    expect: `${OVERVIEW} [data-gathering-task-core-editor]`,
    what: "the task editor, its mode its system's",
  }),
  ...CHECKS_TRIGGER_ROWS,
  ...SANDBOX_RAIL_ROWS,
  ...ROUTED_TRY_ROLL_ROWS,
  ...NODE_POOL_ROWS,
  ...TASK_BROWSER_ROWS,
];

export const GATHERING_ROWS = Object.freeze([
  ...MODE_CARD_ROWS,
  ...PLAYER_GATHERING_ROWS,
  ...SWITCHED_OFF_ROWS,
  // The rows that show a system awaiting its upgrade lead the upgrade rows, before the reload.
  ...upgradeRows(AWAITING_ROWS),
  // Its reloads run the startup election, which gives Hedgerow a mode, so it follows the rows that
  // need Hedgerow to store none.
  ...ROUTED_TIER_ID_ROWS,
  ...ROUTED_ASSIGN_ROWS,
  // They reset the version and reload, so they follow every row that needs the world as seeded.
  ...PROGRESSIVE_EVENTS_ROWS,
  ...PROGRESSIVE_ORDER_ROWS,
  ...PROGRESSIVE_REORDER_SWITCH_ROWS,
  ...CRAFTING_ORDER_ROWS,
  ...BIOME_CHECK_TERM_ROWS,
  ...CHAT_FACTS_ROWS,
  ...BIOME_TERM_EDITOR_ROWS,
  ...CHOICE_AWARD_ROWS,
  ...STAGE_ORDER_RESET_ROWS,
  ...CHOICE_PLAYER_ROWS,
  ...CHOICE_EDITOR_ROWS,
  // It resets the version and reloads, and strips every place's own rules until it restores them.
  ...SYSTEM_RULES_ROWS,
  // A Progressive system of its own, which stores its mode: it walks last, after every reload.
  ...PROGRESSIVE_ROWS,
]);

export const GATHERING_ROW_IDS = Object.freeze(GATHERING_ROWS.map((row) => row.id));
