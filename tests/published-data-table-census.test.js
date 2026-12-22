/**
 * The module sheet and every component style against the published `DataTable`: the 55 selectors
 * that name its root class, which of them a published table can match, that each one it can match
 * draws alike under any ancestor and reads no data hook, and the classes its file spells on the
 * root. The one selector kept off a published table needs a class the published keys cannot write.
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

const COMPONENT = 'src/ui/svelte/components/DataTable.svelte';

/**
 * The published table's root: the classes `onSelectRow`, a column's `hideBelow` and `fill` write
 * beside it, and no ancestor above it.
 */
const TABLE = Object.freeze({
  root: 'fabricate-data-table',
  writable: new Set(['is-selectable', 'has-hide-below', 'is-fill']),
  ancestors: new Set(),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

/** The one selector that names the root and needs a class the published keys cannot write. */
const KEPT_OFF =
  'styles/fabricate-manager-rail-gathering.css: .fabricate-manager .manager-gathering-task-drops-table.fabricate-data-table .fabricate-data-table-row.is-drop-active > .fabricate-data-table-cell';

/** The `hideBelow` rungs, each inside `@container fabricate-data-table`, the table's own wrapper. */
const RUNG_RULES = Object.freeze(
  [1024, 900, 640, 480].map(
    (rung) => `styles/fabricate-list-primitives.css: .fabricate-data-table .is-hide-below-${rung}`
  )
);
const CONTAINER_RULE =
  'styles/fabricate-list-primitives.css: .fabricate-data-table.has-hide-below .fabricate-data-table-scroll';

const writtenOf = (census) => census.map(({ written }) => written).sort(byName);
const reachingOf = (census) => census.filter(({ safe }) => !safe);
const census = () => shippedCensus(TABLE, 'DataTable');

describe('the module sheet and every component style against the published DataTable', () => {
  it('names its root in 55 selectors, 54 of which a published table can match', () => {
    const shipped = census();
    assert.equal(shipped.length, 55);
    assert.deepEqual(writtenOf(shipped.filter(({ safe }) => safe)), [KEPT_OFF]);
    assert.equal(reachingOf(shipped).length, 54);
    assert.deepEqual(staleAncestors(TABLE, shipped, publishedManagerClasses()), []);
  });

  it('draws a published table alike under any ancestor, and reads no data hook', () => {
    const reaching = reachingOf(census());
    assert.deepEqual(placementFaults(reaching, TABLE, RUNG_RULES), []);
    assert.deepEqual(dataHooksOf(reaching), []);
  });

  it('holds its rungs in a container query on its own wrapper, so no ancestor answers it', () => {
    const reaching = reachingOf(census());
    assert.deepEqual(
      reaching.filter(({ within }) => within.includes('@container')).map(({ written }) => written),
      RUNG_RULES
    );
    const declaring = reaching.filter(({ rule }) =>
      rule.block.children.some(({ property }) => property === 'container')
    );
    assert.deepEqual(writtenOf(declaring), [CONTAINER_RULE]);
    assert.ok(
      placementFaults(reaching, TABLE, RUNG_RULES.slice(1)).includes(
        `${RUNG_RULES[0]} sits inside @container`
      )
    );
  });

  it('publishes no class, and states the fabricate root', () => {
    const entry = entryNamed('DataTable');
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
          .filter((classes) => classes.includes(TABLE.root))
          .flat()
      )
    );
    assert.deepEqual([...tokens].filter((token) => onRoot.has(token)).sort(byName), [
      'fabricate-data-table',
      'has-hide-below',
      'is-fill',
      'is-selectable',
    ]);
  });
});

describe('the data table census, synthetic', () => {
  const reachingIn = (css) => writtenOf(reachingOf(syntheticCensus(TABLE, css)));

  it('admits a selector that needs a class the published keys cannot write', () => {
    const selector = '.fabricate-data-table.is-other-table .fabricate-data-table-cell';
    assert.equal(syntheticCensus(TABLE, `${selector} { gap: 0 }`).length, 1);
    assert.deepEqual(reachingIn(`${selector} { gap: 0 }`), []);
  });

  for (const selector of [
    '.fabricate-data-table',
    '.fabricate-data-table.is-selectable .fabricate-data-table-row',
    '.fabricate .fabricate-data-table .fabricate-data-table-actions',
  ]) {
    it(`refuses ${selector}, which nothing keeps off a published table`, () => {
      assert.deepEqual(reachingIn(`${selector} { gap: 0 }`), [`sheet.css: ${selector}`]);
    });
  }
});
