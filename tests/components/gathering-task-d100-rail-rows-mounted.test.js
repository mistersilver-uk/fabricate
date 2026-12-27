/**
 * A d100 task's rail rows, mounted: one row per drop rule, its whole name, chance and meter,
 * joined after a roll by its verdict and the face it hits on; why a sure rule tops out below
 * 100; a roll with no rule on said aloud; and the Failure tab leading with what a failure does,
 * then the failed-attempt card, a forced tie's own chance, and a tie to a switched-off event
 * still listed.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  GATHERING_TASK_RESULTS_RAIL_PATH,
  GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
} from '../helpers/gatheringTaskResultsRailModules.js';
import { installKeyedI18n, mentions } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-d100-rail-rows-',
  rawModules: GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
  compiledModules: GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  componentPath: GATHERING_TASK_RESULTS_RAIL_PATH,
});

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const LONG = 'Moonlit Frostcap Mushroom of the Northern Ridge, Gathered at Dawn';
const settle = () => new Promise((done) => setTimeout(done, 0));
const SYSTEM = {
  id: 's1',
  gatheringCraftingCheck: { enabled: true, d100: { failureRule: 'natural1' } },
};
const COMPONENTS = [
  { id: 'cap', name: LONG, img: '' },
  { id: 'root', name: 'Bitterroot', img: '' },
];
const EVENTS = [
  { id: 'pack', name: 'Balehound Pack', dropRate: 20 },
  { id: 'squall', name: 'Squall', dropRate: 10, enabled: false },
];
const draft = (dropRows) => ({
  id: 't1',
  name: 'Hunt',
  enabled: true,
  dropRows,
  resultGroups: [{ id: 'f', role: 'failure', results: [] }],
  failureEvents: [
    { id: 'tie-pack', eventId: 'pack', mode: 'forced' },
    { id: 'tie-squall', eventId: 'squall', mode: 'chance', value: 10 },
  ],
});
const RULES = [
  { id: 'a', componentId: 'cap', quantity: 1, dropRate: 100, enabled: true },
  { id: 'b', componentId: 'root', quantity: 1, dropRate: 40, enabled: true },
];
const settled = (id, rank, componentId, rate, dropped) => ({
  id,
  componentId,
  dropRate: rate,
  finalDropRate: rate,
  modifier: 0,
  threshold: 101 - rate,
  dropped,
  resultRowId: `${id}:${rank}`,
});
const thrown = (face, rows) => ({
  mode: 'd100',
  outcome: {
    status: 'succeeded',
    resultGroups: [],
    checkResult: {
      provider: 'd100',
      roll: face,
      itemRows: rows,
      items: rows.filter((r) => r.dropped),
    },
  },
  awards: true,
});

let restoreI18n;

function mountRail(answer, { tab = 'results', dropRows = RULES } = {}) {
  const studio = {
    editing: draft(dropRows),
    editorTab: tab,
    mode: 'd100',
    system: SYSTEM,
    rules: {},
    systemConfig: { events: EVENTS },
    staminaOn: false,
    nodeEconomy: null,
    components: COMPONENTS,
    currencyUnits: [],
    trySandbox: async () => answer,
  };
  return harness.mount({ studio, actors: [] });
}

async function roll(target) {
  target.querySelector('[data-gathering-task-try-roll]').click();
  await settle();
  await settle();
}

const rows = (target) => [...target.querySelectorAll(':scope [data-gathering-task-chance]')];

describe("a d100 task's rule rows", () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  it('draws one row per rule, its whole name, chance and meter, and why a sure rule reads 99', async () => {
    const target = await mountRail(null);
    const drawn = rows(target);
    assert.equal(drawn.length, 2);
    const name = drawn[0].querySelector(':scope .fabricate-list-row-name');
    assert.equal(name.textContent.trim(), LONG, 'the whole name');
    assert.ok(!drawn[0].classList.contains('is-truncated'), 'a name wraps, never cut');
    assert.equal(
      drawn[0].querySelector(':scope [role="meter"]').getAttribute('aria-valuenow'),
      '99'
    );
    const cap = target.querySelector('[data-gathering-task-chances-cap]');
    assert.ok(cap && mentions(cap.textContent, `${KEY}CapNatural1`));
  });

  it('gives no cap when no rule reaches it', async () => {
    const target = await mountRail(null, { dropRows: RULES.slice(1) });
    assert.equal(rows(target).length, 1);
    assert.ok(!target.querySelector('[data-gathering-task-chances-cap]'));
  });

  it('joins each verdict and the face it hits on to its own row, in one list', async () => {
    const target = await mountRail(
      thrown(70, [settled('a', 0, 'cap', 100, true), settled('b', 1, 'root', 40, true)])
    );
    await roll(target);
    const drawn = rows(target);
    assert.equal(drawn.length, 2, 'no second list of the rules');
    assert.equal(target.querySelectorAll('[data-gathering-task-d100-rules]').length, 1);
    for (const entry of drawn) {
      assert.ok(
        entry.querySelector(':scope [data-gathering-task-try-verdict]'),
        entry.dataset.gatheringTaskChance
      );
      assert.ok(entry.querySelector(':scope [role="meter"]'));
    }
    const needs = drawn.map(
      (entry) => entry.querySelector(':scope [data-gathering-task-try-needs]').textContent
    );
    assert.ok(needs.every((each) => mentions(each, `${KEY}HitsOn`)));
  });

  it('says a roll with no rule on finds nothing, and draws the empty list again', async () => {
    const empty = thrown(null, []);
    empty.outcome.checkResult.roll = null;
    const target = await mountRail(empty, { dropRows: [] });
    await roll(target);
    const status = target.querySelector('[data-gathering-task-try-status]').textContent;
    assert.ok(mentions(status, `${KEY}NoRules`), 'the press is answered aloud');
    assert.ok(target.querySelector('[data-gathering-task-no-rules]'), 'the empty list is drawn');
  });
});

describe("a d100 task's Failure rail, in order", () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  it('leads with what a failure does, and puts the failed-attempt card last', async () => {
    const target = await mountRail(null, { tab: 'failure' });
    const failure = target.querySelector('[data-gathering-task-failure-rail]');
    const card = target.querySelector('[data-gathering-task-failed-card]');
    assert.ok(failure && card);
    assert.ok(
      failure.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING,
      'the failed-attempt card follows the failure reading'
    );
    assert.ok(
      target.querySelector('[data-gathering-task-preview-card]') === null,
      "the failed-attempt card takes the player row's place"
    );
  });

  it("reads a forced tie with its own chance, and a switched-off event's tie as off", async () => {
    const target = await mountRail(null, { tab: 'failure' });
    const tie = (id) => target.querySelector(`[data-gathering-task-failure-tie="${id}"]`);
    assert.ok(mentions(tie('tie-pack').textContent, `${KEY}TieAlways`));
    assert.ok(mentions(tie('tie-squall').textContent, `${KEY}TieOff`), 'listed, and said off');
    assert.ok(mentions(target.textContent, `${KEY}TiePlace`));
  });
});
