/** The warning Crafting Settings draws under the resolution-mode cards while a switch is staged. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { prepareModeChange } from '../src/systems/manager/resolutionModeChange.js';
import { summarizeModeChange } from '../src/systems/migrateRecipeForModeChange.js';
import { modeChangeWarning } from '../src/ui/svelte/apps/manager/crafting-settings/modeChangeWarning.js';

import { installKeyedI18n, rendered } from './helpers/localizedCopy.js';

const MODE_CHANGE = 'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.';
const BLOCKED = `${MODE_CHANGE}Blocked`;
const SETTINGS = 'FABRICATE.Admin.SystemSettings.';
let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => restoreI18n());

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
const keyed = (key) => game.i18n.localize(key);
/** The keyed text a mode-change string renders, its `{slot}`s filled from `data`. */
const copy = (suffix, data = {}) => rendered(`${MODE_CHANGE}${suffix}`, data);
const settings = (suffix, data = {}) => rendered(`${SETTINGS}${suffix}`, data);
const modeName = (name) => settings(`Resolution${name}`);
const setLabel = (index) => `${rendered('FABRICATE.Admin.Manager.Recipe.SetLabel')} ${index}`;

/** The warning for `fromMode` → `toMode` over `summary`, as keyed copy. */
function warn(fromMode, toMode, summary = {}, runCount = 0) {
  return modeChangeWarning({
    summary: { ...EMPTY, ...summary },
    fromMode,
    toMode,
    systemName: 'Forge',
    runCount,
    text: keyed,
  });
}
const rowIds = (warning) => warning.rows.map((row) => row.id);
const rowOf = (warning, id) => warning.rows.find((row) => row.id === id);
const RESULT_SETS = copy('ResultSets');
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
    assert.equal(warning.title, copy('Title', { system: 'Forge', mode: modeName('Iterative') }));
    assert.equal(warning.body, copy('IntoBody'));
    assert.deepEqual(
      [warning.keepLabel, warning.applyLabel],
      [
        copy('KeepLabel', { mode: modeName('RoutedByCheck') }),
        copy('ApplyLabel', { mode: modeName('Iterative') }),
      ]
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
        ['info', 'fas fa-table-list'],
        ['info', 'fas fa-box-archive'],
        ['info', 'fas fa-arrow-right'],
      ]
    );
    assert.deepEqual(warning.rows.map(line), [
      `${copy('KeptMany', { count: 3 })} ${copy('KeptTextMany')}`,
      `${copy('NeedsSetupAll')} ${copy('NeedsSetupText')}`,
      settings('ResolutionModeChangeDroppedSets', {
        count: 1,
        sets: `${copy('StepScope', { recipe: 'Multi', step: 2 })} (b2)`,
      }),
      RESULT_SETS,
      `${copy('TierLinksHead')} ${copy('TierLinksMany', { count: 7 })}`,
      `${copy('NextHead')} ${copy('NextText')}`,
    ]);
    assert.equal(warning.blocked, '');
  });

  it('counts the recipes needing setup when not every kept recipe does, with its singulars', () => {
    const many = warn('simple', 'iterative', { migrated: 3, needsSetup: 2 });
    assert.equal(rowOf(many, 'needsSetup').head, copy('NeedsSetupMany', { count: 2 }));
    const one = warn('simple', 'iterative', { migrated: 2, needsSetup: 1, inertTierLinks: 1 });
    assert.equal(rowOf(one, 'needsSetup').head, copy('NeedsSetupOne'));
    assert.equal(rowOf(one, 'tierLinks').text, copy('TierLinksOne'));
    const single = warn('simple', 'iterative', { migrated: 1 });
    assert.equal(line(rowOf(single, 'kept')), `${copy('KeptOne')} ${copy('KeptTextOne')}`);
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
        ['info', 'fas fa-table-list', '', RESULT_SETS]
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
        `${copy('RunsIntoMany', { count: 2 })} ${copy('RunsIntoTextMany')}`,
      ]
    );
    assert.equal(many.blocked, rendered(`${BLOCKED}IntoMany`, { count: 2 }));
    const one = warn('simple', 'iterative', { migrated: 1 }, 1);
    assert.equal(line(rowOf(one, 'runs')), `${copy('RunsIntoOne')} ${copy('RunsIntoTextOne')}`);
    assert.equal(one.blocked, rendered(`${BLOCKED}IntoOne`));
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
    assert.equal(warning.title, copy('Title', { system: 'Forge', mode: modeName('Simple') }));
    assert.equal(warning.body, copy('OutBody'));
    assert.deepEqual(
      [warning.keepLabel, warning.applyLabel],
      [
        copy('KeepLabel', { mode: modeName('Iterative') }),
        copy('ApplyLabel', { mode: modeName('Simple') }),
      ]
    );
    assert.deepEqual(rowIds(warning), ['library', 'stepFields', 'incomplete', 'migrate', 'runs']);
    assert.deepEqual(warning.rows.map(line), [
      `${copy('LibraryHead', {
        counters: copy('CountersMany', { count: 3 }),
        actions: copy('ActionsMany', { count: 5 }),
      })} ${copy('LibraryText')}`,
      `${copy('StepFieldsHead')} ${copy('StepFieldsText', { mode: modeName('Simple') })}`,
      `${copy('IncompleteHeadMany', { count: 2 })} ${copy('IncompleteTextMany', { mode: modeName('Simple') })}`,
      settings('ResolutionModeChangeContent', { count: 4, mode: modeName('Simple') }),
      copy('RunsOutNone'),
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
    assert.equal(
      rowOf(warning, 'library').head,
      copy('LibraryHead', { counters: copy('CountersOne'), actions: copy('ActionsOne') })
    );
    assert.ok(!rowOf(warning, 'incomplete'));
    const one = warn('iterative', 'simple', { incompleteAfter: 1 });
    assert.equal(
      line(rowOf(one, 'incomplete')),
      `${copy('IncompleteHeadOne')} ${copy('IncompleteTextOne', { mode: modeName('Simple') })}`
    );
  });

  it('qualifies the restore claim and the kept row when the switch deletes recipes', () => {
    const warning = warn('iterative', 'simple', { migrated: 5, deleted: ['Etched Sword'] });
    assert.equal(warning.body, copy('OutBodyDeletes'));
    assert.equal(rowOf(warning, 'stepFields').head, copy('StepFieldsHeadDeletes'));
    assert.equal(rowIds(warning)[0], 'migrate');
  });

  it('leaves the restore claim and the kept row unchanged when nothing is deleted', () => {
    const warning = warn('iterative', 'simple', { migrated: 5 });
    assert.equal(warning.body, copy('OutBody'));
    assert.equal(rowOf(warning, 'stepFields').head, copy('StepFieldsHead'));
    assert.equal(rowIds(warning)[0], 'library');
  });

  it('states the deletions in danger and the dropped sets, then the runs, and blocks', () => {
    const warning = warn(
      'iterative',
      'progressive',
      { migrated: 1, deleted: ['Iron Bar', 'Etched Sword'], droppedFailureSets: ['Fizzle'] },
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
        settings('ResolutionModeChangeContentDelete', {
          count: 1,
          mode: modeName('Progressive'),
          deleteCount: 2,
          names: 'Iron Bar, Etched Sword',
        }),
      ]
    );
    assert.equal(
      rowOf(warning, 'droppedFailureSets').text,
      settings('ResolutionModeChangeDroppedFailureSets', {
        count: 1,
        mode: modeName('Progressive'),
        names: 'Fizzle',
      })
    );
    assert.equal(
      line(rowOf(warning, 'runs')),
      `${copy('RunsOutMany', { count: 2 })} ${copy('RunsOutTextMany')}`
    );
    assert.equal(warning.blocked, rendered(`${BLOCKED}OutMany`, { count: 2 }));
    const one = warn('iterative', 'simple', {}, 1);
    assert.equal(line(rowOf(one, 'runs')), `${copy('RunsOutOne')} ${copy('RunsOutTextOne')}`);
    assert.equal(one.blocked, rendered(`${BLOCKED}OutOne`));
  });
});

describe('a switch on neither side of Iterative', () => {
  it('states only the migration, with no body, and never blocks', () => {
    const warning = warn('simple', 'routedByCheck', { migrated: 2 }, 3);
    assert.equal(warning.direction, 'other');
    assert.equal(
      warning.title,
      copy('Title', { system: 'Forge', mode: modeName('RoutedByCheck') })
    );
    assert.equal(warning.body, '');
    assert.deepEqual(
      [warning.keepLabel, warning.applyLabel],
      [
        copy('KeepLabel', { mode: modeName('Simple') }),
        copy('ApplyLabel', { mode: modeName('RoutedByCheck') }),
      ]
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
      settings('ResolutionModeChangeDroppedSets', {
        count: 2,
        sets: `Recipe A (Gold route, ${setLabel(3)}); Recipe B (${setLabel(4)})`,
      })
    );
  });

  it('counts recipes, not scopes, when one recipe loses sets on several steps', () => {
    const warning = warn('simple', 'alchemy', {
      droppedIngredientSets: [
        { recipe: 'Multi', step: 0, sets: [{ name: 'a2', index: 1 }] },
        { recipe: 'Multi', step: 1, sets: [{ name: 'b2', index: 1 }] },
      ],
    });
    assert.equal(
      rowOf(warning, 'droppedSets').text,
      settings('ResolutionModeChangeDroppedSets', {
        count: 1,
        sets: [
          `${copy('StepScope', { recipe: 'Multi', step: 1 })} (a2)`,
          `${copy('StepScope', { recipe: 'Multi', step: 2 })} (b2)`,
        ].join('; '),
      })
    );
  });
});

describe('the remaining rows', () => {
  it('reads zero counters and zero actions in the many form', () => {
    const warning = warn('iterative', 'simple', { inertLibrary: { counters: 0, actions: 0 } });
    assert.equal(
      rowOf(warning, 'library').head,
      copy('LibraryHead', {
        counters: copy('CountersMany', { count: 0 }),
        actions: copy('ActionsMany', { count: 0 }),
      })
    );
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
        ['info', 'fas fa-lock', `${copy('MultiStepHead')} ${copy('MultiStepText')}`],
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
      text: keyed,
    });
    assert.equal(warning.title, copy('Title', { system: name, mode: modeName('Progressive') }));
    for (const id of ['migrate', 'droppedSets', 'droppedFailureSets']) {
      assert.ok(rowOf(warning, id).text.includes(name), id);
      assert.ok(!rowOf(warning, id).text.includes('&amp;'), `${id} is not escaped`);
    }
  });

  it('reads every string through the localizer, the mode labels included', () => {
    const asked = [];
    const text = (key) => {
      asked.push(key);
      return key === `${SETTINGS}ResolutionIterative` ? 'Itératif' : keyed(key);
    };
    const warning = modeChangeWarning({
      summary: { ...EMPTY, migrated: 1 },
      fromMode: 'simple',
      toMode: 'iterative',
      systemName: 'Forge',
      text,
    });
    assert.equal(warning.title, copy('Title', { system: 'Forge', mode: 'Itératif' }));
    assert.ok(asked.includes(`${MODE_CHANGE}NextText`));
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
      text: keyed,
    });
    assert.deepEqual(warning.rows.map(line), [
      settings('ResolutionModeChangeContent', { count: 1, mode: modeName('Alchemy') }),
      settings('ResolutionModeChangeDroppedSets', { count: 1, sets: 'Recipe A (Gold route)' }),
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
        const direction = toMode === 'iterative' ? 'Into' : 'Out';
        const expected =
          count === 1
            ? rendered(`${BLOCKED}${direction}One`)
            : rendered(`${BLOCKED}${direction}Many`, { count });
        assert.strictEqual(blocked, expected, `${fromMode} → ${toMode} at ${count}`);
        assert.strictEqual(blocked, refusalMessage(fromMode, toMode, count));
      }
      assert.strictEqual(warn(fromMode, toMode, {}, 0).blocked, '');
    }
  });
});
