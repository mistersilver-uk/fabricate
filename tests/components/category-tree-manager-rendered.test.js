/**
 * The category tree manager in Chromium: a real pointer drag from a grip onto a parent and
 * between rows reports the move with its parent and position, and at wide and narrow widths the
 * inspector never overlaps the tree and nothing overflows sideways.
 * Limit: Chromium only; Font Awesome's webfont is not loaded.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createViteFixtureServer } from '../helpers/vite-fixture-server.js';

const server = createViteFixtureServer({ styleMountPrefix: '/@category-tree-styles/' });
const ROW = (key) => `[role="treegrid"] > [data-tree-table-row="${key}"]`;
const GRIP = (key) => `${ROW(key)} [data-tree-table-grip]`;

before(() => server.start());
after(() => server.stop());

const twoFrames = (page) =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  );

/** Runs `body(page)` on a fresh fixture `width` px wide, then closes the page. */
async function inFixture(width, body) {
  const page = await server.newPage({ viewport: { width: width + 80, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => {
    errors.push(String(error));
  });
  try {
    await page.goto(server.url(`/tests/fixtures/category-tree-manager/index.html?width=${width}`));
    await page.waitForFunction(() => globalThis.__categoryTreeReady === true, null, {
      timeout: 15_000,
    });
    await twoFrames(page);
    const answer = await body(page);
    assert.deepEqual(errors, [], 'no page error');
    return answer;
  } finally {
    await page.close();
  }
}

/** A real pointer drag from `from`'s centre to `fraction` of `to`'s height, in steps. */
async function drag(page, from, to, fraction) {
  const source = await page.locator(from).boundingBox();
  const [x, y] = [source.x + source.width / 2, source.y + source.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 6, { steps: 3 });
  const target = await page.locator(to).boundingBox();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height * fraction, {
    steps: 8,
  });
  await page.mouse.up();
  await twoFrames(page);
}

const placed = (page) =>
  page.evaluate(() => globalThis.__calls.filter(([method]) => method === 'place'));

describe('the category tree manager in Chromium', () => {
  it('files a category dragged onto a parent under it, last', async () => {
    const calls = await inFixture(1100, async (page) => {
      await drag(page, GRIP('refining'), ROW('forging'), 0.5);
      return placed(page);
    });
    assert.equal(calls.length, 1, 'one move');
    assert.deepEqual(calls[0].slice(1, 3), ['refining', 'forging']);
    assert.equal(calls[0][3], 2, 'after the parent’s two children');
  });

  it('lands a category dragged to a row’s upper edge before that row, at its level', async () => {
    const calls = await inFixture(1100, async (page) => {
      await drag(page, GRIP('refining'), ROW('armoursmithing'), 0.1);
      return placed(page);
    });
    assert.equal(calls.length, 1, 'one move');
    assert.deepEqual(calls[0].slice(1, 4), ['refining', 'forging', 0]);
    assert.equal(calls[0][4], 'armoursmithing', 'beside the sibling it was dropped before');
  });

  for (const width of [1100, 520]) {
    it(`puts every control under the pointer at ${width}px, a box press selecting nothing`, async () => {
      const missed = await inFixture(width, async (page) => {
        await page.click(`${ROW('forging')} [data-tree-table-control] input`, { force: true });
        const selected = await page.locator('[data-category-inspector="forging"]').count();
        await page.click(ROW('refining'));
        await page.click('[data-category-delete] [data-armed="false"]');
        const misses = [];
        for (const control of [
          `${ROW('forging')} [data-tree-table-chevron]`,
          GRIP('refining'),
          '[data-category-icon] .essence-icon-picker-trigger',
          '[data-category-destination]',
          '[data-category-delete] button >> nth=-1',
          '[data-category-delete] button >> nth=-2',
        ]) {
          const locator = page.locator(control);
          await locator.scrollIntoViewIfNeeded();
          const hit = await locator.evaluate((node) => {
            const { x, y, width: w, height: h } = node.getBoundingClientRect();
            return node.contains(document.elementFromPoint(x + w / 2, y + h / 2));
          });
          if (!hit) misses.push(control);
        }
        return [...(selected ? ['the box selected its row'] : []), ...misses];
      });
      assert.deepEqual(missed, []);
    });

    it(`keeps the inspector off the tree and inside the page at ${width}px`, async () => {
      const box = await inFixture(width, (page) =>
        page.evaluate(() => {
          const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
          const tree = rect('[data-category-tree-table]');
          const aside = rect('.category-tree-aside');
          const column = rect('[data-column]');
          return {
            apart: aside.left >= tree.right - 0.5 || aside.top >= tree.bottom - 0.5,
            inside: aside.right <= column.right + 0.5 && tree.right <= column.right + 0.5,
            scrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          };
        })
      );
      assert.equal(box.apart, true, 'the inspector clears the tree');
      assert.equal(box.inside, true, 'both sit inside the column');
      assert.equal(box.scrolls, false, 'the page does not scroll sideways');
    });
  }
});
