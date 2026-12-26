/**
 * GA79-GA81: Wildwood's task library and the browsed task's inspector. GA79 reads the d100
 * library at 1000px and 1280px: each row's meta, duration chip and one switch, and the selected
 * task's facts and drop rules. GA80 stores Simple and writes three environments that include by
 * match, force include and exclude Scrape Ridge Moss, then makes its weather wait. GA81 switches a
 * task off from its row, presses a waiting switch, duplicates, then declines and confirms a Delete.
 * Every fact is read from `data-*` hooks and the world setting, never from copy. A writing row takes
 * detached copies first and its `after` puts them back, even when a write throws part way.
 */

import { M, gatheringSection, restoring, seeded, shown, taskRowOf } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { MANAGER, closeApplication, sizeApp } from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const WIDE = Object.freeze({ width: 1280, height: 900 });
const NARROW = Object.freeze({ width: 1000, height: 720 });
const MOSS = 'parity-gather-moss';
const ROOT = 'parity-gather-root';
const FROND = 'parity-gather-frond';
const INSPECTOR = `${M} [data-gathering-task-inspector]`;
const ACTION = (verb) => `${INSPECTOR} [data-gathering-task-action="${verb}"]`;
const OPEN = (taskId) => `${taskRowOf(taskId)} .fabricate-list-row-open`;
const SWITCH = (taskId) => `${taskRowOf(taskId)} [data-gathering-task-switch]`;
const DIALOG = '.application.dialog';
const ENVIRONMENTS = Object.freeze({
  match: 'parity-env-moss-match',
  forced: 'parity-env-moss-forced',
  excluded: 'parity-env-moss-excluded',
});

/** Wildwood, seeded once, as `{ id, name }`. */
async function wildwood(c) {
  const { systemId } = await seeded(c);
  return { id: systemId, name: GATHERING_SYSTEM };
}

/** In-page: the library rows, the stored tasks and the inspector, read from their hooks. */
export function taskBrowserFacts({ systemId }) {
  const manager = document.querySelector('.fabricate-manager');
  const tasks = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks ?? [];
  const hooks = (root, attr) =>
    [...(root?.querySelectorAll(':scope *') ?? [])]
      .filter((node) => node.hasAttribute(`data-${attr}`))
      .map((node) => node.getAttribute(`data-${attr}`));
  const rows = [
    ...manager.querySelectorAll(':scope [data-gathering-tasks-browser] [data-gathering-task-id]'),
  ];
  const inspector = manager.querySelector('[data-gathering-task-inspector]');
  // The pane, not the panel: the panel's foot bleeds into the pane's padding by design.
  const pane = inspector?.closest('.manager-inspector');
  const selected = inspector?.querySelector('[data-gathering-task-action]') ? inspector : null;
  return {
    stored: tasks.map((task) => ({
      id: task.id,
      timed: Object.values(task.timeRequirement ?? {}).some((value) => Number(value) > 0),
      drops: Array.isArray(task.dropRows) ? task.dropRows.length : 0,
      sets: Array.isArray(task.resultGroups) ? task.resultGroups.length : 0,
    })),
    rows: rows.map((row) => ({
      id: row.dataset.gatheringTaskId,
      metas: hooks(row, 'gathering-task-meta'),
      duration: row.querySelector('[data-gathering-task-duration]')?.dataset.gatheringTaskDuration,
      switches: row.querySelectorAll('[data-gathering-task-switch]').length,
      menus: row.querySelectorAll('[aria-haspopup="menu"]').length,
      clipped: row.scrollWidth > row.clientWidth + 1,
    })),
    inspector: selected && {
      overflows: !pane || pane.scrollWidth > pane.clientWidth + 1,
      facts: hooks(selected, 'gathering-task-fact'),
      active: Number(
        selected.querySelector(
          ':scope [data-gathering-task-fact="environments"] [data-gathering-task-fact-value]'
        )?.textContent ?? NaN
      ),
      list: selected.querySelector('[data-gathering-task-list]')?.dataset.gatheringTaskList,
      listRows: hooks(selected, 'gathering-task-list-row').length,
      verbs: hooks(selected, 'gathering-task-action'),
      environments: [...selected.querySelectorAll('[data-gathering-task-environment]')].map(
        (entry) => ({
          id: entry.dataset.gatheringTaskEnvironment,
          state: entry.dataset.gatheringTaskEnvironmentState,
          waiting: Boolean(entry.querySelector('[data-gathering-task-waiting]')),
        })
      ),
    },
  };
}

/** The checks every library read makes, whatever the width. */
function libraryChecks(facts, selectedId, width) {
  const stored = new Map(facts.stored.map((task) => [task.id, task]));
  const selected = stored.get(selectedId);
  return {
    [`at ${width}px every stored task is listed once`]:
      facts.rows.length === stored.size && facts.rows.every((row) => stored.has(row.id)),
    [`at ${width}px each row has its mode and environment meta, one switch and no menu`]:
      facts.rows.every(
        (row) =>
          row.metas.includes('mode') &&
          row.metas.includes('environments') &&
          row.switches === 1 &&
          row.menus === 0
      ),
    [`at ${width}px each duration chip reads the stored duration`]: facts.rows.every(
      (row) => row.duration === (stored.get(row.id)?.timed ? 'timed' : 'immediate')
    ),
    [`at ${width}px no row is clipped`]: facts.rows.every((row) => !row.clipped),
    [`at ${width}px the inspector does not overflow`]: facts.inspector?.overflows === false,
    [`at ${width}px the inspector has four facts, d100 drop rules and three verbs`]:
      facts.inspector?.facts.length === 4 &&
      facts.inspector.facts.slice(0, 3).join(',') === 'mode,environments,duration' &&
      facts.inspector.list === 'd100' &&
      facts.inspector.listRows === selected?.drops &&
      facts.inspector.verbs.join(',') === 'edit,duplicate,delete',
  };
}

const libraryRow = {
  id: 'GA79',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const system = await wildwood(c);
    await gatheringSection(c, system, 'tasks', NARROW);
    await c.gm.locator(OPEN(MOSS)).first().click();
    await expectState(c.gm, `${INSPECTOR} [data-gathering-task-list="d100"]`, "Moss's drop rules");
    const narrow = await c.gm.evaluate(taskBrowserFacts, { systemId: system.id });
    await sizeApp(c.gm, MANAGER, WIDE);
    const wide = await c.gm.evaluate(taskBrowserFacts, { systemId: system.id });
    const note = expectFacts(
      { narrow, wide },
      { ...libraryChecks(narrow, MOSS, NARROW.width), ...libraryChecks(wide, MOSS, WIDE.width) },
      'the d100 library and the selected task'
    );
    return shown(c, note, WIDE);
  },
};

/** In-page: detached copies of the gathering config and the environments. */
export function captureGatheringWorld() {
  const clone = (value) => (value === undefined ? null : foundry.utils.deepClone(value));
  return {
    config: clone(game.settings.get('fabricate', 'gatheringConfig')),
    environments: clone(game.settings.get('fabricate', 'gatheringEnvironments')),
  };
}

/** In-page: put both settings back; answers the steps that threw. */
export async function restoreGatheringWorld({ prior }) {
  const failed = [];
  for (const key of ['config', 'environments']) {
    const setting = key === 'config' ? 'gatheringConfig' : 'gatheringEnvironments';
    try {
      await game.settings.set('fabricate', setting, prior[key]);
    } catch (error) {
      failed.push(`${key}: ${error?.message ?? error}`);
    }
  }
  return failed;
}

/** In-page: deep-merge `set` into `systemId`'s slice and `tasks[id]` into each task, the rest kept. */
export async function patchSlice({ systemId, set, tasks }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  foundry.utils.mergeObject(slice, set ?? {});
  slice.tasks = slice.tasks.map((task) => ({ ...task, ...tasks?.[task.id] }));
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page: three automatic environments around `taskId`'s one biome, `moor`. */
export async function createMossEnvironments({ systemId, taskId, ids }) {
  const store = game.fabricate.getGatheringEnvironmentStore();
  const make = (id, name, extra) =>
    store.create({
      id,
      craftingSystemId: systemId,
      name,
      description: `${name}, for the task inspector row.`,
      img: 'icons/magic/nature/tree-spirit-green.webp',
      enabled: true,
      selectionMode: 'targeted',
      compositionMode: 'automatic',
      ...extra,
    });
  await make(ids.match, 'Moor Edge', { biomes: ['moor'] });
  await make(ids.forced, 'Salt Flats', { biomes: ['desert'], forcedTaskIds: [taskId] });
  await make(ids.excluded, 'Moor Hollow', { biomes: ['moor'], disabledTaskIds: [taskId] });
}

/** Run `act` against a copy of the gathering world, put back by the row's `after`. */
async function withWorld(c, id, act) {
  const prior = await c.gm.evaluate(captureGatheringWorld);
  const after = async () => {
    const failed = await c.gm.evaluate(restoreGatheringWorld, { prior });
    if (failed.length > 0) throw new Error(`${id} could not restore ${failed.join('; ')}`);
  };
  return restoring(c, after, act);
}

const STATES = Object.freeze({
  match: 'includedByMatch',
  forced: 'forceIncluded',
  excluded: 'excluded',
});

/** Each written environment's entry as `{ state, waiting }`, by its key in `ENVIRONMENTS`. */
const entriesOf = (facts) =>
  Object.fromEntries(
    Object.entries(ENVIRONMENTS).map(([key, id]) => [
      key,
      facts.inspector?.environments.find((entry) => entry.id === id) ?? null,
    ])
  );

const simpleRow = {
  id: 'GA80',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const system = await wildwood(c);
    return withWorld(c, 'GA80', async () => {
      await c.gm.evaluate(patchSlice, {
        systemId: system.id,
        set: { resolutionMode: 'simple' },
        tasks: { [MOSS]: { biomes: ['moor'], weather: [] } },
      });
      await c.gm.evaluate(createMossEnvironments, {
        systemId: system.id,
        taskId: MOSS,
        ids: ENVIRONMENTS,
      });
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      await gatheringSection(c, system, 'tasks');
      await c.gm.locator(OPEN(MOSS)).first().click();
      const entry = (key) =>
        `${INSPECTOR} [data-gathering-task-environment="${ENVIRONMENTS[key]}"]`;
      await expectState(c.gm, entry('excluded'), 'the excluding environment listed');
      const open = await c.gm.evaluate(taskBrowserFacts, { systemId: system.id });
      await c.gm.evaluate(patchSlice, {
        systemId: system.id,
        set: { conditions: { weather: { enabled: true, current: 'clear' } } },
        tasks: { [MOSS]: { weather: ['rain'] } },
      });
      // An open manager does not re-read a setting written behind it, so each write reopens it.
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      await gatheringSection(c, system, 'tasks');
      await c.gm.locator(OPEN(MOSS)).first().click();
      await expectState(
        c.gm,
        `${entry('match')} [data-gathering-task-waiting]`,
        'Moor Edge waiting'
      );
      const waiting = await c.gm.evaluate(taskBrowserFacts, { systemId: system.id });
      const before = entriesOf(open);
      const after = entriesOf(waiting);
      const moss = open.stored.find((task) => task.id === MOSS);
      const note = expectFacts(
        { open, waiting },
        {
          'the inspector lists Simple result sets, one row a set':
            open.inspector?.list === 'simple' && open.inspector.listRows === moss?.sets,
          'each written environment is listed in its own state': Object.entries(STATES).every(
            ([key, state]) => before[key]?.state === state && !before[key].waiting
          ),
          // Moor Edge and Salt Flats compose Moss, and so does the seeded glade by hand.
          'while the weather holds, Active environments reads 3': open.inspector?.active === 3,
          'under unmet weather the composed entries wait and the exclusion does not':
            after.match?.waiting && after.forced?.waiting && after.excluded?.waiting === false,
          'then Active environments reads 0': waiting.inspector?.active === 0,
        },
        "Simple's inspector and its environments"
      );
      return shown(c, note);
    });
  },
};

/** In-page: `systemId`'s stored tasks, each as its id, name, switch and switch-off mark. */
export function storedTasks({ systemId }) {
  const tasks = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks ?? [];
  return tasks.map((task) => ({
    id: task.id,
    name: task.name,
    enabled: task.enabled !== false,
    marked: Boolean(task.modeSwitchOff),
  }));
}

/** In-page: whether the focused element is the first one `selector` finds. */
export function focusIs({ selector }) {
  const target = document.querySelector(selector);
  return Boolean(target) && document.activeElement === target;
}

/** In-page: answer once `systemId` stores `count` tasks, or once `offId` is stored off. */
export function awaitTasks({ systemId, count = null, offId = null }) {
  const read = () =>
    game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks ?? [];
  const holds = (tasks) =>
    (count === null || tasks.length === count) &&
    (offId === null || tasks.find((task) => task.id === offId)?.enabled === false);
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = () => {
      if (holds(read())) return resolve(true);
      if (Date.now() - started > 10_000) return reject(new Error('the stored tasks never settled'));
      setTimeout(poll, 100);
    };
    poll();
  });
}

const writesRow = {
  id: 'GA81',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const system = await wildwood(c);
    const systemId = system.id;
    return withWorld(c, 'GA81', async () => {
      await c.gm.evaluate(patchSlice, {
        systemId,
        tasks: {
          [FROND]: { enabled: false, modeSwitchOff: { mode: 'routed', reason: 'otherMode' } },
        },
      });
      await gatheringSection(c, system, 'tasks');
      const known = (await c.gm.evaluate(storedTasks, { systemId })).map((task) => task.id);
      await c.gm.locator(SWITCH(ROOT)).first().click();
      await c.gm.evaluate(awaitTasks, { systemId, offId: ROOT });
      await expectState(
        c.gm,
        `${SWITCH(FROND)}[data-gathering-task-switch-waiting]`,
        'a waiting switch'
      );
      await c.gm.locator(SWITCH(FROND)).first().click({ force: true });
      await c.gm.waitForTimeout(800);
      const afterWaiting = await c.gm.evaluate(storedTasks, { systemId });
      await c.gm.locator(OPEN(ROOT)).first().click();
      await c.gm.locator(ACTION('duplicate')).first().click();
      await c.gm.evaluate(awaitTasks, { systemId, count: known.length + 1 });
      const duplicated = await c.gm.evaluate(storedTasks, { systemId });
      const copy = duplicated.find((task) => !known.includes(task.id)) ?? null;
      const root = duplicated.find((task) => task.id === ROOT);
      await expectState(
        c.gm,
        `${M} [data-gathering-task-id="${copy?.id}"] .fabricate-list-row-open[aria-pressed="true"]`,
        'the copy selected'
      );
      const copyFocused = await c.gm.evaluate(focusIs, { selector: OPEN(copy?.id) });
      const answerDelete = async (action) => {
        await c.gm.locator(ACTION('delete')).first().click();
        const asked = await c.gm
          .locator(DIALOG)
          .first()
          .waitFor({ timeout: 10_000 })
          .then(
            () => true,
            () => false
          );
        if (asked) await c.gm.locator(`${DIALOG} button[data-action="${action}"]`).first().click();
        return asked;
      };
      const declineAsked = await answerDelete('no');
      await c.gm.waitForTimeout(800);
      const declined = await c.gm.evaluate(storedTasks, { systemId });
      const deleteFocused = await c.gm.evaluate(focusIs, { selector: ACTION('delete') });
      const dialog = declineAsked && (await answerDelete('yes'));
      await c.gm.evaluate(awaitTasks, { systemId, count: known.length });
      const deleted = await c.gm.evaluate(storedTasks, { systemId });
      const frond = afterWaiting.find((task) => task.id === FROND);
      const note = expectFacts(
        { afterWaiting, duplicated, declined, deleted, copy, copyFocused, deleteFocused },
        {
          'the row switch stores the task off':
            afterWaiting.find((t) => t.id === ROOT)?.enabled === false,
          'a press on a waiting switch stores nothing': frond?.enabled === false && frond.marked,
          'Duplicate stores one copy named after the task, its switch kept':
            Boolean(copy) &&
            Boolean(root?.name) &&
            copy.name.startsWith(`${root.name} (`) &&
            copy.enabled === root?.enabled,
          "after Duplicate focus is on the copy's row": copyFocused,
          'a declined Delete stores nothing and leaves focus on Delete':
            declined.some((task) => task.id === copy?.id) &&
            declined.length === known.length + 1 &&
            deleteFocused,
          'Delete asks first, then removes the copy alone':
            dialog &&
            deleted.every((task) => task.id !== copy?.id) &&
            deleted.some((t) => t.id === ROOT),
        },
        'the row switch, a waiting switch, and the inspector verbs'
      );
      return shown(c, note);
    });
  },
};

export const TASK_BROWSER_ROWS = Object.freeze([libraryRow, simpleRow, writesRow]);
