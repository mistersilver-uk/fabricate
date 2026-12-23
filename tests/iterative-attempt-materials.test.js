/** The pure Action Materials choice: defaults, precedence, `used` and the set. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  chooseMaterialOptions,
  defaultMaterialOption,
  materialIngredientSet,
  materialsOf,
  materialUse,
} from '../src/systems/iterative/attemptMaterials.js';
import { ITERATIVE_MATERIAL_REFUSALS } from '../src/systems/iterative/iterativeRefusals.js';

import { byCodePoint } from './helpers/codePointOrder.js';

const component = (id, componentId = id, quantity = 1) => ({
  id,
  quantity,
  match: { type: 'component', componentId },
});
const currency = (id, amount, unit = 'sp') => ({
  id,
  quantity: 1,
  match: { type: 'currency', unit, amount },
});

/** `rest` with `materials`; each option id names what it is. */
const actionWith = (...materials) => ({ id: 'rest', materials });

/** A judge over option ids: `covered` cover, `unavailable` name nothing, `held` per option. */
function judge({ covered = [], unavailable = [], held = {} } = {}) {
  const seen = [];
  return {
    seen,
    available: (option) => !unavailable.includes(option.id),
    cover: (material, option, picks) => {
      seen.push({
        materialId: material.id,
        optionId: option.id,
        picks: picks.map((p) => p.option.id),
      });
      return { covers: covered.includes(option.id), held: held[option.id] ?? 0 };
    },
  };
}

describe('the default option', () => {
  it('is the first covered option in authored order, whatever its kind', () => {
    const material = { id: 'fuel', options: [currency('silver', 2), component('coal')] };
    const covered = new Set(['silver', 'coal']);
    assert.equal(defaultMaterialOption(material, (option) => covered.has(option.id)).id, 'silver');
    covered.delete('silver');
    assert.equal(defaultMaterialOption(material, (option) => covered.has(option.id)).id, 'coal');
    covered.clear();
    assert.equal(
      defaultMaterialOption(material, (option) => covered.has(option.id)),
      null
    );
  });

  it('is what an attempt with no choice picks, the solver default (items first) aside', () => {
    const action = actionWith({ id: 'fuel', options: [currency('silver', 2), component('coal')] });
    const chosen = chooseMaterialOptions(action, undefined, judge({ covered: ['silver', 'coal'] }));
    assert.deepEqual(
      chosen.picks.map(({ option, index }) => [option.id, index]),
      [['silver', 0]]
    );
  });
});

describe('the precedence, material by material in authored order', () => {
  const fuel = { id: 'fuel', options: [component('coal'), component('charcoal')] };
  const flux = { id: 'flux', options: [component('lime')] };
  const choose = (choices, options) =>
    chooseMaterialOptions(actionWith(fuel, flux), choices, judge(options));

  const rows = [
    [
      'a choice naming no material refuses material-choice-invalid',
      [{ materialId: 'ghost', optionId: 'coal' }],
      { covered: ['coal', 'lime'] },
      { reason: 'material-choice-invalid', detail: { materialId: 'ghost', optionId: 'coal' } },
    ],
    [
      'a choice naming no option of its material refuses material-choice-invalid',
      [{ materialId: 'fuel', optionId: 'lime' }],
      { covered: ['coal', 'lime'] },
      { reason: 'material-choice-invalid', detail: { materialId: 'fuel', optionId: 'lime' } },
    ],
    [
      'a chosen option naming nothing refuses material-unavailable, another covering or not',
      [{ materialId: 'fuel', optionId: 'charcoal' }],
      { covered: ['coal', 'lime'], unavailable: ['charcoal'] },
      { reason: 'material-unavailable', detail: { materialId: 'fuel', optionId: 'charcoal' } },
    ],
    [
      'with no choice, every option naming nothing refuses material-unavailable',
      undefined,
      { unavailable: ['coal', 'charcoal'] },
      { reason: 'material-unavailable', detail: { materialId: 'fuel' } },
    ],
    [
      'a wholly short material refuses material-short whatever the pick',
      [{ materialId: 'fuel', optionId: 'charcoal' }],
      { covered: ['lime'], held: { coal: 1, charcoal: 0 } },
      {
        reason: 'material-short',
        detail: {
          materialId: 'fuel',
          held: [
            { optionId: 'coal', held: 1 },
            { optionId: 'charcoal', held: 0 },
          ],
        },
      },
    ],
    [
      'a short material reports an option naming nothing as held 0, never asking the sources',
      undefined,
      { covered: ['lime'], unavailable: ['charcoal'], held: { coal: 2, charcoal: 9 } },
      {
        reason: 'material-short',
        detail: {
          materialId: 'fuel',
          held: [
            { optionId: 'coal', held: 2 },
            { optionId: 'charcoal', held: 0 },
          ],
        },
      },
    ],
    [
      'a short pick while another option covers refuses material-choice-invalid',
      [{ materialId: 'fuel', optionId: 'charcoal' }],
      { covered: ['coal', 'lime'] },
      { reason: 'material-choice-invalid', detail: { materialId: 'fuel', optionId: 'charcoal' } },
    ],
    [
      'the first material refusing wins over a later one',
      undefined,
      { covered: [], unavailable: ['lime'] },
      {
        reason: 'material-short',
        detail: {
          materialId: 'fuel',
          held: [
            { optionId: 'coal', held: 0 },
            { optionId: 'charcoal', held: 0 },
          ],
        },
      },
    ],
  ];
  for (const [name, choices, options, expected] of rows) {
    it(name, () => {
      assert.deepEqual(choose(choices, options), { ok: false, ...expected });
    });
  }

  it('keeps an explicit choice that covers, never the default', () => {
    const chosen = choose([{ materialId: 'fuel', optionId: 'charcoal' }], {
      covered: ['coal', 'charcoal', 'lime'],
    });
    assert.deepEqual(
      chosen.picks.map(({ material, option, index }) => [material.id, option.id, index]),
      [
        ['fuel', 'charcoal', 1],
        ['flux', 'lime', 0],
      ]
    );
  });

  it('judges each material against the picks before it', () => {
    const verdicts = judge({ covered: ['coal', 'charcoal', 'lime'] });
    chooseMaterialOptions(actionWith(fuel, flux), [], verdicts);
    assert.deepEqual(
      verdicts.seen.filter((entry) => entry.materialId === 'flux'),
      [{ materialId: 'flux', optionId: 'lime', picks: ['coal'] }]
    );
  });

  it('mints its three reasons, none of them an attempt refusal', () => {
    assert.ok(Object.isFrozen(ITERATIVE_MATERIAL_REFUSALS));
    assert.deepEqual(Object.values(ITERATIVE_MATERIAL_REFUSALS).sort(byCodePoint), [
      'material-choice-invalid',
      'material-short',
      'material-unavailable',
    ]);
  });
});

describe('materialUse', () => {
  it('lists one row per material, a currency option at its amount', () => {
    const fuel = { id: 'fuel', options: [component('coal', 'coal', 2)] };
    const fee = { id: 'fee', options: [currency('silver', 5)] };
    const picks = [
      { material: fuel, option: fuel.options[0], index: 0 },
      { material: fee, option: fee.options[0], index: 0 },
    ];
    assert.deepEqual(materialUse(picks), [
      {
        materialId: 'fuel',
        optionId: 'coal',
        match: { type: 'component', componentId: 'coal' },
        quantity: 2,
      },
      {
        materialId: 'fee',
        optionId: 'silver',
        match: { type: 'currency', unit: 'sp' },
        quantity: 5,
      },
    ]);
    assert.deepEqual(materialsOf({ id: 'bare' }), []);
  });
});

describe('materialIngredientSet', () => {
  const item = (id, componentId, quantity = 1) => ({
    id,
    uuid: `Actor.smith.Item.${id}`,
    componentId,
    system: { quantity },
    _source: { system: { quantity } },
  });
  const matcher = (ingredient, held) => held.componentId === ingredient.match.componentId;

  it('carries the explicit id materials:<actionId> and one group per material', () => {
    const set = materialIngredientSet(
      actionWith(
        { id: 'fuel', options: [component('coal')] },
        { id: 'grip', options: [component('tongs')] }
      )
    );
    assert.equal(set.id, 'materials:rest');
    assert.deepEqual(
      set.ingredientGroups.map((group) => group.id),
      ['fuel', 'grip']
    );
  });

  it('never plans an excluded Item, such as a step Tool', () => {
    const tongs = item('tongs-0', 'tongs');
    const action = actionWith({ id: 'grip', options: [component('tongs')] });
    const open = materialIngredientSet(action).resolveIngredientSelection([tongs], matcher);
    assert.equal(open.success, true, 'the premise: the tongs alone cover it');
    const set = materialIngredientSet(action, { excludedItems: [tongs] });
    const selection = set.resolveIngredientSelection([tongs], matcher);
    assert.equal(selection.success, false);
    assert.deepEqual(
      selection.missingGroups.map((entry) => entry.group.id),
      ['grip']
    );
  });

  it('excludes a Tool by uuid, so a re-resolved copy of the Item is never planned', () => {
    const tongs = item('tongs-0', 'tongs');
    const action = actionWith({ id: 'grip', options: [component('tongs')] });
    const set = materialIngredientSet(action, { excludedItems: [{ ...tongs }, { id: 'bare' }] });
    const selection = set.resolveIngredientSelection([tongs], matcher);
    assert.equal(selection.success, false, 'the held tongs share the excluded uuid');
    const bare = { ...tongs, uuid: undefined };
    const open = set.resolveIngredientSelection([bare], matcher);
    assert.equal(open.success, true, 'an Item with no uuid is never excluded by another');
  });
});

describe('the purse an attempt’s materials share', () => {
  it('reads a material not covered when a joint coin shortfall lands on an earlier material', async () => {
    const { resolveAttemptMaterials } =
      await import('../src/systems/iterative/attemptMaterialEffects.js');
    const silverOf = (spends) => spends.reduce((sum, spend) => sum + spend.amount, 0);
    const port = {
      materials: {
        currencySeams: () => ({ getCurrencyConfig: () => ({ units: [{ id: 'sp' }] }) }),
        select: (_sources, set, _recipe, _actor, _resolve, optionOverrides) =>
          set.resolveIngredientSelection([], null, {
            affordCurrency: (match) => match.amount <= 10,
            affordSpendsTogether: (spends) => silverOf(spends) <= 10,
            optionOverrides,
          }),
      },
      recipes: { system: () => ({ requirements: { currency: { enabled: true } } }) },
    };
    const purse = { id: 'purse', options: [currency('six', 6), currency('eight', 8)] };
    const toll = { id: 'toll', options: [currency('toll-six', 6)] };

    const resolved = await resolveAttemptMaterials(port, {
      action: actionWith(purse, toll),
      materialChoices: [],
      componentSourceActors: [],
      actor: {},
      recipe: {},
      prepared: { executionRecipe: {}, resolveComponent: () => null },
      tools: [],
    });

    assert.equal(resolved.refusal?.reason, ITERATIVE_MATERIAL_REFUSALS.short);
    assert.equal(resolved.refusal.detail.materialId, toll.id);
  });
});
