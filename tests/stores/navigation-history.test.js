import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';

import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';

let compiler;
let createNavigationHistory;

const entry = (tab, extra = {}) => ({ tab, ...extra });

describe('navigationHistory', () => {
  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-navhistory-');
    ({ createNavigationHistory } = await compiler.loadWithClosure(
      'src/ui/svelte/stores/navigationHistory.svelte.js'
    ));
  });

  after(() => compiler.cleanup());

  it('returns entries latest first and removes each one it returns', () => {
    const history = createNavigationHistory();
    history.record(entry('crafting', { snapshot: { scrollTop: 40 } }));
    history.record(entry('journal', { screen: 'detail' }));
    assert.equal(history.size, 2);
    assert.deepEqual(history.back(), { tab: 'journal', screen: 'detail', snapshot: null });
    assert.deepEqual(history.back(), {
      tab: 'crafting',
      screen: null,
      snapshot: { scrollTop: 40 },
    });
    assert.equal(history.back(), null);
    assert.equal(history.size, 0);
  });

  it('peeks without removing', () => {
    const history = createNavigationHistory();
    history.record(entry('crafting'));
    assert.equal(history.peek().tab, 'crafting');
    assert.equal(history.size, 1);
  });

  it('skips and discards entries whose tab no longer exists', () => {
    const history = createNavigationHistory();
    history.record(entry('crafting'));
    history.record(entry('alchemy'));
    const exists = (candidate) => candidate.tab !== 'alchemy';
    assert.equal(history.peek(exists).tab, 'crafting');
    assert.equal(history.back(exists).tab, 'crafting');
    assert.equal(history.size, 0);
  });

  it('empties the history when no entry still exists', () => {
    const history = createNavigationHistory();
    history.record(entry('crafting'));
    history.record(entry('journal'));
    assert.equal(
      history.back(() => false),
      null
    );
    assert.equal(history.size, 0);
  });

  it('is bounded, dropping the oldest entry first', () => {
    const history = createNavigationHistory({ limit: 3 });
    for (const tab of ['a', 'b', 'c', 'd']) history.record(entry(tab));
    assert.equal(history.size, 3);
    assert.deepEqual([history.back().tab, history.back().tab, history.back().tab], ['d', 'c', 'b']);
  });

  it('ignores an entry with no tab and can be cleared', () => {
    const history = createNavigationHistory();
    history.record({});
    history.record(null);
    assert.equal(history.size, 0);
    history.record(entry('crafting'));
    history.clear();
    assert.equal(history.size, 0);
  });
});
