/**
 * The Checks › Gathering rows: one tab of the check in each mode that has one, for the system the
 * mode cards use, and d100's The roll and On failure. A row in a mode other than d100 stores it
 * first, and d100 again once recorded.
 */
import { M, gatheringChecks, restoring, seeded, shown } from './gatheringNav.mjs';
import { GATHERING_SYSTEM, restoreGatheringMode } from './gatheringSeed.mjs';
import { expectState } from './rowState.mjs';

/** `tab` of Checks › Gathering under `mode`: `expect`, with the mode's callout, is the state. */
const checkTabRow = (id, { mode, tab, expect, what }) => ({
  id,
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const after = () => restoreGatheringMode(c.gm, { systemId, mode: 'd100' });
    return restoring(c, after, async () => {
      if (mode !== 'd100') await restoreGatheringMode(c.gm, { systemId, mode });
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
