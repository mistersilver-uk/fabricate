/**
 * The module sheet and every component style against the published `LinkField`: the 23 selectors
 * that name its root class, which of them a published field can match, that each one it can match
 * draws alike under any ancestor but its own narrow reflow and reads no data hook, and the classes
 * its file spells on the root. The one selector kept off a published field sits under a Fabricate
 * caller's own layout class.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits, and takes
 * on trust that no extension target sits under the pinned caller class.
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

const COMPONENT = 'src/ui/svelte/components/ItemDropZone.svelte';
const SHEET = 'styles/fabricate-manager-tool-editor-environments.css';

/**
 * The published field's root: the face classes its keys write, the class the drop action writes
 * while a drag is over it, and the one Fabricate caller's class a rule scopes it under.
 */
const FIELD = Object.freeze({
  root: 'fabricate-link-field',
  writable: new Set([
    'manager-item-drop-zone',
    'is-compact',
    'is-linked',
    'is-missing',
    'is-disabled',
    'is-drop-active',
  ]),
  ancestors: new Set(['manager-checks-additional-dice-macros']),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

/** The one selector kept off a published field, under the check editor's macro row. */
const KEPT_OFF =
  'src/ui/svelte/apps/manager/checks/CheckAdditionalDiceFields.svelte: .manager-checks-additional-dice-macros :global(.fabricate-link-field)';

/** The narrow reflow, which the linked card's own container answers whatever its ancestors. */
const REFLOW = ['copy', 'actions', 'stack'].map(
  (part) =>
    `${SHEET}: .fabricate-link-field.manager-item-drop-zone.is-linked .manager-item-drop-zone-${part} sits inside @container`
);

const writtenOf = (census) => census.map(({ written }) => written).sort(byName);
const reachingOf = (census) => census.filter(({ safe }) => !safe);
const census = () => shippedCensus(FIELD, 'LinkField');

describe('the module sheet and every component style against the published LinkField', () => {
  it('names its root in 28 selectors, 27 of which a published field can match', () => {
    const shipped = census();
    assert.equal(shipped.length, 28);
    assert.deepEqual(writtenOf(shipped.filter(({ safe }) => safe)), [KEPT_OFF]);
    assert.equal(reachingOf(shipped).length, 27);
    assert.deepEqual(staleAncestors(FIELD, shipped, publishedManagerClasses()), []);
  });

  it('draws a published field alike under any ancestor but its own reflow, and reads no data hook', () => {
    const reaching = reachingOf(census());
    assert.deepEqual(placementFaults(reaching, FIELD, []), REFLOW);
    assert.deepEqual(dataHooksOf(reaching), []);
  });

  it('publishes no class, and states the fabricate root', () => {
    const entry = entryNamed('LinkField');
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
          .filter((classes) => classes.includes(FIELD.root))
          .flat()
      )
    );
    assert.deepEqual([...tokens].filter((token) => onRoot.has(token)).sort(byName), [
      'fabricate-link-field',
      'is-compact',
      'is-disabled',
      'is-drop-active',
      'is-linked',
      'is-missing',
      'manager-item-drop-zone',
    ]);
  });
});

describe('the link field census, synthetic', () => {
  const reachingIn = (css) => writtenOf(reachingOf(syntheticCensus(FIELD, css)));

  it('admits a selector under the pinned caller class', () => {
    const selector = '.manager-checks-additional-dice-macros .fabricate-link-field';
    assert.equal(syntheticCensus(FIELD, `${selector} { gap: 0 }`).length, 1);
    assert.deepEqual(reachingIn(`${selector} { gap: 0 }`), []);
  });

  for (const selector of [
    '.fabricate-link-field',
    '.fabricate-link-field.is-missing',
    '.fabricate .fabricate-link-field.is-drop-active',
  ]) {
    it(`refuses ${selector}, which nothing keeps off a published field`, () => {
      assert.deepEqual(reachingIn(`${selector} { gap: 0 }`), [`sheet.css: ${selector}`]);
    });
  }
});
