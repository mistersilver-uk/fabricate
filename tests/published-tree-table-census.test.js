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

/**
 * The root: the classes `density`, `frame`, `onSelectRow`, `checkable` without it, `reorderable`
 * and a column's `hideBelow` write beside it, and no ancestor above it.
 */
const TREE = Object.freeze({
  root: 'fabricate-tree-table',
  writable: new Set([
    'is-compact',
    'is-selectable',
    'is-check-rows',
    'is-plain',
    'is-reorderable',
    'has-hide-below',
  ]),
  ancestors: new Set(),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

const SHEET = 'styles/fabricate-list-primitives.css';
/** The grid's track rule and each rung's hiding rule, inside `@container fabricate-tree-table`. */
const GRID_RULE = `${SHEET}: .fabricate-tree-table .fabricate-tree-table-grid`;
const HIDE_RULES = Object.freeze(
  [1024, 900, 640, 480].map((rung) => `${SHEET}: .fabricate-tree-table .is-hide-below-${rung}`)
);
/** The chip's own rule, inside `@container fabricate-tree-name` on its tree cell. */
const CHIP_RULE = `${SHEET}: .fabricate-tree-table .fabricate-tree-table-name > .manager-chip`;
const LABEL_RULE = `${SHEET}: .fabricate-tree-table .fabricate-tree-table-name > .fabricate-tree-table-label`;
/** A reorderable table's child name, whose floor is lower beside the grip and the indent. */
const CHILD_LABEL_RULE = `${SHEET}: .fabricate-tree-table.is-reorderable .fabricate-tree-table-row.is-child .fabricate-tree-table-label`;
const NAME_RULES = Object.freeze([CHIP_RULE, LABEL_RULE, CHILD_LABEL_RULE]);
const RUNG_RULES = Object.freeze([...NAME_RULES, GRID_RULE, ...HIDE_RULES]);
const TREE_CELL_RULE = `${SHEET}: .fabricate-tree-table .fabricate-tree-table-cell.is-tree`;
const CONTAINER_RULE = `${SHEET}: .fabricate-tree-table.has-hide-below .fabricate-tree-table-scroll`;

const writtenOf = (census) => census.map(({ written }) => written).sort(byName);
const reachingOf = (census) => census.filter(({ safe }) => !safe);
const census = () => shippedCensus(TREE, 'TreeTable');

describe('the module sheet and every component style against the published TreeTable', () => {
  it('names its root in 77 selectors, each of which a published tree table can match', () => {
    const shipped = census();
    assert.equal(shipped.length, 77);
    assert.deepEqual(writtenOf(reachingOf(shipped)), writtenOf(shipped));
    assert.deepEqual(staleAncestors(TREE, shipped, publishedManagerClasses()), []);
  });

  it('draws a published tree table alike under any ancestor, and reads no data hook', () => {
    const reaching = reachingOf(census());
    assert.deepEqual(placementFaults(reaching, TREE, RUNG_RULES), []);
    assert.deepEqual(dataHooksOf(reaching), []);
  });

  it('holds its rungs in a container query on its own scroll box, so no ancestor answers it', () => {
    const reaching = reachingOf(census());
    assert.deepEqual(
      reaching.filter(({ within }) => within.includes('@container')).map(({ written }) => written),
      [...NAME_RULES, ...HIDE_RULES.flatMap((rule) => [GRID_RULE, rule])]
    );
    const declaring = reaching.filter(({ rule }) =>
      rule.block.children.some(({ property }) => property === 'container')
    );
    assert.deepEqual(writtenOf(declaring), [CONTAINER_RULE, TREE_CELL_RULE].sort(byName));
    assert.ok(
      placementFaults(reaching, TREE, [...NAME_RULES, ...HIDE_RULES]).includes(
        `${GRID_RULE} sits inside @container`
      )
    );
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
      'has-hide-below',
      'is-check-rows',
      'is-compact',
      'is-plain',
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
