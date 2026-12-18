/**
 * The published searchable `Select`'s two-level tree in a real browser, mounted through the real
 * seam under the module sheet: an open list grows toward its rung's ceiling until every option
 * label, a nested one squeezed by its indent and its parent's glyph column included, draws whole.
 * Limit: Chromium only, without Foundry's own sheet or Font Awesome's webfonts.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createViteFixtureServer, pressPointerOn } from '../helpers/vite-fixture-server.js';

const server = createViteFixtureServer({ styleMountPrefix: '/@select-tree-styles/' });

/** Each rung's list ceiling, as `Select.svelte`'s `SIZES` states it. */
const CEILINGS = Object.freeze({ inline: 240, form: 340 });

before(() => server.start());
after(() => server.stop());

/** The open list's width and, per label, the text's own width against the box it draws in. */
function readOpenList() {
  const list = document.querySelector('.fabricate-select-popover');
  const range = document.createRange();
  return {
    width: list.getBoundingClientRect().width,
    labels: [...list.querySelectorAll('.fabricate-select-label')].map((label) => {
      range.selectNodeContents(label);
      return {
        text: label.textContent,
        nested: Boolean(label.closest('[role="option"]').querySelector('.fabricate-select-indent')),
        lacks: range.getBoundingClientRect().width - label.getBoundingClientRect().width,
      };
    }),
  };
}

describe('the searchable Select’s tree', () => {
  for (const size of Object.keys(CEILINGS)) {
    it(`draws every label whole, a nested one included, below the ${size} rung’s ceiling`, async () => {
      const page = await server.newPage({ viewport: { width: 1280, height: 800 } });
      try {
        await page.goto(server.url('/tests/fixtures/select-tree/index.html'));
        await page.locator('body[data-fixture-ready]').waitFor({ state: 'attached' });
        await pressPointerOn(page, `[data-case="${size}"] .fabricate-select-trigger`);
        await page.locator('.fabricate-select-popover').waitFor();
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        );
        const list = await page.evaluate(readOpenList);
        assert.ok(
          list.labels.some((label) => label.nested),
          'the list draws nested rows to measure'
        );
        assert.ok(list.width < CEILINGS[size], `the list is ${list.width}px, below its ceiling`);
        assert.deepEqual(
          list.labels.filter((label) => label.lacks > 0.01).map((label) => label.text),
          [],
          `the ${list.width}px list clips a label below its ceiling`
        );
      } finally {
        await page.close();
      }
    });
  }
});
