/**
 * The category option helper over a tree view, and over a `null` view as a flat list.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { categoryTreeView, emptyCategoryTree } from '../src/systems/categoryTree.js';
import {
  CATEGORY_PATH_SEPARATOR as SEP,
  categoryFilterOptions,
  categoryGroupComparator,
  categoryGroupLabel,
  categoryPickerOptions,
} from '../src/ui/model/categoryTreeOptions.js';
import { normalizeCategoryIconMap } from '../src/utils/categoryIcons.js';

const VIEW = categoryTreeView(
  ['Forging', 'Weaponsmithing', 'Armoursmithing', 'Sundries', 'Rope', 'Alchemy', 'Zinc'],
  {
    parents: { weaponsmithing: 'forging', armoursmithing: 'forging', rope: 'sundries' },
    disabled: ['sundries', 'armoursmithing'],
    order: { forging: 0, sundries: 1 },
  }
);
const labelFor = (name) => (name === 'general' ? 'GENERAL-LABEL' : name);
const TEXT = { off: 'OFF-HINT', offParent: '{parent}-OFF', notInList: 'UNLISTED-HINT' };
const pick = (present, view = VIEW, extra = {}) =>
  categoryPickerOptions(view, present, { labelFor, text: TEXT, ...extra });
const brief = (options) => options.map(({ value, level, hint }) => [value, level, hint ?? '']);

describe('categoryPickerOptions', () => {
  it('offers general and every assignable category in tree order, a child with its path', () => {
    const options = pick('', VIEW, { iconFor: (name) => `icon-${name}` });
    assert.deepEqual(brief(options), [
      ['general', 0, ''],
      ['Forging', 0, ''],
      ['Weaponsmithing', 1, ''],
      ['Alchemy', 0, ''],
      ['Zinc', 0, ''],
    ]);
    assert.equal(options[0].label, 'GENERAL-LABEL');
    assert.equal(options[2].valueLabel, `Forging${SEP}Weaponsmithing`);
    assert.equal(options[1].valueLabel, undefined);
    assert.equal(options[3].icon, 'icon-Alchemy');
  });

  it('keeps a present value that is off in its tree place, and an unlisted one last', () => {
    const off = brief(pick('armoursmithing'));
    assert.deepEqual(off.slice(1, 4), [
      ['Forging', 0, ''],
      ['armoursmithing', 1, 'OFF-HINT'],
      ['Weaponsmithing', 1, ''],
    ]);
    const hidden = pick('Rope');
    assert.deepEqual(brief(hidden).slice(3, 4), [['Rope', 0, 'Sundries-OFF']]);
    assert.equal(hidden[3].valueLabel, `Sundries${SEP}Rope`);
    assert.deepEqual(brief(pick('Ghost')).at(-1), ['Ghost', 0, 'UNLISTED-HINT']);
  });

  it('reads a null view as the flat list it is given', () => {
    const options = pick('Ghost', null, { categories: ['Ore', 'general', 'ore', 'Ingot'] });
    assert.deepEqual(brief(options), [
      ['general', 0, ''],
      ['Ore', 0, ''],
      ['Ingot', 0, ''],
      ['Ghost', 0, 'UNLISTED-HINT'],
    ]);
  });
});

describe('categoryFilterOptions', () => {
  const counts = new Map([
    ['weaponsmithing', 2],
    ['Armoursmithing', 1],
    ['forging', 4],
    ['rope', 3],
    ['Ghost', 1],
    ['general', 5],
  ]);

  it('lists every category, a parent counting its children, and unlisted names A to Z among the unplaced', () => {
    const options = categoryFilterOptions(VIEW, counts, { labelFor });
    const rows = options.map(({ value, level, count }) => [value, level, count]);
    assert.deepEqual(rows, [
      ['Forging', 0, 7],
      ['Armoursmithing', 1, 1],
      ['Weaponsmithing', 1, 2],
      ['Sundries', 0, 3],
      ['Rope', 1, 3],
      ['Alchemy', 0, 0],
      ['general', 0, 5],
      ['Ghost', 0, 1],
      ['Zinc', 0, 0],
    ]);
    assert.equal(options[4].valueLabel, `Sundries${SEP}Rope`);
  });

  it('pins general last on request, and reads a null view as a flat list', () => {
    assert.equal(
      categoryFilterOptions(VIEW, counts, { generalLast: true }).at(-1).value,
      'general'
    );
    const flat = categoryFilterOptions(null, counts, { generalLast: true });
    assert.deepEqual(
      flat.map(({ value, level }) => [value, level]),
      [
        ['Armoursmithing', 0],
        ['forging', 0],
        ['Ghost', 0],
        ['rope', 0],
        ['weaponsmithing', 0],
        ['general', 0],
      ]
    );
  });
});

describe('categoryGroupComparator and categoryGroupLabel', () => {
  const names = [
    'Ghost',
    'Zinc',
    'general',
    'Rope',
    'Alchemy',
    'Weaponsmithing',
    'Forging',
    'Sundries',
  ];

  it('orders in tree order, unlisted A to Z among the unplaced, general last or alphabetical', () => {
    const last = names.toSorted(categoryGroupComparator(VIEW, { generalLast: true }));
    assert.deepEqual(last, [
      'Forging',
      'Weaponsmithing',
      'Sundries',
      'Rope',
      'Alchemy',
      'Ghost',
      'Zinc',
      'general',
    ]);
    const inPlace = names.toSorted(categoryGroupComparator(VIEW));
    assert.deepEqual(inPlace, [
      'Forging',
      'Weaponsmithing',
      'Sundries',
      'Rope',
      'Alchemy',
      'general',
      'Ghost',
      'Zinc',
    ]);
  });

  it('reads a null view as alphabetical', () => {
    const flat = ['Zinc', 'general', 'Alchemy'];
    assert.deepEqual(flat.toSorted(categoryGroupComparator(null)), ['Alchemy', 'general', 'Zinc']);
    assert.deepEqual(flat.toSorted(categoryGroupComparator(null, { generalLast: true })), [
      'Alchemy',
      'Zinc',
      'general',
    ]);
  });

  it('labels a child by its path and anything else by its own label', () => {
    assert.equal(categoryGroupLabel(VIEW, 'rope', labelFor), `Sundries${SEP}rope`);
    assert.equal(categoryGroupLabel(VIEW, 'general', labelFor), 'GENERAL-LABEL');
    assert.equal(categoryGroupLabel(null, 'Rope'), 'Rope');
  });
});

it("a record's own spelling is the value of its present option", () => {
  const view = categoryTreeView(['Reagent', 'reagent'], emptyCategoryTree());
  const values = categoryPickerOptions(view, 'reagent').map((option) => option.value);
  assert.deepEqual(values, ['general', 'reagent']);
});

it('a category named __proto__ keeps its icon through normalization', () => {
  const icons = JSON.parse('{"__proto__":"fas fa-flask"}');
  const kept = normalizeCategoryIconMap(icons, ['__proto__']);
  assert.deepEqual(Object.entries(kept), [['__proto__', 'fas fa-flask']]);
});
