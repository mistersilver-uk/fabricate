/**
 * The pure halves of authoring Action Materials: the option ids `withMaterialOptionIds`
 * mints, the marks `materialFaults` draws, which must agree with readiness on what blocks, and the
 * English the screens and the delete copy fall back on, which must read as `lang/en.json` does.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateIterativeReadiness } from '../src/systems/iterative/iterativeReadiness.js';
import { impactSentences } from '../src/ui/svelte/apps/manager/components/componentDeleteImpactCopy.js';
import { materialFaults } from '../src/ui/svelte/apps/manager/iterative/iterativeFieldFaults.js';
import { withMaterialOptionIds } from '../src/ui/svelte/apps/manager/iterative/iterativeLibraryModel.js';
import { missingFace } from '../src/ui/svelte/components/pickerRowKinds.js';
import { componentDeleteDialogContent } from '../src/ui/svelte/stores/componentDeleteDialogCopy.js';

const LANG = JSON.parse(readFileSync(resolve(import.meta.dirname, '../lang/en.json'), 'utf8'));
const lookup = (key) => key.split('.').reduce((node, part) => node?.[part], LANG);
const byName = (left, right) => left.localeCompare(right);
const fill = (sentence, data) => sentence.replaceAll(/\{(\w+)\}/g, (_, name) => data[name]);

const component = (id, componentId, quantity = 1) => ({
  id,
  quantity,
  match: { type: 'component', componentId },
});
const coin = (id, unit = 'gp', amount = 5) => ({
  id,
  quantity: 1,
  match: { type: 'currency', unit, amount },
});
const bare = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const idsOf = (material) => material.options.map((option) => option.id);

describe('withMaterialOptionIds', () => {
  it('mints option<n> for each bare option, the lowest the others leave free', () => {
    assert.deepEqual(
      idsOf(withMaterialOptionIds({ id: 'fuel', options: [bare('coal'), bare('ash')] })),
      ['option1', 'option2']
    );
    assert.deepEqual(
      idsOf(
        withMaterialOptionIds({ id: 'fuel', options: [bare('coal'), component('option1', 'ash')] })
      ),
      ['option2', 'option1'],
      'a held option1 is skipped, whichever side of it the bare option sits'
    );
    assert.deepEqual(
      idsOf(
        withMaterialOptionIds({
          id: 'fuel',
          options: [component('option2', 'ash'), bare('coal'), bare('iron')],
        })
      ),
      ['option2', 'option1', 'option3']
    );
  });

  it('keeps a valid id, replaces an invalid one, and leaves the rest of the material alone', () => {
    const result = withMaterialOptionIds({
      id: 'fuel',
      options: [component('coal', 'coal', 2), { ...bare('ash'), id: 'Not an id' }, bare('iron')],
    });
    assert.deepEqual(result, {
      id: 'fuel',
      options: [
        component('coal', 'coal', 2),
        { ...bare('ash'), id: 'option1' },
        { ...bare('iron'), id: 'option2' },
      ],
    });
    assert.deepEqual(withMaterialOptionIds({ id: 'fuel' }), { id: 'fuel', options: [] });
  });
});

describe('materialFaults', () => {
  const basis = (over = {}) => ({
    componentIds: new Set(['coal']),
    unitIds: new Set(['gp']),
    currencyEnabled: true,
    ...over,
  });
  const marksOf = (materials, over = {}) => materialFaults(materials, basis(over));
  const codes = (marks) =>
    marks.map((mark) => `${mark.code}${mark.reason ? `:${mark.reason}` : ''}`);

  it('marks an entry the library cannot read, whole material or one option, as an invalid entry', () => {
    const one = { id: 'one', options: [component('a', 'coal')] };
    const faulty = [
      [{ id: 'Bad Id', options: [component('a', 'coal')] }, 'id'],
      [{ id: 'none', options: [] }, 'options'],
      [{ id: 'one', options: [component('a', 'coal')] }, 'id'],
    ];
    const marks = marksOf([one, ...faulty.map(([material]) => material)]);
    assert.deepEqual(marks.map(codes), [
      [],
      ['iterativeInvalidEntry:id'],
      ['iterativeInvalidEntry:options'],
      ['iterativeInvalidEntry:id'],
    ]);
    for (const [option, reason] of [
      [component('a', 'coal', 0), 'quantity'],
      [coin('a', 'gp', 0), 'amount'],
      [{ id: 'a', quantity: 1, match: { type: 'tag', tag: 'fuel' } }, 'match'],
      [{ ...component('a', 'coal'), id: 'Bad Id' }, 'id'],
    ]) {
      assert.deepEqual(
        codes(marksOf([{ id: 'one', options: [option] }])[0]),
        [`iterativeInvalidEntry:${reason}`],
        `an option with ${reason} to fix`
      );
    }
    assert.deepEqual(
      marksOf([{ id: 'one', options: [component('a', 'coal'), component('a', 'coal')] }])[0].map(
        (mark) => mark.reason
      ),
      ['id'],
      'a repeated option id marks the second option only'
    );
  });

  it('numbers every mark by its material’s place', () => {
    const marks = marksOf(
      [
        { id: 'one', options: [component('a', 'coal')] },
        { id: 'two', options: [component('a', 'gone'), coin('b'), component('c', null)] },
        { id: 'three', options: [coin('a'), coin('b', 'zz')] },
      ],
      { currencyEnabled: false }
    );
    assert.deepEqual(marks[0], []);
    assert.deepEqual(
      marks[1].map((mark) => [mark.code, mark.material]),
      [
        ['iterativeUnknownMaterial', 2],
        ['iterativeInvalidEntry', 2],
        ['iterativeMaterialCurrencyOff', 2],
      ]
    );
    assert.deepEqual(
      marks[2].map((mark) => [mark.code, mark.material]),
      [
        ['iterativeUnknownMaterial', 3],
        ['iterativeMaterialCurrencyOff', 3],
      ]
    );
  });

  it('names the subject of an unknown option, a component by id and a currency by unit', () => {
    const [marks] = marksOf([{ id: 'one', options: [component('a', 'gone'), coin('b', 'zz')] }]);
    assert.deepEqual(
      marks.map((mark) => [mark.reason, mark.name]),
      [
        ['component', 'gone'],
        ['currency', 'zz'],
      ]
    );
  });

  it('judges nothing the basis does not carry', () => {
    const none = { componentIds: null, unitIds: null };
    assert.deepEqual(
      marksOf([{ id: 'one', options: [component('a', 'gone'), coin('b', 'zz')] }], none),
      [[]]
    );
  });

  // Readiness is the oracle: its codes and its severities for one action over the same basis.
  const SYSTEM = (materials, currencyEnabled) => ({
    id: 'sys',
    resolutionMode: 'iterative',
    requirements: { currency: { enabled: currencyEnabled } },
    iterative: {
      version: 2,
      counters: [],
      actions: [
        {
          id: 'act',
          label: 'Act',
          categories: [],
          usesSession: true,
          availability: { combine: 'all', rules: [] },
          costs: [],
          check: 'none',
          effects: [],
          materials,
        },
      ],
    },
  });
  const REFERENCES = { components: [{ id: 'coal' }], currencyUnits: [{ id: 'gp' }] };
  const readinessOf = (materials, currencyEnabled) =>
    evaluateIterativeReadiness(SYSTEM(materials, currencyEnabled), [], REFERENCES)
      .filter((issue) => issue.entityId === 'act' && /Material/.test(issue.code))
      .map((issue) => `${issue.code}:${issue.severity}`)
      .sort(byName);
  const marksReadAs = (materials, currencyEnabled) => {
    const marks = marksOf(materials, { currencyEnabled }).flat();
    const unknown = marks.filter((mark) => mark.code === 'iterativeUnknownMaterial');
    const off = marks.filter((mark) => mark.code === 'iterativeMaterialCurrencyOff');
    const worst = off.some((mark) => mark.severity === 'critical') ? 'critical' : 'warning';
    return [
      ...(unknown.length > 0 ? ['iterativeUnknownMaterial:critical'] : []),
      ...(off.length > 0 ? [`iterativeMaterialCurrencyOff:${worst}`] : []),
    ].sort(byName);
  };

  const PARITY = [
    ['a component the catalogue lacks', [{ id: 'm', options: [component('a', 'gone')] }], true],
    ['a unit the ladder lacks', [{ id: 'm', options: [coin('a', 'zz')] }], true],
    ['every option currency, currency off', [{ id: 'm', options: [coin('a')] }], false],
    [
      'currency off beside a component',
      [{ id: 'm', options: [component('a', 'coal'), coin('b')] }],
      false,
    ],
    [
      'one mixed and one all-currency material, currency off',
      [
        { id: 'm', options: [component('a', 'coal'), coin('b')] },
        { id: 'n', options: [coin('a')] },
      ],
      false,
    ],
    [
      'an unreadable currency option beside a component, currency off',
      [{ id: 'm', options: [component('a', 'coal'), coin('b', 'gp', 0)] }],
      false,
    ],
    [
      'an unreadable currency option beside a readable one, currency off',
      [{ id: 'm', options: [coin('a'), coin('b', 'gp', 0)] }],
      false,
    ],
    [
      'currency on and every option held',
      [{ id: 'm', options: [component('a', 'coal'), coin('b')] }],
      true,
    ],
  ];
  for (const [name, materials, currencyEnabled] of PARITY) {
    it(`agrees with readiness on ${name}`, () => {
      assert.deepEqual(
        marksReadAs(materials, currencyEnabled),
        readinessOf(materials, currencyEnabled)
      );
    });
  }
});

/** A catalogue that holds one entry, so a dangling id has something offered beside it. */
const HELD = [{ id: 'held' }];

describe('the English the material screens fall back on reads as lang/en.json does', () => {
  it('PickerRow’s missing face, per kind', () => {
    for (const kind of ['component', 'currency', 'knowledge', 'standing', 'activity']) {
      for (const [key, english] of Object.values(missingFace(kind, HELD, 'gone'))) {
        assert.equal(lookup(key), english, `${key} reads differently in lang`);
      }
    }
    assert.equal(missingFace('tags', HELD, 'gone'), null);
    assert.equal(missingFace('constructor', HELD, 'gone'), null);
  });

  it('keeps the empty-catalogue field for a component or currency row with nothing offered', () => {
    assert.equal(missingFace('component', [], 'gone'), null);
    assert.equal(missingFace('currency', [], 'gone'), null);
    assert.notEqual(missingFace('knowledge', [], 'gone'), null);
    assert.equal(missingFace('component', HELD, 'held'), null);
    assert.equal(missingFace('component', HELD, ''), null);
  });

  const ITERATIVE = 'FABRICATE.Admin.Manager.Iterative';
  const BULK = 'FABRICATE.Admin.Manager.Component.BulkEdit';
  const CONFIRM = 'FABRICATE.Admin.Manager.Component.DeleteConfirm';

  it('the editor’s captions, hints and adder, and the browser’s chip', () => {
    const drawn = {
      Materials: 'Materials',
      MaterialsLead:
        'Used up from the character’s inventory. If they don’t carry enough, they can’t take the action.',
      MaterialsEmpty: 'No materials.',
      MaterialAdder: 'Material',
      MaterialGroup: 'Material {n}',
      AddMaterial: 'Add a material',
      MaterialAnyOneOfHint: 'the character uses whichever one they carry',
      MaterialOrHint: 'Add an alternative (any one of)',
      MaterialChip: '{component} ×{quantity}',
    };
    for (const [key, english] of Object.entries(drawn)) {
      assert.equal(lookup(`${ITERATIVE}.${key}`), english, `${key} reads differently in lang`);
    }
  });

  it('the bulk impact note’s three counted sentences', () => {
    const seen = new Map();
    const format = (key, fallback, data) => {
      seen.set(key, fill(fallback, data));
      return '';
    };
    for (const count of [1, 2]) {
      impactSentences({ recipesRewritten: count, recipesDisabled: count, actions: count }, format);
    }
    assert.deepEqual(
      [...seen.keys()].map((key) => key.replace(`${BULK}.`, '')),
      [
        'ImpactRecipesOne',
        'ImpactDisabledOne',
        'ImpactActionsOne',
        'ImpactRecipes',
        'ImpactDisabled',
        'ImpactActions',
      ]
    );
    const data = { count: 1 };
    assert.equal(
      seen.get(`${BULK}.ImpactActionsOne`),
      fill(lookup(`${BULK}.ImpactActionsOne`), data)
    );
    for (const [key, english] of seen) {
      const count = key.endsWith('One') ? 1 : 2;
      assert.equal(english, fill(lookup(key), { count }), `${key} reads differently in lang`);
    }
  });

  it('the single confirmation’s recipe branches and its actions sentence', () => {
    const escape = (text) => text;
    const asked = [];
    const localize = (key) => {
      asked.push(key.replace(`${CONFIRM}.`, ''));
      return key;
    };
    const actions = (count) =>
      Array.from({ length: count }, (_, index) => ({ id: `a${index}`, label: `Act${index}` }));
    const sentence = (key, data) => fill(lookup(`${CONFIRM}.${key}`), data);
    const CASES = [
      [{ recipesRewritten: 0, recipesDisabled: 0 }, [['ContentPlain', { name: 'Coal' }]]],
      [
        { recipesRewritten: 3, recipesDisabled: 0 },
        [['ContentRecipes', { name: 'Coal', recipes: 3 }]],
      ],
      [
        { recipesRewritten: 3, recipesDisabled: 1 },
        [['ContentDisabledOne', { name: 'Coal', recipes: 3 }]],
      ],
      [
        { recipesRewritten: 3, recipesDisabled: 2, actions: actions(1) },
        [
          ['Content', { name: 'Coal', recipes: 3, disabled: 2 }],
          ['ContentActionsOne', { count: 1, actions: 'Act0' }],
        ],
      ],
      [
        { recipesRewritten: 0, recipesDisabled: 0, actions: actions(2) },
        [
          ['ContentPlain', { name: 'Coal' }],
          ['ContentActions', { count: 2, actions: 'Act0 and Act1' }],
        ],
      ],
    ];
    for (const [impact, parts] of CASES) {
      asked.length = 0;
      assert.equal(
        componentDeleteDialogContent('Coal', impact, { localize, escape }),
        parts.map(([key, data]) => sentence(key, data)).join(' ')
      );
      assert.deepEqual(
        asked,
        parts.map(([key]) => key),
        'each sentence asks the localizer for its own key'
      );
    }
  });
});
