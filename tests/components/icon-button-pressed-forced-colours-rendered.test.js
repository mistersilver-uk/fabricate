/**
 * The lit `IconButton` under forced colours, measured in Chromium on its real markup under the
 * module sheet: Highlight behind HighlightText while pressed, at rest, under the pointer and with
 * keyboard focus, whose ring is CanvasText, and distinct from the unpressed face.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const ICON_BUTTON_PATH = 'src/ui/svelte/components/IconButton.svelte';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-icon-button-pressed-forced-',
  rawModules: ['src/ui/svelte/util/appLocalizer.js'],
  compiledModules: [ICON_BUTTON_PATH],
  componentPath: ICON_BUTTON_PATH,
});

const CASES = Object.freeze({ pressed: true, rest: false });

let browser;
let page;

const paint = (key) =>
  page.evaluate((hook) => {
    const style = getComputedStyle(document.querySelector(`[data-case="${hook}"] button`));
    return {
      ink: style.color,
      fill: style.backgroundColor,
      edge: style.borderTopColor,
      ring: style.outlineColor,
    };
  }, key);

const system = () =>
  page.evaluate(() =>
    Object.fromEntries(
      ['highlight', 'highlighttext', 'canvastext'].map((name) => {
        const probe = document.createElement('i');
        probe.style.color = name;
        document.body.append(probe);
        const value = getComputedStyle(probe).color;
        probe.remove();
        return [name, value];
      })
    )
  );

before(async () => {
  await harness.setup();
  const cells = [];
  try {
    for (const [key, pressed] of Object.entries(CASES)) {
      const target = await harness.mount({ icon: 'fas fa-eye', ariaLabel: key, pressed });
      cells.push(
        `<div data-case="${key}" style="display:flex;padding:8px">${target.innerHTML}</div>`
      );
      harness.remount();
    }
  } finally {
    harness.teardown();
  }
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.setContent(
    `${renderedPageHead([])}<body class="game"><div class="fabricate fabricate-manager" data-fabricate-theme="fabricate">${cells.join('')}</div></body></html>`,
    { waitUntil: 'load' }
  );
  await page.emulateMedia({ forcedColors: 'active' });
});

after(async () => {
  await browser?.close();
});

describe('the lit icon button under forced colours, rendered', () => {
  it('paints Highlight behind HighlightText, distinct from the unlit face', async () => {
    const colours = await system();
    const [pressed, rest] = [await paint('pressed'), await paint('rest')];
    assert.deepEqual(
      [pressed.fill, pressed.ink, pressed.edge],
      [colours.highlight, colours.highlighttext, colours.highlight]
    );
    assert.notEqual(pressed.fill, rest.fill, 'the reader’s palette tells them apart');
  });

  it('keeps the face under the pointer and names its keyboard ring CanvasText', async () => {
    const colours = await system();
    await page.hover('[data-case="pressed"] button');
    assert.equal((await paint('pressed')).fill, colours.highlight, 'under the pointer too');
    await page.mouse.move(0, 0);
    await page.focus('[data-case="rest"] button');
    await page.keyboard.press('Shift+Tab');
    const focused = await page.evaluate(
      () => document.activeElement?.closest('[data-case]')?.dataset.case
    );
    assert.equal(focused, 'pressed');
    assert.equal((await paint('pressed')).ring, colours.canvastext);
  });
});
