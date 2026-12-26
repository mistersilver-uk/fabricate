/**
 * The listing's row for an any-one-of Tool group says which member an attempt would use: `anyOf`
 * marks the row, and `chosenName` names the first member held in authored order, else is null.
 * The row is pictured by that member.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  gatherTask,
  held,
  PICK,
  SHOVEL,
  start,
  viewer,
  world,
} from './helpers/gatheringToolAlternativesWorld.js';

const LIBRARY = [
  { ...PICK, label: 'Pickaxe', img: 'icons/pickaxe.webp' },
  { ...SHOVEL, label: 'Shovel', img: 'icons/shovel.webp' },
];

// The viewer's rank is too low for this gate.
const TRAINED = { id: 'trained', path: 'rank', op: 'gte', value: 2 };
const GATE = { enabled: true, ids: ['trained'], gateMode: 'usability' };

async function groupRow({ items, library = LIBRARY, task = gatherTask() }) {
  const { engine } = world({ task, library, items });
  const listing = await engine.listForActor({ viewer });
  const [tool] = listing.environments[0].tasks[0].tools;
  return {
    anyOf: tool.anyOf,
    chosenName: tool.chosenName,
    state: tool.state,
    img: tool.img,
    blocked: tool.blocked,
  };
}

const marks = ({ anyOf, chosenName, state }) => ({ anyOf, chosenName, state });

test('a group row names the member an attempt would use, in authored order', async () => {
  assert.deepEqual(marks(await groupRow({ items: [held('comp-shovel')] })), {
    anyOf: true,
    chosenName: 'Shovel',
    state: 'present',
  });
  assert.deepEqual(marks(await groupRow({ items: [held('comp-shovel'), held('comp-pick')] })), {
    anyOf: true,
    chosenName: 'Pickaxe',
    state: 'present',
  });
});

test('a group row with no member held names none', async () => {
  assert.deepEqual(marks(await groupRow({ items: [] })), {
    anyOf: true,
    chosenName: null,
    state: 'missing',
  });
});

test('a group whose members left the library is still a group row', async () => {
  assert.deepEqual(marks(await groupRow({ items: [held('comp-pick')], library: [] })), {
    anyOf: true,
    chosenName: null,
    state: 'missing',
  });
});

test('a single Tool row carries no group marks', async () => {
  const task = { ...gatherTask(), toolIds: ['tool-pick'], toolAlternatives: [] };
  const { anyOf, chosenName } = await groupRow({ items: [held('comp-pick')], task });
  assert.deepEqual([anyOf, chosenName], [undefined, undefined]);
});

test('a group row shows the image of the member an attempt would use', async () => {
  const second = await groupRow({ items: [held('comp-shovel')] });
  assert.equal(second.img, 'icons/shovel.webp');
  const both = await groupRow({ items: [held('comp-shovel'), held('comp-pick')] });
  assert.equal(both.img, 'icons/pickaxe.webp');
});

test('only a reference no item can meet is marked blocked', async () => {
  assert.equal((await groupRow({ items: [], library: [] })).blocked, true);
  assert.equal(
    (await groupRow({ items: [] })).blocked,
    undefined,
    'a group a held Tool could meet'
  );
});

test('a group row names and pictures the alternative the start uses, past a failing gate', async () => {
  const library = [{ ...LIBRARY[0], prerequisites: GATE }, LIBRARY[1]];
  const { engine, planned } = world({
    task: gatherTask(),
    library,
    items: [held('comp-pick'), held('comp-shovel')],
    system: { characterPrerequisites: [TRAINED] },
  });
  const listing = await engine.listForActor({ viewer });
  const [tool] = listing.environments[0].tasks[0].tools;
  assert.deepEqual(
    [tool.state, tool.chosenName, tool.img],
    ['present', 'Shovel', 'icons/shovel.webp']
  );
  const result = await start(engine);
  assert.equal(result.accepted, true);
  assert.deepEqual(
    planned[0].map((entry) => entry.toolId),
    ['tool-shovel'],
    'the start wears the Tool the row names'
  );
});

test('a group whose held alternatives all fail their gates names the first, and the start refuses', async () => {
  const { engine } = world({
    task: gatherTask(),
    library: LIBRARY.map((tool) => ({ ...tool, prerequisites: GATE })),
    items: [held('comp-pick'), held('comp-shovel')],
    system: { characterPrerequisites: [TRAINED] },
  });
  const listing = await engine.listForActor({ viewer });
  assert.equal(listing.environments[0].tasks[0].tools[0].chosenName, 'Pickaxe');
  assert.equal((await start(engine)).accepted, false);
});
