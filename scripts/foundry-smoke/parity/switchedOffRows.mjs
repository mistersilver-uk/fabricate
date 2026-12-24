/**
 * The switched-off rows, GA09-GA17 and GA19-GA21: tasks a mode conversion switched off, in the task library and
 * editor, and Checks › Gathering under a stored mode. They follow the mode-card rows and seed
 * their own systems on the first of them, so no earlier row sees those systems. What a still
 * cannot show is asserted and recorded as the row's note; a false assertion fails the row. The
 * rows that switch a task or a check on come last, on systems no later row reads, and each
 * restores what it wrote, after its record or before a failed drive rethrows.
 */

import {
  M,
  NARROW_SIZE,
  TASK_EDITOR,
  gatheringChecks,
  gatheringSection,
  restoring,
  seeded,
  shown,
  taskEditor,
  taskRowOf,
} from './gatheringNav.mjs';
import { LEGACY_SYSTEM } from './gatheringSeed.mjs';
import { GM_SIZE } from './nav.mjs';
import { expectFacts, expectSettledAbsence, expectState, once } from './rowState.mjs';
import {
  KEYS,
  awaitCheck,
  awaitSwitchedOn,
  libraryFacts,
  railFacts,
  reasonText,
  settlePointer,
  switchFacts,
  tooltipClosed,
  tooltipOn,
} from './switchedOffProbes.mjs';
import {
  restoreCheck,
  restoreTask,
  seedSwitchedOff,
  storedTask,
  switchedOffSeedSpec,
} from './switchedOffSeed.mjs';

const SPEC = switchedOffSeedSpec();
const markedOf = (key) => SPEC.systems[key].tasks.find((task) => task.modeSwitchOff);
const NOTICE = `${M} [data-gathering-tasks-switched-off-notice]`;
const CHIP = '[data-gathering-task-switched-off]';
// The `_IN` forms carry no manager prefix, for use inside a `:has()` or after another hook.
const OVERVIEW_IN = '[data-gathering-task-panel="overview"]';
const SWITCH_IN = '[data-gathering-task-core-editor] [data-gathering-task-field="enabled"]';
const CALLOUT_IN = (reason) => `[data-gathering-task-switched-off-callout="${reason}"]`;
const OVERVIEW = `${M} ${OVERVIEW_IN}`;
const EDITOR_SWITCH = `${OVERVIEW} ${SWITCH_IN}`;
const CALLOUT = (reason) => `${OVERVIEW} ${CALLOUT_IN(reason)}`;
const BLOCKED = `${M} [data-checks-off] [data-notice-tone="danger"]`;
const RAIL_IN = '[data-checks-rail="gathering"]';
const RAIL = `${M} ${RAIL_IN}`;
const ROW_IN = (taskId) => `[data-gathering-task-id="${taskId}"]`;

/** The seeded systems by key, Hedgerow as `legacy`; seeded once, after the mode-card seed. */
export function switchedOffSystems(c) {
  return once(c, 'switchedOff', async () => {
    const { legacyId } = await seeded(c);
    return {
      ...(await seedSwitchedOff(c.gm, { spec: SPEC, legacyId })),
      legacy: { id: legacyId, name: LEGACY_SYSTEM },
    };
  });
}
const systems = switchedOffSystems;

/** A row whose `reach` leaves the state `expect` names, at `size`. */
const row = (id, { reach, expect, what, size = GM_SIZE }) => ({
  id,
  app: 'gm',
  setup: systems,
  async drive(c) {
    await reach(c, await systems(c), size);
    await expectState(c.gm, expect, what);
    return shown(c, null, size);
  },
});

/** Open `key`'s task library with its marked task selected, so the inspector shows it. */
async function librarySelected(c, all, key, size) {
  await gatheringSection(c, all[key], 'tasks', size);
  const identity = `${taskRowOf(markedOf(key).id)} .manager-gathering-task-identity`;
  await expectState(c.gm, identity, 'the switched-off task row');
  await c.gm.locator(identity).first().click();
}

/** GA09: the library's dimmed switch shows its reason and refuses a press, then the inspector. */
const libraryRow = {
  id: 'GA09',
  app: 'gm',
  setup: systems,
  async drive(c) {
    const all = await systems(c);
    const task = markedOf('waiting');
    const toggle = `${taskRowOf(task.id)} [data-gathering-task-switch-waiting]`;
    await gatheringSection(c, all.waiting, 'tasks');
    await expectState(c.gm, NOTICE, 'the switched-off notice');
    await expectState(c.gm, toggle, 'the unavailable switch');
    await c.gm.locator(toggle).first().hover();
    const tooltip = await c.gm.evaluate(tooltipOn, { selector: toggle });
    const reason = await c.gm.evaluate(reasonText, { marker: task.modeSwitchOff, keys: KEYS });
    // Close the tooltip and take the pointer off the switch, then let the pointer settle: Foundry's
    // tooltip writes the switch's `aria-describedby` on opening and clears it on closing.
    await c.gm.evaluate(settlePointer);
    await c.gm.locator(NOTICE).first().hover();
    const closed = await c.gm
      .waitForFunction(tooltipClosed, { selector: toggle }, { timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    const settled = await c.gm.evaluate(switchFacts, { selector: toggle, keys: KEYS });
    // Forced: Playwright refuses an `aria-disabled` target, which a pointer still presses.
    await c.gm.locator(toggle).first().click({ force: true });
    // A refused press changes nothing, so no state marks its end: give it the time a write takes.
    await c.gm.waitForTimeout(600);
    const after = await c.gm.evaluate(switchFacts, { selector: toggle, keys: KEYS });
    const stored = await c.gm.evaluate(storedTask, { systemId: all.waiting.id, taskId: task.id });
    const note = expectFacts(
      { tooltip, reason, closed, settled, after, stored },
      {
        'the tooltip text equals the reason': reason.length > 0 && tooltip === reason,
        'once the tooltip has closed, the switch is still described by the reason':
          closed && settled.description === reason,
        'a press leaves the switch off and unavailable': after.on === false && after.unavailable,
        'a press leaves the task stored off and marked':
          stored?.enabled === false && stored.marker?.reason === task.modeSwitchOff.reason,
      },
      'the library switch'
    );
    await librarySelected(c, all, 'waiting', GM_SIZE);
    await expectState(c.gm, `${M} [data-gathering-task-inspector] ${CHIP}`, 'the inspector chip');
    return shown(c, note);
  },
};

/** GA12: the editor's unavailable switch keeps its tab stop and hint, and refuses both presses. */
const editorRow = {
  id: 'GA12',
  app: 'gm',
  setup: systems,
  async drive(c) {
    const all = await systems(c);
    const task = markedOf('waiting');
    await taskEditor(c, all.waiting, task.id);
    await expectState(c.gm, CALLOUT('otherMode'), 'the switched-off callout');
    await expectState(c.gm, `${EDITOR_SWITCH}.is-disabled`, 'the unavailable switch');
    const facts = () => c.gm.evaluate(switchFacts, { selector: EDITOR_SWITCH, keys: KEYS });
    const before = await facts();
    await c.gm.locator(EDITOR_SWITCH).first().click({ force: true });
    const clicked = await facts();
    await c.gm.locator(EDITOR_SWITCH).first().press('Space');
    const spaced = await facts();
    await c.gm.evaluate(settlePointer);
    const stored = await c.gm.evaluate(storedTask, { systemId: all.waiting.id, taskId: task.id });
    const off = (state) => state.on === false && state.pressed === 'false' && state.unavailable;
    const note = expectFacts(
      { before, clicked, spaced, stored },
      {
        'it keeps its tab stop': before.focusable && before.tabIndex >= 0 && !before.nativeDisabled,
        'its description is the short hint only': before.description === before.waitingHint,
        'a click does nothing': off(clicked),
        'a Space press does nothing': off(spaced),
        'the task stays stored off and marked': stored?.enabled === false && Boolean(stored.marker),
      },
      'the editor switch'
    );
    return shown(c, note);
  },
};

/**
 * A Checks › Gathering row with its check off: blocked, and the rail holds no preview. A mode that
 * rolls no formula has no `digest` in its rail either.
 */
const checkOffRow = (id, key, { digest = true } = {}) => ({
  id,
  app: 'gm',
  setup: systems,
  async drive(c) {
    await gatheringChecks(c, (await systems(c))[key]);
    await expectState(c.gm, BLOCKED, 'the blocking notice');
    if (digest) {
      await c.gm.locator(`${RAIL} [data-checks-digest]`).first().scrollIntoViewIfNeeded();
    }
    const facts = await c.gm.evaluate(railFacts);
    const note = expectFacts(
      facts,
      {
        'the rail is drawn': facts.rail,
        'its digest is drawn, and in view, only where a formula rolls': digest
          ? facts.digestShown
          : facts.digests === 0,
        'Preview as is absent where no formula rolls': digest || facts.previewAs === 0,
        'Outcome preview is absent': facts.simulator === 0,
        'Chance per outcome is absent': facts.odds === 0,
        'the live switch is offered': facts.liveSwitch === 1,
      },
      'the off check rail'
    );
    return shown(c, note);
  },
});

/**
 * GA19: switching the ready task, stored under `itemDrops`, on in the editor clears its marker and
 * enables it.
 */
const switchOnRow = {
  id: 'GA19',
  app: 'gm',
  setup: systems,
  async drive(c) {
    const { ready } = await systems(c);
    const task = markedOf('ready');
    const ids = { systemId: ready.id, taskId: task.id };
    await taskEditor(c, ready, task.id);
    await expectState(c.gm, `${EDITOR_SWITCH}:not(.is-disabled)`, 'the available switch');
    const stored = { enabled: false, marker: task.modeSwitchOff };
    const after = () => restoreTask(c.gm, { ...ids, stored });
    return restoring(c, after, async () => {
      await c.gm.locator(EDITOR_SWITCH).first().click();
      const now = await c.gm.evaluate(awaitSwitchedOn, ids);
      await expectState(
        c.gm,
        `${OVERVIEW}:not(:has([data-gathering-task-switched-off-callout])) ${SWITCH_IN}.is-on`,
        'the task switched on with no callout'
      );
      const note = expectFacts(
        now,
        {
          'the stored marker is cleared': Boolean(now) && now.marker === null,
          'the task is stored enabled': now?.enabled === true,
        },
        'the editor switch-on, read back from the gatheringConfig setting'
      );
      return shown(c, note);
    });
  },
};

/** GA20: switching the last marked task on under "Switched off" sets the filter back to all. */
const fallbackRow = {
  id: 'GA20',
  app: 'gm',
  setup: systems,
  async drive(c) {
    const { ready } = await systems(c);
    const task = markedOf('ready');
    const ids = { systemId: ready.id, taskId: task.id };
    const stored = { enabled: false, marker: task.modeSwitchOff };
    const after = () => restoreTask(c.gm, { ...ids, stored });
    await gatheringSection(c, ready, 'tasks');
    await c.gm.locator(`${NOTICE} [data-notice-action]`).first().click();
    await expectState(
      c.gm,
      `${M} [data-gathering-tasks-browser]:not(:has([data-gathering-task-id]:not([data-gathering-task-id="${task.id}"])))`,
      'the library filtered to the switched-off task'
    );
    return restoring(c, after, async () => {
      await c.gm
        .locator(`${taskRowOf(task.id)} .manager-status-cell .fabricate-toggle`)
        .first()
        .click();
      const now = await c.gm.evaluate(awaitSwitchedOn, ids);
      // Read once the switched-on row is drawn on, so a notice still to clear is not missed.
      await expectSettledAbsence(c.gm, {
        settled: `${taskRowOf(task.id)} .manager-status-cell .fabricate-toggle.is-on`,
        absent: [`${M} [data-gathering-tasks-browser] [data-gathering-tasks-switched-off-notice]`],
        what: 'the library with no switched-off notice',
      });
      const facts = await c.gm.evaluate(libraryFacts, { keys: KEYS });
      const sorted = (ids) => ids.toSorted((a, b) => a.localeCompare(b)).join(',');
      const every = sorted(SPEC.systems.ready.tasks.map((entry) => entry.id));
      const note = expectFacts(
        { now, facts },
        {
          'the stored marker is cleared and the task enabled': now?.enabled && now.marker === null,
          'the status filter reads all': facts.filterLabel === facts.allLabel,
          'every task is listed again': sorted(facts.listed) === every,
        },
        'the last switch-on under the Switched off filter'
      );
      return shown(c, note);
    });
  },
};

/** GA21: "Turn this check on" recovers the blocked d100 page, saved and read back. */
const turnOnRow = {
  id: 'GA21',
  app: 'gm',
  setup: systems,
  async drive(c) {
    const { d100Off } = await systems(c);
    await gatheringChecks(c, d100Off);
    await expectState(c.gm, BLOCKED, 'the blocking notice');
    const after = () => restoreCheck(c.gm, { systemId: d100Off.id, enabled: false });
    return restoring(c, after, async () => {
      await c.gm.locator(`${M} [data-checks-turn-on]`).first().click();
      // Recovered once the blocker is gone; the switch stays live, reading the staged flag.
      await expectState(
        c.gm,
        `${M}:not(:has([data-checks-off])):has(${RAIL_IN} [data-checks-active-toggle].is-on) [data-gathering-readonly="d100"]`,
        'the recovered d100 page, its switch staged on'
      );
      await c.gm.locator(`${M} [data-checks-save]`).first().click();
      const saved = await c.gm.evaluate(awaitCheck, { systemId: d100Off.id, enabled: true });
      // Fixed once saved: the lock reads the saved flag.
      await expectState(
        c.gm,
        `${M}:has(${RAIL_IN} [data-checks-active-locked="on"]) [data-gathering-readonly="d100"]`,
        'the saved d100 page, its switch locked on'
      );
      const note = expectFacts(
        { saved },
        { 'the saved check reads on': saved === true },
        'the turn-on, read back from the system'
      );
      return shown(c, note);
    });
  },
};

export const SWITCHED_OFF_ROWS = Object.freeze([
  libraryRow,
  row('GA10', {
    reach: async (c, all) => {
      await gatheringSection(c, all.waiting, 'tasks');
      await c.gm.locator(`${NOTICE} [data-notice-action]`).first().click();
    },
    expect: `${M} [data-gathering-tasks-browser]:has(${ROW_IN(markedOf('waiting').id)}):not(:has([data-gathering-task-id]:not(${ROW_IN(markedOf('waiting').id)})))`,
    what: 'only the switched-off task, after "Show it"',
  }),
  row('GA11', {
    reach: (c, all, size) => librarySelected(c, all, 'long', size),
    size: NARROW_SIZE,
    expect: `${taskRowOf(markedOf('long').id)} .manager-recipe-name-row ${CHIP}`,
    what: 'the long switched-off name beside its chip',
  }),
  editorRow,
  row('GA13', {
    reach: (c, all) => taskEditor(c, all.ready, markedOf('ready').id),
    expect: `${TASK_EDITOR}:has(${CALLOUT_IN('otherMode')}) ${OVERVIEW_IN} ${SWITCH_IN}:not(.is-disabled)`,
    what: 'the ready callout and the available switch',
  }),
  row('GA14', {
    reach: (c, all, size) => taskEditor(c, all.long, markedOf('long').id, size),
    size: NARROW_SIZE,
    expect: CALLOUT('limitedRewards'),
    what: 'the longest switched-off callout',
  }),
  row('GA15', {
    reach: (c, all) => gatheringChecks(c, all.simple),
    expect:
      `${M}:has([data-gathering-readonly="simple"]):has([data-checks-active-locked="off"])` +
      ' [data-checks-mode-callout="gathering:simple"] [data-checks-mode-open]',
    what: 'the Simple page, its switch locked off and the mode link',
  }),
  checkOffRow('GA16', 'routedOff'),
  checkOffRow('GA17', 'd100Off', { digest: false }),
  switchOnRow,
  fallbackRow,
  turnOnRow,
]);
