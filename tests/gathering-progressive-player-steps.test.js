/**
 * What a player's listing row carries for a Progressive task's award steps: each step's component,
 * its DC and the total that reaches it in authored order, the key the viewer's order is stored
 * under and whether the task allows one; nothing in a blind place, for any viewer, nor on an
 * opaque row.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { projectClearTask } from '../src/ui/presenters/gatheringTaskProjection.js';

import {
  GM,
  PLAYER,
  SYSTEM_ID,
  playerPayload,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';

const COMPONENTS = [
  { id: 'reed', name: 'Marsh Reed', img: 'reed.webp', difficulty: 2 },
  { id: 'cap', name: 'Frostcap', img: 'cap.webp', difficulty: 3 },
  { id: 'none', name: 'Driftwood', img: '', difficulty: 0 },
  { id: 'half', name: 'Ash', img: '', difficulty: 1.5 },
];

const systemOf = (progressive = {}) => ({
  id: 'sys-1',
  components: COMPONENTS,
  gatheringCraftingCheck: { progressive: { rollFormula: '1d20', ...progressive } },
});

const progressiveTask = (componentIds, overrides = {}) => ({
  id: 'task-1',
  name: 'Ridge Moss',
  resolutionMode: 'progressive',
  resultGroups: [
    {
      id: 'steps',
      name: '',
      results: componentIds.map((componentId, index) => ({
        id: `step-${index}`,
        componentId,
        quantity: 1,
      })),
    },
  ],
  ...overrides,
});

function row({ task, system = systemOf(), selectionMode = 'targeted', gm = false }) {
  const byId = new Map(COMPONENTS.map((component) => [component.id, component]));
  return projectClearTask({
    task,
    environment: { selectionMode },
    view: { gm },
    visibility: null,
    blockedReasons: [],
    time: null,
    successChance: null,
    tools: [],
    rich: {},
    card: { system, actor: null, localize: (key) => key, components: () => byId },
  });
}

test('a clear Progressive row carries its steps with names, DCs and totals, in authored order', () => {
  const { progressive } = row({ task: progressiveTask(['reed', 'cap', 'reed']) });
  assert.equal(progressive.orderId, 'sys-1:task-1');
  assert.equal(progressive.allowReorder, true);
  assert.equal(progressive.awardMode, 'equal');
  assert.deepEqual(
    progressive.steps.map((step) => [
      step.id,
      step.name,
      step.img,
      step.difficulty,
      step.threshold,
    ]),
    [
      ['step-0', 'Marsh Reed', 'reed.webp', 2, 2],
      ['step-1', 'Frostcap', 'cap.webp', 3, 5],
      ['step-2', 'Marsh Reed', 'reed.webp', 2, 7],
    ]
  );
});

test('a step without a usable DC has no DC and no total, and a fractional DC is spent', () => {
  const { steps } = row({ task: progressiveTask(['reed', 'none', 'ghost', 'half']) }).progressive;
  assert.deepEqual(
    steps.map((step) => [step.difficulty, step.threshold]),
    [
      [2, 2],
      [null, null],
      [null, null],
      [1.5, 4],
    ]
  );
});

test('the totals follow the system’s award mode', () => {
  const task = progressiveTask(['reed', 'cap']);
  const exceed = row({ task, system: systemOf({ awardMode: 'exceed' }) }).progressive;
  assert.equal(exceed.awardMode, 'exceed');
  assert.deepEqual(
    exceed.steps.map((step) => step.threshold),
    [3, 6]
  );
  const partial = row({ task, system: systemOf({ awardMode: 'partial' }) }).progressive;
  assert.deepEqual(
    partial.steps.map((step) => step.threshold),
    [1, 3]
  );
});

test('a task that forbids re-ordering says so', () => {
  const task = progressiveTask(['reed'], { allowPlayerResultReorder: false });
  assert.equal(row({ task }).progressive.allowReorder, false);
});

test('a blind place carries no steps for any viewer, and another mode carries none', () => {
  const task = progressiveTask(['reed', 'cap']);
  for (const gm of [false, true]) {
    assert.equal('progressive' in row({ task, selectionMode: 'blind', gm }), false, `gm ${gm}`);
  }
  const routed = { ...task, resolutionMode: 'routed' };
  assert.equal('progressive' in row({ task: routed }), false);
});

test('through the engine, a targeted row carries the steps and an opaque row none', async () => {
  const steps = [{ id: 'step-a', componentId: 'herb', quantity: 1 }];
  const task = sentinelTask({ resultGroups: [{ id: 'haul', name: 'Haul', results: steps }] });
  const targeted = await playerWorld({
    mode: 'progressive',
    selectionMode: 'targeted',
    tasks: [task],
  });
  const listed = (await playerPayload(targeted, PLAYER, [])).listing.environments[0].tasks[0];
  assert.equal(listed.progressive?.orderId, `${SYSTEM_ID}:${task.id}`);
  assert.deepEqual(
    listed.progressive.steps.map((step) => step.id),
    ['step-a']
  );
  const blind = await playerWorld({ mode: 'progressive', tasks: [task] });
  for (const viewer of [PLAYER, GM]) {
    const json = JSON.stringify(await playerPayload(blind, viewer, []));
    assert.equal(json.includes('step-a'), false, `${viewer.id}: a blind place names no step`);
  }
});
