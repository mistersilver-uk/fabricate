/**
 * The Checks › Gathering rows: one tab of the check in each mode that has one, for the system the
 * mode cards use, d100's The roll, On failure and Outcomes, a Simple task's Results tab, and where
 * Simple's and Routed's difficulty comes from, and a Routed task difficulty tier stored on the check
 * and picked by a task. A row in a mode other than d100 stores it first, with
 * its check off where the row says so, and d100, check on, again once recorded.
 */
import { M, gatheringChecks, restoring, seeded, shown, taskEditor } from './gatheringNav.mjs';
import {
  GATHERING_SYSTEM,
  restoreGatheringMode,
  storeCheckEnabled,
  storeRoutedTiers,
} from './gatheringSeed.mjs';
import { patchGatheringSlice } from './gatheringWrites.mjs';
import { selectSystem } from './nav.mjs';
import { expectState } from './rowState.mjs';

/** Store `mode` for `systemId`, its check `enabled`. */
async function storeMode(c, systemId, mode, enabled) {
  if (mode !== 'd100') await restoreGatheringMode(c.gm, { systemId, mode });
  if (!enabled) await c.gm.evaluate(storeCheckEnabled, { systemId, enabled: false });
}

/** `tab` of Checks › Gathering under `mode`: `expect`, with the mode's callout, is the state. */
const checkTabRow = (id, { mode, tab, expect, what, enabled = true }) => ({
  id,
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const after = () => restoreGatheringMode(c.gm, { systemId, mode: 'd100' });
    return restoring(c, after, async () => {
      await storeMode(c, systemId, mode, enabled);
      await gatheringChecks(c, { id: systemId, name: GATHERING_SYSTEM });
      await c.gm.locator(`${M} [data-checks-section-button="${tab}"]`).first().click();
      await expectState(
        c.gm,
        `${M} [data-checks-mode-callout="gathering:${mode}"]`,
        `${mode} named`
      );
      await expectState(c.gm, `${M} ${expect}`, what);
      return shown(c, null);
    });
  },
});

/** Scrape Ridge Moss's Results under Simple, its check on: its award is `award`. */
const simpleResultsRow = (id, { award, what }) => ({
  id,
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const after = () => restoreGatheringMode(c.gm, { systemId, mode: 'd100' });
    return restoring(c, after, async () => {
      await storeMode(c, systemId, 'simple', true);
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, 'parity-gather-moss');
      await c.gm.locator(`${M} [data-gathering-task-tab="results"]`).first().click();
      const results = `[data-gathering-simple-award="${award}"] [data-recipe-set-role="success"]`;
      await expectState(c.gm, `${M} ${results}`, what);
      return shown(c, null);
    });
  },
});

const PARITY_TIER = Object.freeze({ id: 'parity-tier-hard', name: 'Hard', dc: 19 });
const MOSS = 'parity-gather-moss';
const pickTier = (systemId, checkTierId) => ({ systemId, tasks: { [MOSS]: { checkTierId } } });

/** Routed, its check storing one task difficulty tier that Scrape Ridge Moss picks; `open` shows it. */
const tierRow = (id, { open, expect, what }) => ({
  id,
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const after = async () => {
      await c.gm.evaluate(storeRoutedTiers, { systemId, tiers: [] });
      await c.gm.evaluate(patchGatheringSlice, pickTier(systemId, null));
      await restoreGatheringMode(c.gm, { systemId, mode: 'd100' });
    };
    return restoring(c, after, async () => {
      await storeMode(c, systemId, 'routed', true);
      await c.gm.evaluate(storeRoutedTiers, { systemId, tiers: [{ ...PARITY_TIER }] });
      await c.gm.evaluate(patchGatheringSlice, pickTier(systemId, PARITY_TIER.id));
      await open(c, { id: systemId, name: GATHERING_SYSTEM });
      await expectState(c.gm, `${M} ${expect}`, what);
      return shown(c, null);
    });
  },
});

export const CHECK_SCREEN_ROWS = Object.freeze([
  checkTabRow('GA41', {
    mode: 'd100',
    tab: 'modifiers',
    expect: '[data-gathering-percentile-callout="modifiers"]',
    what: 'the d100 Modifiers callout',
  }),
  checkTabRow('GA42', {
    mode: 'routed',
    tab: 'outcomes',
    expect: '[data-outcome-row]',
    what: "the routed check's outcome tiers",
  }),
  checkTabRow('GA43', {
    mode: 'progressive',
    tab: 'on-failure',
    expect: '[data-failure-result-policy="gathering"]',
    what: 'the failure result card under Progressive',
  }),
]);

/** d100's own tabs, walked after the Rules rows: the failure rule and the callout that opens it. */
export const D100_ROLL_ROWS = Object.freeze([
  checkTabRow('GA48', {
    mode: 'd100',
    tab: 'roll',
    expect:
      '[data-gathering-percentile-roll] [data-gathering-percentile-rule] ~ [data-gathering-percentile-modifier-mode]',
    what: "d100's failure rule and Modifier mode",
  }),
  checkTabRow('GA49', {
    mode: 'd100',
    tab: 'on-failure',
    expect:
      '[data-gathering-percentile-callout="on-failure"] [data-gathering-percentile-open="roll"]',
    what: 'the d100 On failure callout, which opens The roll',
  }),
]);

/** Simple's check and a Simple task's Results, walked after the Rules tab rows. */
export const SIMPLE_CHECK_ROWS = Object.freeze([
  checkTabRow('GA50', {
    mode: 'simple',
    tab: 'roll',
    enabled: false,
    expect: '[data-checks-off] [data-checks-turn-on]',
    what: "Simple's off pane, with its check off",
  }),
  checkTabRow('GA51', {
    mode: 'simple',
    tab: 'outcomes',
    expect: '[data-simple-check-editor] [data-simple-outcome="failure"]',
    what: "Simple's two outcomes, with its check on",
  }),
  simpleResultsRow('GA52', {
    award: 'failure',
    what: "a Simple task's Success and Failure sets",
  }),
]);

/** Progressive's step comparison and award cards, walked after Simple's rows. */
export const PROGRESSIVE_AWARD_ROWS = Object.freeze([
  checkTabRow('GA53', {
    mode: 'progressive',
    tab: 'roll',
    expect: '[data-progressive-check-editor] ~ [data-gathering-award-comparison="equal"]',
    what: "Progressive's step comparison after the formula",
  }),
  checkTabRow('GA54', {
    mode: 'progressive',
    tab: 'outcomes',
    expect:
      '[data-gathering-award-mode="all"] [data-gathering-award-example] ~ [data-gathering-award-footer]',
    what: "Progressive's award cards, worked example and footer",
  }),
]);

/** d100's odds table, walked after Progressive's rows. */
export const D100_ODDS_ROWS = Object.freeze([
  checkTabRow('GA55', {
    mode: 'd100',
    tab: 'outcomes',
    expect: '[data-gathering-odds] tr[data-gathering-odds-task="parity-gather-root"]',
    what: "d100's odds table, with Dig Bitterroot's row",
  }),
]);

/** Where Simple's and Routed's difficulty comes from, each task's by default, after d100's odds. */
export const DC_SCOPE_ROWS = Object.freeze(
  [
    ['GA56', 'routed', '[data-crafting-check-editor]', 'Routed'],
    ['GA57', 'simple', '[data-simple-check-editor]', 'Simple'],
  ].map(([id, mode, editor, name]) =>
    checkTabRow(id, {
      mode,
      tab: 'roll',
      // Gathering reads no DC macro, so the card draws no number source beside the choice.
      expect: `${editor} [data-check-difficulty-card]:not(:has([data-dc-mode-option])) [data-gathering-dc-scope="task"]`,
      what: `${name}'s difficulty source, each task's own by default, and no number source`,
    })
  )
);

/** The stored tier on Routed's check, and the task that picks it, after the difficulty source. */
export const DIFFICULTY_TIER_ROWS = Object.freeze([
  tierRow('GA58', {
    async open(c, system) {
      // `checksRouteModel` reseeds a check's draft only when the selected system changes, and GA57
      // leaves this system selected, so the stored tier reaches the page only after a round trip
      // through another system.
      await selectSystem(c.gm, c.ids.systemId, 'Forgecraft');
      await gatheringChecks(c, system);
      await c.gm.locator(`${M} [data-checks-section-button="roll"]`).first().click();
      await expectState(c.gm, `${M} [data-checks-mode-callout="gathering:routed"]`, 'routed named');
    },
    expect: `[data-crafting-check-editor] [data-routed-tiers] [data-tier-row="${PARITY_TIER.id}"]`,
    what: "Routed's task difficulty tiers, with the stored tier",
  }),
  tierRow('GA59', {
    async open(c, system) {
      await taskEditor(c, system, MOSS);
      await c.gm.locator(`${M} [data-gathering-task-tab="requirements"]`).first().click();
    },
    expect:
      '[data-gathering-task-dc]:has([data-gathering-task-check-tier-field="chosen"])' +
      ` [data-gathering-task-check-tier="${PARITY_TIER.id}"]`,
    what: 'the task’s stored difficulty tier, chosen in its select',
  }),
]);
