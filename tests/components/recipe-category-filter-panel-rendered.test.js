/*
 * The recipe library's category filter list, measured in a real browser. Its panel width is
 * written by `actions/anchoredPopover.js` at run time from the widest option label, so neither
 * happy-dom nor a source scan can see it.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createViteFixtureServer, pressPointerOn } from '../helpers/vite-fixture-server.js';

/** Sub-pixel slack for a rect comparison. */
const EPSILON = 0.5;

/** The `toolbar` rung's own panel ceiling, which the recipe category filter's call site raises. */
const TOOLBAR_PANEL_CEILING = 320;

const fixtureServer = createViteFixtureServer({ styleMountPrefix: '/@manager-select-styles/' });

before(async () => {
  await fixtureServer.start();
});

after(async () => {
  await fixtureServer.stop();
});

/** The open panel's width, and whether any of its option labels is ellipsised. */
function readOpenPanel(page) {
  return page.evaluate(() => {
    const panel = document.querySelector('.fabricate-select-popover');
    const labels = [...panel.querySelectorAll('.fabricate-select-label')];
    return {
      width: panel.getBoundingClientRect().width,
      labels: labels.length,
      clipped: labels.filter((label) => label.scrollWidth > label.clientWidth).length,
    };
  });
}

describe('the recipe category filter list', () => {
  it('draws a path-like category whole in a panel past the toolbar rung’s ceiling', async () => {
    const page = await fixtureServer.newPage({ viewport: { width: 1280, height: 900 } });
    try {
      await page.goto(
        fixtureServer.url(
          '/tests/fixtures/manager-select/index.html?subject=recipes-browser-long-category'
        ),
        { waitUntil: 'load' }
      );
      await page.waitForFunction(() => globalThis.__managerSelectFixtureReady === true);
      await pressPointerOn(page, '[data-recipe-category-filter]');

      const opened = await readOpenPanel(page);
      assert.ok(opened.labels > 1, 'the panel lists the fixture’s categories');
      assert.ok(
        opened.width > TOOLBAR_PANEL_CEILING + EPSILON,
        `the panel measured ${opened.width}px, inside the toolbar rung's ${TOOLBAR_PANEL_CEILING}px ` +
          'ceiling, so the call site’s wider ceiling is not reaching the band'
      );
      assert.equal(opened.clipped, 0, 'and every category label draws whole');

      // A panel grown to fit clips nothing, so a later layout pass must not read that as no need.
      await page.evaluate(() => globalThis.dispatchEvent(new Event('resize')));
      const remeasured = await readOpenPanel(page);
      assert.ok(
        Math.abs(remeasured.width - opened.width) < EPSILON,
        `the panel measured ${remeasured.width}px after a re-measure against ${opened.width}px ` +
          'before it, so a grown panel shrinks back once its labels stop clipping'
      );
      assert.equal(remeasured.clipped, 0, 'and every category label still draws whole');
    } finally {
      await page.close();
    }
  });
});
