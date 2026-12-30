import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  matchesCategory,
  offeredCategory,
  playerCategoryOptions,
} from '../src/ui/model/playerCategoryFilter.js';

/** A listing summary: `[systemId, category, categoryParent, categoryRank]`, labelled by name. */
const row = ([systemId, category, categoryParent = '', categoryRank = 0]) => ({
  systemId,
  category,
  categoryLabel: category === 'general' ? 'General' : category,
  categoryParent,
  categoryRank,
});

/** Each option as `name` or `  name` for a child, so one string states order and nesting. */
const outline = (rows) =>
  playerCategoryOptions(rows.map(row)).map(({ name, level }) => (level ? `  ${name}` : name));

describe('playerCategoryOptions', () => {
  const cases = [
    {
      what: 'no tree authored: alphabetical across systems, General last',
      rows: [
        ['a', 'general', '', 4],
        ['a', 'Bows', '', 0],
        ['a', 'Charms', '', 1],
        ['a', 'Daggers', '', 2],
        ['b', 'Armour', '', 0],
        ['b', 'Zithers', '', 1],
      ],
      want: ['Armour', 'Bows', 'Charms', 'Daggers', 'Zithers', 'General'],
    },
    {
      what: "one system's order holds where another files only a later category",
      rows: [
        ['a', 'Tinctures', '', 0],
        ['a', 'Smithing', '', 1],
        ['a', 'Herbs', '', 2],
        ['b', 'Beta', '', 0],
        ['b', 'Herbs', '', 1],
      ],
      want: ['Beta', 'Tinctures', 'Smithing', 'Herbs'],
    },
    {
      what: 'two systems whose orders contradict each other still list every category',
      rows: [
        ['a', 'Zed', '', 0],
        ['a', 'Alpha', '', 1],
        ['b', 'Alpha', '', 0],
        ['b', 'Zed', '', 1],
      ],
      want: ['Alpha', 'Zed'],
    },
    {
      what: "the GM's tree order, a parent with no recipe placed by its children",
      rows: [
        ['a', 'Tinctures', '', 3],
        ['a', 'Blades', 'Smithing', 1],
        ['a', 'Armour', 'Smithing', 2],
      ],
      want: ['Smithing', '  Blades', '  Armour', 'Tinctures'],
    },
    {
      what: 'two systems disagreeing on a parent leave the category top level',
      rows: [
        ['a', 'Blades', 'Smithing', 1],
        ['b', 'Blades', '', 0],
        ['b', 'Charms', 'Smithing', 2],
      ],
      want: ['Blades', 'Smithing', '  Charms'],
    },
    {
      what: 'a parent named in two cases is one parent, a category in two cases one entry',
      rows: [
        ['a', 'Blades', 'Smithing', 1],
        ['b', 'Shields', 'SMITHING', 1],
        ['b', 'blades', 'smithing', 2],
      ],
      want: ['Smithing', '  Shields', '  Blades'],
    },
    {
      what: 'a category that is a parent in one system never nests in another',
      rows: [
        ['a', 'Blades', 'Smithing', 1],
        ['b', 'Smithing', 'Metal', 1],
      ],
      want: ['Metal', 'Smithing', '  Blades'],
    },
  ];
  for (const { what, rows, want } of cases) {
    it(what, () => assert.deepEqual(outline(rows), want));
  }

  it('names a child parent by its label and keys every entry by folded name', () => {
    const [parent, child] = playerCategoryOptions([row(['a', 'Blades', 'Smithing', 1])]);
    assert.deepEqual(parent, { id: 'smithing', name: 'Smithing', level: 0, parentName: '' });
    assert.deepEqual(child, { id: 'blades', name: 'Blades', level: 1, parentName: 'Smithing' });
  });
});

describe('the category filter match', () => {
  const options = playerCategoryOptions([row(['a', 'Blades', 'Smithing', 1])]);

  it('reads a filter no longer offered as none, and an offered one by its folded key', () => {
    assert.deepEqual(
      ['SMITHING', 'Tinctures', '', null].map((filter) => offeredCategory(options, filter)),
      ['smithing', null, null, null]
    );
  });

  it('matches a recipe filed under the category or under a child of it', () => {
    const blade = row(['a', 'Blades', 'Smithing', 1]);
    assert.deepEqual(
      ['smithing', 'blades', 'tinctures'].map((key) => matchesCategory(blade, key)),
      [true, true, false]
    );
  });
});
