/**
 * The published spread tracer's rule for a call of a prop the entry withholds: a published mount
 * holds that prop at Fabricate's own default, so where that default reads no name the call returns
 * no item a companion passed, while a default that reads its parameter, or a call of a published
 * prop, still fails closed. The rest of the tracer's per-item
 * rules are proved in `published-component-ratchet.test.js`.
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';

import { syntheticReader } from './helpers/publishedComponentGate.js';
import { itemSpreadIds } from './helpers/publishedComponentPublishable.js';

const COMPONENT = (script, body) => `<script>${script}</script>\n${body}\n`;
const ENTRY = {
  name: 'Fx',
  path: 'src/Fx.svelte',
  props: { items: { kind: 'data' }, tone: { kind: 'text' }, onPick: { kind: 'callback' } },
};
const SCRIPT = 'let { items = [], hooks = () => ({}), onPick = () => ({}), ...rest } = $props();';
const ids = (body) =>
  itemSpreadIds(ENTRY, syntheticReader({ 'src/Fx.svelte': COMPONENT(SCRIPT, body) }));

it('reads a call of a withheld prop as holding no item', () => {
  assert.deepEqual(ids('{#each items as item}<i {...hooks(item)}></i>{/each}'), []);
});

it('fails closed on a call of a withheld prop whose default hands its parameter back', () => {
  const echo = 'let { items = [], hooks = (item) => item, ...rest } = $props();';
  const reader = syntheticReader({
    'src/Fx.svelte': COMPONENT(echo, '{#each items as item}<i {...hooks(item)}></i>{/each}'),
  });
  assert.deepEqual(itemSpreadIds(ENTRY, reader), [
    'src/Fx.svelte: a spread of an item the entry does not publish',
  ]);
});

it('fails closed on a call of a published prop', () => {
  assert.deepEqual(ids('{#each items as item}<i {...onPick(item)}></i>{/each}'), [
    'src/Fx.svelte: a spread of an item the entry does not publish',
  ]);
});

it('fails closed on a call of a child’s prop, which only a withheld prop of the entry’s own file escapes', () => {
  const child = 'let { items = [], hooks = () => ({}) } = $props();';
  const reader = syntheticReader({
    'src/Fx.svelte': COMPONENT(
      "import Row from './Row.svelte'; let { items = [], ...rest } = $props();",
      '<Row {items} hooks={(item) => item} />'
    ),
    'src/Row.svelte': COMPONENT(child, '{#each items as item}<i {...hooks(item)}></i>{/each}'),
  });
  assert.deepEqual(itemSpreadIds(ENTRY, reader), [
    'src/Row.svelte: a spread of an item the entry does not publish',
  ]);
});
