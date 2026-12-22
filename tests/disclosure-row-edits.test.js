/**
 * A row's disclosure through the editor's row and group edits: it stays with the row while the row
 * names the same component, through choice groups and All-of Alternatives, and goes with the
 * component when the row names another or changes kind.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  convertToAllOf as convertOptionToAllOf,
  ungrouped,
  withoutPart,
  withPartAt,
} from '../src/ui/svelte/components/allOfEdits.js';
import { fromValue, toValue } from '../src/ui/svelte/components/pickerRowKinds.js';
import {
  convertToAllOf,
  convertToGroup,
  ungroup,
  withAllOfRowAt,
  withoutAlternative,
  withoutAllOfRow,
} from '../src/ui/svelte/components/resultGroupEdits.js';

const SHOWN = Object.freeze({ description: 'own', text: 'Grey salt.', openSheet: true });
const HIDDEN = Object.freeze({ ...SHOWN, hidden: true, hiddenName: 'Strange salt' });

const result = (extra = {}) => ({
  id: 'r',
  componentId: 'salt',
  quantity: 2,
  disclosure: HIDDEN,
  ...extra,
});
const option = (extra = {}) => ({
  match: { type: 'component', componentId: 'salt' },
  quantity: 1,
  disclosure: SHOWN,
  ...extra,
});

/** The row's own edit: the forwarded change merged back through `fromValue`. */
const edit = (entry, change) => fromValue(entry, { ...toValue(entry), ...change });

test('a result keeps its disclosure through an edit that names the same component', () => {
  assert.deepEqual(edit(result(), { quantity: 5 }).disclosure, HIDDEN);
  assert.deepEqual(edit(result(), { quantityFormula: '1d4' }).disclosure, HIDDEN);
});

test('a result drops its disclosure when it names another component or changes kind', () => {
  const repointed = edit(result(), { id: 'ore' });
  assert.equal(repointed.componentId, 'ore');
  assert.equal(Object.hasOwn(repointed, 'disclosure'), false);
  assert.equal(Object.hasOwn(edit(result(), { kind: 'currency' }), 'disclosure'), false);
  const unnamed = edit(result({ componentId: null }), { id: 'salt' });
  assert.equal(Object.hasOwn(unnamed, 'disclosure'), false, 'a first pick keeps nothing stale');
});

test('an ingredient option keeps its disclosure for the same component and drops it otherwise', () => {
  assert.deepEqual(edit(option(), { quantity: 3 }).disclosure, SHOWN);
  for (const change of [{ id: 'ore' }, { kind: 'tags' }, { kind: 'essence' }]) {
    assert.equal(
      Object.hasOwn(edit(option(), change), 'disclosure'),
      false,
      JSON.stringify(change)
    );
  }
  const unnamed = option({ match: { type: 'component', componentId: null } });
  assert.equal(Object.hasOwn(edit(unnamed, { id: 'salt' }), 'disclosure'), false);
});

test('a result keeps its disclosure into and out of a choice group and an All-of', () => {
  const group = convertToGroup(result(), 'component', 'm1', 'm2');
  assert.equal(Object.hasOwn(group, 'disclosure'), false, 'the carrier holds none');
  assert.deepEqual(group.alternatives[0].disclosure, HIDDEN);
  assert.deepEqual(withoutAlternative(group, 1).disclosure, HIDDEN, 'unwrapped, it keeps it');

  const bundled = convertToAllOf(group, 0, 'component', 'all', 'row');
  assert.deepEqual(bundled.alternatives[0].allOf[0].disclosure, HIDDEN);
  const named = withAllOfRowAt(bundled, 0, 1, { id: 'row', componentId: 'ore', disclosure: SHOWN });
  assert.deepEqual(ungroup(named, 0).alternatives[0].disclosure, HIDDEN);
  assert.deepEqual(withoutAllOfRow(named, 0, 1).alternatives[0].disclosure, HIDDEN);
  assert.deepEqual(withoutAllOfRow(named, 0, 0).alternatives[0].disclosure, SHOWN);
});

test('an ingredient option keeps its disclosure into and out of an All-of', () => {
  const group = { id: 'g', options: [option(), option({ disclosure: undefined })] };
  const bundled = convertOptionToAllOf(group, 0, 'component');
  assert.deepEqual(bundled.options[0].allOf[0].disclosure, SHOWN);
  const named = withPartAt(bundled, 0, 1, option({ disclosure: { openSheet: true } }));
  assert.deepEqual(withoutPart(named, 0, 1).options[0].disclosure, SHOWN);
  assert.deepEqual(ungrouped(named, 0).options[1].disclosure, { openSheet: true });
});
