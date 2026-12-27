/**
 * A Progressive task's rail, mounted: its award steps listed before a roll with each DC and the
 * total that reaches it, read from the shared stage table, then the same rows with the state the
 * engine's report gives each, one cut where the total ran out, and each complication's state; a
 * long component name whole; an attempt an event failed with nothing Granted; and why nothing can
 * be rolled with no step or a step with no usable DC.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  PROGRESSIVE_STAGE_TABLE,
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
/** The sandbox's answer for a row: the engine's report, or its refusal with the total it drew. */
function answerFor(row, extra = {}) {
  const check = { value: row.total, data: { total: row.total, formula: '1d20' } };
  if (row.meta === null) {
    return { refusal: 'task-misconfigured-outcome', outcome: null, check, message: 'refused' };
  }
  const checkResult = { value: row.total, resolutionMeta: { ...row.meta, ...extra } };
  return {
    mode: 'progressive',
    outcome: { status: 'succeeded', checkResult },
    check,
    firedIds: [],
  };
}

let restoreI18n;

function mountRail({ results, components, award = {}, answer = null, rules = {} }) {
  const studio = {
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
  return harness.mount({ studio, actors: [] });
}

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
      assert.equal(
        Boolean(target.querySelector('[data-gathering-task-ladder-blocked]')),
        row.meta === null,
        'a step no total can spend says so before a roll'
      );
      await roll(target);
      const after = steps(target);
      assert.equal(after.length, row.costs.length, 'the same rows, not a second list');
      assert.equal(target.querySelectorAll('[data-gathering-task-ladder-steps]').length, 1);
      assert.deepEqual(
        after.map((step) => step.dataset.gatheringTaskLadderStepState ?? null),
        row.states
      );
      const cut = target.querySelector('[data-gathering-task-ladder-cut]');
      if (row.meta === null) {
        assert.ok(!cut, 'a refused roll draws no cut');
        assert.equal(
          target.querySelector('[data-gathering-task-try-chip]').dataset.gatheringTaskTryChip,
          'refused'
        );
      } else {
        const first = row.states.indexOf('notReached');
        assert.equal(
          Number(cut.dataset.gatheringTaskLadderCut),
          first === -1 ? row.states.length : first
        );
      }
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
});
