/** The Preview's result-macro lines (issue 3020): one per distinct macro, off and empty answer none. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { previewMacroLines } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewMacroLines.js';

import { createLangBackedI18n } from './helpers/langBackedI18n.js';
import { repoRoot } from './helpers/sourceScan.js';

const LANG = createLangBackedI18n(repoRoot);
const localize = (key, data) => (data ? LANG.format(key, data) : LANG.localize(key));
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
    assert.equal(line.counters, 'Heat 9, Temper 2, Slag 3');
    assert.equal(
      line.ran('Quality'),
      'Quality runs on Iron bar with Heat 9, Temper 2, Slag 3. What it changes depends on the macro.'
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
      'Quality runs on Iron bar and Blade with Heat 9. What it changes depends on the macro.'
    );
    assert.equal(line.missing.includes('ghost'), false);
  });

  it('drops the "with" clause when there are no counters', () => {
    const [line] = lines({ results: [result('bar', 'Macro.a')] }, { state: { counters: [] } });
    assert.equal(
      line.ran('Quality'),
      'Quality runs on Iron bar. What it changes depends on the macro.'
    );
  });

  it('words the missing form for one item or many, naming the remedy', () => {
    const one = lines({ results: [result('bar', 'Macro.a')] })[0].missing;
    assert.equal(
      one,
      'The linked macro no longer resolves, so it won’t run on Iron bar. Relink it under Result macros.'
    );
    const many = lines({ results: [result('bar', 'Macro.a'), result('blade', 'Macro.a')] })[0];
    assert.match(many.missing, /won’t run on Iron bar and Blade\./);
  });

  it('answers nothing while the feature is off, and nothing with no linked item', () => {
    const group = { results: [result('bar', 'Macro.a')] };
    assert.deepEqual(lines(group, { system: { features: { propertyMacros: false } } }), []);
    assert.deepEqual(lines(group, { system: {} }), []);
    assert.deepEqual(lines({ results: [result('bar', '  ')] }), []);
    assert.deepEqual(lines(undefined), []);
  });
});
