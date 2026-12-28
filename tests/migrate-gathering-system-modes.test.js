/** The pure gathering system-mode election: majority, ties, the check flag, conversion of a
 * `straight` task into 100% drop rows, each switch-off reason, non-mutation and idempotence. */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  applyGatheringModeElection,
  electGatheringMode,
  migrateGatheringSystemModes,
} from '../src/migration/migrateGatheringSystemModes.js';

import { deepFreeze } from './helpers/countFixtures.js';

const system = (id, { check } = {}) => ({
  id,
  name: `System ${id}`,
  ...(check !== undefined && { gatheringCraftingCheck: check }),
});
const task = (id, resolutionMode, fields = {}) => ({
  id,
  name: `Task ${id}`,
  ...(resolutionMode !== undefined && { resolutionMode }),
  ...fields,
});
const results = (id) => [{ id: `${id}-r`, componentId: 'ore', quantity: 2, label: 'Ore' }];
const straight = (id, fields = {}, rows = results(id)) =>
  task(id, 'straight', {
    resultGroups: [{ id: `${id}-g`, name: 'Yield', results: rows }],
    ...fields,
  });
const ALL_DROPS = { rewardSelectionMode: 'allDrops' };

/** A world of one system per entry: `[id, sliceOrUndefined, check]`. */
function world(entries, environments = []) {
  const slices = {};
  for (const [id, slice] of entries) if (slice !== undefined) slices[id] = slice;
  return {
    systems: entries.map(([id, , check]) => system(id, { check })),
    gatheringConfig: { systems: slices },
    environments,
  };
}

/** Migrate a frozen copy and fold the changed keys back, as the runner does. */
function migrate(data) {
  const input = deepFreeze(structuredClone(data));
  const { _gatheringModeReport: report, ...changes } = migrateGatheringSystemModes(input);
  return { data: { ...input, ...changes }, changes, report };
}

const sliceOf = (data, id) => data.gatheringConfig.systems[id];
const taskOf = (data, systemId, taskId) =>
  sliceOf(data, systemId).tasks.find((entry) => entry?.id === taskId);
const d100System = (tasks, extra = {}) =>
  world([
    ['s', { rules: ALL_DROPS, tasks: [task('a', 'd100'), task('b', 'd100'), ...tasks], ...extra }],
  ]);

test('the majority mode wins, ties go to d100, routed, progressive, then straight', () => {
  const cases = [
    [['d100', 'd100'], 'd100', false],
    [['routed', 'routed', 'd100'], 'routed', false],
    [['progressive', 'progressive', 'routed'], 'progressive', false],
    [['straight', 'straight', 'd100'], 'simple', false],
    [['d100', 'routed'], 'd100', true],
    [['d100', 'progressive'], 'd100', true],
    [['d100', 'straight'], 'd100', true],
    [['routed', 'progressive'], 'routed', true],
    [['routed', 'straight'], 'routed', true],
    [['progressive', 'straight'], 'progressive', true],
    [['simple', 'simple', 'routed'], 'd100', false],
    [[undefined, 'bogus', 'routed'], 'd100', false],
    [[], 'd100', false],
  ];
  for (const [modes, mode, tie] of cases) {
    const election = electGatheringMode(modes.map((entry, index) => task(`t${index}`, entry)));
    assert.equal(election.mode, mode, modes.join(','));
    assert.equal(election.tie, tie, modes.join(','));
  }
});

test('disabled tasks count, and malformed entries neither count nor change', () => {
  const tasks = [
    task('r1', 'routed', { enabled: false }),
    task('r2', 'routed', { enabled: false }),
    task('d', 'd100'),
    null,
    ['routed'],
    7,
    'routed',
  ];
  const counts = { d100: 1, routed: 2, progressive: 0, straight: 0 };
  assert.deepEqual(electGatheringMode(tasks).counts, counts);
  const { data } = migrate(world([['s', { tasks }]]));
  assert.equal(sliceOf(data, 's').resolutionMode, 'routed');
  assert.deepEqual(sliceOf(data, 's').tasks.slice(3), tasks.slice(3));
});

test('every system is written a valid mode and an explicit check flag', () => {
  const cases = [
    ['straight', { tasks: [straight('x'), straight('y')] }, { enabled: true }, 'simple', false],
    ['no flag', { tasks: [task('x', 'routed')] }, { routed: { dc: 9 } }, 'routed', true],
    ['flag off', { tasks: [task('x', 'progressive')] }, { enabled: false }, 'progressive', true],
    ['empty library', { tasks: [] }, undefined, 'd100', true],
    ['tasks not a list', { tasks: { x: task('x', 'routed') } }, null, 'd100', true],
    ['no slice', undefined, ['junk'], 'd100', true],
  ];
  for (const [label, slice, check, mode, enabled] of cases) {
    const { data } = migrate(world([['s', slice, check]]));
    assert.equal(sliceOf(data, 's').resolutionMode, mode, label);
    const written = data.systems[0].gatheringCraftingCheck;
    assert.equal(written.enabled, enabled, label);
    if (check?.routed) assert.deepEqual(written.routed, check.routed, label);
  }
  const listless = { tasks: { x: task('x', 'routed') } };
  assert.deepEqual(sliceOf(migrate(world([['s', listless]])).data, 's').tasks, listless.tasks);
});

test('a world without a gathering setting gains one slice per system', () => {
  const { data } = migrate({ systems: [system('a'), system('b')] });
  assert.deepEqual(data.gatheringConfig, {
    systems: { a: { resolutionMode: 'd100' }, b: { resolutionMode: 'd100' } },
  });
});

test('the world write changes only the elected slice and system, keeping every sibling', () => {
  const malformed = [null, 'str', { name: 'No id' }, { id: '' }];
  const elected = {
    tasks: [task('a', 'routed')],
    events: [{ id: 'ev' }],
    vocabularies: { b: [1] },
  };
  const data = world([
    ['e', elected],
    ['kept', { resolutionMode: 'routed', tasks: [task('x', 'd100')] }],
  ]);
  data.systems.push(...malformed);
  Object.assign(data.gatheringConfig, { vocabularies: { biomes: ['x'] }, conditions: { w: 1 } });
  data.gatheringConfig.systems.orphan = { tasks: [task('o', 'routed')], economy: { a: 1 } };
  const { data: migrated, report } = migrate(data);
  const { e: written, ...otherSlices } = migrated.gatheringConfig.systems;
  const { e: _before, ...beforeSlices } = data.gatheringConfig.systems;
  assert.deepEqual(otherSlices, beforeSlices);
  assert.deepEqual(
    { ...migrated.gatheringConfig, systems: {} },
    { ...data.gatheringConfig, systems: {} }
  );
  assert.deepEqual(migrated.systems.slice(1), data.systems.slice(1));
  assert.deepEqual(
    { ...written, tasks: elected.tasks, resolutionMode: undefined },
    { ...elected, resolutionMode: undefined }
  );
  assert.deepEqual(
    report.systems.map((entry) => entry.systemId),
    ['e']
  );
  const again = migrate(migrated);
  assert.deepEqual([again.changes, again.data], [{}, migrated]);
});

test('elected systems lose the economy mode and every task mode; authored data stays', () => {
  const authored = { description: 'Dig', staminaCost: 2, toolIds: ['pick'], custom: { a: [1] } };
  const { data } = migrate(
    world([
      [
        's',
        {
          economy: { resolutionMode: 'progressive', stamina: { enabled: true } },
          rules: ALL_DROPS,
          tasks: [task('a', 'routed', authored), task('b', 'routed'), task('c', 'd100', authored)],
          extra: { kept: true },
        },
      ],
    ])
  );
  const slice = sliceOf(data, 's');
  assert.deepEqual(slice.economy, { stamina: { enabled: true } });
  assert.deepEqual(slice.extra, { kept: true });
  assert.deepEqual(taskOf(data, 's', 'a'), { id: 'a', name: 'Task a', ...authored });
  assert.deepEqual(taskOf(data, 's', 'c'), {
    id: 'c',
    name: 'Task c',
    ...authored,
    enabled: false,
    modeSwitchOff: { mode: 'd100', reason: 'otherMode' },
  });
});

test('a straight task in a d100 system becomes one 100% drop row per result', () => {
  const rows = [
    { id: 'r1', componentId: 'ore', quantity: 2, label: 'Ore' },
    { id: 'r2', systemItemId: 'gem', itemUuid: 'Item.gem' },
  ];
  const original = straight('x', { enabled: false, staminaCost: 3 }, rows);
  const { data, report } = migrate(d100System([original]));
  const converted = taskOf(data, 's', 'x');
  const { resolutionMode, ...rest } = original;
  assert.equal(resolutionMode, 'straight');
  assert.deepEqual(converted, {
    ...rest,
    dropRows: [
      dropRow('x-drop-r1', { componentId: 'ore', quantity: 2, name: 'Ore' }),
      dropRow('x-drop-r2', { componentId: 'gem', itemUuid: 'Item.gem', quantity: 1 }),
    ],
  });
  assert.deepEqual(report.converted, [{ ...named('x', false), leftoverRows: 0 }]);
  assert.deepEqual(report.switchedOff, []);
});

function dropRow(id, { name = '', itemUuid = '', ...fields }) {
  return {
    id,
    name,
    itemUuid,
    ...fields,
    dropRate: 100,
    conditionModifiers: { timeOfDay: [], weather: [], biome: [] },
    characterModifiers: [],
    enabled: true,
  };
}

test('leftover drop rows are kept switched off, and the report counts them', () => {
  const leftovers = [
    { id: 'old', componentId: 'ore', dropRate: 40, enabled: true },
    { id: 'off', componentId: 'ore', dropRate: 10, enabled: false },
    { id: 'bare', componentId: 'gem', dropRate: 5 },
  ];
  const { data, report } = migrate(d100System([straight('x', { dropRows: leftovers })]));
  const { dropRows } = taskOf(data, 's', 'x');
  assert.deepEqual(dropRows.slice(1), [
    { ...leftovers[0], enabled: false },
    leftovers[1],
    { ...leftovers[2], enabled: false },
  ]);
  assert.equal(dropRows[0].enabled, true);
  assert.equal(report.converted[0].leftoverRows, 2);
  const aliased = taskOf(migrate(d100System([x({ itemDrops: leftovers })])).data, 's', 'x');
  assert.deepEqual([aliased.itemDrops, aliased.dropRows.slice(1)], [undefined, dropRows.slice(1)]);
});

test('row ids are deterministic and avoid kept rows, adjustment keys and repeats', () => {
  const ids = ['r', 'r', undefined, '  ', 'kept', 'adj', 'pad'];
  const rows = ids.map((id) => ore(id === undefined ? {} : { id }));
  const data = d100System([straight('x', { dropRows: [{ id: ' x-drop-kept ' }] }, rows)]);
  data.environments = [
    { craftingSystemId: 'other', taskDropRateAdjustments: { x: { ' x-drop-adj ': 2, ' ': 1 } } },
    { craftingSystemId: 's', taskDropRateAdjustments: { ' x': { 'x-drop-pad': 3 } } },
  ];
  const rowIds = (input) => taskOf(migrate(input).data, 's', 'x').dropRows.map((row) => row.id);
  const expected = ['r', '2', '3', '4', 'kept-2', 'adj-2', 'pad-2'].map((id) => `x-drop-${id}`);
  assert.deepEqual(rowIds(data), [...expected, ' x-drop-kept ']);
  assert.deepEqual(rowIds(data), rowIds(structuredClone(data)));
  const unnamed = { resolutionMode: 'straight', resultGroups: [{ results: [ore()] }] };
  const derived = sliceOf(migrate(d100System([unnamed])).data, 's').tasks[2].dropRows[0].id;
  assert.equal(derived, 'task-gather-drop-1');
});

const named = (id, wasEnabled = true) => ({
  systemId: 's',
  systemName: 'System s',
  taskId: id,
  taskName: `Task ${id}`,
  wasEnabled,
});

const ore = (fields = {}) => ({ componentId: 'ore', ...fields });
const x = (fields = {}) => straight('x', fields);
const two = (fields = {}) => straight('x', fields, [ore({ id: 'r1' }), ore({ id: 'r2' })]);
const one = (result) => straight('x', {}, [result]);
const rules = (rewardSelectionMode, ...limit) => ({
  rules: { rewardSelectionMode, ...(limit.length > 0 && { rewardLimit: limit[0] }) },
});
const LEGACY = { rules: undefined };
const adjust = (craftingSystemId, value) => ({
  craftingSystemId,
  taskDropRateAdjustments: { x: { r: value } },
});

/** `[label, reason or null when it converts, candidate, slice fields]`. */
const SWITCH_OFF_CASES = [
  ['all drops', null, two()],
  ['highest ranked, one row', null, x(), rules('highestRankedDrop')],
  ['highest ranked, two rows', 'limitedRewards', two(), rules('highestRankedDrop')],
  ['limit covers the rows', null, two(), rules('limitedDrops', 9)],
  ['limit as text', null, two(), rules('limitedDrops', '2')],
  ['limit below the rows', 'limitedRewards', two(), rules('limitedDrops', 1)],
  ['fractional limit', 'limitedRewards', two(), rules('limitedDrops', 1.9)],
  ['absent limit is one', 'limitedRewards', two(), rules('limitedDrops')],
  ['rarest, one row', null, x(), rules('rarestDrop')],
  ['rarest, two rows', 'limitedRewards', two(), rules('rarestDrop')],
  ['rarest limit covers the rows', null, two(), rules('limitedRarestDrops', 2)],
  ['rarest limit below the rows', 'limitedRewards', two(), rules('limitedRarestDrops', 1)],
  ['unknown rule, one row', null, x(), rules('bogus')],
  ['unknown rule, two rows', 'limitedRewards', two(), rules('bogus')],
  ['legacy all drops', null, two({ itemSelectionMode: 'allDrops' }), LEGACY],
  ['legacy rules list', null, two({ itemSelectionMode: 'allDrops' }), { rules: [] }],
  ['legacy highest', 'limitedRewards', two({ itemSelectionMode: 'highestRankedDrop' }), LEGACY],
  [
    'legacy limited is highest',
    'limitedRewards',
    two({ itemSelectionMode: 'limitedDrops' }),
    LEGACY,
  ],
  ['legacy absent, one row', null, x(), LEGACY],
  ['modifier negative', 'gatheringModifier', x({ gatheringModifier: { value: -1 } })],
  ['modifier negative text', 'gatheringModifier', x({ gatheringModifier: { value: '-3' } })],
  ['legacy modifier alias', 'gatheringModifier', x({ modifier: { value: -1 } })],
  ['modifier positive', null, x({ gatheringModifier: { value: 2 } })],
  ['modifier zero', null, x({ gatheringModifier: { value: 0 } })],
  [
    'modifier formula only',
    'gatheringModifier',
    x({ gatheringModifier: { formula: '-5', macroUuid: 'M' } }),
  ],
  ['modifier bare number', 'gatheringModifier', x({ gatheringModifier: -4 })],
  ['item only', null, one({ itemUuid: 'Item.herb', quantity: 3 })],
  ['stray unit', null, one(ore({ unit: 'kg' }))],
  ['no result sets', 'emptyResults', task('x', 'straight')],
  ['empty result set', 'emptyResults', straight('x', {}, [])],
  ['malformed result set', 'emptyResults', task('x', 'straight', { resultGroups: [null] })],
  ['two result sets', 'severalResultSets', x({ resultGroups: [{ results: [ore()] }, {}] })],
  ['choice group', 'choiceGroup', one({ id: 'c', alternatives: [ore(), ore()] })],
  ['currency', 'unsupportedResult', one({ kind: 'currency', unit: 'gp', quantity: 2 })],
  ['knowledge', 'unsupportedResult', one({ kind: 'knowledge', recipeId: 'rec' })],
  ['nothing to award', 'unsupportedResult', one({ quantity: 1 })],
  ['formula quantity', 'unsupportedResult', one(ore({ quantityFormula: '1d4' }))],
  ['zero quantity', 'unsupportedResult', one(ore({ quantity: 0 }))],
  ['negative quantity', 'unsupportedResult', one(ore({ quantity: -1 }))],
  ['fractional quantity', 'unsupportedResult', one(ore({ quantity: 1.5 }))],
  ['string quantity', 'unsupportedResult', one(ore({ quantity: '2' }))],
  ['property macro', 'unsupportedResult', one(ore({ propertyMacroUuid: 'Macro.x' }))],
  ['disclosure', 'unsupportedResult', one(ore({ disclosure: { openSheet: true } }))],
  ['all of', 'unsupportedResult', one({ allOf: [ore()] })],
  ['not an object', 'unsupportedResult', one(null)],
  ['other mode', 'otherMode', task('x', 'routed')],
];

test('a straight task converts whenever it awards the same items, else names its reason', () => {
  for (const [label, reason, candidate, extra = {}] of SWITCH_OFF_CASES) {
    const data = d100System([candidate], extra);
    if (extra === LEGACY) delete data.gatheringConfig.systems.s.rules;
    data.environments = [adjust('s', -100)];
    const { data: migrated, report } = migrate(data);
    const written = taskOf(migrated, 's', 'x');
    const { resolutionMode: mode, ...authored } = candidate;
    const expected = reason && { ...authored, enabled: false, modeSwitchOff: { mode, reason } };
    assert.deepEqual(written, expected || { ...authored, dropRows: written.dropRows }, label);
    assert.equal(report.converted.length, reason ? 0 : 1, label);
    assert.deepEqual(report.switchedOff, reason ? [{ ...named('x'), mode, reason }] : [], label);
  }
});

test('outside a d100 system a straight task and an unknown mode, read as d100, are switched off', () => {
  const { data } = migrate(
    world([
      [
        's',
        { tasks: [task('a', 'routed'), task('b', 'routed'), straight('x'), task('y', 'simple')] },
      ],
    ])
  );
  assert.deepEqual(taskOf(data, 's', 'x').modeSwitchOff, { mode: 'straight', reason: 'otherMode' });
  assert.deepEqual(taskOf(data, 's', 'y').modeSwitchOff, { mode: 'd100', reason: 'otherMode' });
});

test('tasks with missing or repeated ids are reported by position and name', () => {
  const tasks = [
    task('a', 'd100'),
    task('a', 'd100'),
    { name: 'Unnamed', resolutionMode: 'routed' },
    task('a', 'routed'),
  ];
  const { report } = migrate(world([['s', { tasks }]]));
  const expected = [
    ['task-unnamed', 'Unnamed'],
    ['a', 'Task a'],
  ];
  assert.deepEqual(
    report.switchedOff.map(({ taskId, taskName }) => [taskId, taskName]),
    expected
  );
});

test('the report names each elected system with its mode, check, counts and tie', () => {
  const { report } = migrate(
    world([
      ['a', { tasks: [task('x', 'routed'), task('y', 'progressive')] }],
      ['b', { tasks: [straight('x')] }],
    ])
  );
  const n = (d100, routed, progressive, straight) => ({ d100, routed, progressive, straight });
  const of = (id) => ({ systemId: id, systemName: `System ${id}` });
  assert.deepEqual(report.systems, [
    { ...of('a'), mode: 'routed', checkEnabled: true, tie: true, counts: n(0, 1, 1, 0) },
    { ...of('b'), mode: 'simple', checkEnabled: false, tie: false, counts: n(0, 0, 0, 1) },
  ]);
});

test('import and the world migration share one per-system election', () => {
  const data = d100System([straight('x'), task('y', 'routed')]);
  data.environments = [adjust('s', 0)];
  const frozen = deepFreeze(structuredClone(data));
  const single = applyGatheringModeElection({
    system: frozen.systems[0],
    slice: frozen.gatheringConfig.systems.s,
    environments: frozen.environments,
  });
  const { data: migrated, report } = migrate(data);
  assert.deepEqual(single.system, migrated.systems[0]);
  assert.deepEqual(single.slice, sliceOf(migrated, 's'));
  assert.deepEqual(single.report, report);
  assert.equal(
    applyGatheringModeElection({ system: frozen.systems[0], slice: sliceOf(migrated, 's') }),
    null
  );
});

test('a throw part way through leaves the input untouched', () => {
  const data = d100System([straight('x')]);
  const before = structuredClone(data);
  const broken = {};
  Object.defineProperty(broken, 'tasks', { enumerable: true, get: () => assert.fail('boom') });
  data.systems.push(system('late'));
  data.gatheringConfig.systems.late = broken;
  assert.throws(() => migrateGatheringSystemModes(data));
  assert.deepEqual(data.systems.slice(0, 1), before.systems);
  assert.deepEqual(data.gatheringConfig.systems.s, before.gatheringConfig.systems.s);
});

test('a second run changes nothing and reports nothing', () => {
  const data = world(
    [
      ['a', { rules: ALL_DROPS, tasks: [task('x', 'd100'), straight('y'), task('z', 'routed')] }],
      ['b', { tasks: [straight('x'), straight('y'), task('z', 'progressive')] }],
      ['c', undefined],
    ],
    [adjust('a', 5)]
  );
  const first = migrate(data);
  const second = migrate(first.data);
  assert.deepEqual(second.changes, {});
  assert.deepEqual(second.data, first.data);
  assert.deepEqual(second.report, { systems: [], converted: [], switchedOff: [] });
});

test('a large world migrates in bounded time', () => {
  const modes = ['d100', 'd100', 'straight', 'routed', 'progressive'];
  const entries = Array.from({ length: 200 }, (_, s) => [
    `s${s}`,
    {
      rules: ALL_DROPS,
      tasks: Array.from({ length: 500 }, (_, t) =>
        modes[t % 5] === 'straight' ? straight(`t${t}`) : task(`t${t}`, modes[(t + s) % 5])
      ),
    },
  ]);
  const environments = entries.flatMap(([id]) =>
    Array.from({ length: 50 }, (_, e) => ({
      craftingSystemId: id,
      taskDropRateAdjustments: { [`t${e * 5 + 2}`]: { r: e % 2 } },
    }))
  );
  const started = performance.now();
  const { report } = migrate(world(entries, environments));
  assert.ok(performance.now() - started < 15_000);
  assert.equal(report.systems.length, 200);
});

test('a system id of __proto__ is written as its own slice, never as the prototype', () => {
  const data = { systems: [system('__proto__')], gatheringConfig: JSON.parse('{"systems":{}}') };
  const { changes } = migrate(data);
  const slices = changes.gatheringConfig.systems;
  assert.equal(Object.hasOwn(slices, '__proto__'), true);
  assert.equal(Object.getPrototypeOf(slices), Object.prototype);
  assert.equal(JSON.parse(JSON.stringify(slices)).__proto__.resolutionMode, 'd100');
});

/** The console warnings `run` writes, and its answer. */
function warnings(run) {
  const { warn } = console;
  const seen = [];
  console.warn = (...args) => {
    seen.push(args.join(' '));
  };
  try {
    return { answer: run(), seen };
  } finally {
    console.warn = warn;
  }
}

test('an unusable authored value is replaced, with one plain warning naming its system', () => {
  for (const slice of [['tasks'], 'tasks']) {
    const { answer, seen } = warnings(() => migrate(world([['s', slice]])));
    assert.equal(sliceOf(answer.data, 's').resolutionMode, 'd100');
    assert.deepEqual([seen.length, seen[0]?.includes('System s')], [1, true], String(slice));
  }
  const rows = straight('x', { dropRows: 'rows' });
  const { answer, seen } = warnings(() => migrate(d100System([rows])));
  assert.deepEqual(taskOf(answer.data, 's', 'x').dropRows.length, 1);
  assert.deepEqual([seen.length, seen[0]?.includes('System s')], [1, true]);
  const bare = warnings(() => migrate({ systems: [system('s')], gatheringConfig: 'config' }));
  assert.equal(sliceOf(bare.answer.data, 's').resolutionMode, 'd100');
  assert.deepEqual([bare.seen.length, bare.seen[0]?.includes('System s')], [1, true]);
  const clean = warnings(() => migrate(d100System([straight('x')])));
  assert.deepEqual(clean.seen, []);
});

test('a stored drop row that is not an object never becomes a drop row of a converted task', () => {
  const object = { id: 'old', componentId: 'ore', dropRate: 40 };
  for (const key of ['dropRows', 'itemDrops']) {
    const stored = ['ore', object, null, 7];
    const keptRows = ['ore', { id: 'k', componentId: 'ore' }];
    const offRows = ['ore'];
    const tasks = [
      straight('x', { [key]: stored }),
      task('kept', 'd100', { [key]: keptRows }),
      task('off', 'routed', { [key]: offRows, resultGroups: [{ id: 'g', name: 'Success' }] }),
    ];
    const { answer, seen } = warnings(() => migrate(d100System(tasks)));
    const converted = taskOf(answer.data, 's', 'x');
    assert.deepEqual(
      converted.dropRows.slice(1),
      [{ ...object, enabled: false }],
      `${key}: only the object row is kept, turned off`
    );
    assert.equal(converted.dropRows[0].enabled, true, key);
    assert.deepEqual([seen.length, seen[0]?.includes('System s')], [1, true], key);
    assert.deepEqual(taskOf(answer.data, 's', 'kept')[key], keptRows, `${key}: a kept task`);
    assert.deepEqual(taskOf(answer.data, 's', 'off')[key], offRows, `${key}: a switched-off task`);
  }
});
