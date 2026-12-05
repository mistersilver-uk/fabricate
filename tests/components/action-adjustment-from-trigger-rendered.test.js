/**
 * An Action Adjustment row's "from" trigger, drawn in Chromium under the module sheet: it stands at
 * `Button`'s 30px rung, level with the `inline` Selects on its line, at the 26-32 band's corner, and
 * a real pointer press at its centre lands on it and opens its panel, at 1280 and at 880.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createViteFixtureServer, pressPointerOn } from '../helpers/vite-fixture-server.js';

const fixtureServer = createViteFixtureServer({ styleMountPrefix: '/@overlay-host-styles/' });

const FROM = '[data-iterative-adjustment-from]';
const TARGET = '[data-iterative-adjustment-target]';
const PANEL = '.fabricate-picker-popover';

before(async () => {
  await fixtureServer.start();
});

after(async () => {
  await fixtureServer.stop();
});

async function openRow(frameWidth) {
  const page = await fixtureServer.newPage({ viewport: { width: frameWidth + 320, height: 900 } });
  await page.goto(
    fixtureServer.url(
      `/tests/fixtures/overlay-host/index.html?component=adjustment-row&layer=modules&frameLeft=40&frameWidth=${frameWidth}`
    ),
    { waitUntil: 'load' }
  );
  await page.waitForFunction(() => globalThis.__overlayHostFixtureReady === true);
  await page.waitForSelector(FROM);
  return page;
}

for (const frameWidth of [1280, 880]) {
  describe(`the Action Adjustment "from" trigger at ${frameWidth}`, () => {
    it('stands level with the inline Select beside it, 30px tall at a 7px corner', async () => {
      const page = await openRow(frameWidth);
      try {
        const drawn = await page.evaluate(
          ({ from, target }) => {
            const box = (selector) => document.querySelector(selector).getBoundingClientRect();
            const style = getComputedStyle(document.querySelector(from));
            return {
              from: box(from).height,
              select: box(target).height,
              classes: [...document.querySelector(from).classList],
              radius: style.borderTopLeftRadius,
            };
          },
          { from: FROM, target: TARGET }
        );
        assert.ok(drawn.classes.includes('is-size-30'), 'the trigger takes the 30px rung');
        assert.equal(drawn.select, 30, 'the inline Select is the 30px rung');
        assert.equal(drawn.from, drawn.select, 'the trigger is as tall as the Select');
        assert.equal(drawn.radius, '7px');
      } finally {
        await page.close();
      }
    });

    it('takes a real pointer press at its centre and opens its panel', async () => {
      const page = await openRow(frameWidth);
      try {
        const hit = await page.evaluate((from) => {
          const trigger = document.querySelector(from);
          const { left, top, width, height } = trigger.getBoundingClientRect();
          const found = document.elementFromPoint(left + width / 2, top + height / 2);
          return { onTrigger: trigger === found || trigger.contains(found) };
        }, FROM);
        assert.ok(hit.onTrigger, 'nothing stands over the trigger');
        await pressPointerOn(page, FROM);
        await page.waitForSelector(PANEL);
        assert.equal(await page.getAttribute(FROM, 'aria-expanded'), 'true');
      } finally {
        await page.close();
      }
    });
  });
}
