/**
 * The module sheet and every component style against the published `RollDataExpressionInput`: no
 * selector outside its own scoped style names its field, so its look is its own and the published
 * `Button`'s, whose census is its own.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { entryNamed, shippedCensus, spelledStrings } from './helpers/publishedComponentCensus.js';
import { SHIPPED, gatedRoot } from './helpers/publishedComponentGate.js';

const COMPONENT = 'src/ui/svelte/components/RollDataExpressionInput.svelte';

/** The published field: no class a key writes beside it, and no ancestor above it. */
const FIELD = Object.freeze({
  root: 'fab-expr-input',
  writable: new Set(),
  ancestors: new Set(),
  drawsChildren: false,
  disables: true,
  undrawn: new Set(),
});

describe('the module sheet and every component style against the published RollDataExpressionInput', () => {
  it('names its field in no selector but its own scoped style, so no other rule reaches it', () => {
    assert.deepEqual(shippedCensus(FIELD, 'RollDataExpressionInput'), []);
  });

  it('publishes no class, and states the fabricate root', () => {
    const entry = entryNamed('RollDataExpressionInput');
    assert.ok(!Object.hasOwn(entry.props, 'class'), 'a published class reopens the census');
    assert.equal(gatedRoot(entry), 'fabricate');
  });

  it('spells its field', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    assert.ok(tokens.has(FIELD.root));
  });
});
