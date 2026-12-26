/**
 * The browsed gathering task's inspector model: its four facts in each mode, and the mode's own
 * list of drop rules, result sets or award steps.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  inspectorEnvironments,
  taskInspectorFacts,
  taskInspectorList,
} from '../src/ui/svelte/apps/manager/environment/gatheringTaskInspectorModel.js';
import { readTaskDuration } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskDurationModel.js';

import { installKeyedI18n, rendered } from './helpers/localizedCopy.js';

const BROWSE = 'FABRICATE.Admin.Manager.Environment.Tasks.Browse';
const components = [
  { id: 'hide', name: 'Balehound Hide', img: 'hide.webp', difficulty: 5 },
  { id: 'shard', name: 'Ashglass Shard', img: 'shard.webp' },
];
const task = {
  id: 't1',
  enabled: true,
  biomes: ['forest', 'moor'],
  staminaCost: 4,
  timeRequirement: { hours: 6 },
  dropRows: [
    { id: 'd1', componentId: 'hide', dropRate: 90 },
    { id: 'd2', componentId: 'missing', dropRate: 140 },
  ],
  resultGroups: [
    { id: 'g1', name: 'Success', results: [{ id: 'r1', componentId: 'hide' }] },
    { id: 'g2', name: '', results: [{ id: 'r2', componentId: 'shard' }, { id: 'r3' }] },
  ],
};
const studioIn = (mode, extra = {}) => ({
  mode,
  staminaOn: false,
  components,
  environments: [{ id: 'e1', craftingSystemId: 's1', enabled: true, biomes: ['forest'] }],
  systemId: 's1',
  conditionSettings: null,
  ...extra,
});
const factValues = (mode, extra = {}) =>
  taskInspectorFacts(task, studioIn(mode, extra), 2).map(({ id, value }) => [id, value]);

let restoreI18n;

describe('gathering task inspector model', () => {
  before(() => {
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => restoreI18n?.());

  it('counts the mode, the active environments, the duration and the biomes', () => {
    assert.deepEqual(factValues('d100'), [
      ['mode', 2],
      ['environments', 2],
      ['duration', readTaskDuration(task.timeRequirement).label],
      ['biomes', 2],
    ]);
    assert.deepEqual(factValues('routed')[0], ['mode', 2]);
    // A progressive task's steps are its one result set's results.
    assert.deepEqual(factValues('progressive')[0], ['mode', 1]);
  });

  it('shows the stamina cost in place of the biomes while stamina is on', () => {
    assert.deepEqual(factValues('simple', { staminaOn: true }).at(-1), ['stamina', 4]);
  });

  it('labels the mode fact in its own word, keeping drop rules before the upgrade', () => {
    const label = (mode) => taskInspectorFacts(task, studioIn(mode), 0)[0].label;
    assert.equal(label('d100'), rendered(`${BROWSE}.DropRules`));
    assert.equal(label(null), rendered(`${BROWSE}.DropRules`));
    assert.equal(label('simple'), rendered(`${BROWSE}.ResultSets`));
    assert.equal(label('routed'), rendered(`${BROWSE}.ResultSets`));
    assert.equal(label('progressive'), rendered(`${BROWSE}.AwardSteps`));
  });

  it('lists d100 drop rules with their component, an unknown one by its id, and its chance', () => {
    const list = taskInspectorList(task, studioIn('d100'));
    assert.equal(list.mode, 'd100');
    assert.equal(list.title, rendered(`${BROWSE}.DropRules`));
    assert.deepEqual(
      list.rows.map(({ id, name, art, value }) => [id, name, art, value]),
      [
        ['d1', 'Balehound Hide', 'hide.webp', rendered(`${BROWSE}.Chance`, { chance: 90 })],
        ['d2', 'missing', 'icons/svg/item-bag.svg', rendered(`${BROWSE}.Chance`, { chance: 100 })],
      ]
    );
  });

  it('lists simple and routed result sets with their result counts', () => {
    for (const [mode, title] of [
      ['simple', 'ResultSets'],
      ['routed', 'ResultsByOutcome'],
    ]) {
      const list = taskInspectorList(task, studioIn(mode));
      assert.equal(list.title, rendered(`${BROWSE}.${title}`));
      assert.deepEqual(
        list.rows.map(({ name, value }) => [name, value]),
        [
          ['Success', rendered(`${BROWSE}.ResultOne`, { count: 1 })],
          [rendered(`${BROWSE}.UnnamedSet`), rendered(`${BROWSE}.ResultMany`, { count: 2 })],
        ]
      );
    }
  });

  it("lists progressive award steps with each component's DC, or no difficulty", () => {
    const steps = { ...task, resultGroups: [task.resultGroups[1], task.resultGroups[0]] };
    steps.resultGroups[0] = {
      results: [
        { id: 's1', componentId: 'hide' },
        { id: 's2', componentId: 'shard' },
      ],
    };
    const list = taskInspectorList(steps, studioIn('progressive'));
    assert.equal(list.title, rendered(`${BROWSE}.AwardSteps`));
    assert.deepEqual(
      list.rows.map(({ name, value }) => [name, value]),
      [
        [
          rendered(`${BROWSE}.AwardStep`, { index: 1, component: 'Balehound Hide' }),
          rendered('FABRICATE.Admin.Manager.Recipe.CheckDcValue', { dc: 5 }),
        ],
        [
          rendered(`${BROWSE}.AwardStep`, { index: 2, component: 'Ashglass Shard' }),
          rendered('FABRICATE.Admin.Manager.Recipe.DifficultyUnset'),
        ],
      ]
    );
  });

  it("reads the task's environments through the studio, and none for no task", () => {
    const { entries, activeCount } = inspectorEnvironments(task, studioIn('d100'));
    assert.deepEqual(
      entries.map(({ environment, state }) => [environment.id, state]),
      [['e1', 'includedByMatch']]
    );
    assert.equal(activeCount, 1);
    assert.deepEqual(inspectorEnvironments(null, studioIn('d100')), {
      entries: [],
      activeCount: 0,
    });
  });
});
