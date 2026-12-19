/**
 * The module sheet and every component style against the published `FilterBar`: the selectors that
 * name its root class, which of them a published bar can match, and where those sit. The bar's own
 * rule draws it alike under any ancestor; the two that place it flush in a manager pane sit under
 * that pane's classes inside `:is()`, which a companion's target is never a child of.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits, reads no
 * class inside `:is()` as a pinned ancestor, and takes on trust that no extension target sits under
 * one of `BAR.ancestors`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  entryNamed,
  placementFaults,
  publishedManagerClasses,
  shippedCensus,
  spelledStrings,
  staleAncestors,
  syntheticCensus,
} from './helpers/publishedComponentCensus.js';
import { SHIPPED, byName, gatedRoot } from './helpers/publishedComponentGate.js';

const COMPONENT = 'src/ui/svelte/components/FilterBar.svelte';
const SHEET = 'styles/fabricate-list-primitives.css';

/** The published bar's root: no class beside it, under the manager classes that redraw a bar. */
const BAR = Object.freeze({
  root: 'fabricate-filter-bar',
  writable: new Set(),
  ancestors: new Set(['fabricate-manager', 'manager-iterative-screen']),
  drawsChildren: 'caller',
  disables: false,
  undrawn: new Set(),
});

/** The bar's own rule, which draws it in every host. */
const OWN = `${SHEET}: .fabricate-filter-bar.fabricate-filter-bar`;
/** The two rules that lay a bar flush in a manager pane, each under a pane class inside `:is()`. */
const IN_A_PANE = Object.freeze([
  `${SHEET}: .fabricate\n  :is(.manager-main, .manager-gathering-panel, .manager-scoped-list-column)\n  > .fabricate-filter-bar.fabricate-filter-bar`,
  `${SHEET}: .fabricate\n  :is(.manager-main, .manager-gathering-panel, .manager-scoped-list-column)\n  > .fabricate-filter-bar.fabricate-filter-bar:is(:first-child, .manager-recipe-notice + *)`,
]);

const census = () => shippedCensus(BAR, 'FilterBar');
const reaching = () => census().filter(({ safe }) => !safe);

describe('the module sheet and every component style against the published FilterBar', () => {
  it('reaches a published bar through its own rule and the two pane rules', () => {
    assert.deepEqual(
      reaching()
        .map(({ written }) => written)
        .sort(byName),
      [OWN, ...IN_A_PANE].sort(byName)
    );
    assert.deepEqual(
      staleAncestors(BAR, census(), publishedManagerClasses()),
      [],
      'each pinned ancestor keeps at least one selector off a published bar'
    );
  });

  it('draws a published bar alike under any ancestor but a manager pane', () => {
    assert.deepEqual(placementFaults(reaching(), BAR, IN_A_PANE), []);
  });

  it('publishes no class, and is gated at the standalone style root’s `.fabricate`', () => {
    const entry = entryNamed('FilterBar');
    assert.ok(!Object.hasOwn(entry.props, 'class'), 'a published class reopens the census');
    assert.deepEqual([entry.root, gatedRoot(entry)], ['any', 'fabricate']);
  });

  it('spells its root', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    assert.ok(tokens.has(BAR.root), `${COMPONENT} spells ${BAR.root}`);
  });
});

describe('the filter bar census, synthetic', () => {
  it('fails a bar rule drawn under an ancestor a companion’s bar does not have', () => {
    const selector = '.fabricate-app .fabricate-filter-bar';
    const rows = syntheticCensus(BAR, `${selector} { gap: 0 }`).filter(({ safe }) => !safe);
    assert.ok(placementFaults(rows, BAR, []).length > 0, selector);
  });
});
