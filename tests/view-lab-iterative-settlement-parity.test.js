/**
 * The lab's iterative step-end settlement against the engine's: scripted presses through
 * `applyAttempt` and through the real `takeAction` command, compared after every press (issue 3170).
 * Awards are not compared, because the lab never awards; `latchToolBreak` and `toolBreakOwed` are
 * out of scope, because the routed check has no triggers; a rest ending is not modelled by the lab.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Recipe } from '../src/models/Recipe.js';

import { byCodePoint } from './helpers/codePointOrder.js';
import { iterativeCommandWorld } from './helpers/iterativeCommandWorld.js';
import { seedIterativeState } from './view-lab/world/labIterative.js';
import { workpieceCircumstances } from './view-lab/world/labIterativeCircumstances.js';
import {
  applyAttempt,
  iterativeFixtureCommand,
  WORKPIECE_CHECK,
} from './view-lab/world/labIterativeRuns.js';

const NOW = 5000;
const DAY = 86_400;
const HIT = 14;
const MISS = 7;
const ROUTED = Object.freeze({ ...WORKPIECE_CHECK, checkBreakage: { triggers: [] } });
const RESULTS = ['iw-longsword', 'iw-blade-blank', 'iw-spearhead', 'iw-slag'];

/** The library and recipes the lab seeds for `state`. */
function labFixture(state) {
  const content = { systems: [], recipes: [], components: [] };
  seedIterativeState(content, state);
  const recipes = new Map(content.recipes.map((entry) => [entry.id, entry]));
  return { library: content.systems.at(-1).iterative, recipes };
}

/** An engine world and a lab container seeded from the engine's own started run. */
async function pair({ state = 'workpiece', recipeId, edit = (lib) => lib, stocks = {} }) {
  const fixture = labFixture(state);
  const held = { 'iw-iron-bar': 2, ...Object.fromEntries(RESULTS.map((id) => [id, 0])), ...stocks };
  const world = iterativeCommandWorld({
    library: edit(fixture.library),
    routed: ROUTED,
    ore: 0,
    stocks: held,
  });
  world.recipe = new Recipe({ ...fixture.recipes.get(recipeId), craftingSystemId: 'forge' });
  world.setWorldTime(NOW);
  const started = await world.start();
  assert.equal(started.success, true, `${recipeId} starts: ${JSON.stringify(started)}`);
  const container = { active: { [world.runId]: structuredClone(world.run()) }, history: [] };
  const items = Object.entries(stocks).map(([id, quantity]) => ({
    id: `item-${id}-0`,
    system: { quantity },
  }));
  return { world, container, labActor: { items }, presses: 0 };
}

const labRun = ({ container, world }) =>
  container.active[world.runId] ?? container.history.find((run) => run.id === world.runId);

const results = (step) =>
  (step.createdResults ?? [])
    .map((entry) => [entry.componentId ?? entry.name, entry.quantity])
    .sort((a, b) => byCodePoint(String(a[0]), String(b[0])));

/** What a settlement decides about a run, wherever its container holds it. */
function settlementView({ active = {}, history = [] }, runId) {
  const run = active[runId] ?? history.find((entry) => entry.id === runId);
  return {
    where: active[runId] ? 'active' : run ? 'history' : 'none',
    status: run?.status,
    currentStepIndex: run?.currentStepIndex,
    finishedAt: run?.finishedAt ?? null,
    terms: Boolean(run?.termsSnapshot),
    steps: (run?.steps ?? []).map((step) => ({
      status: step.status,
      failureReason: step.failureReason ?? null,
      completedAt: step.completedAt ?? null,
      startedAt: step.startedAt ?? null,
      iterative: step.iterative ?? null,
      createdResults: results(step),
    })),
  };
}

const replyView = (reply) => ({
  success: reply.success,
  reason: reply.reason ?? null,
  attempt: reply.iterative?.attempt ?? null,
  stepEnd: reply.iterative?.stepEnd ?? null,
  rest: reply.iterative?.rest,
});

/** The check the engine resolved: its logged summary, with the circumstance bonus it prepared. */
function preparedCheck(engine, descriptor) {
  const check = engine.iterative?.attempt?.check ?? null;
  const prepared = descriptor?.privateEvaluation?.checkConfig?.toolContributions ?? [];
  const bonus = prepared.find((entry) => entry.source === 'circumstance')?.value ?? 0;
  return check && { ...check, circumstanceBonus: bonus };
}

/** One press on both sides, compared; an unjournalled success moves each revision by exactly one. */
async function press(sides, actionId, { hit = true, payload = {} } = {}) {
  const { world, container, labActor } = sides;
  world.nextTotal = hit ? HIT : MISS;
  const attemptId = `press-${(sides.presses += 1)}`;
  const run = labRun(sides);
  const before = { engine: world.revision(), lab: run.runRevision };
  const described = world.described.length;
  const engine = await world.take(actionId, { attemptId, payload });
  const lab = applyAttempt({
    container,
    run,
    actionId,
    attemptId,
    check: preparedCheck(engine, world.described.slice(described).at(-1)),
    now: NOW,
    actor: labActor,
    materialChoices: payload.materialChoices,
  });
  const label = `${attemptId} (${actionId})`;
  assert.deepEqual(replyView(lab), replyView(engine), `${label}: the reply`);
  assert.deepEqual(
    settlementView(container, world.runId),
    settlementView(world.flag(), world.runId),
    `${label}: the settled run`
  );
  const moved = { engine: world.revision() - before.engine, lab: run.runRevision - before.lab };
  const journalled = engine.iterative?.stepEnd || engine.iterative?.attempt.used.length > 0;
  if (!engine.success) assert.deepEqual(moved, { engine: 0, lab: 0 }, `${label}: no write`);
  else if (journalled)
    assert.ok(moved.engine > 0 && moved.lab === 1, `${label}: ${JSON.stringify(moved)}`);
  else assert.deepEqual(moved, { engine: 1, lab: 1 }, `${label}: one revision`);
  return engine;
}

async function presses(sides, script) {
  let reply = null;
  for (const entry of script) {
    const [actionId, options] = Array.isArray(entry) ? entry : [entry];
    reply = await press(sides, actionId, options);
  }
  return reply;
}

/** The engine begins the next step; the lab takes the begun state, as its `beginStep` is out of scope. */
async function beginNext(sides) {
  const begun = await sides.world.begin();
  assert.equal(begun.success, true, JSON.stringify(begun));
  const engineRun = sides.world.run();
  const run = labRun(sides);
  run.steps[engineRun.currentStepIndex].iterative = structuredClone(
    engineRun.steps[engineRun.currentStepIndex].iterative
  );
  run.runRevision = engineRun.runRevision;
}

const miss = ['hammer', { hit: false }];
const times = (count, entry) => Array.from({ length: count }, () => entry);
/** Shape 60 with integrity 3 left, on a fresh workpiece. */
const TO_SIXTY = ['hammer', 'hammer', 'hammer', 'hammer', 'stoke', 'normalise', 'hammer', 'hammer'];
const counter = (state, id) => state.counters.find((row) => row.counterId === id).value;

describe('the lab settles a step end as the engine does', () => {
  it('S1: a step success advances to the next step, unstarted, and stamps its start', async () => {
    const sides = await pair({ recipeId: 'iw-r-longsword' });
    const end = await presses(sides, TO_SIXTY);
    assert.equal(end.iterative.stepEnd.kind, 'success');
    const run = labRun(sides);
    assert.equal(run.currentStepIndex, 1);
    assert.equal(run.steps[1].startedAt, NOW, 'the next step starts at the settlement');
  });

  it('S1b: the final step routes its result group on integrity', async () => {
    const warm = ['stoke', 'stoke', 'normalise', 'stoke', 'normalise', 'stoke'];
    const relax = ['normalise', 'stoke', 'stoke', 'hammer', 'hammer', 'normalise', 'stoke'];
    for (const [script, groupId, componentId] of [
      [
        [...warm, ...relax, 'stoke', 'hammer', 'normalise', 'stoke', 'hammer'],
        'iw-edge-fine',
        'iw-longsword',
      ],
      [
        [...warm, 'stoke', 'hammer', 'hammer', 'hammer', 'hammer'],
        'iw-edge-plain',
        'iw-blade-blank',
      ],
    ]) {
      const sides = await pair({ recipeId: 'iw-r-longsword' });
      await presses(sides, TO_SIXTY);
      await beginNext(sides);
      const end = await presses(sides, script);
      const [made] = sides.container.history;
      const fine = counter(made.steps[1].iterative, 'integrity') >= 8;
      assert.equal(end.iterative.stepEnd.kind, 'success');
      assert.equal(end.iterative.stepEnd.resultGroupId, fine ? 'iw-edge-fine' : 'iw-edge-plain');
      assert.equal(end.iterative.stepEnd.resultGroupId, groupId);
      assert.deepEqual(made.steps.map(results), [[], [[componentId, 1]]]);
    }
  });

  it('S2: a failure archives the run with its failure group', async () => {
    const sides = await pair({ recipeId: 'iw-r-spear' });
    const end = await presses(sides, times(6, miss));
    assert.equal(end.iterative.stepEnd.kind, 'failure');
    const [lost] = sides.container.history;
    assert.equal(lost.currentStepIndex, null);
    assert.deepEqual(results(lost.steps[0]), [['iw-slag', 1]]);
  });

  it('S2b: a later step failing creates only Slag', async () => {
    const sides = await pair({ recipeId: 'iw-r-longsword' });
    await presses(sides, TO_SIXTY);
    await beginNext(sides);
    const end = await presses(sides, [miss, 'stoke', 'stoke', 'stoke']);
    assert.equal(end.iterative.stepEnd.kind, 'failure');
    const [lost] = sides.container.history;
    assert.deepEqual(lost.steps.map(results), [[], [['iw-slag', 1]]]);
  });

  it('S2c: a first step failing with no failure group creates nothing', async () => {
    const sides = await pair({ recipeId: 'iw-r-longsword' });
    const end = await presses(sides, times(6, miss));
    assert.equal(end.iterative.stepEnd.kind, 'failure');
    const [lost] = sides.container.history;
    assert.deepEqual(lost.steps.map(results), [[], []]);
    assert.equal(lost.steps[1].status, 'pending');
  });

  it('S3: a sessionless single step archives the run with its yield', async () => {
    const sides = await pair({ recipeId: 'iw-r-spear' });
    const end = await presses(sides, times(7, 'fitHilt'));
    assert.equal(end.iterative.stepEnd.kind, 'success');
    assert.equal(end.iterative.attempt.check, null);
    const [made] = sides.container.history;
    assert.equal(made.steps[0].iterative.sessionCount, 0);
    assert.deepEqual(results(made.steps[0]), [['iw-spearhead', 1]]);
  });

  it('S4: a goal with a rest holds the step and its award', async () => {
    const sides = await pair({ state: 'restAhead', recipeId: 'iw-r-temper' });
    const end = await presses(sides, TO_SIXTY);
    assert.equal(end.iterative.stepEnd.kind, 'success');
    const step = labRun(sides).steps[0];
    assert.equal(step.status, 'inProgress');
    assert.deepEqual(step.iterative.rest, { readyAt: NOW + DAY });
    assert.deepEqual(end.iterative.rest, { readyAt: NOW + DAY });
  });

  it('S5: a material press records the option it used, and a short one writes nothing', async () => {
    const stocked = await pair({
      state: 'materials',
      recipeId: 'iw-r-longsword',
      stocks: { 'iw-coal': 2, 'iw-charcoal': 3 },
    });
    const fuel = await press(stocked, 'stoke');
    assert.equal(fuel.iterative.attempt.used.length, 1);
    const payload = { materialChoices: [{ materialId: 'fuel', optionId: 'charcoal' }] };
    const chosen = await press(stocked, 'stoke', { payload });
    assert.notDeepEqual(chosen.iterative.attempt.used, fuel.iterative.attempt.used);

    const none = { 'iw-coal': 0, 'iw-charcoal': 0 };
    const empty = await pair({ state: 'materials', recipeId: 'iw-r-longsword', stocks: none });
    const refused = await press(empty, 'stoke');
    assert.equal(refused.reason, 'material-short');
  });

  it('S6: statuses apply and count down alike', async () => {
    const sides = await pair({ state: 'statuses', recipeId: 'iw-r-longsword' });
    const reply = await presses(sides, ['stoke', 'hammer', 'planish', 'stoke']);
    assert.ok(reply.iterative.attempt.statusChanges.length > 0);
    assert.ok(labRun(sides).steps[0].iterative.statuses.length > 0);
  });

  it('S7: Good always follows Normal, and the next press logs the circumstance it ran in', async () => {
    const good = {
      circumstanceId: 'good',
      always: true,
      roll: '1d100',
      range: { min: 1, max: 100 },
    };
    const circumstances = workpieceCircumstances({ normal: { next: good } });
    const sides = await pair({
      recipeId: 'iw-r-longsword',
      edit: (lib) => ({ ...lib, circumstances }),
    });
    const ids = () => labRun(sides).steps[0].iterative.circumstanceId;
    assert.equal(ids(), 'normal', 'the run begins Normal');
    const first = await press(sides, 'stoke');
    assert.deepEqual([first.iterative.attempt.circumstance.id, ids()], ['normal', 'good']);
    const second = await press(sides, 'hammer');
    assert.deepEqual([second.iterative.attempt.circumstance.id, ids()], ['good', 'normal']);
  });

  it('a terminal press counts statuses down and runs every-session effects alike', async () => {
    const edit = (library) => ({ ...library, circumstances: workpieceCircumstances() });
    const sides = await pair({ state: 'statuses', recipeId: 'iw-r-spear', edit });
    const end = await presses(sides, [
      'stoke',
      ['planish', { hit: false }],
      'stoke',
      'stoke',
      'stoke',
      'stoke',
    ]);
    assert.equal(end.iterative.stepEnd.kind, 'failure');
    assert.ok(end.iterative.attempt.everySession.length > 0, 'an every-session effect ran');
    assert.ok(end.iterative.attempt.statusChanges.length > 0, 'a status counted down');
    assert.ok(sides.container.history[0].steps[0].iterative.labels, 'the archive kept its labels');
  });

  it('S8: a stale press is refused on both sides and changes neither run', async () => {
    const sides = await pair({ recipeId: 'iw-r-longsword' });
    const engineBefore = sides.world.revision();
    const labBefore = labRun(sides).runRevision;
    await press(sides, 'stoke');
    const views = () => [
      settlementView(sides.container, sides.world.runId),
      settlementView(sides.world.flag(), sides.world.runId),
    ];
    const settled = views();
    const engine = await sides.world.take('stoke', { expectedRevision: engineBefore });
    const command = {
      action: 'takeAction',
      expectedRevision: labBefore,
      payload: { actionId: 'stoke', attemptId: 'stale' },
    };
    const run = labRun(sides);
    const lab = iterativeFixtureCommand({
      state: 'iterative-result-nocheck',
      command,
      container: sides.container,
      run,
      now: NOW,
      persist: () => assert.fail('a stale press persists nothing'),
    });
    assert.deepEqual([lab.reason, engine.reason], ['stale-run', 'stale-run']);
    assert.deepEqual(views(), settled);
  });

  it('S8: only the engine refuses a press on an archived run, as the lab has no such path', async () => {
    const sides = await pair({ recipeId: 'iw-r-spear' });
    await presses(sides, times(7, 'fitHilt'));
    const reply = await sides.world.take('fitHilt');
    assert.equal(reply.reason, 'operation-failed');
  });
});
