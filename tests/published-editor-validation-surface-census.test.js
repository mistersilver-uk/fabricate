/**
 * The module sheet and every component style against the published `EditorValidationSurface`:
 * every selector naming its root, which of those a published surface can match, and that each one
 * it can match draws alike under any ancestor and reads no data hook, so a companion's surface
 * under a bare `.fabricate` draws as the Manager's.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits, and reads
 * no rule that styles the surface's parts without naming its root.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  dataHooksOf,
  entryNamed,
  placementFaults,
  shippedCensus,
  spelledStrings,
  syntheticCensus,
} from './helpers/publishedComponentCensus.js';
import { SHIPPED, gatedRoot } from './helpers/publishedComponentGate.js';

const COMPONENT = 'src/ui/svelte/components/EditorValidationSurface.svelte';

/** The published surface's root: the classes it writes beside it, and no ancestor above it. */
const SURFACE = Object.freeze({
  root: 'fabricate-validation',
  writable: new Set([
    'manager-recipe-tab',
    'manager-recipe-validation',
    'manager-editor-validation-surface',
  ]),
  ancestors: new Set(),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

const census = () => shippedCensus(SURFACE, 'EditorValidationSurface');
const reaching = () => census().filter(({ safe }) => !safe);

describe('the module sheet and every component style against the published EditorValidationSurface', () => {
  it('names its root in 38 selectors, every one of which a published surface can match', () => {
    assert.equal(census().length, 38);
    assert.equal(reaching().length, 38, 'each class after the root is one the surface draws');
  });

  it('draws a published surface alike under any ancestor, and reads no data hook', () => {
    assert.deepEqual(placementFaults(reaching(), SURFACE, []), []);
    assert.deepEqual(dataHooksOf(reaching()), [], 'no reaching rule reads a data-* hook');
  });

  it('publishes no class, and states the fabricate root', () => {
    const entry = entryNamed('EditorValidationSurface');
    assert.ok(!Object.hasOwn(entry.props, 'class'), 'a published class reopens the census');
    assert.equal(gatedRoot(entry), 'fabricate');
  });

  it('spells its root, the classes it writes beside it and its own head, heading and muted classes', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    for (const name of [
      SURFACE.root,
      ...SURFACE.writable,
      'fabricate-validation-head',
      'fabricate-validation-title',
      'fabricate-validation-muted',
    ]) {
      assert.ok(tokens.has(name), `${COMPONENT} spells ${name}`);
    }
    for (const name of [
      'visually-hidden',
      'manager-muted',
      'manager-recipe-tab-intro',
      'manager-recipe-tab-title',
    ]) {
      assert.ok(!tokens.has(name), `${COMPONENT} spells no global ${name}`);
    }
  });
});

describe('the editor validation surface census, synthetic', () => {
  const reachingIn = (css) =>
    syntheticCensus(SURFACE, css)
      .filter(({ safe }) => !safe)
      .map(({ written }) => written);

  for (const [claim, selector] of [
    ['a class on the root no published key writes', '.fabricate-validation.manager-unwritten'],
    ['a classed child no closure spells', '.fabricate-validation .manager-unspelled'],
  ]) {
    it(`admits a selector that needs ${claim}`, () => {
      assert.equal(syntheticCensus(SURFACE, `${selector} { gap: 0 }`).length, 1);
      assert.deepEqual(reachingIn(`${selector} { gap: 0 }`), []);
    });
  }

  for (const selector of [
    '.fabricate-validation',
    '.fabricate .fabricate-validation',
    '.fabricate-validation.manager-recipe-validation',
  ]) {
    it(`refuses ${selector}, which nothing keeps off a published surface`, () => {
      assert.deepEqual(reachingIn(`${selector} { gap: 0 }`), [`sheet.css: ${selector}`]);
    });
  }
});
