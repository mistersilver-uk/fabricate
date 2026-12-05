/**
 * Issue 3210 — the routed check's strip drawn in Chromium, from the facts `routedCheckStripModel`
 * builds: each detail line sits under its value and wraps inside its fact with no horizontal
 * overflow at 880px and at a narrow card, a long tier-name list included, and the strip keeps its
 * own 1px frame.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { routedCheckStripModel } from '../../src/ui/svelte/apps/manager/iterative/routedCheckStripModel.js';
import { staticComponentPage } from '../helpers/staticComponentPage.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const STRIP = 'src/ui/svelte/components/InfoStrip.svelte';
const KICKER = 'src/ui/svelte/components/Kicker.svelte';
const CHIP = 'src/ui/svelte/components/Chip.svelte';

const tiers = (...names) => names.map((name, index) => ({ id: `t${index}`, name, dc: index }));
const LONG_NAMES = Array.from(
  { length: 6 },
  (_, index) =>
    `Masterwork of the ${['Ember', 'Glacier', 'Tempest'][index % 3]}-forged Guild ${index}`
);
const relative = (names) => ({
  type: 'relative',
  rollFormula: '1d20 + @prof',
  relativeOutcomes: tiers(...names),
});

/** Each case's routed check and the width it is drawn at, keyed by `data-case`. */
const CASES = Object.freeze({
  'three-880': [relative(['Failure', 'Success', 'Great Success']), 880],
  'pass-fail-880': [relative(['Failure', 'Success']), 880],
  'long-880': [relative(LONG_NAMES), 880],
  'long-280': [relative(LONG_NAMES), 280],
  'token-280': [relative(['Failure', 'X'.repeat(60), 'Success']), 280],
});

describe('the routed check strip, drawn (issue 3210)', () => {
  let browser;
  let page;

  before(async () => {
    const harness = createMountedComponentHarness({
      repoRoot,
      tmpPrefix: 'fabricate-iterative-check-card-rendered-',
      compiledModules: [KICKER, CHIP, STRIP],
      componentPath: STRIP,
    });
    await harness.setup();
    const hosts = [];
    try {
      for (const [name, [routed, width]] of Object.entries(CASES)) {
        const facts = routedCheckStripModel(routed, (_key, fallback) => fallback).map((fact) => ({
          ...fact,
          props: { 'data-fact': fact.key },
        }));
        const target = await harness.mount({ label: 'Crafting check', facts });
        hosts.push(`<div data-case="${name}" style="width:${width}px">${target.innerHTML}</div>`);
        harness.remount();
      }
    } finally {
      harness.teardown();
    }
    browser = await chromium.launch();
    page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
    await page.setContent(staticComponentPage([STRIP, KICKER, CHIP], hosts), {
      waitUntil: 'load',
    });
  });

  after(async () => {
    await browser?.close();
  });

  const measure = (name) =>
    page.$eval(`[data-case="${name}"] .fabricate-info-strip`, (strip) => {
      const box = (element) => element.getBoundingClientRect();
      const style = getComputedStyle(strip);
      const details = [...strip.querySelectorAll('.fabricate-info-strip-detail')];
      return {
        border: [style.borderTopWidth, style.borderTopStyle],
        radius: style.borderTopLeftRadius,
        overflow: strip.scrollWidth - strip.clientWidth,
        facts: getComputedStyle(strip.querySelector('.fabricate-info-strip-facts')).display,
        tracks: getComputedStyle(
          strip.querySelector('.fabricate-info-strip-facts')
        ).gridTemplateColumns.split(' ').length,
        outcomesSpan: (() => {
          const facts = strip.querySelector('.fabricate-info-strip-facts');
          const outcomes = facts.querySelector('[data-fact="outcomes"]').getBoundingClientRect();
          return Math.abs(outcomes.width - facts.getBoundingClientRect().width) < 1;
        })(),
        details: details.map((detail) => {
          const fact = detail.closest('.fabricate-info-strip-fact');
          const value = fact.querySelector('.fabricate-info-strip-value');
          const detailStyle = getComputedStyle(detail);
          return {
            fact: fact.dataset.fact,
            below: box(detail).top >= box(value).bottom - 0.5,
            inside: box(detail).right <= box(fact).right + 0.5,
            overflow: detail.scrollWidth - detail.clientWidth,
            lines: Math.round(box(detail).height / Number.parseFloat(detailStyle.lineHeight)),
            size: detailStyle.fontSize,
          };
        }),
      };
    });

  for (const name of Object.keys(CASES)) {
    it(`keeps its own 1px frame and overflows nothing: ${name}`, async () => {
      const drawn = await measure(name);
      assert.deepEqual(drawn.border, ['1px', 'solid']);
      assert.equal(drawn.radius, '9px');
      assert.equal(drawn.overflow, 0, 'no horizontal overflow');
      assert.equal(drawn.facts, 'grid', 'a detailed strip lays its facts out as a grid');
      assert.ok(drawn.outcomesSpan, 'the Outcomes fact spans the full row');
      if (name.endsWith('-880')) assert.ok(drawn.tracks > 1, `${drawn.tracks} grid tracks`);
      assert.equal(
        drawn.details.length,
        4,
        'four detail lines: product, direction, against, outcomes'
      );
      for (const detail of drawn.details) {
        assert.ok(detail.below, `${detail.fact} detail sits under its value`);
        assert.ok(detail.inside, `${detail.fact} detail stays in its fact`);
        assert.equal(detail.overflow, 0, `${detail.fact} detail wraps`);
        assert.equal(detail.size, '12px');
      }
    });
  }

  it('wraps a long tier-name list onto several lines rather than clipping it', async () => {
    const { details } = await measure('long-280');
    const outcomes = details.find((detail) => detail.fact === 'outcomes');
    assert.ok(outcomes.lines > 2, `the outcomes line wraps (${outcomes.lines} lines)`);
  });
});
