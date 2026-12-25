/**
 * The published-component gate skips a spread inside an each block over a prop the entry withholds
 * and defaults to an empty array, which no published mount draws, and skips no other.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { syntheticReader } from './helpers/publishedComponentGate.js';
import { itemSpreadIds } from './helpers/publishedComponentPublishable.js';

const COMPONENT = (script = '', body = '<div>x</div>') => `<script>${script}</script>\n${body}\n`;

describe('a spread under an each over a withheld prop', () => {
  const ENTRY = { name: 'Fx', path: 'src/Fx.svelte', props: { items: { kind: 'data' } } };
  const idsOf = (script, markup) =>
    itemSpreadIds(ENTRY, syntheticReader({ 'src/Fx.svelte': COMPONENT(script, markup) }));

  it('skips a spread under an each over a withheld prop whose default is an empty array, and no other', () => {
    const script = 'let { items = [], crumbs = [], held = [1], ...rest } = $props();';
    const unnamed = ['src/Fx.svelte: a spread of an item the entry does not publish'];
    const attributes = 'const attributes = (crumb) => crumb;';
    assert.deepEqual(
      idsOf(
        `${script}${attributes}`,
        '{#each crumbs as crumb}<b {...attributes(crumb)}></b>{/each}'
      ),
      [],
      'a published mount holds crumbs at [], so the block draws nothing'
    );
    assert.deepEqual(
      idsOf(script, '{#each held as crumb}<b {...crumb}></b>{/each}'),
      unnamed,
      'a default that holds an item may draw it'
    );
    assert.deepEqual(
      idsOf(script, '{#each [] as crumb}<b {...crumb}></b>{/each}'),
      unnamed,
      'a literal is no withheld prop'
    );
  });
});
