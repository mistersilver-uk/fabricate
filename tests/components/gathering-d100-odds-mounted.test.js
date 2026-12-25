/**
 * d100's Outcomes, mounted: each task's odds as text in a real table row, the likeliest to find
 * nothing first, under the staged failure rule; Rarest and Odds give way first on a narrow window,
 * then Expected haul; paging announces its range; no tasks draws the empty state that opens the
 * tasks; and the chance spread counts every enabled drop rule.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const GATHERING = 'src/ui/svelte/apps/manager/checks/gathering';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-d100-odds-',
  rawModules: CHECK_EDITOR_RAW_MODULES,
  compiledModules: [...CHECK_EDITOR_COMPILED_MODULES, `${GATHERING}/GatheringD100Odds.svelte`],
  componentPath: `${GATHERING}/GatheringD100Odds.svelte`,
});

const KEY = 'FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.';
const ALL = { rewardSelectionMode: 'allDrops', rewardLimit: 99 };
const drop = (id, dropRate, extra = {}) => ({ id, componentId: id, dropRate, ...extra });
const task = (id, dropRows) => ({ id, name: id, dropRows });

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

async function settle() {
  flushSync();
  await tick();
  flushSync();
}

/** Mount the table over `props`, logging each press of Gathering tasks. */
async function mountOdds(props) {
  const opened = [];
  const root = await harness.mount({
    rules: ALL,
    ...props,
    onOpenTasks: () => {
      opened.push('tasks');
    },
  });
  await settle();
  return { root, opened };
}

/** A cell's drawn text: an identity cell's label, else all of it but its hidden text. */
function textOf(cell) {
  const label = cell.querySelector('.fabricate-data-table-identity-label');
  if (label) return label.textContent.trim();
  const drawn = cell.cloneNode(true);
  for (const hidden of drawn.querySelectorAll('.visually-hidden')) hidden.remove();
  return drawn.textContent.trim();
}

/** Each drawn task row as its id and its five cells' text after the row header. */
function rowsOf(root) {
  return [...root.querySelectorAll('tr[data-gathering-odds-task]')].map((row) => [
    row.getAttribute('data-gathering-odds-task'),
    ...[...row.querySelectorAll('td')].map(textOf),
  ]);
}

describe("d100's Outcomes", () => {
  it('states each task as text, the likeliest to find nothing first', async () => {
    const { root } = await mountOdds({
      tasks: [
        task('sure', [drop('ore', 100), drop('gem', 10)]),
        task('bare', []),
        task('thin', [drop('herb', 40), drop('moss', 40, { enabled: false })]),
      ],
      components: [{ id: 'gem', name: 'Gem', img: 'icons/gem.webp' }],
    });
    const sure = root.querySelector('[data-gathering-odds-task="sure"]');
    assert.equal(
      sure.querySelector('.fab-medallion-img').getAttribute('src'),
      'icons/gem.webp',
      "the rarest drop's own art"
    );
    assert.deepEqual(rowsOf(root), [
      ['bare', '', '100%', '0.0', '—', '—'],
      ['thin', '', '60%', '0.4', 'herb', '40%'],
      ['sure', '', '0%', '1.1', 'Gem', '10%'],
    ]);
    const named = (id) => [
      ...root.querySelectorAll(`[data-gathering-odds-task="${id}"] [data-gathering-odds-no-rules]`),
    ];
    assert.deepEqual(
      named('bare').map((node) => node.textContent.trim()),
      [localized(`${KEY}NoRules`)],
      'a task with no drop rule is named so once'
    );
    assert.equal(named('sure').length, 0);
    const caption = root.querySelector('caption');
    assert.ok(caption.textContent.includes(localized(`${KEY}Heading`)), 'the heading');
    const hint = root.querySelector('table').getAttribute('aria-describedby');
    assert.ok(
      root.ownerDocument
        .querySelector(`[id="${hint}"]`)
        .textContent.includes(localized(`${KEY}Hint`))
    );
  });

  it('reads every chance under the staged failure rule', async () => {
    const { root } = await mountOdds({
      rule: { failureRule: 'threshold', failureBelow: 15 },
      tasks: [task('sure', [drop('ore', 100)])],
    });
    assert.deepEqual(rowsOf(root), [['sure', '', '14%', '0.9', 'ore', '86%']]);
  });

  it('hides Rarest and Its chance below 640px and Expected haul below 480px', async () => {
    const { root } = await mountOdds({
      tasks: [task('sure', [drop('ore', 100)]), task('thin', [drop('ore', 40)])],
    });
    const rungs = [...root.querySelectorAll(':scope thead th')].map(
      (cell) => cell.className.match(/is-hide-below-(\d+)/u)?.[1] ?? ''
    );
    assert.deepEqual(rungs, ['', '480', '', '', '640', '640']);
    const bar = root.querySelector(
      ':scope [data-gathering-odds-task="thin"] [data-gathering-odds-haul]'
    );
    assert.equal(bar.getAttribute('aria-hidden'), 'true', 'the hidden text states the haul');
    assert.equal(
      bar.parentElement.querySelector('.visually-hidden').textContent.trim(),
      localized(`${KEY}HaulText`, { drops: '0.4', best: '1.0' })
    );
  });

  it('pages eight tasks at a time and announces the range it turns to', async () => {
    const tasks = Array.from({ length: 9 }, (_, at) => task(`t${at}`, [drop('ore', 10 + at)]));
    const { root } = await mountOdds({ tasks });
    const live = root.querySelector('[data-gathering-odds-range]');
    assert.equal(rowsOf(root).length, 8);
    assert.equal(live.getAttribute('aria-live'), 'polite');
    assert.equal(live.textContent.trim(), '', 'nothing is announced before a turn');
    root.querySelector('[data-pagination-next]').click();
    await settle();
    assert.deepEqual(
      rowsOf(root).map(([id]) => id),
      ['t8']
    );
    assert.equal(
      live.textContent.trim(),
      localized(`${KEY}Range`, { first: '9', last: '9', total: '9' })
    );
  });

  it('shows the last page of a list that shrinks, and clears its announcement', async () => {
    const tasks = Array.from({ length: 9 }, (_, at) => task(`t${at}`, [drop('ore', 10 + at)]));
    const { root } = await mountOdds({ tasks });
    root.querySelector('[data-pagination-next]').click();
    await settle();
    await harness.setProps({ tasks: tasks.slice(0, 8) });
    await settle();
    assert.equal(rowsOf(root).length, 8, 'the rows show, not an empty page');
    const live = root.querySelector('[data-gathering-odds-range]');
    assert.equal(live.textContent.trim(), '', 'no range is left that no longer holds');
  });

  it('opens the gathering tasks from the empty state when there is no task', async () => {
    const { root, opened } = await mountOdds({ tasks: [] });
    assert.equal(rowsOf(root).length, 0);
    root.querySelector(':scope .fabricate-data-table-status button').click();
    assert.deepEqual(opened, ['tasks']);
    assert.ok(!root.querySelector('[data-gathering-odds-spread]'), 'no spread without a rule');
  });

  it('spreads every enabled drop rule across the ramp, read as the engine reads its chance', async () => {
    const { root } = await mountOdds({
      tasks: [
        task('a', [drop('ore', 100), drop('gem', 3), drop('off', 50, { enabled: false })]),
        task('b', [drop('herb', 40), drop('moss', 40)]),
        // 0% sits in no band; above 100 reads 100, and an unreadable chance reads 1.
        task('c', [drop('none', 0), drop('over', 150), drop('odd', 'abc')]),
      ],
    });
    assert.equal(
      root.querySelector('[data-gathering-odds-spread]').dataset.gatheringOddsSpread,
      '6'
    );
    const bands = [...root.querySelectorAll('[data-banded-bar-percent]')].map((cell) =>
      cell.textContent.trim()
    );
    assert.deepEqual(bands, ['33%', '0%', '33%', '0%', '0%', '33%']);
    const first = root.querySelector('[data-banded-bar-row]');
    assert.ok(
      first.textContent.includes(localized(`${KEY}BandLabel`, { band: '100%', count: '2' }))
    );
  });
});
