/** The warning Crafting Settings draws under the resolution-mode cards while a switch is staged. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { prepareModeChange } from '../src/systems/manager/resolutionModeChange.js';
import { summarizeModeChange } from '../src/systems/migrateRecipeForModeChange.js';
import { modeChangeWarning } from '../src/ui/svelte/apps/manager/crafting-settings/modeChangeWarning.js';

const EMPTY = Object.freeze({
  migrated: 0,
  deleted: [],
  droppedIngredientSets: [],
  droppedFailureSets: [],
  inertTierLinks: 0,
  needsSetup: 0,
  inertLibrary: { counters: 0, actions: 0 },
  incompleteAfter: 0,
  multiStepOff: false,
});
const english = (key, fallback) => fallback;

/** The warning for `fromMode` → `toMode` over `summary`, in English. */
function warn(fromMode, toMode, summary = {}, runCount = 0) {
  return modeChangeWarning({
    summary: { ...EMPTY, ...summary },
    fromMode,
    toMode,
    systemName: 'Forge',
    runCount,
    text: english,
  });
}
const rowIds = (warning) => warning.rows.map((row) => row.id);
const rowOf = (warning, id) => warning.rows.find((row) => row.id === id);
const RESULT_SETS =
  'Result sets stay. Any failure result set with no line is given a failure line, so it is produced when a step fails. Other result sets are produced only once they have a line.';
const line = (row) => [row.head, row.text].filter(Boolean).join(' ');

describe('a switch into Iterative', () => {
  it('states its title, body, labels and every row in order', () => {
    const warning = warn('routedByCheck', 'iterative', {
      migrated: 3,
      needsSetup: 3,
      inertTierLinks: 7,
      droppedIngredientSets: [{ recipe: 'Multi', step: 1, sets: [{ name: 'b2', index: 1 }] }],
    });
    assert.equal(warning.direction, 'into');
    assert.equal(warning.title, 'Switch Forge to Iterative?');
    assert.equal(
      warning.body,
      'Fabricate doesn’t guess an iterative setup. Recipes keep everything Iterative can use and are flagged until you finish them.'
    );
    assert.deepEqual(
      [warning.keepLabel, warning.applyLabel],
      ['Keep Routed by check', 'Switch to Iterative']
    );
    assert.deepEqual(rowIds(warning), [
      'kept',
      'needsSetup',
      'droppedSets',
      'resultSets',
      'tierLinks',
      'next',
    ]);
    assert.deepEqual(
      warning.rows.map((row) => [row.tone, row.icon]),
      [
        ['success', 'fas fa-check'],
        ['warning', 'fas fa-flag'],
        ['warning', 'fas fa-layer-group'],
        ['info', 'fas fa-layer-group'],
        ['info', 'fas fa-box-archive'],
        ['info', 'fas fa-arrow-right'],
      ]
    );
    assert.deepEqual(warning.rows.map(line), [
      '3 recipes kept with their steps, ingredients, tools, time gates and result sets.',
      'Every recipe is marked Needs iterative setup. A recipe can’t be crafted until it has counters and each step has a success rule.',
      '1 recipe(s) will keep only their first ingredient set; these ingredient sets will be dropped: Multi, step 2 (b2).',
      RESULT_SETS,
      'Outcome-tier assignments are kept, unused: 7 links from check tiers to result sets. The result sets themselves stay.',
      'Next: add counters, then actions, then set up each recipe step.',
    ]);
    assert.equal(warning.blocked, '');
  });

  it('counts the recipes needing setup when not every kept recipe does, with its singulars', () => {
    const many = warn('simple', 'iterative', { migrated: 3, needsSetup: 2 });
    assert.equal(rowOf(many, 'needsSetup').head, '2 recipes are marked Needs iterative setup.');
    const one = warn('simple', 'iterative', { migrated: 2, needsSetup: 1, inertTierLinks: 1 });
    assert.equal(rowOf(one, 'needsSetup').head, '1 recipe is marked Needs iterative setup.');
    assert.equal(
      rowOf(one, 'tierLinks').text,
      '1 link from check tiers to result sets. The result sets themselves stay.'
    );
    const single = warn('simple', 'iterative', { migrated: 1 });
    assert.equal(
      line(rowOf(single, 'kept')),
      '1 recipe kept with its steps, ingredients, tools, time gates and result sets.'
    );
  });

  it('omits the setup, tier-link and run rows at zero', () => {
    assert.deepEqual(rowIds(warn('simple', 'iterative', { migrated: 2 })), [
      'kept',
      'resultSets',
      'next',
    ]);
  });

  it('states what the result sets become whether or not tier links are kept', () => {
    for (const inertTierLinks of [0, 3]) {
      const row = rowOf(
        warn('routedByCheck', 'iterative', { migrated: 1, inertTierLinks }),
        'resultSets'
      );
      assert.ok(row, `the row is drawn at ${inertTierLinks} tier links`);
      assert.deepEqual(
        [row.tone, row.icon, row.head, row.text],
        ['info', 'fas fa-layer-group', '', RESULT_SETS]
      );
    }
    assert.ok(
      !rowOf(warn('iterative', 'simple', { migrated: 1 }), 'resultSets'),
      'only into Iterative'
    );
  });

  it('states the runs in progress before Next, and blocks', () => {
    const many = warn('simple', 'iterative', { migrated: 1 }, 2);
    assert.deepEqual(rowIds(many), ['kept', 'resultSets', 'runs', 'next']);
    assert.deepEqual(
      [rowOf(many, 'runs').tone, rowOf(many, 'runs').icon, line(rowOf(many, 'runs'))],
      [
        'danger',
        'fas fa-hourglass-half',
        '2 crafting runs are in progress. They can’t continue under Iterative.',
      ]
    );
    assert.equal(
      many.blocked,
      'Blocked until the 2 crafting runs in progress are finished or cancelled.'
    );
    const one = warn('simple', 'iterative', { migrated: 1 }, 1);
    assert.equal(
      line(rowOf(one, 'runs')),
      '1 crafting run is in progress. It can’t continue under Iterative.'
    );
    assert.equal(
      one.blocked,
      'Blocked until the crafting run in progress is finished or cancelled.'
    );
  });
});

describe('a switch out of Iterative', () => {
  it('states the library, the step fields, the incomplete recipes, the migration and no runs', () => {
    const warning = warn('iterative', 'simple', {
      migrated: 4,
      incompleteAfter: 2,
      inertLibrary: { counters: 3, actions: 5 },
    });
    assert.equal(warning.direction, 'out');
    assert.equal(warning.title, 'Switch Forge to Simple?');
    assert.equal(warning.body, 'Switching back restores the iterative setup.');
    assert.deepEqual(
      [warning.keepLabel, warning.applyLabel],
      ['Keep Iterative', 'Switch to Simple']
    );
    assert.deepEqual(rowIds(warning), ['library', 'stepFields', 'incomplete', 'migrate', 'runs']);
    assert.deepEqual(warning.rows.map(line), [
      '3 counters and 5 actions kept, unused. They return if you switch back to Iterative.',
      'Each step’s counters, end rules and routes kept, unused. Ingredients, tools, time gates and result sets carry over to Simple.',
      '2 recipes marked Incomplete for Simple until they have what that mode needs.',
      '4 recipe(s) will be migrated to Simple.',
      'No workpieces in progress.',
    ]);
    assert.deepEqual(
      [rowOf(warning, 'migrate').tone, rowOf(warning, 'migrate').icon],
      ['info', 'fas fa-arrow-right-arrow-left']
    );
    assert.deepEqual(
      [rowOf(warning, 'runs').tone, rowOf(warning, 'runs').icon],
      ['success', 'fas fa-check']
    );
    assert.equal(warning.blocked, '');
  });

  it('reads one counter, one action and one Incomplete recipe in the singular, and omits Incomplete at zero', () => {
    const warning = warn('iterative', 'progressive', { inertLibrary: { counters: 1, actions: 1 } });
    assert.equal(rowOf(warning, 'library').head, '1 counter and 1 action kept, unused.');
    assert.ok(!rowOf(warning, 'incomplete'));
    const one = warn('iterative', 'simple', { incompleteAfter: 1 });
    assert.equal(
      line(rowOf(one, 'incomplete')),
      '1 recipe marked Incomplete for Simple until it has what that mode needs.'
    );
  });

  it('qualifies the restore claim and the kept row when the switch deletes recipes', () => {
    const warning = warn('iterative', 'simple', { migrated: 5, deleted: ['Etched Sword'] });
    assert.equal(
      warning.body,
      'Switching back restores the iterative setup, except for the recipes deleted below.'
    );
    assert.equal(
      rowOf(warning, 'stepFields').head,
      'Each step’s counters, end rules and routes kept, unused, except for the deleted recipes’ steps.'
    );
    assert.equal(rowIds(warning)[0], 'migrate');
  });

  it('leaves the restore claim and the kept row unchanged when nothing is deleted', () => {
    const warning = warn('iterative', 'simple', { migrated: 5 });
    assert.equal(warning.body, 'Switching back restores the iterative setup.');
    assert.equal(
      rowOf(warning, 'stepFields').head,
      'Each step’s counters, end rules and routes kept, unused.'
    );
    assert.equal(rowIds(warning)[0], 'library');
  });

  it('states the deletions in danger and the dropped sets, then the runs, and blocks', () => {
    const warning = warn(
      'iterative',
      'progressive',
      { migrated: 1, deleted: ['Iron Bar'], droppedFailureSets: ['Fizzle'] },
      2
    );
    assert.deepEqual(rowIds(warning), [
      'migrate',
      'library',
      'stepFields',
      'droppedFailureSets',
      'runs',
    ]);
    assert.deepEqual(
      [
        rowOf(warning, 'migrate').tone,
        rowOf(warning, 'migrate').icon,
        rowOf(warning, 'migrate').text,
      ],
      [
        'danger',
        'fas fa-trash',
        '1 recipe(s) will be migrated to Progressive; 1 cannot be migrated and will be deleted: Iron Bar.',
      ]
    );
    assert.equal(
      rowOf(warning, 'droppedFailureSets').text,
      '1 recipe(s) will lose their failure result set, which Progressive does not have: Fizzle.'
    );
    assert.equal(
      line(rowOf(warning, 'runs')),
      '2 workpieces are in progress. They can’t continue under another mode.'
    );
    assert.equal(
      warning.blocked,
      'Blocked until the 2 workpieces in progress are finished or cancelled.'
    );
    const one = warn('iterative', 'simple', {}, 1);
    assert.equal(
      line(rowOf(one, 'runs')),
      '1 workpiece is in progress. It can’t continue under another mode.'
    );
    assert.equal(one.blocked, 'Blocked until the workpiece in progress is finished or cancelled.');
  });
});

describe('a switch on neither side of Iterative', () => {
  it('states only the migration, with no body, and never blocks', () => {
    const warning = warn('simple', 'routedByCheck', { migrated: 2 }, 3);
    assert.equal(warning.direction, 'other');
    assert.equal(warning.title, 'Switch Forge to Routed by check?');
    assert.equal(warning.body, '');
    assert.deepEqual(
      [warning.keepLabel, warning.applyLabel],
      ['Keep Simple', 'Switch to Routed by check']
    );
    assert.deepEqual(rowIds(warning), ['migrate']);
    assert.equal(warning.blocked, '');
  });

  it('lists the dropped ingredient sets, an unnamed or blank set reading "Set N"', () => {
    const warning = warn('simple', 'alchemy', {
      migrated: 2,
      droppedIngredientSets: [
        {
          recipe: 'Recipe A',
          step: null,
          sets: [
            { name: 'Gold route', index: 1 },
            { name: ' '.repeat(3), index: 2 },
          ],
        },
        { recipe: 'Recipe B', step: null, sets: [{ name: undefined, index: 3 }] },
      ],
    });
    assert.equal(
      rowOf(warning, 'droppedSets').text,
      '2 recipe(s) will keep only their first ingredient set; these ingredient sets will be dropped: Recipe A (Gold route, Set 3); Recipe B (Set 4).'
    );
  });

  it('counts recipes, not scopes, when one recipe loses sets on several steps', () => {
    const warning = warn('simple', 'alchemy', {
      droppedIngredientSets: [
        { recipe: 'Multi', step: 0, sets: [{ name: 'a2', index: 1 }] },
        { recipe: 'Multi', step: 1, sets: [{ name: 'b2', index: 1 }] },
      ],
    });
    assert.ok(rowOf(warning, 'droppedSets').text.startsWith('1 recipe(s) will keep only'));
    assert.ok(
      rowOf(warning, 'droppedSets').text.endsWith('Multi, step 1 (a2); Multi, step 2 (b2).')
    );
  });
});

describe('the remaining rows', () => {
  it('reads zero counters and zero actions in the many form', () => {
    const warning = warn('iterative', 'simple', { inertLibrary: { counters: 0, actions: 0 } });
    assert.equal(rowOf(warning, 'library').head, '0 counters and 0 actions kept, unused.');
  });

  it('draws every out-of-Iterative row in its tone and icon', () => {
    const warning = warn(
      'iterative',
      'progressive',
      { migrated: 1, incompleteAfter: 1, droppedFailureSets: ['Fizzle'] },
      2
    );
    assert.deepEqual(
      warning.rows.map((row) => [row.id, row.tone, row.icon]),
      [
        ['library', 'info', 'fas fa-box-archive'],
        ['stepFields', 'info', 'fas fa-box-archive'],
        ['incomplete', 'warning', 'fas fa-flag'],
        ['migrate', 'info', 'fas fa-arrow-right-arrow-left'],
        ['droppedFailureSets', 'warning', 'fas fa-layer-group'],
        ['runs', 'danger', 'fas fa-hourglass-half'],
      ]
    );
  });
});

describe('the alchemy clamp', () => {
  it('carries the multi-step row into alchemy in either direction it can take', () => {
    for (const fromMode of ['simple', 'iterative']) {
      const warning = warn(fromMode, 'alchemy', { multiStepOff: true });
      const row = rowOf(warning, 'multiStep');
      assert.deepEqual(
        [row.tone, row.icon, line(row)],
        [
          'info',
          'fas fa-lock',
          'Multi-step recipes are turned off. Alchemy recipes have no steps, and the switch stays off if you leave Alchemy.',
        ],
        fromMode
      );
    }
    assert.ok(!rowOf(warn('simple', 'alchemy'), 'multiStep'), 'absent while Multi-step is off');
  });
});

describe('names and localization', () => {
  it('keeps every authored name raw, for Svelte text to escape', () => {
    const name = 'A & <b>B</b>';
    const warning = modeChangeWarning({
      summary: {
        ...EMPTY,
        deleted: [name],
        droppedFailureSets: [name],
        droppedIngredientSets: [{ recipe: name, step: null, sets: [{ name, index: 1 }] }],
      },
      fromMode: 'iterative',
      toMode: 'progressive',
      systemName: name,
      text: english,
    });
    assert.equal(warning.title, `Switch ${name} to Progressive?`);
    for (const id of ['migrate', 'droppedSets', 'droppedFailureSets']) {
      assert.ok(rowOf(warning, id).text.includes(name), id);
      assert.ok(!rowOf(warning, id).text.includes('&amp;'), `${id} is not escaped`);
    }
  });

  it('reads every string through the localizer, the mode labels included', () => {
    const asked = [];
    const text = (key, fallback) => {
      asked.push(key);
      return key === 'FABRICATE.Admin.SystemSettings.ResolutionIterative' ? 'Itératif' : fallback;
    };
    const warning = modeChangeWarning({
      summary: { ...EMPTY, migrated: 1 },
      fromMode: 'simple',
      toMode: 'iterative',
      systemName: 'Forge',
      text,
    });
    assert.equal(warning.title, 'Switch Forge to Itératif?');
    assert.ok(asked.includes('FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.NextText'));
  });

  it('renders summarizeModeChange output end to end', () => {
    const recipes = [
      {
        id: 'r-a',
        name: 'Recipe A',
        ingredientSets: [{ id: 's-1' }, { id: 's-2', name: 'Gold route' }],
        resultGroups: [{ id: 'g-1', results: [] }],
      },
    ];
    const warning = modeChangeWarning({
      summary: summarizeModeChange(recipes, 'simple', 'alchemy'),
      fromMode: 'simple',
      toMode: 'alchemy',
      systemName: 'Forge',
      text: english,
    });
    assert.deepEqual(warning.rows.map(line), [
      '1 recipe(s) will be migrated to Alchemy.',
      '1 recipe(s) will keep only their first ingredient set; these ingredient sets will be dropped: Recipe A (Gold route).',
    ]);
  });
});

describe('the run block', () => {
  /** The message the system manager's refusal throws, which the store notifies. */
  function refusalMessage(fromMode, toMode, count) {
    const runManager = {
      getActiveRuns: () => Array.from({ length: count }, () => ({ craftingSystemId: 'sys' })),
    };
    try {
      prepareModeChange({ id: 'sys' }, fromMode, toMode, { runManager, actors: [{}] });
    } catch (error) {
      return error.message;
    }
    return '';
  }

  it('is the store’s notified sentence, per direction and count, and empty at zero', () => {
    for (const [fromMode, toMode] of [
      ['routedByCheck', 'iterative'],
      ['iterative', 'simple'],
    ]) {
      for (const count of [1, 2]) {
        const { blocked } = warn(fromMode, toMode, {}, count);
        assert.ok(blocked.startsWith('Blocked until'), `${fromMode} → ${toMode} at ${count}`);
        assert.strictEqual(blocked, refusalMessage(fromMode, toMode, count));
      }
      assert.strictEqual(warn(fromMode, toMode, {}, 0).blocked, '');
    }
  });
});
