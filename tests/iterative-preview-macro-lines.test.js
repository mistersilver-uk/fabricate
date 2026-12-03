/** The Preview's result-macro lines (issue 3020): one per distinct macro, off and empty answer none. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { previewMacroLines } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewMacroLines.js';

const NAMES = { bar: 'Iron bar', blade: 'Blade', slag: 'Slag' };
const reader = { one: (result) => ({ name: NAMES[result.componentId] }) };
const labels = { counter: (id) => ({ heat: 'Heat', temper: 'Temper', slag: 'Slag' })[id] };
const localize = (key, data) => `${key.split('.').at(-1)} ${JSON.stringify(data)}`;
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
        { alternatives: [result('blade', 'Macro.b'), result('bar', '')] },
      ],
    };
    const drawn = lines(group);
    assert.deepEqual(
      drawn.map(({ uuid, items }) => [uuid, items]),
      [
        ['Macro.a', ['Iron bar', 'Slag']],
        ['Macro.b', ['Blade']],
      ]
    );
  });

  it('labels the final counters, hidden ones included, in the dry run’s order', () => {
    const [line] = lines({ results: [result('bar', 'Macro.a')] });
    assert.equal(line.counters, 'Heat 9, Temper 2, Slag 3');
    assert.match(line.ran('Quality'), /"counters":"Heat 9, Temper 2, Slag 3"/);
    assert.match(line.ran('Quality'), /"items":"Iron bar"/);
    assert.match(line.missing, /"items":"Iron bar"/);
  });

  it('answers nothing while the feature is off, and nothing with no linked item', () => {
    const group = { results: [result('bar', 'Macro.a')] };
    assert.deepEqual(lines(group, { system: { features: { propertyMacros: false } } }), []);
    assert.deepEqual(lines(group, { system: {} }), []);
    assert.deepEqual(lines({ results: [result('bar', '  ')] }), []);
    assert.deepEqual(lines(undefined), []);
  });
});
