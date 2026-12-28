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

import { installKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';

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
    {
      id: 'g1',
      name: 'Success',
      checkOutcomeIds: ['great'],
      results: [{ id: 'r1', componentId: 'hide' }],
    },
    { id: 'g2', name: '', results: [{ id: 'r2', componentId: 'shard' }, { id: 'r3' }] },
    { id: 'gf', name: '', role: 'failure', results: [{ id: 'rf', componentId: 'hide' }] },
  ],
};
const TIERS = [{ id: 'great', name: 'Success' }];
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
    // The Failure set is not counted, and a progressive task's steps are its success set's results.
    assert.deepEqual(factValues('routed')[0], ['mode', 2]);
    assert.deepEqual(factValues('progressive')[0], ['mode', 1]);
  });

  it("counts a Simple task's Failure set only while a failed attempt awards it, as its row does", () => {
    const simple = (check) => factValues('simple', { system: { gatheringCraftingCheck: check } });
    assert.deepEqual(simple({ enabled: true, failureResultPolicy: 'perRecord' })[0], ['mode', 3]);
    assert.deepEqual(simple({ enabled: true, failureResultPolicy: 'never' })[0], ['mode', 2]);
    const listed = (failureResultPolicy) =>
      taskInspectorList(
        task,
        studioIn('simple', {
          system: { gatheringCraftingCheck: { enabled: true, failureResultPolicy } },
        })
      ).rows.map((row) => [row.id, row.name]);
    const FAILURE = localized('FABRICATE.Admin.Manager.Environment.Tasks.Results.FailureSet');
    assert.deepEqual(listed('perRecord').at(-1), ['gf', FAILURE], 'the list holds what it counts');
    assert.deepEqual(
      listed('never').map(([id]) => id),
      ['g1', 'g2']
    );
    assert.deepEqual(simple({ enabled: false, failureResultPolicy: 'perRecord' })[0], ['mode', 2]);
  });

  it('reads a duration players cannot start as invalid', () => {
    const broken = { ...task, timeRequirement: { days: -1 } };
    const duration = taskInspectorFacts(broken, studioIn('d100'), 2).find(
      (fact) => fact.id === 'duration'
    );
    assert.equal(
      duration.value,
      localized('FABRICATE.Admin.Manager.Environment.Tasks.DurationInvalid')
    );
  });

  it('takes a singular label for a count of one', () => {
    const one = {
      ...task,
      biomes: ['forest'],
      dropRows: [task.dropRows[0]],
      resultGroups: [task.resultGroups[0], task.resultGroups[2]],
    };
    const labels = (mode, active) =>
      taskInspectorFacts(one, studioIn(mode), active).map(({ id, label }) => [id, label]);
    assert.deepEqual(labels('d100', 1), [
      ['mode', rendered(`${BROWSE}.DropRule`)],
      ['environments', rendered(`${BROWSE}.ActiveEnvironment`)],
      ['duration', rendered(`${BROWSE}.Duration`)],
      ['biomes', rendered(`${BROWSE}.Biome`)],
    ]);
    assert.equal(labels('simple', 1)[0][1], rendered(`${BROWSE}.ResultSet`));
    assert.equal(labels('progressive', 1)[0][1], rendered(`${BROWSE}.AwardStepOne`));
    assert.equal(
      labels('d100', 0)[1][1],
      rendered('FABRICATE.Admin.Manager.Environment.ActiveEnvironments')
    );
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
    // A progressive task's count is its success set's one step here, so the label is singular.
    assert.equal(label('progressive'), rendered(`${BROWSE}.AwardStepOne`));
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

  it('lists simple and routed result sets with their result counts, leaving the Failure set out', () => {
    for (const [mode, title] of [
      ['simple', 'ResultSets'],
      ['routed', 'ResultsByOutcome'],
    ]) {
      const list = taskInspectorList(task, studioIn(mode, { routedTiers: TIERS }));
      assert.equal(list.title, rendered(`${BROWSE}.${title}`));
      assert.deepEqual(
        list.rows.map(({ id, name, value }) => [id, name, value]),
        [
          ['g1', 'Success', rendered(`${BROWSE}.ResultOne`, { count: 1 })],
          [
            'g2',
            rendered('FABRICATE.Admin.Manager.Environment.Tasks.Results.UnnamedSet', { n: 2 }),
            rendered(`${BROWSE}.ResultMany`, { count: 2 }),
          ],
        ]
      );
    }
  });

  it('marks a routed set that lists no outcome tier, by the engine rule', () => {
    const unmatched = (mode, routedTiers) =>
      taskInspectorList(task, studioIn(mode, { routedTiers })).rows.map((row) => row.unmatched);
    assert.deepEqual(unmatched('routed', TIERS), [false, true]);
    // A tier routes by its id: one of the set's name but another id is no match.
    assert.deepEqual(unmatched('routed', [{ id: 'x', name: 'Success' }]), [true, true]);
    assert.deepEqual(unmatched('routed', [{ id: 'great', name: 'Renamed' }]), [false, true]);
    assert.deepEqual(unmatched('routed', []), [true, true]);
    assert.deepEqual(unmatched('simple', []), [false, false], 'only Routed routes to sets');
  });

  it('marks a set that holds a choice group, which its row chips as Choice', () => {
    const group = { id: 'c1', alternatives: [{ id: 'a1', componentId: 'hide' }, { id: 'a2' }] };
    const holding = {
      ...task,
      resultGroups: [task.resultGroups[0], { ...task.resultGroups[1], results: [group] }],
    };
    for (const mode of ['simple', 'routed']) {
      const rows = taskInspectorList(holding, studioIn(mode, { routedTiers: TIERS })).rows;
      assert.deepEqual(
        rows.map((row) => [row.id, row.choice]),
        [
          ['g1', false],
          ['g2', true],
        ],
        mode
      );
      assert.equal(rows[1].value, rendered(`${BROWSE}.ResultOne`, { count: 1 }), 'a group is one');
    }
  });

  it('says per mode that its list is empty', () => {
    const bare = { id: 't0', dropRows: [], resultGroups: [] };
    for (const [mode, key] of [
      ['d100', 'NoDropRules'],
      ['simple', 'NoResultSets'],
      ['routed', 'NoResultSets'],
      ['progressive', 'NoAwardSteps'],
    ]) {
      const list = taskInspectorList(bare, studioIn(mode));
      assert.deepEqual([list.rows, list.empty], [[], rendered(`${BROWSE}.${key}`)], mode);
    }
  });

  it("lists progressive award steps with each component's DC, or no difficulty", () => {
    const steps = { ...task, resultGroups: [task.resultGroups[1], task.resultGroups[0]] };
    steps.resultGroups[0] = {
      results: [
        { id: 's1', componentId: 'hide' },
        { id: 's2', componentId: 'shard' },
        { id: 's3', componentId: 'ghost' },
        { id: 's4' },
      ],
    };
    // A Failure set ahead of it is not the success set the steps are read from.
    steps.resultGroups.unshift({ id: 'f', role: 'failure', results: [{ id: 'x' }] });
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
        [
          rendered(`${BROWSE}.AwardStep`, { index: 3, component: 'ghost' }),
          rendered('FABRICATE.Admin.Manager.Recipe.DifficultyUnset'),
        ],
        [
          rendered(`${BROWSE}.AwardStep`, {
            index: 4,
            component: rendered('FABRICATE.Admin.Manager.Environment.Tasks.UnresolvedDrop'),
          }),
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

  it("reads the system's conditions, so met weather leaves an environment active", () => {
    const rainy = { ...task, weather: ['rain'] };
    const under = (current) =>
      inspectorEnvironments(
        rainy,
        studioIn('d100', { conditionSettings: { weather: { enabled: true, current } } })
      );
    const met = under('rain');
    assert.deepEqual([met.entries[0].waiting, met.activeCount], [false, 1]);
    const unmet = under('clear');
    assert.deepEqual([unmet.entries[0].waiting, unmet.activeCount], [true, 0]);
  });

  it('lists a manual environment that picks the task, and not one that does not', () => {
    const manual = (id, enabledTaskIds) => ({
      id,
      craftingSystemId: 's1',
      enabled: true,
      compositionMode: 'manual',
      biomes: ['desert'],
      enabledTaskIds,
    });
    const { entries, activeCount } = inspectorEnvironments(
      task,
      studioIn('d100', { environments: [manual('m1', ['t1']), manual('m2', ['other'])] })
    );
    assert.deepEqual(
      entries.map(({ environment, state }) => [environment.id, state]),
      [['m1', 'includedNotMatching']]
    );
    assert.equal(activeCount, 1);
  });
});
