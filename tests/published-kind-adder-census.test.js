/**
 * The module sheet and every component style against the published `KindAdder`: no selector names
 * its root, so its look is the published `Button`'s dashed role and the published `ActionMenu`'s,
 * whose censuses are their own.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { entryNamed, shippedCensus, spelledStrings } from './helpers/publishedComponentCensus.js';
import { SHIPPED, gatedRoot } from './helpers/publishedComponentGate.js';

const COMPONENT = 'src/ui/svelte/components/KindAdder.svelte';
const ADDER = Object.freeze({
  root: 'manager-recipe-kind-adder',
  writable: new Set(),
  ancestors: new Set(),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

describe('the module sheet and every component style against the published KindAdder', () => {
  it('names its root in no selector, so no rule reaches it', () => {
    assert.deepEqual(shippedCensus(ADDER, 'KindAdder'), []);
  });

  it('publishes no class and no hook, and states the fabricate root', () => {
    const entry = entryNamed('KindAdder');
    assert.deepEqual(
      [Object.keys(entry.props), gatedRoot(entry)],
      [['kinds', 'label', 'ariaLabel', 'heading', 'kindLabels', 'size', 'onAdd'], 'fabricate']
    );
  });

  it('spells its root', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    assert.ok(tokens.has(ADDER.root));
  });
});
