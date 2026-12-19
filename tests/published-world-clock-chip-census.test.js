/**
 * The module sheet and every component style against the published `WorldClockChip`: it draws the
 * shared `Chip` in its clock presentation, so every selector naming the chip root is read with the
 * clock's classes writable beside it. Each one a published clock can match is the chip's own scoped
 * rule, and no selector outside the clock's own block names the clock's class, so a companion's
 * clock draws alike under any ancestor.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits, and takes
 * on trust that no extension target sits under one of the chip's pinned layout classes.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CHIP_LAYOUT_ANCESTORS } from './fixtures/published-components/censusRules.js';
import {
  entryNamed,
  placementFaults,
  shippedCensus,
  spelledStrings,
  staleAncestors,
  publishedManagerClasses,
  syntheticCensus,
} from './helpers/publishedComponentCensus.js';
import { SHIPPED, gatedRoot } from './helpers/publishedComponentGate.js';

const COMPONENT = 'src/ui/svelte/components/WorldClockChip.svelte';

/** The chip root as the clock draws it: its two tones, the clock presentation and its own class. */
const CLOCK_CHIP = Object.freeze({
  root: 'manager-chip',
  writable: new Set(['is-info', 'is-warning', 'is-clock', 'fab-world-clock-chip']),
  ancestors: CHIP_LAYOUT_ANCESTORS,
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

/** The clock's own class, which only its scoped block names. */
const CLOCK = Object.freeze({ ...CLOCK_CHIP, root: 'fab-world-clock-chip', ancestors: new Set() });

const reaching = (shape) => shippedCensus(shape, 'WorldClockChip').filter(({ safe }) => !safe);

describe('the module sheet and every component style against the published WorldClockChip', () => {
  it('reaches a published clock through the chip’s own scoped rule alone, drawn alike under any ancestor', () => {
    const rows = reaching(CLOCK_CHIP);
    assert.deepEqual(
      rows.map(({ written }) => written),
      ['src/ui/svelte/components/Chip.svelte: :global(.manager-chip) i.fa-circle']
    );
    assert.deepEqual(placementFaults(rows, CLOCK_CHIP, []), []);
    assert.deepEqual(
      staleAncestors(
        CLOCK_CHIP,
        shippedCensus(CLOCK_CHIP, 'WorldClockChip'),
        publishedManagerClasses()
      ),
      [],
      'each pinned layout class keeps at least one selector off a published clock'
    );
  });

  it('names the clock’s own class in no selector outside its own block', () => {
    assert.deepEqual(reaching(CLOCK), []);
  });

  it('publishes no class, and is gated at the standalone style root’s `.fabricate`', () => {
    const entry = entryNamed('WorldClockChip');
    assert.ok(!Object.hasOwn(entry.props, 'class'), 'a published class reopens the census');
    assert.deepEqual([entry.root, gatedRoot(entry)], ['any', 'fabricate']);
  });

  it('spells the clock’s own class and the line it centres', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    for (const name of [CLOCK.root, 'fab-world-clock-line']) {
      assert.ok(tokens.has(name), `${COMPONENT} spells ${name}`);
    }
  });
});

describe('the world clock chip census, synthetic', () => {
  for (const selector of ['.manager-chip.is-clock', '.fabricate .fab-world-clock-chip']) {
    it(`refuses ${selector}, which nothing keeps off a published clock`, () => {
      const shape = selector.includes('is-clock') ? CLOCK_CHIP : CLOCK;
      assert.deepEqual(
        syntheticCensus(shape, `${selector} { gap: 0 }`)
          .filter(({ safe }) => !safe)
          .map(({ written }) => written),
        [`sheet.css: ${selector}`]
      );
    });
  }
});
