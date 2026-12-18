/**
 * `ingredientOffer`: the consume side's `{ kinds, readonlyKinds, catalogue }` a choice group's rows
 * read, built from a system's records: the kinds offered and narrowed, currency drawn read-only while
 * its feature is off, an essence's icon and its fallback, and a tool's `offered` flag.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ingredientOffer } from '../src/ui/presenters/ingredientOffer.js';

describe('ingredientOffer', () => {
  it('offers components and tags alone from no records', () => {
    assert.deepEqual(ingredientOffer().kinds, ['component', 'tags']);
    assert.deepEqual(ingredientOffer().readonlyKinds, []);
  });

  it('unlocks tool for a tool list, even an empty one, and narrows to kindsAllowed', () => {
    assert.deepEqual(ingredientOffer({ toolOptions: [] }).kinds, ['component', 'tags', 'tool']);
    assert.deepEqual(
      ingredientOffer({ toolOptions: [], kindsAllowed: ['component', 'tool'] }).kinds,
      ['component', 'tool']
    );
  });

  it('draws currency read-only while its feature is off', () => {
    const units = [{ id: 'gp', label: 'Gold', abbreviation: 'gp' }];
    const off = ingredientOffer({ currencyUnits: units, currencyEnabled: false });
    assert.deepEqual(off.readonlyKinds, ['currency']);
    assert.ok(!off.kinds.includes('currency'), 'not offered while off');
    assert.deepEqual(off.catalogue.currency, [
      { id: 'gp', label: 'Gold', icon: 'fa-solid fa-coins', unit: 'gp' },
    ]);
    const on = ingredientOffer({ currencyUnits: units });
    assert.ok(on.kinds.includes('currency'));
    assert.deepEqual(on.readonlyKinds, []);
  });

  it('gives an essence with no icon the flask, and keeps an authored one', () => {
    const { catalogue } = ingredientOffer({
      essenceOptions: [
        { id: 'vitality', name: 'Vitality' },
        { id: 'fire', name: 'Fire', icon: 'fa-fire' },
      ],
    });
    assert.deepEqual(
      catalogue.essence.map(({ id, icon }) => [id, icon]),
      [
        ['vitality', 'fas fa-flask-vial'],
        ['fire', 'fas fa-fire'],
      ]
    );
  });

  it('marks a tool offered unless it says it is not', () => {
    const { catalogue } = ingredientOffer({
      toolOptions: [
        { id: 'tongs', name: 'Tongs' },
        { id: 'anvil', name: 'Anvil', offered: false },
      ],
    });
    assert.deepEqual(
      catalogue.tool.map(({ id, label, offered }) => [id, label, offered]),
      [
        ['tongs', 'Tongs', true],
        ['anvil', 'Anvil', false],
      ]
    );
  });
});
