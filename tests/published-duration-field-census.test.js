/**
 * The module sheet and every component style against the published `DurationField`: every
 * selector naming its root or its panel's, which of those a published field can match, and that
 * each one it can match draws alike under any ancestor, so a companion's field under a bare
 * `.fabricate`, or under the standalone style root, draws as the recipe editor's; and that no
 * selector reaches the field through `.fabricate-manager`, which the family was re-rooted off.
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

const COMPONENT = 'src/ui/svelte/components/DurationField.svelte';

/** The published field's root: its form's classes beside it, and no ancestor above it. */
const FIELD = Object.freeze({
  root: 'fabricate-duration-field',
  writable: new Set(['is-popover', 'manager-recipe-duration-steppers']),
  ancestors: new Set(),
  drawsChildren: true,
  disables: true,
  undrawn: new Set(),
});

/** The popover form's panel root, drawn in the shared popover's body slot. */
const PANEL = Object.freeze({
  root: 'fabricate-duration-field-panel',
  writable: new Set(),
  ancestors: new Set(),
  drawsChildren: true,
  disables: true,
  undrawn: new Set(),
});

const census = (root) => shippedCensus(root, 'DurationField');
const reaching = (root) => census(root).filter(({ safe }) => !safe);
const written = (rows) => rows.map((row) => row.written);

describe('the module sheet and every component style against the published DurationField', () => {
  it('names its root in 5 sheet selectors and its panel’s in 3, every one of which a published field can match', () => {
    assert.deepEqual(
      [census(FIELD).length, census(PANEL).length],
      [5, 3],
      written([...census(FIELD), ...census(PANEL)]).join('\n')
    );
    assert.equal(reaching(FIELD).length, census(FIELD).length, 'each class it names is drawn');
    assert.equal(reaching(PANEL).length, census(PANEL).length, 'each class it names is drawn');
  });

  it('draws a published field and its panel alike under any ancestor', () => {
    assert.deepEqual(placementFaults(reaching(FIELD), FIELD, []), []);
    assert.deepEqual(placementFaults(reaching(PANEL), PANEL, []), []);
  });

  it('reaches neither root through the manager’s own root', () => {
    const managerRooted = [...census(FIELD), ...census(PANEL)].filter(({ written: selector }) =>
      selector.includes('.fabricate-manager')
    );
    assert.deepEqual(written(managerRooted), []);
  });

  it('publishes no class, and is gated at the standalone style root’s `.fabricate`', () => {
    const entry = entryNamed('DurationField');
    assert.ok(!Object.hasOwn(entry.props, 'class'), 'a published class reopens the census');
    assert.deepEqual(
      [entry.root, entry.standaloneRoot, gatedRoot(entry)],
      ['any', true, 'fabricate']
    );
  });

  it('spells both roots and its form’s classes', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    for (const name of [FIELD.root, PANEL.root, ...FIELD.writable]) {
      assert.ok(tokens.has(name), `${COMPONENT} spells ${name}`);
    }
  });
});

describe('the duration field census, synthetic', () => {
  for (const selector of [
    '.fabricate-manager .fabricate-duration-field',
    '.fabricate .fabricate-duration-field-panel',
  ]) {
    it(`fails ${selector}, whose ancestor a companion's field does not have`, () => {
      const root = selector.includes('-panel') ? PANEL : FIELD;
      const rows = syntheticCensus(root, `${selector} { gap: 0 }`);
      assert.ok(
        placementFaults(
          rows.filter(({ safe }) => !safe),
          root,
          []
        ).length > 0,
        selector
      );
    });
  }
});
