/**
 * A Progressive task's rail, mounted: its award steps listed before a roll as a numbered list, each
 * with its component's picture, DC and the total that reaches it, read from the shared stage
 * table, then the same rows with the state the rail's sandbox roll reads for each, one cut where
 * the total ran out, and each complication's trigger and state; a long component name whole; an
 * attempt an event failed with nothing Granted; complications switched off; a held roll dropped
 * when a step component's DC changes; and why nothing can be rolled with no step or a step with no
 * usable DC, before a roll and after one.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  PROGRESSIVE_STAGE_TABLE,
  sandboxReading,
  stageComponents,
  stageResults,
} from '../fixtures/progressiveGatheringStageTable.js';
import { authoredComplication } from '../helpers/complicationFixtures.js';
import {
  GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  GATHERING_TASK_RESULTS_RAIL_PATH,
  GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
} from '../helpers/gatheringTaskResultsRailModules.js';
import { installKeyedI18n, localizedIn, mentions } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-progressive-rail-',
  rawModules: GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
  compiledModules: GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  componentPath: GATHERING_TASK_RESULTS_RAIL_PATH,
});

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const LONG = 'Moonlit Frostcap Mushroom of the Northern Ridge, Gathered at Dawn';
const settle = () => new Promise((done) => setTimeout(done, 0));

const draft = (results) => ({
  id: 't1',
  name: 'Hunt',
  enabled: true,
  resultGroups: [{ id: 'steps', name: 'Steps', results }],
});
const systemFor = (award) => ({
  id: 's1',
  gatheringCraftingCheck: { enabled: true, progressive: { rollFormula: '1d20', ...award } },
});
const REFUSED_STEP = 'Award step c1 has no difficulty of at least 1 to spend.';
/**
 * The sandbox's answer for a row, in the shape `gathering-progressive-stage-table.test.js` pins on
 * the real sandbox: the report its draft roll reads, or the start gate's refusal, with no roll.
 */
function answerFor(row, extra = {}) {
  if (row.refused) return { refusal: 'start', code: row.refused, message: REFUSED_STEP };
  const check = { value: row.total, data: { total: row.total, formula: '1d20' } };
  const meta = sandboxReading(row).meta;
  const checkResult = { value: row.total, resolutionMeta: { ...meta, ...extra } };
  return {
    mode: 'progressive',
    outcome: { status: 'succeeded', checkResult },
    check,
    firedIds: [],
  };
}

let restoreI18n;

function studioFor({ results, components, award = {}, answer = null, rules = {} }) {
  return {
    editing: draft(results),
    editorTab: 'results',
    mode: 'progressive',
    system: systemFor(award),
    rules,
    systemConfig: { events: [] },
    staminaOn: false,
    nodeEconomy: null,
    components,
    currencyUnits: [],
    trySandbox: async () => answer,
  };
}

const mountRail = (options) => harness.mount({ studio: studioFor(options), actors: [] });

const mountRow = (row, extra = {}) =>
  mountRail({
    results: stageResults(row),
    components: stageComponents(row),
    award: row.award,
    answer: answerFor(row, extra),
  });

async function roll(target) {
  target.querySelector('[data-gathering-task-try-roll]').click();
  await settle();
  await settle();
}

const steps = (target) => [...target.querySelectorAll('[data-gathering-task-ladder-step]')];
const threshold = (step) => step.querySelector(':scope [data-gathering-task-ladder-threshold]');

describe("a Progressive task's rail, row by row from the shared stage table", () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  for (const row of PROGRESSIVE_STAGE_TABLE) {
    it(`${row.id}: the thresholds before a roll, and the states after one`, async () => {
      const target = await mountRow(row);
      const before = steps(target);
      assert.equal(before.length, row.costs.length, 'one row per step, none dropped');
      for (const [index, step] of before.entries()) {
        const expected = row.thresholds[index];
        const drawn = threshold(step);
        if (expected === null) {
          assert.ok(!drawn, `${row.id} step ${index + 1} has no threshold`);
          assert.ok(step.querySelector(':scope [data-gathering-task-ladder-no-dc]'));
        } else {
          assert.ok(drawn && mentions(drawn.textContent, `${KEY}StepReachedAt`));
          assert.equal(localizedIn(drawn.textContent)[0].data.threshold, String(expected));
        }
        assert.ok(!step.dataset.gatheringTaskLadderStepState, 'no state before a roll');
      }
      const blocked = target.querySelector('[data-gathering-task-ladder-blocked]');
      assert.equal(Boolean(blocked), Boolean(row.refused), 'a step no total can spend says so');
      await roll(target);
      if (row.refused) {
        // The start gate refuses it before any roll: the shared refusal, naming the step.
        const refusal = target.querySelector('[data-gathering-task-try-refusal]');
        assert.ok(refusal && mentions(refusal.textContent, `${KEY}StartRefused`));
        assert.equal(localizedIn(refusal.textContent)[0].data.message, REFUSED_STEP);
        assert.ok(!target.querySelector('[data-gathering-task-try-total]'), 'nothing is rolled');
        assert.ok(!target.querySelector('[data-gathering-task-ladder-cut]'));
        return;
      }
      const after = steps(target);
      const expected = sandboxReading(row).states;
      assert.equal(after.length, row.costs.length, 'the same rows, not a second list');
      assert.equal(target.querySelectorAll('[data-gathering-task-ladder-steps]').length, 1);
      assert.deepEqual(
        after.map((step) => step.dataset.gatheringTaskLadderStepState ?? null),
        expected,
        'the states, in authored order'
      );
      const cut = target.querySelector('[data-gathering-task-ladder-cut]');
      const first = expected.indexOf('notReached');
      assert.equal(
        Number(cut.dataset.gatheringTaskLadderCut),
        first === -1 ? expected.length : first
      );
      assert.ok(!cut.closest('li'), 'the cut is not a list item');
      assert.deepEqual(
        [...target.querySelectorAll('[data-gathering-task-ladder-rank]')].map(
          (item) => item.dataset.gatheringTaskLadderRank
        ),
        row.costs.map((_, index) => String(index + 1)),
        'each step ranked as the editor ranks it, on across the cut'
      );
    });
  }
});

describe("a Progressive task's rail", () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  it('draws a long component name whole, and marks Granted and Not reached apart', async () => {
    const row = PROGRESSIVE_STAGE_TABLE.find((entry) => entry.id === 'exceed-all');
    const components = stageComponents(row);
    components[0].name = LONG;
    const target = await mountRail({
      results: stageResults(row),
      components,
      award: row.award,
      answer: answerFor(row),
    });
    await roll(target);
    const [granted, missed] = steps(target);
    const name = granted.querySelector(':scope .fabricate-list-row-name');
    assert.equal(name.textContent.trim(), LONG, 'the whole name');
    assert.ok(!granted.classList.contains('is-truncated'), 'a name wraps, never cut');
    assert.ok(granted.classList.contains('is-positive'));
    assert.ok(missed.classList.contains('is-muted'));
    const words = [granted, missed].map(
      (step) => step.querySelector(':scope [data-gathering-task-ladder-state]').textContent
    );
    assert.ok(mentions(words[0], `${KEY}Granted`));
    assert.ok(mentions(words[1], `${KEY}StepNotReached`));
    assert.notEqual(
      granted.querySelector(':scope .fabricate-list-row-leading i').className,
      missed.querySelector(':scope .fabricate-list-row-leading i').className,
      'each state its own glyph'
    );
  });

  it('reads an attempt an event failed: no row Granted, covered rows Reached', async () => {
    const row = PROGRESSIVE_STAGE_TABLE.find((entry) => entry.id === 'equal-all');
    const target = await mountRow(row, { voidedBy: 'event' });
    await roll(target);
    const states = steps(target).map((step) => step.dataset.gatheringTaskLadderStepState);
    assert.deepEqual(states, ['reached', 'reached', 'reached', 'notReached']);
    assert.ok(!target.querySelector('[data-gathering-task-ladder-step-state="granted"]'));
    assert.equal(
      target.querySelector('[data-gathering-task-try-chip]').dataset.gatheringTaskTryChip,
      'failed'
    );
    assert.ok(
      mentions(
        target.querySelector('[data-gathering-task-ladder-note]').textContent,
        `${KEY}ProgressiveVoided`
      )
    );
  });

  it('draws each complication under its step with its state on this roll', async () => {
    const row = PROGRESSIVE_STAGE_TABLE.find((entry) => entry.id === 'exceed-all');
    const spoiled = authoredComplication({
      id: 'spoiled',
      name: 'Spoiled in the taking',
      when: { stageAwarded: true },
      activity: 'gathering',
    });
    const lost = authoredComplication({
      id: 'lost',
      name: 'Lost',
      when: { stageMissed: true },
      activity: 'gathering',
    });
    const components = stageComponents(row, { complications: [spoiled, lost] });
    const target = await mountRail({
      results: stageResults(row),
      components,
      award: row.award,
      answer: answerFor(row),
    });
    const unrolled = target.querySelectorAll('[data-gathering-task-ladder-complication]');
    assert.equal(unrolled.length, 6, 'listed before a roll');
    assert.ok(!target.querySelector('[data-gathering-task-ladder-complication-state]'));
    await roll(target);
    const stateOf = (step, id) =>
      target.querySelector(
        `[data-gathering-task-ladder-step="${step}"] [data-gathering-task-ladder-complication="${id}"]`
      ).dataset.gatheringTaskLadderComplicationState;
    assert.deepEqual(
      ['s1', 's2'].map((step) => [stateOf(step, 'spoiled'), stateOf(step, 'lost')]),
      [
        ['fires', 'clear'],
        ['clear', 'fires'],
      ]
    );
  });

  it('says why nothing can be rolled for a task with no step', async () => {
    const target = await mountRail({ results: [], components: [] });
    const blocked = target.querySelector('[data-gathering-task-ladder-blocked]');
    assert.ok(blocked && mentions(blocked.textContent, `${KEY}ProgressiveNoSteps`));
    assert.equal(steps(target).length, 0);
  });

  it('says how the total is spent under the award card', async () => {
    const row = PROGRESSIVE_STAGE_TABLE.find((entry) => entry.id === 'equal-highest');
    const target = await mountRow(row);
    const note = target.querySelector('[data-gathering-task-ladder-note]');
    assert.ok(mentions(note.textContent, `${KEY}ProgressiveAwardHighest`));
  });
  it("draws each step's picture, the house fallback for a step with none, beside its state", async () => {
    const row = PROGRESSIVE_STAGE_TABLE.find((entry) => entry.id === 'exceed-all');
    const components = stageComponents(row);
    components[0].img = 'icons/herbs/frostcap.webp';
    const target = await mountRail({
      results: stageResults(row),
      components,
      award: row.award,
      answer: answerFor(row),
    });
    const pictures = () =>
      [...target.querySelectorAll(':scope [data-gathering-task-ladder-picture] img')].map((img) =>
        img.getAttribute('src')
      );
    const fallback = 'icons/sundries/documents/blueprint-recipe-alchemical.webp';
    assert.deepEqual(pictures(), ['icons/herbs/frostcap.webp', fallback, fallback]);
    await roll(target);
    assert.deepEqual(pictures(), ['icons/herbs/frostcap.webp', fallback, fallback]);
    const [first] = steps(target);
    const lead = first.querySelector(':scope .fabricate-list-row-leading');
    assert.ok(lead.querySelector('i'), 'the state glyph stays');
    assert.ok(lead.querySelector('[data-gathering-task-ladder-picture]'), 'beside the picture');
  });

  it("words each complication's trigger before a roll and after one", async () => {
    const row = PROGRESSIVE_STAGE_TABLE.find((entry) => entry.id === 'exceed-all');
    const spoiled = authoredComplication({
      id: 'spoiled',
      name: 'Spoiled',
      when: { stageAwarded: true },
      activity: 'gathering',
    });
    const components = stageComponents(row, { complications: [spoiled] });
    const target = await mountRail({
      results: stageResults(row),
      components,
      award: row.award,
      answer: answerFor(row),
    });
    const triggers = () => [
      ...target.querySelectorAll('[data-gathering-task-ladder-complication-trigger]'),
    ];
    const summary = 'FABRICATE.Admin.Manager.Component.Complications.Summary.';
    assert.equal(triggers().length, 3);
    assert.ok(triggers().every((entry) => mentions(entry.textContent, `${summary}StageAwarded`)));
    await roll(target);
    assert.equal(triggers().length, 3, 'the trigger stays after a roll');
  });

  it('reads no complication state while the rules switch them off, and says so once', async () => {
    const row = PROGRESSIVE_STAGE_TABLE.find((entry) => entry.id === 'exceed-all');
    const spoiled = authoredComplication({
      id: 'spoiled',
      name: 'Spoiled',
      when: { stageAwarded: true },
      activity: 'gathering',
    });
    const target = await mountRail({
      results: stageResults(row),
      components: stageComponents(row, { complications: [spoiled] }),
      award: row.award,
      answer: answerFor(row),
      rules: { progressiveComplications: false },
    });
    const off = `${KEY}ProgressiveComplicationsOff`;
    const note = () => target.querySelector('[data-gathering-task-ladder-note]').textContent;
    assert.ok(mentions(note(), off), 'before a roll');
    await roll(target);
    assert.ok(!target.querySelector('[data-gathering-task-ladder-complication-state]'));
    assert.ok(!target.textContent.includes(`${KEY}ComplicationClear`), 'never Clear');
    assert.equal(localizedIn(note()).filter((entry) => entry.key === off).length, 1, 'once');
  });

  it('counts a Partial step apart, and says the award rule only before a roll', async () => {
    const row = PROGRESSIVE_STAGE_TABLE.find((entry) => entry.id === 'partial');
    const target = await mountRow(row);
    const note = () => target.querySelector('[data-gathering-task-ladder-note]').textContent;
    assert.ok(mentions(note(), `${KEY}ProgressiveAwardPartial`));
    await roll(target);
    const count = localizedIn(note()).find(
      (entry) => entry.key === `${KEY}ProgressiveGrantedPartialCount`
    );
    assert.deepEqual(count.data, { granted: '1', partial: '1', steps: '3' });
    assert.ok(!mentions(note(), `${KEY}ProgressiveAwardPartial`), 'the rule is not repeated');
    const status = target.querySelector('[data-gathering-task-try-status]').textContent;
    assert.ok(mentions(status, `${KEY}ProgressiveStoppedBefore`), 'the live region says where');
  });

  it("drops the held roll when a step component's DC changes", async () => {
    const row = PROGRESSIVE_STAGE_TABLE.find((entry) => entry.id === 'exceed-all');
    const options = {
      results: stageResults(row),
      components: stageComponents(row),
      award: row.award,
      answer: answerFor(row),
    };
    const target = await mountRail(options);
    await roll(target);
    assert.ok(target.querySelector('[data-gathering-task-ladder-cut]'));
    const components = stageComponents(row);
    components[1].difficulty = 2;
    await harness.setProps({ studio: studioFor({ ...options, components }) });
    await settle();
    assert.ok(!target.querySelector('[data-gathering-task-ladder-cut]'), 'the roll is dropped');
    assert.ok(!target.querySelector('[data-gathering-task-ladder-step-state]'));
  });
});
