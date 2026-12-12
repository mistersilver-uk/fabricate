/** `tabCountMark`: a count mark whose name states the unit, plural-aware. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  TAB_COUNT_UNITS,
  nameTabCounts,
  tabCountMark,
} from '../../src/ui/svelte/util/tabCountMark.js';
import { installFoundryBridgeEnv } from '../helpers/foundryBridgeEnv.js';
import { createKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const countName = (key, count) => rendered(key, { count: String(count) });

let env;
before(() => {
  env = installFoundryBridgeEnv({ labels: createKeyedI18n({ fillSlots: true }) });
});
after(() => env.restore());

describe('tabCountMark', () => {
  it('builds a count mark named with the singular at exactly one and the plural otherwise', () => {
    const unit = TAB_COUNT_UNITS.linkedRecipes;
    const [oneKey] = unit.one;
    const [otherKey] = unit.other;
    assert.deepEqual(tabCountMark(1, unit), {
      vehicle: 'count',
      label: 1,
      name: countName(oneKey, 1),
    });
    assert.equal(tabCountMark(3, unit).name, countName(otherKey, 3));
    assert.equal(tabCountMark(0, unit).name, countName(otherKey, 0));
  });

  it('keeps the caller`s extra fields and a numeric label', () => {
    const mark = tabCountMark(0, TAB_COUNT_UNITS.tasks, { suppressZero: false });
    assert.equal(mark.suppressZero, false);
    assert.strictEqual(mark.label, 0);
  });

  it('names every unit by its own singular and plural keys, filled with the count', () => {
    for (const [name, countUnit] of Object.entries(TAB_COUNT_UNITS)) {
      // The expected key comes from the unit's own name, not from the table under test.
      const stem = `FABRICATE.Admin.Manager.TabCounts.${name[0].toUpperCase()}${name.slice(1)}`;
      const [oneKey] = countUnit.one;
      const [otherKey] = countUnit.other;
      assert.deepEqual([oneKey, otherKey], [`${stem}One`, `${stem}Other`], `${name}: its own keys`);
      assert.equal(tabCountMark(1, countUnit).name, countName(oneKey, 1), `${name}: one`);
      assert.equal(tabCountMark(2, countUnit).name, countName(otherKey, 2), `${name}: other`);
    }
  });
});

describe('nameTabCounts', () => {
  const units = { contents: TAB_COUNT_UNITS.linkedRecipes };
  const [oneKey] = TAB_COUNT_UNITS.linkedRecipes.one;
  const [otherKey] = TAB_COUNT_UNITS.linkedRecipes.other;

  it('names an unnamed count mark on a mapped tab and passes everything else through', () => {
    const validation = [{ label: '2', tone: 'danger' }];
    const named = { vehicle: 'count', label: 4, name: 'Mine' };
    const out = nameTabCounts(
      { contents: { vehicle: 'count', label: 1 }, validation, other: named },
      units
    );
    assert.deepEqual(out.contents, { vehicle: 'count', label: 1, name: countName(oneKey, 1) });
    assert.strictEqual(out.validation, validation);
    assert.strictEqual(out.other, named);
    assert.deepEqual(
      nameTabCounts({ contents: [{ vehicle: 'count', label: 2 }, null] }, units).contents,
      [{ vehicle: 'count', label: 2, name: countName(otherKey, 2) }, null]
    );
    assert.strictEqual(
      nameTabCounts({ contents: named }, units).contents,
      named,
      'a mark that names itself keeps its name'
    );
    assert.deepEqual(nameTabCounts(undefined, units), {});
    assert.deepEqual(
      nameTabCounts({ contents: { vehicle: 'count', value: 2 } }, units).contents,
      { vehicle: 'count', value: 2, label: 2, name: countName(otherKey, 2) },
      'a mark that spells its numeral `value` is named from it'
    );
  });
});
