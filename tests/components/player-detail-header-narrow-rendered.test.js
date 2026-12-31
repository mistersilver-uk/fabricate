/**
 * `PlayerDetailHeader` in Chromium at a narrow rail and at the player app's own width: the narrow
 * rail drops the primary under the row and keeps the name readable, and the wide one keeps the
 * primary beside the name.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { staticComponentPage } from '../helpers/staticComponentPage.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const HEADER = 'src/ui/svelte/apps/PlayerDetailHeader.svelte';
const NAME = 'Scroll of Fireball';

describe('PlayerDetailHeader, drawn at two widths', () => {
  let browser;
  let page;

  before(async () => {
    const harness = createMountedComponentHarness({
      repoRoot,
      tmpPrefix: 'fabricate-player-detail-header-narrow-',
      compiledModules: [
        HEADER,
        'src/ui/svelte/components/Button.svelte',
        'src/ui/svelte/components/Medallion.svelte',
      ],
      componentPath: HEADER,
      rootClass: 'fabricate-app',
    });
    await harness.setup();
    let html;
    try {
      const target = await harness.mount({
        name: NAME,
        primaryLabel: 'Learn recipe',
        primaryIcon: 'fas fa-book',
      });
      html = target.innerHTML;
    } finally {
      harness.teardown();
    }
    const hosts = [
      `<div data-case="narrow" style="width:240px">${html}</div>`,
      `<div data-case="wide" style="width:520px">${html}</div>`,
    ];
    browser = await chromium.launch();
    page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
    await page.setContent(staticComponentPage([HEADER], hosts), { waitUntil: 'load' });
  });

  after(async () => {
    await browser?.close();
  });

  const measure = (name) =>
    page.$eval(`[data-case="${name}"]`, (host) => {
      const title = host.querySelector('.player-detail-header-name');
      const button = host.querySelector('.player-detail-header-action').querySelector('button');
      const titleBox = title.getBoundingClientRect();
      const buttonBox = button.getBoundingClientRect();
      return {
        titleLines: Math.round(
          titleBox.height / Number.parseFloat(getComputedStyle(title).lineHeight)
        ),
        titleWidth: titleBox.width,
        below: buttonBox.top >= titleBox.bottom - 0.5,
        beside: buttonBox.left >= titleBox.right - 0.5,
        overflow: host.scrollWidth - host.clientWidth,
      };
    });

  it('keeps the name readable and drops the primary below it in a narrow rail', async () => {
    const drawn = await measure('narrow');
    assert.ok(drawn.titleWidth >= 100, `the name keeps its width (${drawn.titleWidth}px)`);
    assert.ok(drawn.titleLines <= 2, `the name is not broken up (${drawn.titleLines} lines)`);
    assert.ok(drawn.below, 'the primary sits under the name');
    assert.equal(drawn.overflow, 0, 'the row does not overflow');
  });

  it('keeps the primary beside the name at the player app’s width', async () => {
    const drawn = await measure('wide');
    assert.ok(drawn.beside, 'the primary sits beside the name');
    assert.equal(drawn.titleLines, 1, 'the name is one line');
  });
});
