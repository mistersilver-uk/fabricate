/** The Preview's result-macro lines: one per distinct macro, off and empty answer none. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { previewMacroLines } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewMacroLines.js';

import { createKeyedI18n, localized } from './helpers/localizedCopy.js';

const KEYED = createKeyedI18n();
const localize = (key, data) => (data ? KEYED.format(key, data) : KEYED.localize(key));
const MACRO = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
const counter = (name, value) => localized(`${MACRO}.MacroCounter`, { counter: name, value });
const comma = (first, next) =>
  localized('FABRICATE.App.Journal.Iterative.List.Comma', { first, next });
const NAMES = { bar: 'Iron bar', blade: 'Blade', slag: 'Slag' };
const reader = { one: (result) => ({ name: NAMES[result.componentId] }) };
const LABELS = { heat: 'Heat', temper: 'Temper', slag: 'Slag' };
const labels = { counter: (id) => LABELS[id] ?? null };
const state = {
  counters: [
    { counterId: 'heat', value: 9 },
    { counterId: 'temper', value: 2 },
    { counterId: 'slag', value: 3 },
  ],
};
const on = { features: { propertyMacros: true } };
const result = (componentId, propertyMacroUuid) => ({ componentId, propertyMacroUuid });

function lines(group, overrides = {}) {
  return previewMacroLines({ group, state, system: on, labels, reader, localize, ...overrides });
}

describe('previewMacroLines', () => {
  it('draws one line per distinct macro, naming every item that runs it', () => {
    const group = {
      results: [
        result('bar', 'Macro.a'),
        result('slag', 'Macro.a'),
        { chooser: 'playerChooses', alternatives: [result('blade', 'Macro.b'), result('bar', '')] },
      ],
    };
    assert.deepEqual(
      lines(group).map(({ uuid, items }) => [uuid, items]),
      [
        ['Macro.a', ['Iron bar', 'Slag']],
        ['Macro.b', ['Blade']],
      ]
    );
  });

  it('names a component once when a result and a choice member share a macro', () => {
    const group = {
      results: [
        result('blade', 'Macro.a'),
        { chooser: 'playerChooses', alternatives: [result('blade', 'Macro.a')] },
      ],
    };
    const [line] = lines(group);
    assert.deepEqual(line.items, ['Blade']);
    assert.equal(lines(group).length, 1);
  });

  it('walks only component results and members, never a wrapper or a reward', () => {
    const group = {
      results: [
        { chooser: 'playerChooses', propertyMacroUuid: 'Macro.wrapper', alternatives: [] },
        { kind: 'currency', unit: 'gp', quantity: 5, propertyMacroUuid: 'Macro.currency' },
        { kind: 'knowledge', recipeId: 'r', propertyMacroUuid: 'Macro.knowledge' },
      ],
    };
    assert.deepEqual(lines(group), []);
  });

  it('labels the final counters, hidden ones included, with the localized join', () => {
    const [line] = lines({ results: [result('bar', 'Macro.a')] });
    const joined = comma(comma(counter('Heat', 9), counter('Temper', 2)), counter('Slag', 3));
    assert.equal(line.counters, joined);
    assert.equal(
      line.ran('Quality'),
      localized(`${MACRO}.MacroRuns`, { macro: 'Quality', items: 'Iron bar', counters: joined })
    );
  });

  it('joins several items with the localized list, and leaves out an unlabelled counter', () => {
    const group = { results: [result('bar', 'Macro.a'), result('blade', 'Macro.a')] };
    const [line] = lines(group, {
      state: {
        counters: [
          { counterId: 'ghost', value: 1 },
          { counterId: 'heat', value: 9 },
        ],
      },
    });
    assert.equal(
      line.ran('Quality'),
      localized(`${MACRO}.MacroRuns`, {
        macro: 'Quality',
        items: localized('FABRICATE.App.Journal.Iterative.List.And', {
          first: 'Iron bar',
          last: 'Blade',
        }),
        counters: counter('Heat', 9),
      })
    );
    assert.equal(line.missing.includes('ghost'), false);
  });

  it('drops the "with" clause when there are no counters', () => {
    const [line] = lines({ results: [result('bar', 'Macro.a')] }, { state: { counters: [] } });
    assert.equal(
      line.ran('Quality'),
      localized(`${MACRO}.MacroRunsBare`, { macro: 'Quality', items: 'Iron bar' })
    );
  });

  it('words the missing form for one item or many, naming the remedy', () => {
    const one = lines({ results: [result('bar', 'Macro.a')] })[0].missing;
    assert.equal(one, localized(`${MACRO}.MacroMissing`, { items: 'Iron bar' }));
    const many = lines({ results: [result('bar', 'Macro.a'), result('blade', 'Macro.a')] })[0];
    const items = localized('FABRICATE.App.Journal.Iterative.List.And', {
      first: 'Iron bar',
      last: 'Blade',
    });
    assert.equal(many.missing, localized(`${MACRO}.MacroMissing`, { items }));
  });

  it('answers nothing while the feature is off, and nothing with no linked item', () => {
    const group = { results: [result('bar', 'Macro.a')] };
    assert.deepEqual(lines(group, { system: { features: { propertyMacros: false } } }), []);
    assert.deepEqual(lines(group, { system: {} }), []);
    assert.deepEqual(lines({ results: [result('bar', '  ')] }), []);
    assert.deepEqual(lines(undefined), []);
  });
});
