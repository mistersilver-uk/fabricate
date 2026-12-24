/**
 * The published `Chip`'s `plain` emphasis, measured in Chromium on the markup the seam draws,
 * under the chip's scoped styles: at the `default` and `list` densities a plain chip stands the
 * height of the filled chip of the same tone, its edge transparent and its fill none, its ink the
 * tone's; under `struck` it keeps the line-through and draws no fill and no visible edge.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  companionTarget,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-chip-plain-rendered-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/components/Chip.svelte',
});

const DENSITIES = Object.freeze(['default', 'list']);
const TONES = Object.freeze(['', 'danger', 'neutral']);
/** Each case's id and props: every density and tone filled and plain, and a struck pair. */
const CASES = Object.freeze([
  ...DENSITIES.flatMap((density) =>
    TONES.flatMap((tone) =>
      ['', 'plain'].map((emphasis) => [
        `${density}-${tone || 'none'}-${emphasis || 'filled'}`,
        { children: 'Awarded', density, ...(tone && { tone }), ...(emphasis && { emphasis }) },
      ])
    )
  ),
  ['struck-plain', { children: 'Awarded', struck: true, emphasis: 'plain', density: 'list' }],
  ['struck-filled', { children: 'Awarded', struck: true, density: 'list' }],
]);

let browser;
let tab;

before(async () => {
  const shells = [];
  const cells = [];
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report() {} });
    for (const [id, props] of CASES) {
      const target = companionTarget(shells);
      const handle = ui.mount('Chip', { target, props });
      await settle();
      cells.push(`<div data-case="${id}">${target.innerHTML}</div>`);
      handle.destroy();
    }
  } finally {
    for (const shell of shells) shell.remove();
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 600, height: 700 } });
  await tab.setContent(
    `${renderedPageHead(['Chip'])}<body class="game">` +
      '<div class="fabricate fabricate-app" data-fabricate-theme="fabricate" style="background:var(--fab-bg-1)">' +
      '<style>[data-case]{display:flex;padding:8px}</style>' +
      `${cells.join('')}</div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

const drawn = (id) =>
  tab.$eval(`[data-case="${id}"] .manager-chip`, (chip) => {
    const style = getComputedStyle(chip);
    const sides = ['Top', 'Right', 'Bottom', 'Left'];
    return {
      height: chip.getBoundingClientRect().height,
      edges: sides.map((side) => style[`border${side}Color`]),
      widths: sides.map((side) => style[`border${side}Width`]),
      fill: style.backgroundColor,
      ink: style.color,
      line: style.textDecorationLine,
    };
  });

const CLEAR = 'rgba(0, 0, 0, 0)';

describe('the published plain Chip in Chromium', () => {
  for (const density of DENSITIES) {
    for (const tone of TONES) {
      const id = `${density}-${tone || 'none'}`;
      it(`at ${density}, ${tone || 'no'} tone: the filled chip's height and ink, with no visible edge and no fill`, async () => {
        const filled = await drawn(`${id}-filled`);
        const plain = await drawn(`${id}-plain`);
        assert.equal(plain.height, filled.height, 'the same height');
        assert.equal(plain.ink, filled.ink, 'the tone’s ink');
        assert.deepEqual(plain.widths, filled.widths, 'the edge keeps its width');
        assert.deepEqual(plain.edges, [CLEAR, CLEAR, CLEAR, CLEAR], 'the edge is transparent');
        assert.equal(plain.fill, CLEAR, 'no fill');
        assert.notEqual(filled.fill, CLEAR, 'where the filled chip has one');
      });
    }
  }

  it('keeps struck’s line-through, with no fill and no visible edge, at the struck chip’s height', async () => {
    const plain = await drawn('struck-plain');
    const filled = await drawn('struck-filled');
    assert.equal(plain.line, 'line-through');
    assert.equal(plain.fill, CLEAR);
    assert.deepEqual(plain.edges, [CLEAR, CLEAR, CLEAR, CLEAR]);
    assert.equal(plain.height, filled.height);
  });
});
