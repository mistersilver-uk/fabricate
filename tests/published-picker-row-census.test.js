/**
 * The module sheet and every component style against the published `PickerRow`: every selector
 * naming its root, which of those a published row can match, and that each one it can match draws
 * alike under any ancestor, so a companion's row under a bare `.fabricate` draws as the Manager's.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { KIND_META } from '../src/ui/svelte/components/pickerRowKinds.js';

import {
  entryNamed,
  placementFaults,
  shippedCensus,
  spelledStrings,
} from './helpers/publishedComponentCensus.js';
import { SHIPPED, gatedRoot } from './helpers/publishedComponentGate.js';

const COMPONENT = 'src/ui/svelte/components/PickerRow.svelte';

/** The published row's root: the kind tone `value` writes beside it, and no ancestor above it. */
const ROW = Object.freeze({
  root: 'fabricate-picker-row',
  writable: new Set([
    'manager-recipe-ingredient-option-row',
    'is-empty',
    'is-unknown',
    ...Object.values(KIND_META).map(({ tone }) => `is-${tone}`),
  ]),
  ancestors: new Set(),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(['is-reward', 'is-result']),
});

const census = () => shippedCensus(ROW, 'PickerRow');
const reaching = () => census().filter(({ safe }) => !safe);

describe('the module sheet and every component style against the published PickerRow', () => {
  it('names its root in 73 selectors, 67 of which a published row can match', () => {
    assert.equal(census().length, 73, 'the census of every selector naming the row root');
    // The gathering drop rows’ narrow band rule names the root under its own list, so no published
    // row matches it.
    // The divider rule counts since `ChoiceGroup` publishes the range cell that draws it in a row,
    // and the `or…` trigger's two rules since they are rooted at the row.
    // The controls’ two wrap rules and the member detail box are the row’s own.
    assert.equal(reaching().length, 67, 'the selectors a published row matches');
  });

  it('draws a published row alike under any ancestor', () => {
    assert.deepEqual(placementFaults(reaching(), ROW, []), []);
  });

  it('publishes no class, and states the fabricate root', () => {
    const entry = entryNamed('PickerRow');
    assert.ok(!Object.hasOwn(entry.props, 'class'), 'a published class reopens the census');
    assert.equal(gatedRoot(entry), 'fabricate');
  });

  it('spells its root and the row class the census reads', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    for (const name of [ROW.root, 'manager-recipe-ingredient-option-row']) {
      assert.ok(tokens.has(name), `${COMPONENT} spells ${name}`);
    }
  });
});
