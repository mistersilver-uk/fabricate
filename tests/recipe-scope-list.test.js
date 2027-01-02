import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  effectiveView,
  NO_SCOPE_VIEW,
  scopeCounts,
  scopeFilterCount,
  scopeList,
  scopeSummaries,
  withKeptRows,
} from '../src/ui/model/recipeScopeList.js';

import { recipe } from './helpers/crafting-fixtures.js';

const HELD = [
  recipe({ id: 'c', name: 'Cordial', browseStatus: 'missingMaterials', durationMinutes: 600 }),
  recipe({ id: 'a', name: 'Antitoxin', browseStatus: 'available', durationMinutes: 20 }),
  recipe({
    id: 'b',
    name: 'Barkskin',
    browseStatus: 'missingMaterials',
    requirementGap: { kind: 'component', almost: true },
    durationMinutes: 45,
  }),
];
const ids = (list) => list.map((item) => item.id);
const viewOf = (patch) => ({ ...NO_SCOPE_VIEW, ...patch });

describe('the recipe scope list', () => {
  it('puts a redacted recipe last by time, so its time is not disclosed', () => {
    const hidden = recipe({
      id: 'h',
      name: 'Hidden',
      durationMinutes: 1,
      redaction: { redacted: true },
    });
    assert.equal(ids(scopeList([hidden, ...HELD], viewOf({ sort: 'shortest' }))).at(-1), 'h');
  });

  it('puts each kept row back where it stood, whatever order they left in', () => {
    const [c, a, b] = HELD;
    const kept = [
      { item: b, at: 2 },
      { item: c, at: 0 },
    ];
    assert.deepEqual(ids(withKeptRows([a], kept, new Set(['a']))), ['c', 'a', 'b']);
    assert.deepEqual(ids(withKeptRows([a, b], kept, new Set(['a', 'b']))), ['c', 'a', 'b']);
  });

  it('holds a scope in its own order, dropping an id the listing lacks', () => {
    assert.deepEqual(ids(scopeSummaries(HELD, ['b', 'gone', 'c'])), ['b', 'c']);
  });

  it('keeps the scope order under the manual sort, and reads A to Z otherwise', () => {
    assert.deepEqual(ids(scopeList(HELD, viewOf({}))), ['c', 'a', 'b']);
    assert.deepEqual(ids(scopeList(HELD, viewOf({ sort: 'name' }))), ['a', 'b', 'c']);
  });

  it('sorts craftable first and shortest first', () => {
    assert.deepEqual(ids(scopeList(HELD, viewOf({ sort: 'craftable' }))), ['a', 'b', 'c']);
    assert.deepEqual(ids(scopeList(HELD, viewOf({ sort: 'shortest' }))), ['a', 'b', 'c']);
  });

  it('sorts favourites first, A to Z within each', () => {
    assert.deepEqual(ids(scopeList(HELD, viewOf({ sort: 'favourites' }), ['c'])), ['c', 'a', 'b']);
  });

  it('narrows by the ready tab, the search and the time bands, in the scope order', () => {
    assert.deepEqual(ids(scopeList(HELD, viewOf({ ready: 'craftable' }))), ['a']);
    assert.deepEqual(ids(scopeList(HELD, viewOf({ ready: 'almost' }))), ['b']);
    assert.deepEqual(ids(scopeList(HELD, viewOf({ search: 'co' }))), ['c']);
    assert.deepEqual(ids(scopeList(HELD, viewOf({ times: ['60'] }))), ['b']);
  });

  it('reads a system or ticked category the scope no longer offers as none', () => {
    const view = effectiveView(viewOf({ systemId: 'nowhere', categories: ['nowhere/x'] }), HELD);
    assert.equal(view.systemId, null);
    assert.deepEqual(view.categories, []);
    assert.equal(ids(scopeList(HELD, view)).length, 3);
  });

  it('counts each time band over the scope alone, and the active filter groups', () => {
    const counts = scopeCounts(HELD, viewOf({}));
    assert.equal(counts.times.any, 3);
    assert.equal(counts.times.byBand['30'], 1);
    assert.equal(scopeFilterCount(viewOf({ times: ['30'], systemId: 's' })), 2);
    assert.equal(scopeFilterCount(viewOf({ ready: 'almost', search: 'x' })), 0);
  });
});
