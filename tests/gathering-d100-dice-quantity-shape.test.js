/**
 * A d100 drop row's `quantityFormula` as stored and checked: trimmed and attached only when
 * non-empty by the runtime and admin-store rebuilds, so a fixed or older row carries no key; held
 * to the results' rollability floor at the start gate, at save and at import, its fixed
 * `quantity` keeping its own check; and sent to the player's preview as its expression.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { normalizeItemDrop } from '../src/systems/gatheringDropChance.js';
import { validateGatheringDropReferencesSync } from '../src/systems/GatheringDropReferenceValidator.js';
import { validateDropRows } from '../src/systems/GatheringEnvironmentStore.js';
import { validateTaskConfiguration } from '../src/systems/gatheringTaskValidation.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';

import {
  playerPayload,
  playerWorld,
  plainTask,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';
import { countingRoll, withRoll } from './helpers/seededRoll.js';

const row = (fields = {}) => ({
  id: 'row-ore',
  componentId: 'ore',
  quantity: 2,
  dropRate: 40,
  enabled: true,
  ...fields,
});

/** `fn` as a test body run under a fresh counting `Roll`. */
const rolling = (fn) => () => withRoll(countingRoll().Roll, fn);

describe('the stored shape', () => {
  it(
    'the runtime rebuild trims the formula and attaches it only when non-empty',
    rolling(() => {
      assert.equal(
        normalizeItemDrop(row({ quantityFormula: ' 1d4 + 1 ' })).quantityFormula,
        '1d4 + 1'
      );
      for (const quantityFormula of [undefined, '', ' '.repeat(3), 7, null]) {
        const normalized = normalizeItemDrop(row({ quantityFormula }));
        assert.equal(Object.hasOwn(normalized, 'quantityFormula'), false, String(quantityFormula));
        assert.equal(normalized.quantity, 2, 'the fixed quantity is kept either way');
      }
    })
  );

  it(
    'the admin store mirror keeps it through a reload, and a fixed row gains no key',
    rolling(async () => {
      const { createAdminStore } = await import('../src/ui/svelte/stores/adminStore.js');
      const { get } = await import('svelte/store');
      const task = {
        id: 't',
        name: 'T',
        dropRows: [row({ quantityFormula: ' 1d4 ' }), row({ id: 'row-fixed' })],
      };
      const settings = new Map([
        ['gatheringConfig', { systems: { 'sys-1': { tasks: [task] } } }],
        ['lastManagedCraftingSystem', ''],
      ]);
      const store = createAdminStore({
        getSetting: (key) => settings.get(key),
        setSetting: async (key, value) => settings.set(key, value),
        getCraftingSystemManager: () => ({ getSystems: () => [], getSystem: () => null }),
        getRecipeManager: () => ({ getRecipes: () => [] }),
      });
      await store.refresh();
      const [rolled, fixed] = get(store.viewState).gatheringConfig.systems['sys-1'].tasks[0]
        .dropRows;
      assert.equal(rolled.quantityFormula, '1d4');
      assert.equal(rolled.quantity, 2);
      assert.equal(Object.hasOwn(fixed, 'quantityFormula'), false);
    })
  );
});

describe('the rollability floor', () => {
  const d100Task = (rows) => ({ id: 't', resolutionMode: 'd100', dropRows: rows });
  const formulaErrors = (errors) => errors.filter((error) => error.includes('quantity formula'));

  it(
    'the start gate refuses an unrollable or never-positive formula and passes a good one',
    rolling(() => {
      const errors = (quantityFormula) =>
        formulaErrors(validateTaskConfiguration(d100Task([row({ quantityFormula })])));
      assert.equal(errors('2d').length, 1);
      assert.equal(errors('0').length, 1);
      assert.deepEqual(errors('1d4 + @abilities.str.mod'), []);
      assert.deepEqual(errors(undefined), []);
    })
  );

  it(
    'a disabled row is not read, and a dice row still needs a positive quantity',
    rolling(() => {
      const disabled = row({ id: 'off', quantityFormula: '2d', enabled: false });
      assert.deepEqual(formulaErrors(validateTaskConfiguration(d100Task([row(), disabled]))), []);
      const unset = validateTaskConfiguration(
        d100Task([row({ quantity: 0, quantityFormula: '1d4' })])
      );
      assert.ok(unset.includes('D100 gathering item drop rows require positive quantity'));
    })
  );

  it(
    'saving refuses it',
    rolling(() => {
      const errors = validateDropRows([row({ quantityFormula: '2d' })], 'Task "T"', {
        requireAtLeastOneEnabled: false,
      });
      assert.equal(formulaErrors(errors).length, 1);
      assert.deepEqual(
        formulaErrors(validateDropRows([row({ quantityFormula: '1d4' })], 'Task "T"')),
        []
      );
    })
  );

  it(
    'import and seeding refuse it',
    rolling(() => {
      const issues = (quantityFormula) =>
        formulaErrors(
          validateGatheringDropReferencesSync({
            tasks: [{ name: 'T', dropRows: [row({ quantityFormula })] }],
            validateBasics: true,
          })
        );
      assert.equal(issues('2d').length, 1);
      assert.deepEqual(issues('1d4'), []);
    })
  );
});

it(
  "the player's drop preview carries the expression beside the fixed quantity",
  rolling(async () => {
    const rolled = plainTask('plain-task', {
      dropRows: [
        { id: 'plain-row', componentId: 'herb', quantity: 1, quantityFormula: '1d4', dropRate: 40 },
      ],
    });
    const world = await playerWorld({ selectionMode: 'targeted', tasks: [sentinelTask(), rolled] });
    const { breakdowns } = await playerPayload(world);
    const [drop] = breakdowns[1].drops;
    assert.equal(drop.quantityFormula, '1d4');
    assert.equal(drop.quantity, 1);
    const [fixed] = breakdowns[0].drops;
    assert.equal(Object.hasOwn(fixed, 'quantityFormula'), false);
  })
);

it(
  "the Journal's live d100 preview carries the expression as the row's amount",
  rolling(() => {
    const builder = new RunJournalBuilder({ getComponent: () => ({ name: 'Ore', img: null }) });
    const task = {
      id: 't',
      resolutionMode: 'd100',
      dropRows: [row({ quantityFormula: '1d4 + 1' }), row({ id: 'row-fixed' })],
    };
    const preview = builder._gatheringYield({
      run: { craftingSystemId: 'sys-1', activityKind: 'gathering' },
      system: { id: 'sys-1' },
      context: { task },
    });
    assert.equal(preview.mode, 'd100');
    assert.deepEqual(
      preview.entries.map((entry) => [entry.id, entry.qty, entry.amountLabel ?? null]),
      [
        ['row-ore', 2, '1d4 + 1'],
        ['row-fixed', 2, null],
      ]
    );
  })
);
