/**
 * The rows that show Hedgerow, a system that stores no mode, as the GM meets it awaiting the
 * world's upgrade: Gathering settings and a task's Results give the not-upgraded callout in place
 * of their editors (GA07, GA08), and a marked task's editor draws nothing new (GA18). A 1.38.0
 * client shows a system with no stored mode only before the reload that upgrades it, so these rows
 * walk with the upgrade rows, in their legacy window (`upgradeRows.mjs`).
 */

import {
  M,
  OVERVIEW,
  SPEC,
  TASK_EDITOR,
  gatheringSection,
  seeded,
  shown,
  taskEditor,
} from './gatheringNav.mjs';
import { LEGACY_SYSTEM } from './gatheringSeed.mjs';
import { expectFacts, expectSettledAbsence, expectState } from './rowState.mjs';
import { KEYS, switchFacts } from './switchedOffProbes.mjs';
import { switchedOffSystems } from './switchedOffRows.mjs';
import { switchedOffSeedSpec } from './switchedOffSeed.mjs';

const NOT_UPGRADED = '[data-gathering-not-upgraded]';
const SETTINGS_PANEL = `${M} #manager-gathering-settings-panel-readiness`;
const EDITOR_SWITCH = `${OVERVIEW} [data-gathering-task-core-editor] [data-gathering-task-field="enabled"]`;
const MARKED_TASK = switchedOffSeedSpec().legacyTask;

/** Hedgerow, seeded once with the mode-card seed, as `{ id, name }`. */
async function hedgerow(c) {
  const { legacyId } = await seeded(c);
  return { id: legacyId, name: LEGACY_SYSTEM };
}

/** GA07: Hedgerow's Gathering settings give the not-upgraded callout and no mode cards. */
const settingsRow = {
  id: 'GA07',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    await gatheringSection(c, await hedgerow(c), 'settings');
    await expectState(
      c.gm,
      `${SETTINGS_PANEL} [data-gathering-mode-section]:not(:has([data-gathering-mode-cards])):not(:has([data-gathering-mode-option="d100"])) ${NOT_UPGRADED}`,
      'Gathering settings with the not-upgraded callout and no mode cards'
    );
    return shown(c, null);
  },
};

/** GA08: a Hedgerow task's Results give the not-upgraded callout and no result editor. */
const resultsRow = {
  id: 'GA08',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    await taskEditor(c, await hedgerow(c), SPEC.legacyTask.id);
    await c.gm.locator(`${TASK_EDITOR} #gathering-task-tab-results`).first().click();
    await expectState(
      c.gm,
      `${M} [data-gathering-task-panel="results"]:not(:has([data-gathering-task-results])) ${NOT_UPGRADED}`,
      "the task's Results with the not-upgraded callout and no result editor"
    );
    return shown(c, null);
  },
};

/** GA18: a marked task in Hedgerow, which stores no mode, draws nothing new. */
const markedRow = {
  id: 'GA18',
  app: 'gm',
  setup: switchedOffSystems,
  async drive(c) {
    const all = await switchedOffSystems(c);
    await taskEditor(c, all.legacy, MARKED_TASK.id);
    // The callout's absence is read once the editor's switch is drawn, so one still to come is
    // not missed; every task editor row checks, as it opens, that no mode picker is drawn.
    const settled = await expectSettledAbsence(c.gm, {
      settled: EDITOR_SWITCH,
      absent: [`${OVERVIEW} [data-gathering-task-switched-off-callout]`],
      what: 'the editor of a marked task with no stored mode',
    });
    const facts = await c.gm.evaluate(switchFacts, { selector: EDITOR_SWITCH, keys: KEYS });
    const note = expectFacts(
      facts,
      {
        'the switch is available': facts.present && !facts.unavailable,
        'its description is not the switched-off hint': facts.description !== facts.waitingHint,
      },
      'the editor of a marked task with no stored mode'
    );
    return shown(c, `${settled} ${note}`);
  },
};

/** The rows recorded awaiting the upgrade, in walk order. */
export const AWAITING_ROWS = Object.freeze([settingsRow, resultsRow, markedRow]);
