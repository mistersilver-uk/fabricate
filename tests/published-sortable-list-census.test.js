/**
 * The module sheet and every component style against the published `SortableList`: the one
 * selector that names its root class, that a published list can match it and that it draws alike
 * under any ancestor and reads no data hook, and the classes its file spells on the root. Its rows,
 * lines and bodies are rooted at their own `fabricate-sortable-list-*` classes inside the root.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  classesOf,
  compoundsOf,
  dataHooksOf,
  entryNamed,
  placementFaults,
  publishedManagerClasses,
  shippedCensus,
  spelledStrings,
  staleAncestors,
  syntheticCensus,
} from './helpers/publishedComponentCensus.js';
import { SHIPPED, byName, gatedRoot } from './helpers/publishedComponentGate.js';

const COMPONENT = 'src/ui/svelte/components/SortableList.svelte';

/** The published list's root: no published key writes a class beside it, and no ancestor above it. */
const LIST = Object.freeze({
  root: 'fabricate-sortable-list',
  writable: new Set(),
  ancestors: new Set(),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

const writtenOf = (census) => census.map(({ written }) => written).sort(byName);
const reachingOf = (census) => census.filter(({ safe }) => !safe);
const census = () => shippedCensus(LIST, 'SortableList');

describe('the module sheet and every component style against the published SortableList', () => {
  it('names its root in one selector, which a published list can match', () => {
    const shipped = census();
    assert.deepEqual(writtenOf(reachingOf(shipped)), writtenOf(shipped));
    assert.equal(shipped.length, 1);
    assert.deepEqual(staleAncestors(LIST, shipped, publishedManagerClasses()), []);
  });

  it('draws a published list alike under any ancestor, and reads no data hook', () => {
    const reaching = reachingOf(census());
    assert.deepEqual(placementFaults(reaching, LIST, []), []);
    assert.deepEqual(dataHooksOf(reaching), []);
  });

  it('publishes no class, and states the fabricate root', () => {
    const entry = entryNamed('SortableList');
    assert.ok(!Object.hasOwn(entry.props, 'class'), 'a published class reopens the census');
    assert.equal(gatedRoot(entry), 'fabricate');
  });

  it('holds the classes its file spells and a rule names on the root to the census', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    const onRoot = new Set(
      census().flatMap(({ complex }) =>
        compoundsOf(complex)
          .map((compound) => classesOf(compound))
          .filter((classes) => classes.includes(LIST.root))
          .flat()
      )
    );
    assert.deepEqual(
      [...tokens].filter((token) => onRoot.has(token)),
      ['fabricate-sortable-list']
    );
  });
});

describe('the sortable list census, synthetic', () => {
  for (const selector of [
    '.fabricate-sortable-list',
    '.fabricate .fabricate-sortable-list .fabricate-sortable-list-row',
  ]) {
    it(`refuses ${selector}, which nothing keeps off a published list`, () => {
      assert.deepEqual(writtenOf(reachingOf(syntheticCensus(LIST, `${selector} { gap: 0 }`))), [
        `sheet.css: ${selector}`,
      ]);
    });
  }
});
