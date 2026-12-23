/**
 * The published `TintSwatches` button form in Chromium, mounted through the page-session seam by
 * `tests/fixtures/tint-swatches-button/mount.js` under a Vite dev server, in a frame with no
 * Fabricate root and no manager window: the square's size and accessible name, the panel it opens
 * by pointer and by keyboard at 1280px and 480px, a choice and where focus goes, forced colours,
 * and the same square inside a modal `<dialog>` and in a window `window.open` opened.
 * Limit: no screen reader is run, and Foundry's own sheet is not loaded here.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromiumAxNode } from '../helpers/chromiumAxNode.js';
import { createViteFixtureServer } from '../helpers/vite-fixture-server.js';

const server = createViteFixtureServer({ styleMountPrefix: '/@tint-swatches-button-styles/' });
const TRIGGER = '[data-fixture-target] button';
const OPTION = '[role="option"]';

before(() => server.start());
after(() => server.stop());

async function inFixture(query, body, options = {}) {
  const page = await server.newPage({ viewport: { width: 1280, height: 800 }, ...options });
  const errors = [];
  page.on('pageerror', (error) => {
    errors.push(String(error));
  });
  try {
    await page.goto(server.url(`/tests/fixtures/tint-swatches-button/index.html?${query}`));
    await page.waitForFunction(() => globalThis.__tintButtonReady === true);
    const answer = await body(page);
    assert.deepEqual(errors, [], 'no page error');
    return answer;
  } finally {
    await page.close();
  }
}

const calls = (page) => page.evaluate(() => [...globalThis.__tintButton.calls]);
const boxOf = (page, selector) => page.locator(selector).first().boundingBox();

/** What the open panel draws: its box, its options' columns, and whether it sits in the viewport. */
const panelFacts = (page) =>
  page.evaluate((option) => {
    const first = document.querySelector(option);
    const panel = first.closest('[role="dialog"]');
    const box = panel.getBoundingClientRect();
    const rows = [...document.querySelectorAll(option)].map((row) => row.getBoundingClientRect());
    return {
      count: rows.length,
      columns: new Set(rows.map((rect) => Math.round(rect.top))).size,
      inside:
        box.left >= 0 &&
        box.top >= 0 &&
        box.right <= document.documentElement.clientWidth &&
        box.bottom <= document.documentElement.clientHeight,
    };
  }, OPTION);

for (const width of [1280, 480]) {
  describe(`the published TintSwatches button form at ${width}px`, () => {
    const viewport = { width, height: 800 };

    it('draws a 38px square named by ariaLabel and the chosen tint', () =>
      inFixture(
        'host=page',
        async (page) => {
          const box = await boxOf(page, TRIGGER);
          assert.deepEqual([box.width, box.height], [38, 38]);
          const node = await chromiumAxNode(page, TRIGGER);
          assert.deepEqual([node.role, node.name], ['button', 'Colour, Azure']);
        },
        { viewport }
      ));

    it('opens by a press into ten tiles in four columns inside the window, and a choice closes it and renames the square', () =>
      inFixture(
        'host=page',
        async (page) => {
          await page.click(TRIGGER);
          await page.waitForSelector(OPTION);
          const facts = await panelFacts(page);
          assert.equal(facts.count, 10);
          assert.equal(facts.columns, 3, 'ten tiles in rows of four');
          assert.ok(facts.inside, 'the panel sits inside the window');
          await page.click('[data-manager-color-token="rose"]');
          assert.deepEqual(await calls(page), ['rose']);
          assert.equal(await page.locator(OPTION).count(), 0);
          assert.equal(await page.getAttribute(TRIGGER, 'aria-label'), 'Colour, Rose');
        },
        { viewport }
      ));
  });
}

describe('the published TintSwatches button form on the keyboard', () => {
  it('opens on Enter, moves among tiles with the arrows, chooses on Enter, and returns focus to the square', () =>
    inFixture('host=page', async (page) => {
      await page.focus(TRIGGER);
      await page.keyboard.press('Enter');
      await page.waitForSelector(OPTION);
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      assert.equal((await calls(page)).length, 1);
      assert.equal(await page.locator(OPTION).count(), 0);
      assert.ok(
        await page.evaluate((t) => document.activeElement === document.querySelector(t), TRIGGER)
      );
    }));

  it('closes on Escape without a choice, and returns focus to the square', () =>
    inFixture('host=page', async (page) => {
      await page.focus(TRIGGER);
      await page.keyboard.press('Enter');
      await page.waitForSelector(OPTION);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator(OPTION).count(), 0);
      assert.deepEqual(await calls(page), []);
      assert.ok(
        await page.evaluate((t) => document.activeElement === document.querySelector(t), TRIGGER)
      );
    }));
});

describe('the published TintSwatches button form under forced colours', () => {
  it('keeps the tint as its fill and takes the system highlight on its edge under the pointer', () =>
    inFixture(
      'host=page',
      async (page) => {
        const read = () =>
          page.evaluate((t) => {
            const button = document.querySelector(t);
            return {
              fill: getComputedStyle(button.firstElementChild).backgroundColor,
              edge: getComputedStyle(button).borderTopColor,
            };
          }, TRIGGER);
        const rest = await read();
        await page.hover(TRIGGER);
        const over = await read();
        assert.equal(over.fill, rest.fill, 'the tint is the value, so hover never repaints it');
        assert.notEqual(over.edge, rest.edge, 'the edge takes the highlight');
        const normal = await server.newPage({ viewport: { width: 1280, height: 800 } });
        await normal.goto(server.url('/tests/fixtures/tint-swatches-button/index.html?host=page'));
        await normal.waitForFunction(() => globalThis.__tintButtonReady === true);
        const plain = await normal.evaluate(
          (t) => getComputedStyle(document.querySelector(t).firstElementChild).backgroundColor,
          TRIGGER
        );
        await normal.close();
        assert.equal(rest.fill, plain, 'forced colours leave the fill as it is drawn');
      },
      { forcedColors: 'active' }
    ));
});

describe('the published TintSwatches button form in a dialog and a popout', () => {
  it('opens its panel above a modal dialog, where a press reaches a tile and chooses it', () =>
    inFixture('host=dialog', async (page) => {
      await page.click(TRIGGER);
      await page.waitForSelector(OPTION);
      const hit = await page.evaluate((option) => {
        const rect = document.querySelectorAll(option)[3].getBoundingClientRect();
        const found = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2
        );
        return Boolean(found?.closest(option));
      }, OPTION);
      assert.ok(hit, 'the tile is the topmost element at its centre');
      await page.click('[data-manager-color-token="rose"]');
      assert.deepEqual(await calls(page), ['rose']);
    }));

  it('opens its panel in the popout window it was drawn in, and a choice there reaches onChange', () =>
    inFixture('host=detached', async (page) => {
      const [popout] = await Promise.all([
        page.context().waitForEvent('page'),
        page.click('[data-fixture-open-detached]'),
      ]);
      await popout.waitForSelector(TRIGGER);
      await popout.click(TRIGGER);
      await popout.waitForSelector(OPTION);
      assert.equal(await page.locator(OPTION).count(), 0, 'no panel in the opener');
      await popout.click('[data-manager-color-token="rose"]');
      assert.deepEqual(await calls(page), ['rose']);
      assert.equal(await popout.locator(OPTION).count(), 0);
    }));
});
