/**
 * The task editor's Results rail for a Routed task, mounted: the draft as the player's list draws
 * it, then the shared try-out roll. Roll sends the unsaved draft to the studio's sandbox, which
 * writes nothing; the total, one chip and the line say how it went, and the Routed body names the
 * outcome and the set it awards, or says it is refused. A held roll drops when the draft moves.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  GATHERING_TASK_RESULTS_RAIL_PATH,
  GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
} from '../helpers/gatheringTaskResultsRailModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-results-rail-',
  rawModules: GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
  compiledModules: GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  componentPath: GATHERING_TASK_RESULTS_RAIL_PATH,
});

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const settle = () => new Promise((done) => setTimeout(done, 0));
const TIERS = [
  { id: 'tier-steady', name: 'Steady', success: true, dc: 0 },
  { id: 'tier-rich', name: 'Rich', success: true, dc: 5 },
  { id: 'tier-poor', name: 'Poor', success: false, dc: -5 },
];
const SYSTEM = {
  id: 's1',
  gatheringCraftingCheck: {
    enabled: true,
    routed: { rollFormula: '1d20 + @skills.nat.total', dc: 15, relativeOutcomes: TIERS },
  },
};
const draft = (extra = {}) => ({
  id: 't1',
  name: 'Fell a Tree',
  enabled: true,
  resultGroups: [
    { id: 'g1', name: 'Timber', checkOutcomeIds: ['tier-steady'], results: [] },
    { id: 'g2', name: '', checkOutcomeIds: [], results: [] },
  ],
  ...extra,
});
/** A held attempt that reached `tierId` with `total`, 14 of it from the dice, awarding `sets`. */
const reached = (tierId, total, extra = {}, sets = ['g1']) => ({
  mode: 'routed',
  check: { outcome: tierId, data: { total, dc: 15, outcomeId: tierId, diceGroups: [{ sum: 14 }] } },
  outcome: { status: 'succeeded', resultGroups: sets.map((id) => ({ id })) },
  awards: true,
  ...extra,
});
const chipState = (target) =>
  target.querySelector('[data-gathering-task-try-chip]')?.dataset.gatheringTaskTryChip ?? null;

let restoreI18n;
let requests = [];

/** Mount the rail over a studio whose sandbox answers `answer`. */
async function mountRail(answer, task = draft()) {
  requests = [];
  const studio = {
    editing: task,
    mode: 'routed',
    system: SYSTEM,
    staminaOn: false,
    nodeEconomy: null,
    components: [],
    currencyUnits: [],
    trySandbox: async (request) => {
      requests.push(request);
      return answer;
    },
  };
  const target = await harness.mount({ studio, actors: [{ id: 'a1', name: 'Krusk', img: '' }] });
  return { target, studio };
}

async function roll(target) {
  target.querySelector('[data-gathering-task-try-roll]').click();
  await settle();
  await settle();
}

describe('the Routed Results rail', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  it('draws the player row, the formula and Roll, and nothing rolled yet', async () => {
    const { target } = await mountRail(reached('tier-steady', 17));
    assert.ok(target.querySelector('[data-gathering-task-results-rail="routed"]'));
    assert.ok(target.querySelector('[data-gathering-task-preview-row]'), 'the player row');
    assert.equal(
      target.querySelector('[data-gathering-task-try-formula]').textContent.trim(),
      '1d20 + @skills.nat.total'
    );
    assert.ok(target.querySelector('[data-gathering-task-try-actor]'), 'the Preview-as picker');
    assert.ok(target.querySelector('[data-gathering-task-try-result]') === null, 'no roll yet');
  });

  it('rolls the unsaved draft and names the outcome and the set it awards', async () => {
    const { target } = await mountRail(reached('tier-steady', 17));
    await roll(target);
    assert.equal(requests.length, 1);
    assert.deepEqual(
      [requests[0].mode, requests[0].taskId, requests[0].draft.name, requests[0].actor],
      ['routed', 't1', 'Fell a Tree', null]
    );
    assert.equal(target.querySelector('[data-gathering-task-try-total]').textContent.trim(), '17');
    const chip = target.querySelector('[data-gathering-task-try-chip]');
    assert.deepEqual(
      [chip.dataset.gatheringTaskTryChip, chip.textContent.trim()],
      ['granted', localized(`${KEY}Granted`)]
    );
    const maths = target.querySelector('[data-gathering-task-try-maths]').textContent;
    assert.ok(maths.includes(`${KEY}MathsMeets`), 'the line names the band the total met');
    const status = target.querySelector('[data-gathering-task-try-status]');
    assert.equal(status.getAttribute('role'), 'status');
    assert.ok(status.textContent.includes(`${KEY}Announce`), 'the roll is said once');
    const fact = (id) => target.querySelector(`[data-gathering-task-try-fact="${id}"]`);
    assert.ok(fact('outcome').textContent.includes('Steady'));
    assert.ok(fact('awards').textContent.includes('Timber'));
    assert.ok(!fact('awards').classList.contains('is-danger'));
  });

  it('reads an outcome no set is assigned to as refused, never as awarding', async () => {
    const { target } = await mountRail(reached('tier-rich', 22));
    await roll(target);
    const chip = target.querySelector('[data-gathering-task-try-chip]');
    assert.deepEqual(
      [chip.dataset.gatheringTaskTryChip, chip.textContent.trim()],
      ['refused', localized(`${KEY}Refused`)]
    );
    const awards = target.querySelector('[data-gathering-task-try-fact="awards"]');
    assert.ok(awards.classList.contains('is-danger'), 'the award row is in danger ink');
    assert.ok(awards.textContent.includes(`${KEY}Nothing`));
    assert.ok(
      target.querySelector('[data-gathering-task-try-note]').textContent.includes('UnassignedNote')
    );
  });

  it('reads an outcome two sets share as refused', async () => {
    const task = draft();
    task.resultGroups[1].checkOutcomeIds = ['tier-steady'];
    const { target } = await mountRail(reached('tier-steady', 17), task);
    await roll(target);
    assert.equal(chipState(target), 'refused');
    assert.ok(
      target.querySelector('[data-gathering-task-try-note]').textContent.includes('SharedNote')
    );
  });

  it('reads a failing outcome as failed, with what the engine awarded', async () => {
    const answer = reached('tier-poor', 9, {
      outcome: { status: 'failed', resultGroups: [{ id: 'g2' }] },
    });
    const { target } = await mountRail(answer);
    await roll(target);
    assert.equal(chipState(target), 'failed');
    const awards = target.querySelector('[data-gathering-task-try-fact="awards"]');
    assert.ok(awards.textContent.includes('Results.UnnamedSet'), 'the unnamed set, by its label');
  });

  it('drops a held roll once the draft moves', async () => {
    const { target, studio } = await mountRail(reached('tier-steady', 17));
    await roll(target);
    assert.ok(target.querySelector('[data-gathering-task-try-result]'));
    await harness.setProps({ studio: { ...studio, editing: draft({ name: 'Renamed' }) } });
    await settle();
    assert.ok(target.querySelector('[data-gathering-task-try-result]') === null);
  });

  it('never reads Granted unless the engine says the attempt succeeded and awards', async () => {
    const { target } = await mountRail(reached('tier-steady', 17, { awards: false }));
    await roll(target);
    assert.equal(chipState(target), 'failed');
    const awards = target.querySelector('[data-gathering-task-try-fact="awards"]');
    assert.ok(awards.textContent.includes(`${KEY}Nothing`));
  });

  it("says a player's start refuses a draft, in the engine's words, with no total", async () => {
    const answer = { refusal: 'start', code: 'TASK_MISCONFIGURED', message: 'No gold to pay.' };
    const { target } = await mountRail(answer);
    await roll(target);
    const refusal = target.querySelector('[data-gathering-task-try-refusal]').textContent;
    assert.ok(refusal.includes(`${KEY}StartRefused`) && refusal.includes('No gold to pay.'));
    assert.ok(chipState(target) === null, 'no chip, so nothing reads Granted');
    const status = target.querySelector('[data-gathering-task-try-status]').textContent;
    assert.ok(status.includes(`${KEY}StartRefused`), 'the refusal is said too');
  });

  it('says why when the pipeline refuses before any total', async () => {
    const { target } = await mountRail({ refusal: 'refused', message: 'No formula.' });
    await roll(target);
    const refusal = target.querySelector('[data-gathering-task-try-refusal]').textContent;
    assert.ok(refusal.includes(`${KEY}NotRolled`) && refusal.includes('No formula.'));
  });

  it('says why nothing was rolled when the engine is not ready', async () => {
    const { target } = await mountRail({ refusal: 'engine' });
    await roll(target);
    const refusal = target.querySelector('[data-gathering-task-try-refusal]');
    assert.ok(refusal.textContent.includes(`${KEY}NoEngine`));
    assert.ok(target.querySelector('[data-gathering-task-try-result]') === null);
  });
});
