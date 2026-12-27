/**
 * The complication forecast a player's listing row carries on each Progressive award step: only a
 * `visible` complication its component authors for gathering, only one gathering's own check could
 * fire, none where the place's rules switch component complications off, none in a blind place or
 * on an opaque row, and never a `gmOnly` one, through the real listing.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { projectClearTask } from '../src/ui/presenters/gatheringTaskProjection.js';
import { authoredComplications } from '../src/utils/componentComplications.js';

import {
  GM,
  PLAYER,
  playerPayload,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';

const authored = (entries) => authoredComplications(entries).complications;
const gathering = { gathering: true };

const COMPLICATIONS = authored([
  {
    id: 'slip',
    name: 'Slip',
    visibility: 'visible',
    activities: gathering,
    when: { stageMissed: true },
  },
  {
    id: 'secret',
    name: 'Secret',
    visibility: 'gmOnly',
    activities: gathering,
    when: { stageMissed: true },
  },
  {
    id: 'crafting-only',
    visibility: 'visible',
    activities: { crafting: true },
    when: { stageMissed: true },
  },
  {
    id: 'own-trigger',
    visibility: 'visible',
    activities: gathering,
    when: { checkTrigger: 'gather-nat1' },
  },
  {
    id: 'foreign-trigger',
    visibility: 'visible',
    activities: gathering,
    when: { checkTrigger: 'craft-nat1' },
  },
]);

const COMPONENTS = [
  { id: 'reed', name: 'Marsh Reed', img: '', difficulty: 2, complications: COMPLICATIONS },
  { id: 'cap', name: 'Frostcap', img: '', difficulty: 3 },
];

const SYSTEM = {
  id: 'sys-1',
  components: COMPONENTS,
  craftingCheck: { progressive: { checkBreakage: { triggers: [{ id: 'craft-nat1' }] } } },
  gatheringCraftingCheck: {
    progressive: { rollFormula: '1d20', checkBreakage: { triggers: [{ id: 'gather-nat1' }] } },
  },
};

const TASK = {
  id: 'task-1',
  name: 'Ridge Moss',
  resolutionMode: 'progressive',
  resultGroups: [
    {
      id: 'steps',
      name: '',
      results: [
        { id: 'step-0', componentId: 'reed', quantity: 1 },
        { id: 'step-1', componentId: 'cap', quantity: 1 },
      ],
    },
  ],
};

function steps({ selectionMode = 'targeted', rules, gm = false } = {}) {
  const byId = new Map(COMPONENTS.map((component) => [component.id, component]));
  return projectClearTask({
    task: TASK,
    environment: { selectionMode, ...(rules && { rules }) },
    view: { gm },
    visibility: null,
    blockedReasons: [],
    time: null,
    successChance: null,
    tools: [],
    rich: {},
    card: { system: SYSTEM, actor: null, localize: (key) => key, components: () => byId },
  }).progressive?.steps;
}

const forecastIds = (rows) =>
  rows.map((step) => (step.complications ?? []).map((entry) => entry.id));

test('each step forecasts the visible gathering complications gathering’s own check can fire', () => {
  assert.deepEqual(forecastIds(steps()), [['slip', 'own-trigger'], []]);
  const [slip] = steps()[0].complications;
  assert.deepEqual(
    [slip.name, slip.visibility, slip.fired],
    ['Slip', 'visible', false],
    'in the forecast tense'
  );
  assert.equal('complications' in steps()[1], false, 'a step with none carries no field');
});

test('a GM viewer’s row forecasts the same, never a gmOnly entry', () => {
  assert.deepEqual(forecastIds(steps({ gm: true })), [['slip', 'own-trigger'], []]);
});

test('no step forecasts any where the place switches component complications off', () => {
  assert.deepEqual(forecastIds(steps({ rules: { progressiveComplications: false } })), [[], []]);
  assert.deepEqual(forecastIds(steps({ rules: { progressiveComplications: true } })), [
    ['slip', 'own-trigger'],
    [],
  ]);
});

test('a blind place carries no steps and so no forecast, for any viewer', () => {
  for (const gm of [false, true]) {
    assert.equal(steps({ selectionMode: 'blind', gm }), undefined, `gm ${gm}`);
  }
});

test('through the engine, a player’s listing forecasts the visible entry and never names a gmOnly one', async () => {
  const task = sentinelTask({
    resultGroups: [
      { id: 'haul', name: 'Haul', results: [{ id: 'step-a', componentId: 'herb', quantity: 1 }] },
    ],
  });
  const world = await playerWorld({
    mode: 'progressive',
    selectionMode: 'targeted',
    tasks: [task],
  });
  const herb = { id: 'herb', name: 'Herb', complications: COMPLICATIONS };
  world.system.components = [herb];
  for (const viewer of [PLAYER, GM]) {
    const payload = await playerPayload(world, viewer, []);
    const [step] = payload.listing.environments[0].tasks[0].progressive.steps;
    assert.deepEqual(
      (step.complications ?? []).map((entry) => entry.id),
      ['slip'],
      `${viewer.id}: the visible stage complication only`
    );
    const json = JSON.stringify(payload);
    assert.equal(json.includes('secret'), false, `${viewer.id}: no gmOnly complication is sent`);
    assert.equal(json.includes('Secret'), false, `${viewer.id}: nor its name`);
  }
  const off = await playerWorld({
    mode: 'progressive',
    selectionMode: 'targeted',
    tasks: [task],
    rules: { progressiveComplications: false },
  });
  off.system.components = [herb];
  const offJson = JSON.stringify(await playerPayload(off, PLAYER, []));
  assert.equal(offJson.includes('step-a'), true, 'the steps are listed');
  assert.equal(offJson.includes('Slip'), false, 'the system switched complications off');
  const blind = await playerWorld({ mode: 'progressive', tasks: [task] });
  blind.system.components = [herb];
  const json = JSON.stringify(await playerPayload(blind, PLAYER, []));
  assert.equal(json.includes('Slip'), false, 'a blind place forecasts nothing');
});
