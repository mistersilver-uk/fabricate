/**
 * The module sheet and every component style against the published `TreeTable`: the selectors
 * that name its root class, that a published tree table can match each and that each draws alike
 * under any ancestor and reads no data hook, and the classes its file spells on the root. Its
 * rows and cells are rooted at their own `fabricate-tree-table-*` classes inside the root.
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

const COMPONENT = 'src/ui/svelte/components/TreeTable.svelte';

/** The root: the classes `density`, `onSelectRow` and `reorderable` write beside it, and no ancestor above it. */
const TREE = Object.freeze({
  root: 'fabricate-tree-table',
  writable: new Set(['is-compact', 'is-selectable', 'is-reorderable']),
  ancestors: new Set(),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

const writtenOf = (census) => census.map(({ written }) => written).sort(byName);
const reachingOf = (census) => census.filter(({ safe }) => !safe);
const census = () => shippedCensus(TREE, 'TreeTable');

describe('the module sheet and every component style against the published TreeTable', () => {
  it('names its root in 51 selectors, each of which a published tree table can match', () => {
    const shipped = census();
    assert.equal(shipped.length, 51);
    assert.deepEqual(writtenOf(reachingOf(shipped)), writtenOf(shipped));
    assert.deepEqual(staleAncestors(TREE, shipped, publishedManagerClasses()), []);
  });

  it('draws a published tree table alike under any ancestor, and reads no data hook', () => {
    const reaching = reachingOf(census());
    assert.deepEqual(placementFaults(reaching, TREE, []), []);
    assert.deepEqual(dataHooksOf(reaching), []);
  });

  it('publishes no class, and states the fabricate root', () => {
    const entry = entryNamed('TreeTable');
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
          .filter((classes) => classes.includes(TREE.root))
          .flat()
      )
    );
    assert.deepEqual([...tokens].filter((token) => onRoot.has(token)).sort(byName), [
      'fabricate-tree-table',
      'is-compact',
      'is-reorderable',
      'is-selectable',
    ]);
  });
});

describe('the tree table census, synthetic', () => {
  const reachingIn = (css) => writtenOf(reachingOf(syntheticCensus(TREE, css)));

  it('admits a selector that needs a class the published keys cannot write', () => {
    const selector = '.fabricate-tree-table.is-other-tree .fabricate-tree-table-row';
    assert.equal(syntheticCensus(TREE, `${selector} { gap: 0 }`).length, 1);
    assert.deepEqual(reachingIn(`${selector} { gap: 0 }`), []);
  });

  for (const selector of [
    '.fabricate-tree-table',
    '.fabricate-tree-table.is-compact .fabricate-tree-table-row',
    '.fabricate .fabricate-tree-table .fabricate-tree-table-guide',
  ]) {
    it(`refuses ${selector}, which nothing keeps off a published tree table`, () => {
      assert.deepEqual(reachingIn(`${selector} { gap: 0 }`), [`sheet.css: ${selector}`]);
    });
  }
});
