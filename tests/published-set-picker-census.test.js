/**
 * The module sheet and every component style against the published `SetPicker`: no selector names
 * its root class, so nothing redraws a published picker under any ancestor, and the classes its
 * file spells on the root are the root's alone.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  entryNamed,
  shippedCensus,
  spelledStrings,
  syntheticCensus,
} from './helpers/publishedComponentCensus.js';
import { SHIPPED, gatedRoot } from './helpers/publishedComponentGate.js';

const COMPONENT = 'src/ui/svelte/components/SetPicker.svelte';

/** The published picker's root: no class a published key writes beside it, and no ancestor. */
const PICKER = Object.freeze({
  root: 'fabricate-set-picker',
  writable: new Set(),
  ancestors: new Set(),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

describe('the module sheet and every component style against the published SetPicker', () => {
  it('names its root in no selector', () => {
    assert.deepEqual(shippedCensus(PICKER, 'SetPicker'), []);
  });

  it('publishes no class, and states the fabricate root', () => {
    const entry = entryNamed('SetPicker');
    assert.ok(!Object.hasOwn(entry.props, 'class'), 'a published class reopens the census');
    assert.equal(gatedRoot(entry), 'fabricate');
  });

  it('spells its root', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    assert.ok(tokens.has(PICKER.root), `${COMPONENT} spells ${PICKER.root}`);
  });
});

describe('the set picker census, synthetic', () => {
  it('refuses a rule on the root, which nothing keeps off a published picker', () => {
    const rows = syntheticCensus(PICKER, '.fabricate-set-picker { gap: 0 }');
    assert.deepEqual(
      rows.filter(({ safe }) => !safe).map(({ written }) => written),
      ['sheet.css: .fabricate-set-picker']
    );
  });
});
