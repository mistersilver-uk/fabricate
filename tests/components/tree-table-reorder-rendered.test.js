/**
 * The published `TreeTable`'s moves in Chromium, mounted through the real seam under the module
 * sheet: the 14px grip leading every row, each level's glyphs in one column and the guide still hanging
 * from the parent's chevron, the grip the topmost element under the pointer, and real
 * pointer drags from a grip onto a row and onto the top-level zone, each reported once and
 * applied by the page as a companion would.
 * Limit: Chromium only; Font Awesome's webfont is not loaded, so a glyph's own box is unmeasured.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createViteFixtureServer } from '../helpers/vite-fixture-server.js';

const server = createViteFixtureServer({ styleMountPrefix: '/@tree-table-reorder-styles/' });
const VIEWPORT = Object.freeze({ width: 900, height: 700 });
const ROW = (id) => `[role="treegrid"] > [data-tree-table-row="${id}"]`;
const GRIP = (id) => `${ROW(id)} [data-tree-table-grip]`;

/** The grip's width, the space before it and between it and the chevron, and a child's indent, in px. */
const GRIP_WIDTH = 14;
const GRIP_INSET = 2;
const GRIP_GAP = 2;
const INDENT = 11;

before(() => server.start());
after(() => server.stop());

const twoFrames = (page) =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  );

/** Runs `body(page)` on a fresh fixture, then closes the page. */
async function inFixture(body) {
  const page = await server.newPage({ viewport: VIEWPORT });
  const errors = [];
  const logged = [];
  page.on('pageerror', (error) => {
    errors.push(String(error));
  });
  page.on('response', (response) => {
    if (response.status() >= 400) logged.push(`${response.status()} ${response.url()}`);
  });
  try {
    await page.goto(server.url('/tests/fixtures/tree-table-reorder/index.html'));
    await page
      .waitForFunction(() => globalThis.__treeTableReady === true, null, { timeout: 15_000 })
      .catch((error) => {
        const why = [...errors, ...logged].join('; ') || error.message;
        throw new Error(`the fixture never mounted: ${why}`);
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
async function drag(page, from, to, fraction = 0.5) {
  const source = await page.locator(from).boundingBox();
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2 + 6, {
    steps: 3,
  });
  const target = await page.locator(to).boundingBox();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height * fraction, {
    steps: 8,
  });
  await page.mouse.up();
  await twoFrames(page);
}

const order = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[role="treegrid"] > [data-tree-table-row]')].map((row) => [
      row.dataset.treeTableRow,
      row.getAttribute('aria-level'),
    ])
  );

describe('the published TreeTable moves in Chromium', () => {
  it('leads every row with a 14px grip, the guide still hanging from the parent chevron', async () => {
    const box = await inFixture((page) =>
      page.evaluate(() => {
        const row = (id) =>
          document.querySelector(`[role="treegrid"] > [data-tree-table-row="${id}"]`);
        const rect = (element) => element.getBoundingClientRect();
        const grip = (id) => rect(row(id).querySelector('.fabricate-tree-table-grip'));
        const glyph = (id) => rect(row(id).querySelector('.fab-medallion'));
        const chevron = rect(row('work').querySelector('[data-tree-table-chevron]'));
        const guide = rect(row('patrol').querySelector('.fabricate-tree-table-guide'));
        const tree = row('work').querySelector('.is-tree');
        const inset = Number.parseFloat(getComputedStyle(tree).paddingLeft);
        return {
          gripWidth: grip('patrol').width,
          lockedTrack: grip('work').width,
          gripInset: grip('work').left - (rect(tree).left + inset),
          chevronAfterGrip: chevron.left - grip('work').right,
          gripsAlign: grip('patrol').left - grip('work').left,
          guideAxis: guide.left - (chevron.left + chevron.width / 2),
          childIndent: glyph('patrol').left - glyph('work').left,
          leafAlign: glyph('travel').left - glyph('work').left,
        };
      })
    );
    assert.equal(box.gripWidth, GRIP_WIDTH);
    assert.equal(box.lockedTrack, GRIP_WIDTH, 'a locked row keeps the empty track');
    assert.equal(box.gripInset, GRIP_INSET, 'set in from the tree cell’s inset');
    assert.equal(box.chevronAfterGrip, GRIP_GAP, 'close to the chevron after it');
    assert.equal(box.gripsAlign, 0, 'a child’s grip stands under its parent’s');
    assert.ok(Math.abs(box.guideAxis) <= 1, `the guide hangs from the chevron: ${box.guideAxis}`);
    assert.equal(box.childIndent, INDENT, 'a child’s glyph is set in from its parent’s');
    assert.equal(box.leafAlign, 0);
  });

  it('puts the grip under the pointer at its centre', async () => {
    const hit = await inFixture(async (page) => {
      const grip = await page.locator(GRIP('patrol')).boundingBox();
      return page.evaluate(
        ({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('[data-tree-table-grip]')),
        { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 }
      );
    });
    assert.equal(hit, true);
  });

  it('files a row dragged onto a top-level row’s middle under it, once', async () => {
    const result = await inFixture(async (page) => {
      await drag(page, GRIP('misc'), ROW('travel'));
      return { moves: await page.evaluate(() => globalThis.__treeMoves), order: await order(page) };
    });
    assert.deepEqual(result.moves, [['misc', 'travel', 0]]);
    assert.deepEqual(result.order.slice(-2), [
      ['travel', '1'],
      ['misc', '2'],
    ]);
  });

  it('takes a child to the end of the top level from the zone under the last row', async () => {
    const result = await inFixture(async (page) => {
      const source = await page.locator(GRIP('guild')).boundingBox();
      await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
      await page.mouse.down();
      await page.mouse.move(source.x + 2, source.y + source.height / 2 + 6, { steps: 3 });
      await page.waitForSelector('[data-tree-table-drop="tail"]');
      const zone = await page.locator('[data-tree-table-drop="tail"]').boundingBox();
      await page.mouse.move(zone.x + zone.width / 2, zone.y + zone.height / 2, { steps: 8 });
      await page.mouse.up();
      await twoFrames(page);
      return {
        moves: await page.evaluate(() => globalThis.__treeMoves),
        order: await order(page),
        zones: await page.locator('[data-tree-table-drop]').count(),
      };
    });
    assert.deepEqual(result.moves, [['guild', '', 2]]);
    assert.deepEqual(result.order.at(-1), ['guild', '1']);
    assert.equal(result.zones, 0, 'the zones leave with the drag');
  });

  it('refuses a drop before a locked row, reporting nothing', async () => {
    const moves = await inFixture(async (page) => {
      await drag(page, GRIP('travel'), ROW('learn'), 0.1);
      return page.evaluate(() => globalThis.__treeMoves);
    });
    assert.deepEqual(moves, []);
  });
});
