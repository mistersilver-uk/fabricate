/**
 * A d100 task's rail, mounted. On Drops: the player row, the shared roll with the formula `1d100`,
 * the rules' authored chances before a roll, and after it the face as the total, each rule's
 * chance for the picked character, the rules hit and the hits granted apart, and why a failed
 * attempt fails. On Failure: what a failed attempt does, with nothing rolled.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  GATHERING_TASK_RESULTS_RAIL_PATH,
  GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
} from '../helpers/gatheringTaskResultsRailModules.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-d100-rail-',
  rawModules: GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
  compiledModules: GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  componentPath: GATHERING_TASK_RESULTS_RAIL_PATH,
});

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const settle = () => new Promise((done) => setTimeout(done, 0));
const SYSTEM = {
  id: 's1',
  gatheringCraftingCheck: { enabled: true, d100: { failureRule: 'natural1' } },
};
const COMPONENTS = [
  { id: 'hide', name: 'Balehound Hide', img: '' },
  { id: 'root', name: 'Bitterroot', img: '' },
];
const draft = () => ({
  id: 't1',
  name: 'Hunt a Balehound',
  enabled: true,
  dropRows: [
    { id: 'a', componentId: 'hide', quantity: 1, dropRate: 90, enabled: true },
    { id: 'b', componentId: 'root', quantity: 1, dropRate: 40, enabled: true },
  ],
  resultGroups: [{ id: 'f', role: 'failure', results: [{ componentId: 'root', quantity: 2 }] }],
  failureEvents: [{ id: 'tie', eventId: 'pack', mode: 'chance', value: 25 }],
});
/** The engine's settled row `id` at `rank`: its authored and final chance, dropped or not. */
const row = (id, rank, componentId, rate, dropped, extra = {}) => ({
  id,
  componentId,
  dropRate: rate,
  finalDropRate: rate,
  modifier: 0,
  threshold: 101 - rate,
  dropped,
  resultRowId: `${id}:${rank}`,
  ...extra,
});
/** An attempt whose face is `face`, its rows `rows`, granting `kept`. */
const thrown = (face, rows, kept, extra = {}) => ({
  mode: 'd100',
  check: null,
  outcome: {
    status: 'succeeded',
    resultGroups: [],
    checkResult: {
      provider: 'd100',
      roll: face,
      itemRows: rows,
      items: rows.filter((entry) => kept.includes(entry.id)),
    },
  },
  awards: true,
  ...extra,
});

let restoreI18n;
let requests = [];

async function mountRail(answer, { tab = 'results', rules = {} } = {}) {
  requests = [];
  const studio = {
    editing: draft(),
    editorTab: tab,
    mode: 'd100',
    system: SYSTEM,
    rules,
    systemConfig: { events: [{ id: 'pack', name: 'Balehound Pack', dropRate: 20 }] },
    staminaOn: false,
    nodeEconomy: null,
    components: COMPONENTS,
    currencyUnits: [],
    trySandbox: async (request) => {
      requests.push(request);
      return answer;
    },
  };
  return harness.mount({ studio, actors: [{ id: 'a1', name: 'Krusk', img: '' }] });
}

async function roll(target) {
  target.querySelector('[data-gathering-task-try-roll]').click();
  await settle();
  await settle();
}

const verdicts = (target) =>
  [...target.querySelectorAll('[data-gathering-task-try-rule]')].map(
    (entry) => entry.dataset.gatheringTaskTryRule
  );
/** Each rule's chance, as its row's meter reads it. */
const chances = (target) =>
  [...target.querySelectorAll(':scope [data-gathering-task-chance] [role="meter"]')].map((meter) =>
    Number(meter.getAttribute('aria-valuenow'))
  );

describe("a d100 task's Drops rail", () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  it('draws the player row, the d100 and Roll, and the authored chances before a roll', async () => {
    const target = await mountRail(null);
    assert.ok(target.querySelector('[data-gathering-task-results-rail="d100"]'));
    assert.ok(target.querySelector('[data-gathering-task-preview-row]'), 'the player row');
    assert.equal(
      target.querySelector('[data-gathering-task-try-formula]').textContent.trim(),
      '1d100'
    );
    assert.deepEqual(chances(target), [90, 40]);
    const caption = target.querySelector('[data-gathering-task-chances-caption]');
    assert.ok(mentions(caption.textContent, `${KEY}ChancesUnrolled`));
    assert.ok(target.querySelector('[data-gathering-task-failure-rail]') === null);
  });

  it('reads the face as the total, and hits and grants apart, for the picked character', async () => {
    const rows = [
      row('a', 0, 'hide', 90, true, { finalDropRate: 95 }),
      row('b', 1, 'root', 40, true),
    ];
    const target = await mountRail(thrown(70, rows, ['a']));
    await roll(target);
    assert.equal(requests[0].mode, 'd100');
    assert.equal(target.querySelector('[data-gathering-task-try-total]').textContent.trim(), '70');
    const chip = target.querySelector('[data-gathering-task-try-chip]');
    assert.deepEqual(
      [chip.dataset.gatheringTaskTryChip, chip.textContent.trim()],
      ['granted', localized(`${KEY}Granted`)]
    );
    assert.ok(
      mentions(
        target.querySelector('[data-gathering-task-try-maths]').textContent,
        `${KEY}MathsD100`
      )
    );
    assert.deepEqual(verdicts(target), ['granted', 'unkept']);
    assert.deepEqual(chances(target), [95, 40], "the engine's chance, not the authored one");
    const note = target.querySelector('[data-gathering-task-try-note]').textContent;
    assert.ok(mentions(note, `${KEY}D100Unkept`));
    const status = target.querySelector('[data-gathering-task-try-status]').textContent;
    assert.ok(mentions(status, `${KEY}D100Summary`), 'the roll is said in one sentence');
  });

  it('says why a failed roll fails, and reads no rule', async () => {
    const rows = [row('a', 0, 'hide', 90, false), row('b', 1, 'root', 40, false)];
    const answer = thrown(1, rows, []);
    answer.outcome.status = 'failed';
    answer.outcome.checkResult.failedBy = { rule: 'natural1', below: 2, face: 1 };
    answer.awards = false;
    const target = await mountRail(answer);
    await roll(target);
    assert.equal(
      target.querySelector('[data-gathering-task-try-chip]').dataset.gatheringTaskTryChip,
      'failed'
    );
    assert.deepEqual(verdicts(target), [], 'no rule is read on a failure');
    const note = target.querySelector('[data-gathering-task-try-note]').textContent;
    assert.ok(mentions(note, `${KEY}D100FailedNatural1`));
  });
});

describe("a d100 task's Failure rail", () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  it('says what a failed attempt does, and rolls nothing', async () => {
    const target = await mountRail(null, { tab: 'failure' });
    const rail = target.querySelector('[data-gathering-task-rail-tab="failure"]');
    assert.ok(rail, 'the rail is on its Failure reading');
    assert.ok(rail.querySelector('[data-gathering-task-try]') === null, 'no roll');
    const fact = (id) => rail.querySelector(`[data-gathering-task-failure-fact="${id}"]`);
    assert.ok(mentions(fact('fails').textContent, `${KEY}FailsNatural1`));
    const awards = fact('awards').textContent;
    assert.ok(mentions(awards, `${KEY}ResultAmount`), 'the Failure set the policy lets it award');
    assert.ok(awards.includes('Bitterroot'));
    const tie = rail.querySelector('[data-gathering-task-failure-tie="tie"]');
    assert.ok(tie.textContent.includes('Balehound Pack'));
    assert.ok(mentions(tie.textContent, `${KEY}TieChance`));
  });

  it('draws the roll on a Failure tab its system no longer draws', async () => {
    const target = await mountRail(null, { tab: 'failure' });
    await harness.setProps({
      studio: {
        editing: draft(),
        editorTab: 'failure',
        mode: 'd100',
        system: { id: 's1', gatheringCraftingCheck: { enabled: true, d100: {} } },
        rules: {},
        systemConfig: { events: [] },
        components: COMPONENTS,
        currencyUnits: [],
        trySandbox: async () => null,
      },
    });
    await settle();
    assert.ok(target.querySelector('[data-gathering-task-rail-tab="results"]'));
    assert.ok(target.querySelector('[data-gathering-task-try]'), 'Drops is shown, with its roll');
  });
});
