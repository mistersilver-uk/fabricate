/**
 * The module sheet and every component style against the published `PageHeader`: the 22 selectors
 * that name its root class, which of them a published header can match, that each one it can
 * match draws alike under any ancestor but the manager's narrow reflow and reads no data hook, and
 * the classes its file spells on the root. The two selectors kept off a published header name the
 * crowded actions row, a class only Fabricate's own callers draw.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits; the narrow
 * reflow answers the manager's named container, which no companion page draws, so a published
 * header keeps its two columns there.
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

const COMPONENT = 'src/ui/svelte/components/PageHeader.svelte';
const SHELL = 'styles/fabricate-manager-shell.css';
const RESPONSIVE = 'styles/fabricate-manager-responsive.css';

/** The published header's root: no class a published key writes beside it, and no ancestor. */
const HEADER = Object.freeze({
  root: 'fabricate-page-header',
  writable: new Set(),
  ancestors: new Set(),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

/** The crowded actions row, which a Fabricate caller draws and the published actions host does not. */
const KEPT_OFF = [SHELL, RESPONSIVE].map(
  (sheet) => `${sheet}: .fabricate-page-header .manager-header-actions.is-crowded`
);

/** The manager's narrow reflow, under its own named container. */
const REFLOW = [
  `${RESPONSIVE}: .fabricate-page-header.fabricate-page-header sits inside @container`,
];

const writtenOf = (census) => census.map(({ written }) => written).sort(byName);
const reachingOf = (census) => census.filter(({ safe }) => !safe);
const census = () => shippedCensus(HEADER, 'PageHeader');

describe('the module sheet and every component style against the published PageHeader', () => {
  it('names its root in 22 selectors, 20 of which a published header can match', () => {
    const shipped = census();
    assert.equal(shipped.length, 22);
    assert.deepEqual(writtenOf(shipped.filter(({ safe }) => safe)), KEPT_OFF.sort(byName));
    assert.equal(reachingOf(shipped).length, 20);
    assert.deepEqual(staleAncestors(HEADER, shipped, publishedManagerClasses()), []);
  });

  it('draws a published header alike under any ancestor but the manager reflow, and reads no data hook', () => {
    const reaching = reachingOf(census());
    assert.deepEqual(placementFaults(reaching, HEADER, []), REFLOW);
    assert.deepEqual(dataHooksOf(reaching), []);
  });

  it('publishes no class, and states the fabricate root', () => {
    const entry = entryNamed('PageHeader');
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
          .filter((classes) => classes.includes(HEADER.root))
          .flat()
      )
    );
    assert.deepEqual([...tokens].filter((token) => onRoot.has(token)).sort(byName), [
      'fabricate-page-header',
    ]);
  });
});

describe('the page header census, synthetic', () => {
  it('refuses a rule on the root, which nothing keeps off a published header', () => {
    const rows = syntheticCensus(HEADER, '.fabricate-page-header { gap: 0 }');
    assert.deepEqual(
      rows.filter(({ safe }) => !safe).map(({ written }) => written),
      ['sheet.css: .fabricate-page-header']
    );
  });
});
