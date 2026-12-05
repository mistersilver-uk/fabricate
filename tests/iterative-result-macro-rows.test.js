/**
 * The rows of an iterative set's Result macros block and its one write (issue 3020): edge shapes a
 * drafted or imported set can hold, read without mounting.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Result } from '../src/models/Result.js';
import {
  macroRows,
  withMacro,
} from '../src/ui/svelte/apps/manager/recipe/iterative/resultMacroRows.js';

const COMPONENTS = [
  { id: 'bar', name: 'Iron Bar' },
  { id: 'blade', name: 'Steel Blade' },
];
const bar = (id, extra = {}) => ({ id, componentId: 'bar', quantity: 1, ...extra });
const pick = (alternatives) => ({ id: 'pick', alternatives });
const brief = (rows) =>
  rows.map(({ key, path, name, missingComponent, number, repeat }) => ({
    key,
    path,
    name,
    missingComponent,
    number,
    repeat,
  }));

describe('macroRows', () => {
  it('draws no row for an empty choice group, and one for a one-member group', () => {
    assert.deepEqual(macroRows({ results: [pick([])] }, COMPONENTS), []);
    assert.deepEqual(brief(macroRows({ results: [pick([bar('m1')])] }, COMPONENTS)), [
      {
        key: 'm1@0.0',
        path: [0, 0],
        name: 'Iron Bar',
        missingComponent: false,
        number: 1,
        repeat: false,
      },
    ]);
  });

  it('skips a non-component member and keeps the path of the next', () => {
    const rows = macroRows(
      { results: [pick([{ id: 'gold', kind: 'currency', unit: 'gp' }, bar('m2')])] },
      COMPONENTS
    );
    assert.deepEqual(
      rows.map((row) => [row.id, row.path]),
      [['m2', [0, 1]]]
    );
  });

  it('reads a null or absent component list as no names', () => {
    for (const options of [null, undefined]) {
      const [row] = macroRows({ results: [bar('r1')] }, options);
      assert.equal(row.name, '');
      assert.equal(row.missingComponent, true, 'a componentId with no option is missing');
    }
    assert.deepEqual(macroRows(null, COMPONENTS), []);
  });

  it('gives repeated ids distinct keys, so a keyed list cannot collide', () => {
    const rows = macroRows(
      { results: [bar('dup'), bar('dup', { componentId: 'blade' })] },
      COMPONENTS
    );
    assert.deepEqual(
      rows.map((row) => row.key),
      ['dup@0', 'dup@1']
    );
    const idless = macroRows({ results: [{ componentId: 'bar' }] }, COMPONENTS);
    assert.equal(idless[0].id, '');
    assert.equal(idless[0].key, '@0');
  });

  it('numbers every row of a shared name, the first included, by its place among component rows', () => {
    const rows = macroRows(
      {
        results: [
          bar('r1'),
          { id: 'gold', kind: 'currency', unit: 'gp' },
          { id: 'r2', componentId: 'blade' },
          bar('r3'),
        ],
      },
      COMPONENTS
    );
    assert.deepEqual(
      rows.map((row) => [row.id, row.number, row.repeat]),
      [
        ['r1', 1, true],
        ['r2', 2, false],
        ['r3', 3, true],
      ]
    );
  });

  it('treats unnamed rows as one shared label, apart from a missing component', () => {
    const rows = macroRows(
      {
        results: [
          { id: 'u1', componentId: null },
          { id: 'u2' },
          { id: 'gone', componentId: 'retired' },
        ],
      },
      COMPONENTS
    );
    assert.deepEqual(
      rows.map((row) => [row.id, row.missingComponent, row.repeat]),
      [
        ['u1', false, true],
        ['u2', false, true],
        ['gone', true, false],
      ]
    );
  });
});

describe('macroRows over a stored set', () => {
  it('reads a padded uuid stored trimmed, and a blank one as no link (issue 3175)', () => {
    const stored = (id, propertyMacroUuid) => new Result(bar(id, { propertyMacroUuid })).toJSON();
    const group = { results: [stored('r1', '  Macro.a  '), stored('r2', ' '.repeat(3))] };
    assert.deepEqual(
      macroRows(group, COMPONENTS).map((row) => row.uuid),
      ['Macro.a', '']
    );
  });
});

describe('withMacro', () => {
  const group = { id: 'g1', role: 'failure', results: [bar('r1'), pick([bar('m1'), bar('m2')])] };

  it('links a member inside its group and keeps every other key', () => {
    const next = withMacro(group, [1, 1], 'Macro.q');
    assert.deepEqual(next, {
      id: 'g1',
      role: 'failure',
      results: [bar('r1'), pick([bar('m1'), bar('m2', { propertyMacroUuid: 'Macro.q' })])],
    });
  });

  it('never writes a macro onto a choice group itself', () => {
    const next = withMacro(group, [1], 'Macro.q');
    assert.equal(next, group, 'the set is returned unchanged');
    assert.ok(!('propertyMacroUuid' in group.results[1]));
  });

  it('unlinks to null', () => {
    const next = withMacro({ results: [bar('r1', { propertyMacroUuid: 'Macro.q' })] }, [0], null);
    assert.equal(next.results[0].propertyMacroUuid, null);
  });
});
