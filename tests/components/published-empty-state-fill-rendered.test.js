/**
 * The published `EmptyState`'s `fill` in Chromium, on the markup the seam draws: `true` stretches
 * the panel to its host's width and height and keeps its content centred in it, at wide and 480px
 * hosts; without it, or for `false`, the panel keeps the height its content gives it.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';

const { mountEntry } = publishedEntrySeam('fab-empty-state-fill-rendered-');
const CASES = Object.freeze([
  ['filled', { fill: true }],
  ['plain', {}],
  ['false', { fill: false }],
]);
const HOST_HEIGHT = 320;

describe('the published EmptyState fill, rendered', () => {
  let browser;
  let tab;

  before(async () => {
    const cells = [];
    for (const [id, props] of CASES) {
      const { target, handle } = mountEntry('EmptyState', {
        icon: 'fas fa-users',
        title: 'No character matches',
        hint: 'Clear the search to see every character.',
        ...props,
      });
      await settle();
      cells.push(
        `<div data-case="${id}" style="height:${HOST_HEIGHT}px;display:block">${target.innerHTML}</div>`
      );
      handle.destroy();
    }
    browser = await chromium.launch();
    tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await tab.setContent(
      `${renderedPageHead(['EmptyState'])}<body class="game">` +
        `<div class="fabricate fabricate-app" data-fabricate-theme="fabricate">${cells.join('')}</div></body></html>`,
      { waitUntil: 'load' }
    );
  });

  after(async () => {
    await browser?.close();
  });

  const read = (id, width) =>
    tab.evaluate(
      ([hook, hostWidth]) => {
        const host = document.querySelector(`[data-case="${hook}"]`);
        host.style.width = `${hostWidth}px`;
        const panel = host.querySelector('.manager-empty');
        const stack = panel.firstElementChild;
        const [outer, inner] = [panel, stack].map((node) => node.getBoundingClientRect());
        return {
          panelWidth: outer.width,
          panelHeight: outer.height,
          offsetTop: Math.abs(inner.top - outer.top - (outer.bottom - inner.bottom)),
          offsetLeft: Math.abs(inner.left - outer.left - (outer.right - inner.right)),
        };
      },
      [id, width]
    );

  for (const width of [1280, 480]) {
    it(`fills a ${HOST_HEIGHT}px by ${width}px host and centres its content`, async () => {
      const drawn = await read('filled', width);
      assert.ok(Math.abs(drawn.panelHeight - HOST_HEIGHT) <= 1, `height ${drawn.panelHeight}`);
      assert.ok(Math.abs(drawn.panelWidth - width) <= 1, `width ${drawn.panelWidth}`);
      assert.ok(drawn.offsetTop <= 1, 'centred vertically');
      assert.ok(drawn.offsetLeft <= 1, 'centred horizontally');
    });
  }

  for (const id of ['plain', 'false']) {
    it(`keeps its content height for ${id}`, async () => {
      const drawn = await read(id, 480);
      assert.ok(drawn.panelHeight < HOST_HEIGHT - 60, `height ${drawn.panelHeight}`);
    });
  }
});
