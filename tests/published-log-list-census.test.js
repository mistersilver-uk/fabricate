/**
 * The module sheet and every component style against the published `LogList`: no selector outside
 * its own scoped block names its root class, so a published list draws alike under any ancestor.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  entryNamed,
  placementFaults,
  shippedCensus,
  spelledStrings,
  syntheticCensus,
} from './helpers/publishedComponentCensus.js';
import { SHIPPED, gatedRoot } from './helpers/publishedComponentGate.js';

const COMPONENT = 'src/ui/svelte/components/LogList.svelte';

/** The published list's root: no class beside it, and no Fabricate rule above it. */
const LIST = Object.freeze({
  root: 'fab-log-list',
  writable: new Set(),
  ancestors: new Set(),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

const census = () => shippedCensus(LIST, 'LogList');

describe('the module sheet and every component style against the published LogList', () => {
  it('names its root in no selector outside its own block, and so reaches it through none', () => {
    assert.deepEqual(census(), []);
    assert.deepEqual(placementFaults(census(), LIST, []), []);
  });

  it('publishes no class, and is gated at the standalone style root’s `.fabricate`', () => {
    const entry = entryNamed('LogList');
    assert.ok(!Object.hasOwn(entry.props, 'class'), 'a published class reopens the census');
    assert.deepEqual([entry.root, gatedRoot(entry)], ['any', 'fabricate']);
  });

  it('spells its root and the open control’s class', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    for (const name of [LIST.root, 'fab-log-list-open']) {
      assert.ok(tokens.has(name), `${COMPONENT} spells ${name}`);
    }
  });
});

describe('the log list census, synthetic', () => {
  for (const selector of ['.fab-log-list', '.fabricate .fab-log-list .fab-log-list-open']) {
    it(`refuses ${selector}, which nothing keeps off a published list`, () => {
      assert.deepEqual(
        syntheticCensus(LIST, `${selector} { gap: 0 }`)
          .filter(({ safe }) => !safe)
          .map(({ written }) => written),
        [`sheet.css: ${selector}`]
      );
    });
  }
});
