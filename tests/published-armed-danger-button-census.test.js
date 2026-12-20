/**
 * The module sheet and every component style against the published `ArmedDangerButton`: it draws
 * the shared `Button` in its danger role, so every selector naming the button root is read with the
 * armed face's class writable beside it. The selectors a published press can match are the
 * button's own, then the two that draw the armed face, which sit on the root's own compound, so a
 * companion's press arms alike under any ancestor.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits, and takes
 * on trust that no extension target sits under one of the button's pinned ancestor classes.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BUTTON,
  BUTTON_DATA_HOOK_RULES,
  BUTTON_FAMILY_RULES,
  BUTTON_UNMATCHED_RULES,
} from './fixtures/published-components/censusRules.js';
import {
  entryNamed,
  placementFaults,
  shippedCensus,
  spelledStrings,
  syntheticCensus,
} from './helpers/publishedComponentCensus.js';
import { SHIPPED, byName, gatedRoot } from './helpers/publishedComponentGate.js';

const COMPONENT = 'src/ui/svelte/components/ArmedDangerButton.svelte';
const SHEET = 'styles/fabricate-manager-rail-gathering.css';

/** The danger button's root, with the armed face's class writable beside it. */
const ARMED = Object.freeze({ ...BUTTON, writable: new Set([...BUTTON.writable, 'is-armed']) });

/** The two rules that draw the armed face: the solid danger ground, at rest and under the pointer. */
const ARMED_RULES = Object.freeze([
  `${SHEET}: .fabricate-button.is-danger.is-armed:not(:disabled, .is-unavailable)`,
  `${SHEET}: .fabricate-button.fabricate-button.is-danger.is-armed:not(:disabled):hover`,
]);

const reaching = () =>
  shippedCensus(ARMED, 'ArmedDangerButton')
    .filter(({ safe }) => !safe)
    .map(({ written }) => written)
    .sort(byName);

describe('the module sheet and every component style against the published ArmedDangerButton', () => {
  it('reaches a published press through the button’s own selectors and the two armed rules', () => {
    assert.deepEqual(
      reaching(),
      [
        ...BUTTON_FAMILY_RULES,
        ...BUTTON_UNMATCHED_RULES,
        ...BUTTON_DATA_HOOK_RULES,
        ...ARMED_RULES,
      ].sort(byName)
    );
  });

  it('draws the armed face alike under any ancestor', () => {
    const armed = shippedCensus(ARMED, 'ArmedDangerButton').filter(
      ({ safe, written }) => !safe && ARMED_RULES.includes(written)
    );
    assert.equal(armed.length, ARMED_RULES.length);
    assert.deepEqual(placementFaults(armed, ARMED, []), []);
  });

  it('publishes no class, and is gated at the standalone style root’s `.fabricate`', () => {
    const entry = entryNamed('ArmedDangerButton');
    assert.ok(!Object.hasOwn(entry.props, 'class'), 'a published class reopens the census');
    assert.equal(entry.rest, false, 'a rest spread reopens the census');
    assert.deepEqual([entry.root, gatedRoot(entry)], ['any', 'fabricate']);
  });

  it('spells the armed face’s class', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    assert.ok(tokens.has('is-armed'), `${COMPONENT} spells is-armed`);
  });
});

describe('the armed danger button census, synthetic', () => {
  it('fails an armed rule drawn under an ancestor a companion’s press does not have', () => {
    const selector = '.fabricate-manager .fabricate-button.is-danger.is-armed';
    const rows = syntheticCensus(ARMED, `${selector} { color: red }`).filter(({ safe }) => !safe);
    assert.ok(placementFaults(rows, ARMED, []).length > 0, selector);
  });
});
