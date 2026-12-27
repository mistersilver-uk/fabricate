/**
 * The player's listing and the start gate read a Progressive check's static refusal from one
 * function: each row of one table runs through `listForActor` and `startConfigurationRefusal`, and
 * a cause the listing does not read is pinned as unlisted.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { progressiveStaticRefusal } from '../src/systems/gatheringProgressiveRefusal.js';
import { startConfigurationRefusal } from '../src/systems/gatheringStartRefusal.js';

import { countEvaluation } from './helpers/countFixtures.js';
import {
  ENVIRONMENT_ID,
  GM,
  PLAYER,
  SENTINEL,
  plainTask,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';

const CODE = 'PROGRESSIVE_CHECK_REFUSED';
const DETAIL_KEY = 'FABRICATE.App.Gathering.Detail.ProgressiveCheckRefusedDetail';
const SUM_UNDER = { product: 'sum', direction: 'under' };
const UNSET_FACE = { enabled: true, faces: { kind: 'from', value: null }, once: false };
const EVERY_FACE = { enabled: true, faces: { kind: 'from', value: 1 }, once: false };
const RANKED = { skills: { rank: 3 } };

/**
 * Each case: its check `evaluation`, the actor's `rollData`, the sentinel task's `task` overrides,
 * whether its step component has a DC (`stepless`), whether reading the sheet throws (`throws`),
 * the reason codes the listing adds (`listed`), and what the gate refuses for: `static` the shared
 * rule, `step`, `earlier` a rule the listing does not read, or `unavailable`, the check the card
 * cannot work out, by the listing's own code.
 */
const CASES = [
  { label: 'summed roll-under', evaluation: SUM_UNDER, listed: [CODE], gate: 'static' },
  {
    label: 'an explosion face unset',
    evaluation: countEvaluation({ explode: UNSET_FACE }),
    listed: [CODE, 'CHECK_UNAVAILABLE'],
    gate: 'static',
  },
  {
    label: 'a cancel face unset',
    evaluation: countEvaluation({ cancel: UNSET_FACE }),
    listed: [CODE, 'CHECK_UNAVAILABLE'],
    gate: 'static',
  },
  {
    label: 'an explosion on every face',
    evaluation: countEvaluation({ explode: EVERY_FACE }),
    listed: [CODE, 'CHECK_UNAVAILABLE'],
    gate: 'static',
  },
  {
    label: "a pool the character's sheet supplies, exploding on every face",
    evaluation: countEvaluation({ base: '@skills.rank', explode: EVERY_FACE }),
    rollData: RANKED,
    listed: [CODE, 'CHECK_UNAVAILABLE'],
    gate: 'static',
  },
  {
    label: 'the same pool for a character whose sheet lacks it, which no static rule refuses',
    evaluation: countEvaluation({ base: '@skills.rank', explode: EVERY_FACE }),
    listed: ['CHECK_UNAVAILABLE'],
    gate: 'unavailable',
  },
  {
    label: 'a threshold that rolls dice',
    evaluation: countEvaluation({ threshold: '1d4' }),
    listed: ['CHECK_UNAVAILABLE'],
    gate: 'unavailable',
  },
  { label: 'a step with no DC', stepless: true, listed: ['STEP_NO_DIFFICULTY'], gate: 'step' },
  {
    label: 'summed roll-under and a step with no DC',
    evaluation: SUM_UNDER,
    stepless: true,
    listed: [CODE, 'STEP_NO_DIFFICULTY'],
    gate: 'static',
  },
  {
    label: 'a check whose sheet cannot be read, and a step with no DC',
    throws: true,
    stepless: true,
    listed: ['STEP_NO_DIFFICULTY'],
    gate: 'step',
  },
  { label: 'a task with no result set', task: { resultGroups: [] }, listed: [], gate: 'earlier' },
];

async function caseWorld({
  evaluation,
  rollData = {},
  task,
  stepless = false,
  throws = false,
  ...options
}) {
  const tasks = [sentinelTask(task), plainTask('plain-task')];
  const world = await playerWorld({
    mode: 'progressive',
    selectionMode: 'targeted',
    tasks,
    ...options,
  });
  world.system.components = [{ id: 'herb', difficulty: stepless ? 0 : 3 }];
  if (evaluation) world.system.gatheringCraftingCheck.progressive.evaluation = evaluation;
  world.actor.getRollData = () => {
    if (throws) throw new Error('unreadable sheet');
    return rollData;
  };
  return world;
}

async function listedRow(world, viewer) {
  const listing = await world.engine.listForActor({ viewer, actor: world.actor });
  return listing.environments[0].tasks.find((row) => row.id === SENTINEL.task);
}

function composedTask(world) {
  const environment = world.engine._findEnvironment(ENVIRONMENT_ID);
  return { environment, task: environment.tasks.find((entry) => entry.id === SENTINEL.task) };
}

function gate(world) {
  const start = { viewer: GM, actor: world.actor, system: world.system, ...composedTask(world) };
  return startConfigurationRefusal(world.engine, { ...start, versionedContext: {} });
}

const errorsOf = (refusal) => refusal?.blockedReasons?.[0]?.data?.errors ?? [];
const codesOf = (row) => row.blockedReasons.map(({ code }) => code);

describe('a Progressive check the start gate refuses before any roll', () => {
  for (const entry of CASES) {
    it(entry.label, async () => {
      const world = await caseWorld(entry);
      const gm = await listedRow(world, GM);
      assert.deepEqual(codesOf(gm), entry.listed, 'the reasons the listing adds, each once');
      if (entry.listed.length > 0) assert.equal(gm.attemptable, false);
      const refusal = gate(world);
      const errors = errorsOf(refusal);
      const { task } = composedTask(world);
      const shared = progressiveStaticRefusal({ task, system: world.system, actor: world.actor });
      assert.equal(shared !== null, entry.listed.includes(CODE), 'the shared rule');
      if (entry.gate === 'unavailable') {
        assert.equal(refusal?.blockedReasons?.[0]?.code, codesOf(gm)[0], 'the same code');
        assert.deepEqual(errors, [], 'no configuration error');
        return;
      }
      assert.ok(errors.length > 0, 'the gate refuses');
      if (entry.gate === 'earlier') assert.equal(errors.includes(shared), false);
      if (entry.gate !== 'static') return;
      assert.deepEqual(errors, [shared], 'the gate refuses by the shared rule alone');
      const reason = gm.blockedReasons.find(({ code }) => code === CODE);
      assert.equal(reason.message, errors[0], "a GM's reason is the gate's own rule");
      const told = (await listedRow(world, PLAYER)).blockedReasons.find(
        ({ code }) => code === CODE
      );
      assert.equal(told.messageKey, DETAIL_KEY);
      assert.notEqual(told.message, errors[0], 'a player reads their own sentence');
    });
  }

  it('adds nothing in a blind place, even for a discovered task', async () => {
    const world = await caseWorld({ evaluation: SUM_UNDER, selectionMode: 'blind' });
    await world.service.revealTask(world.actor, {
      environmentId: ENVIRONMENT_ID,
      taskId: SENTINEL.task,
    });
    const listing = await world.engine.listForActor({ viewer: PLAYER, actor: world.actor });
    const [row] = listing.environments[0].discoveredTasks;
    assert.equal(row?.id, SENTINEL.task, 'the control: the task is discovered');
    assert.deepEqual(row.blockedReasons, []);
    assert.equal(JSON.stringify(listing).includes(CODE), false);
    assert.equal(errorsOf(gate(world)).length, 1, 'the gate still refuses it');
  });
});
