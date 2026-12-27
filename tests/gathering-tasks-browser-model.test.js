/**
 * The task browser row's model: the mode count and its singular, the active environments, the
 * stamina fact while stamina is on, and a duration read as the engine reads it.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { readTaskDuration } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskDurationModel.js';
import { taskModeCount } from '../src/ui/svelte/apps/manager/gatheringTaskCounts.js';
import {
  taskDurationChip,
  taskRowMeta,
  taskTagChips,
} from '../src/ui/svelte/apps/manager/gatheringTasksBrowserModel.js';
import { localizeOr } from '../src/ui/svelte/util/localizeOr.js';
import { formatTimeRequirementCompact } from '../src/ui/svelte/util/recipeDuration.js';
import { normalizeTimeRequirement } from '../src/utils/timeRequirement.js';

import { installKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';

const sets = (...sizes) =>
  sizes.map((size, index) => ({ id: `g${index}`, results: Array.from({ length: size }) }));
const TASK = {
  id: 't1',
  enabled: true,
  staminaCost: 4,
  dropRows: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
  resultGroups: sets(3, 1),
};
const ONES = { ...TASK, dropRows: [{ id: 'a' }], resultGroups: sets(1) };
const ENVIRONMENTS = [
  { id: 'e1', craftingSystemId: 's1', enabled: true },
  { id: 'e2', craftingSystemId: 's1', enabled: true },
];
const studio = (mode, extra = {}) => ({
  mode,
  staminaOn: true,
  environments: ENVIRONMENTS,
  systemId: 's1',
  conditionSettings: null,
  ...extra,
});
const factText = (task, source, id) =>
  taskRowMeta(task, source).find((fact) => fact.id === id)?.text;
let restore;

describe('gathering task browser row model', () => {
  before(() => {
    restore = installKeyedI18n({ fillSlots: true });
  });
  after(() => restore?.());

  const MODES = [
    [
      'd100',
      3,
      'FABRICATE.Admin.Manager.Environment.Tasks.Row.DropRuleMany',
      'FABRICATE.Admin.Manager.Environment.Tasks.Row.DropRuleOne',
    ],
    [
      'simple',
      2,
      'FABRICATE.Admin.Manager.Environment.Tasks.Row.ResultSetMany',
      'FABRICATE.Admin.Manager.Environment.Tasks.Row.ResultSetOne',
    ],
    [
      'routed',
      2,
      'FABRICATE.Admin.Manager.Environment.Tasks.Row.ResultSetMany',
      'FABRICATE.Admin.Manager.Environment.Tasks.Row.ResultSetOne',
    ],
    [
      'progressive',
      3,
      'FABRICATE.Admin.Manager.Environment.Tasks.Row.AwardStepMany',
      'FABRICATE.Admin.Manager.Environment.Tasks.Row.AwardStepOne',
    ],
    [
      null,
      3,
      'FABRICATE.Admin.Manager.Environment.Tasks.Row.DropRuleMany',
      'FABRICATE.Admin.Manager.Environment.Tasks.Row.DropRuleOne',
    ],
  ];
  for (const [mode, count, many, one] of MODES) {
    it(`counts ${mode ?? 'a world not yet upgraded'} with its own noun and singular`, () => {
      assert.equal(taskModeCount(TASK, mode), count);
      assert.equal(factText(TASK, studio(mode), 'mode'), rendered(many, { count: String(count) }));
      assert.equal(factText(ONES, studio(mode), 'mode'), rendered(one, { count: '1' }));
    });
  }

  it('leaves the Failure set out of every count of what a success awards', () => {
    const failure = { id: 'f', role: 'failure', results: [{ id: 'x' }] };
    const task = { ...TASK, resultGroups: [failure, ...sets(2)] };
    assert.equal(taskModeCount(task, 'simple'), 1);
    assert.equal(taskModeCount(task, 'routed'), 1);
    assert.equal(taskModeCount(task, 'progressive'), 2);
  });

  it('counts a Simple task’s Failure set on the row while its system awards it', () => {
    const failure = { id: 'f', role: 'failure', results: [{ id: 'x' }] };
    const task = { ...TASK, resultGroups: [...sets(2), failure] };
    const many = 'FABRICATE.Admin.Manager.Environment.Tasks.Row.ResultSetMany';
    const one = 'FABRICATE.Admin.Manager.Environment.Tasks.Row.ResultSetOne';
    const under = (enabled, failureResultPolicy, mode = 'simple') =>
      studio(mode, { system: { gatheringCraftingCheck: { enabled, failureResultPolicy } } });
    assert.equal(factText(task, under(true, 'perRecord'), 'mode'), rendered(many, { count: '2' }));
    for (const [label, source] of [
      ['results on failure off', under(true, 'never')],
      ['the check off', under(false, 'perRecord')],
      ['Routed', under(true, 'perRecord', 'routed')],
    ]) {
      assert.equal(factText(task, source, 'mode'), rendered(one, { count: '1' }), label);
    }
  });

  it('counts the active environments, singular for one', () => {
    assert.equal(
      factText(TASK, studio('d100'), 'environments'),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.Row.ActiveEnvironmentMany', {
        count: '2',
      })
    );
    const single = studio('d100', { environments: ENVIRONMENTS.slice(0, 1) });
    assert.equal(
      factText(TASK, single, 'environments'),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.Row.ActiveEnvironmentOne', { count: '1' })
    );
  });

  it('leaves an environment whose conditions the task waits for out of the count', () => {
    const waiting = { ...TASK, weather: ['rain'] };
    const under = (current) =>
      studio('d100', {
        conditionSettings: { weather: { enabled: true, current, values: ['rain', 'clear'] } },
      });
    const many = 'FABRICATE.Admin.Manager.Environment.Tasks.Row.ActiveEnvironmentMany';
    assert.equal(factText(waiting, under('rain'), 'environments'), rendered(many, { count: '2' }));
    assert.equal(factText(waiting, under('clear'), 'environments'), rendered(many, { count: '0' }));
  });

  it('shows stamina only while stamina is on', () => {
    assert.deepEqual(
      taskRowMeta(TASK, studio('d100')).map((fact) => fact.id),
      ['mode', 'environments', 'stamina']
    );
    assert.equal(
      factText(TASK, studio('d100'), 'stamina'),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.Row.Stamina', {
        count: String(TASK.staminaCost),
      })
    );
    assert.deepEqual(
      taskRowMeta(TASK, studio('d100', { staminaOn: false })).map((fact) => fact.id),
      ['mode', 'environments']
    );
    assert.equal(
      factText({ id: 't1' }, studio('d100'), 'stamina'),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.Row.Stamina', { count: '0' })
    );
  });

  const DURATIONS = [
    [{ hours: 0.5 }, 'timed'],
    [{ hours: 2, weeks: 1 }, 'timed'],
    [{ weeks: 2 }, 'immediate'],
    [{}, 'immediate'],
    [null, 'immediate'],
  ];
  for (const [stored, state] of DURATIONS) {
    it(`labels ${JSON.stringify(stored)} as the engine waits it`, () => {
      const effective = normalizeTimeRequirement(stored);
      const { label } = readTaskDuration(stored);
      const expected = effective
        ? formatTimeRequirementCompact(effective, localizeOr)
        : localized('FABRICATE.Admin.Manager.Environment.Tasks.DurationImmediate');
      assert.equal(label, expected);
      const chip = taskDurationChip({ timeRequirement: stored });
      assert.equal(chip.state, state);
      assert.equal(
        chip.label,
        state === 'timed'
          ? rendered('FABRICATE.Admin.Manager.Environment.Tasks.Row.Timed', { duration: label })
          : label
      );
    });
  }

  it('marks a duration players cannot start as invalid, neither timed nor immediate', () => {
    for (const stored of [{ hours: 'x' }, { hours: 2, days: -1 }]) {
      const chip = taskDurationChip({ timeRequirement: stored });
      assert.equal(chip.state, 'invalid', JSON.stringify(stored));
      assert.equal(chip.tone, 'warning');
      assert.equal(
        chip.label,
        localized('FABRICATE.Admin.Manager.Environment.Tasks.DurationInvalid')
      );
    }
  });

  it('reports what the engine reading leaves out of a stored duration', () => {
    assert.deepEqual(readTaskDuration({ hours: 2 }), {
      effective: { hours: 2 },
      label: formatTimeRequirementCompact({ hours: 2 }, localizeOr),
      invalid: false,
      exact: true,
      ignored: [],
      fractional: [],
      unusable: [],
    });
    const odd = readTaskDuration({ hours: 1.5, weeks: 2, days: -1, minutes: 0 });
    assert.equal(odd.exact, false);
    assert.deepEqual(odd.ignored, ['weeks']);
    assert.deepEqual(odd.fractional, ['hours']);
    assert.deepEqual(odd.unusable, ['days']);
    assert.equal(readTaskDuration({ hours: 2, days: -1 }).exact, false, 'an unusable field alone');
  });

  it('names tags from the vocabulary and keeps an unknown id as stored', () => {
    const config = {
      vocabularies: { biomes: { values: [{ id: 'forest', label: 'Forest' }] } },
      conditions: { weather: { values: [{ id: 'rain', label: 'Rain' }] } },
    };
    const chips = taskTagChips({ biomes: ['forest', 'moon'], weather: ['rain'] }, config);
    assert.deepEqual(
      chips.map((chip) => [chip.key, chip.label]),
      [
        ['biome:forest', 'Forest'],
        ['biome:moon', 'moon'],
        ['weather:rain', 'Rain'],
      ]
    );
  });

  it('draws biomes in their authored colour first, then time of day, then weather', () => {
    const biome = { id: 'forest', label: 'Forest', icon: 'fas fa-leaf', customColor: '#123456' };
    const config = { vocabularies: { biomes: { values: [biome] } } };
    const task = { weather: ['rain', ''], timeOfDay: ['dawn'], biomes: ['forest'] };
    const chips = taskTagChips(task, config);
    assert.deepEqual(
      chips.map((chip) => [chip.kind, chip.icon]),
      [
        ['biome', biome.icon],
        ['timeOfDay', 'fas fa-clock'],
        ['weather', 'fas fa-cloud-sun'],
      ]
    );
    assert.ok(chips[0].style.includes(biome.customColor));
  });
});
