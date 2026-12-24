/**
 * How the gathering rows reach their screens: the seed they share, run once, and a system's
 * Gathering section, task editor or Checks › Gathering page, the window sized before any press;
 * and the shape every gathering row answers and restores through.
 */

import { gatheringSeedSpec, seedGathering } from './gatheringSeed.mjs';
import { GM_SIZE, MANAGER, selectSystem } from './nav.mjs';
import { expectFacts, expectState, leftNothing, once } from './rowState.mjs';

export const M = '.fabricate-manager';
export const TASK_EDITOR = `${M}[data-manager-view="gathering-task-edit"]`;
export const OVERVIEW = `${M} [data-gathering-task-panel="overview"]`;
export const SPEC = gatheringSeedSpec();
/** The narrow GM window the gathering rows are also recorded in. */
export const NARROW_SIZE = Object.freeze({ width: 1000, height: 720 });

/** The seeded systems, seeded on the first call that does not fail. */
export function seeded(c) {
  return once(c, 'gathering', async () => {
    // A GM client not yet ready has written nothing: the next row may seed again.
    await c.awaitGm().catch((error) => {
      throw leftNothing(error);
    });
    return seedGathering(c.gm, { actorId: c.ids.actorId, spec: SPEC });
  });
}

/** What a GM row records: the manager at `size`, with `note` as the row's note. */
export const shown = (c, note, size = GM_SIZE) => ({ page: c.gm, root: MANAGER, size, note });

/** Run `act`, restoring through `after` before a failure rethrows; answers the shown state. */
export async function restoring(c, after, act) {
  try {
    return { ...(await act()), after };
  } catch (error) {
    await after();
    throw error;
  }
}

/**
 * In-page: answer once the element `selector` names has stood still for `frames` animation
 * frames, as a scroll that brings it into view ends; false if it never does within `limit` frames.
 */
export async function stoodStill({ selector, frames = 5, limit = 300 }) {
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  let last = null;
  let still = 0;
  for (let turn = 0; turn < limit; turn += 1) {
    await frame();
    const box = document.querySelector(selector)?.getBoundingClientRect();
    const at = box ? `${box.top},${box.left},${box.width},${box.height}` : null;
    still = at !== null && at === last ? still + 1 : 0;
    last = at;
    if (still >= frames) return true;
  }
  return false;
}

/** Open `group`'s rail entry `subitem` (`#manager-<group>-nav-<subitem>`) for `system`. */
async function railEntry(c, system, group, subitem, size) {
  await c.awaitGm();
  await selectSystem(c.gm, system.id, system.name, size);
  const sub = c.gm.locator(`${M} #manager-${group}-nav-${subitem}`).first();
  if (!(await sub.isVisible().catch(() => false))) {
    await c.gm.locator(`${M} #manager-nav-${group}`).first().click();
  }
  await sub.waitFor({ state: 'visible', timeout: 5000 });
  await sub.click();
  await expectState(
    c.gm,
    `${M} #manager-${group}-nav-${subitem}[aria-current="page"]`,
    `the ${group} ${subitem} page`
  );
}

/** Open the Gathering rail group's `subitem` of `system` (`{ id, name }`). */
export const gatheringSection = (c, system, subitem, size = GM_SIZE) =>
  railEntry(c, system, 'gathering', subitem, size);

/** Open Checks › Gathering of `system`. */
export async function gatheringChecks(c, system, size = GM_SIZE) {
  await railEntry(c, system, 'checks', 'gathering', size);
  await expectState(c.gm, `${M}[data-manager-view="checks-gathering"]`, 'Checks › Gathering');
}

/** The task library row of `taskId`. */
export const taskRowOf = (taskId) => `${M} [data-gathering-task-id="${taskId}"]`;

/** The mode copy keys a picker would offer: each system mode's card label, and the retired
 * per-task Direct label, which the switched-off reasons still read. */
const MODE_LABEL_KEYS = [
  'FABRICATE.Admin.Manager.GatheringMode.Simple.Label',
  'FABRICATE.Admin.Manager.GatheringMode.D100.Label',
  'FABRICATE.Admin.Manager.GatheringMode.Routed.Label',
  'FABRICATE.Admin.Manager.GatheringMode.Progressive.Label',
  'FABRICATE.Admin.Manager.Environment.Tasks.Resolution.Straight',
];

/**
 * In-page: what in the Overview at `selector` would let a task choose a mode, as text, or null when
 * the Overview is absent. A picker is any mode card group, by hook or class, or any choice control
 * (radio, option, pressed toggle, tab) named with a mode's label, read live: the retired per-task
 * picker's hook can be gone while a picker remains.
 */
export function overviewModePickers({ selector, keys }) {
  const overview = document.querySelector(selector);
  if (!overview) return null;
  const labels = new Set(
    keys
      .map((key) => game.i18n.localize(key))
      .filter((label) => label && !keys.includes(label))
      .map((label) => label.trim().toLowerCase())
  );
  const groups = [
    ...overview.querySelectorAll(
      ':scope [data-gathering-task-resolution], :scope [data-gathering-mode-cards], :scope [data-gathering-mode-option], :scope .manager-radio-card-group'
    ),
  ].map((element) => `a mode card group (${element.outerHTML.slice(0, 80)})`);
  const nameOf = (control) =>
    (
      control.labels?.[0]?.textContent ??
      control.closest('label')?.textContent ??
      control.getAttribute('aria-label') ??
      control.textContent ??
      ''
    )
      .replaceAll(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  const choices = [
    ...overview.querySelectorAll(
      ':scope input[type="radio"], :scope [role="radio"], :scope option, :scope [aria-pressed], :scope [role="tab"]'
    ),
  ]
    .map(nameOf)
    .filter((name) => labels.has(name))
    .map((name) => `a choice named "${name}"`);
  return [...groups, ...choices];
}

/** Throw unless the task editor's Overview is drawn with no mode picker: a task never picks one. */
async function expectNoModePicker(c) {
  // Read once the editor has drawn the task, so an absent picker is not one still loading.
  await expectState(c.gm, `${OVERVIEW} [data-gathering-task-core-editor]`, "the task's Overview");
  const pickers = await c.gm.evaluate(overviewModePickers, {
    selector: OVERVIEW,
    keys: MODE_LABEL_KEYS,
  });
  expectFacts(
    { pickers },
    {
      'no task editor Overview draws a mode picker': Array.isArray(pickers) && pickers.length === 0,
    },
    "the task editor's Overview"
  );
}

/** The task editor's Overview tab for `taskId` in `system`, checked to draw no mode picker. */
export async function taskEditor(c, system, taskId, size = GM_SIZE) {
  await gatheringSection(c, system, 'tasks', size);
  const row = taskRowOf(taskId);
  await expectState(c.gm, row, `the task row ${taskId}`);
  await c.gm.locator(`${row} [aria-label^="Edit"]`).first().click();
  await expectState(c.gm, TASK_EDITOR, 'the task editor');
  await expectNoModePicker(c);
}
