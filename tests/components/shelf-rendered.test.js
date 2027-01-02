/**
 * `Shelf` in Chromium under the module sheet: each arrow's availability at either end and when the
 * items fit, a page step landing on a whole item, the arrows as the topmost element under the
 * pointer, a key's focus scrolling its item wholly into view, the arrows following a resize and a
 * change of items, a right-to-left track, and a reduced-motion step.
 * Limit: Font Awesome is not loaded, so a glyph's own box is unmeasured.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createViteFixtureServer } from '../helpers/vite-fixture-server.js';

const server = createViteFixtureServer({ styleMountPrefix: '/@shelf-styles/' });
const VIEWPORT = Object.freeze({ width: 900, height: 700 });
const TRACK = (name) => `[data-case="${name}"] [role="list"]`;
const ARROWS = (name) => `[data-case="${name}"] .fabricate-icon-button`;
const PREVIOUS = 0;
const NEXT = 1;
const ITEM = (name, at) => `[data-case="${name}"] [data-item="item-${at}"]`;

before(() => server.start());
after(() => server.stop());

const frames = (page, count = 2) =>
  page.evaluate(
    (n) =>
      new Promise((done) => {
        const next = (left) => (left === 0 ? done() : requestAnimationFrame(() => next(left - 1)));
        next(n);
      }),
    count
  );

/** Waits until the track stops moving, as a smooth scroll and its snap end. */
const settled = (page, name) =>
  page.evaluate(
    (selector) =>
      new Promise((done) => {
        const track = document.querySelector(selector);
        let last = NaN;
        let still = 0;
        const tick = () => {
          still = track.scrollLeft === last ? still + 1 : 0;
          last = track.scrollLeft;
          if (still >= 6) done();
          else requestAnimationFrame(tick);
        };
        tick();
      }),
    TRACK(name)
  );

async function inFixture(body, options = { viewport: VIEWPORT }) {
  const page = await server.newPage(options);
  const errors = [];
  const failed = [];
  page.on('pageerror', (error) => {
    errors.push(String(error));
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
  });
  try {
    await page.goto(server.url('/tests/fixtures/shelf/index.html'));
    await page
      .waitForFunction(() => globalThis.__shelfReady === true, null, { timeout: 15_000 })
      .catch((error) => {
        throw new Error(
          `the fixture never mounted: ${[...errors, ...failed].join('; ') || error.message}`
        );
      });
    await frames(page);
    const answer = await body(page);
    assert.deepEqual(errors, [], 'no page error');
    return answer;
  } finally {
    await page.close();
  }
}

/** Each arrow's `aria-disabled`, previous then next, or `[]` when none is drawn. */
const unavailable = (page, name) =>
  page.$$eval(ARROWS(name), (buttons) =>
    buttons.map((button) => button.getAttribute('aria-disabled') === 'true')
  );

/** The track's box, padding edge and every item's box, as the page draws them. */
const geometry = (page, name) =>
  page.evaluate((selector) => {
    const track = document.querySelector(selector);
    const frame = track.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(track).scrollPaddingLeft);
    return {
      left: frame.left,
      right: frame.right,
      pad,
      fit: [...track.children].filter((li) => {
        const box = li.getBoundingClientRect();
        return box.left >= frame.left && box.right <= frame.right;
      }).length,
      items: [...track.children].map((li) => {
        const box = li.getBoundingClientRect();
        return { left: box.left, right: box.right };
      }),
    };
  }, TRACK(name));

describe('Shelf arrows', () => {
  it('draws none while the items fit', () =>
    inFixture(async (page) => {
      assert.deepEqual(await unavailable(page, 'few'), []);
    }));

  it('makes the previous arrow unavailable at the start and the next at the end', () =>
    inFixture(async (page) => {
      assert.deepEqual(await unavailable(page, 'wide'), [true, false]);
      await page.$eval(TRACK('wide'), (track) => track.scrollTo({ left: track.scrollWidth }));
      await settled(page, 'wide');
      assert.deepEqual(await unavailable(page, 'wide'), [false, true]);
    }));

  it('steps a page to a whole item and back', () =>
    inFixture(async (page) => {
      const start = await geometry(page, 'wide');
      await page.locator(ARROWS('wide')).nth(NEXT).click();
      await settled(page, 'wide');
      const after = await geometry(page, 'wide');
      const landed = after.items.findIndex(
        (box) => Math.abs(box.left - (after.left + after.pad)) < 1.5
      );
      assert.equal(landed, start.fit, 'the step moves by the items that fitted');
      await page.locator(ARROWS('wide')).nth(PREVIOUS).click();
      await settled(page, 'wide');
      const back = await geometry(page, 'wide');
      assert.ok(Math.abs(back.items[0].left - (back.left + back.pad)) < 1.5, 'back at the first');
      assert.deepEqual(await unavailable(page, 'wide'), [true, false]);
    }));

  it('leaves each arrow the topmost element at its centre', () =>
    inFixture(async (page) => {
      const tops = await page.$$eval(ARROWS('wide'), (buttons) =>
        buttons.map((button) => {
          const box = button.getBoundingClientRect();
          const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          return button === hit || button.contains(hit);
        })
      );
      assert.deepEqual(tops, [true, true]);
    }));

  it('does not move on a press of the unavailable previous arrow', () =>
    inFixture(async (page) => {
      await page.locator(ARROWS('wide')).nth(PREVIOUS).click({ force: true });
      await frames(page, 4);
      assert.equal(await page.$eval(TRACK('wide'), (track) => track.scrollLeft), 0);
    }));

  it('reports View all for the case that pressed it', () =>
    inFixture(async (page) => {
      await page.click('[data-case="mid"] .fabricate-button');
      assert.deepEqual(await page.evaluate(() => globalThis.__shelf.presses), ['mid']);
    }));

  it('follows a resize and a change of items', () =>
    inFixture(async (page) => {
      assert.equal((await unavailable(page, 'mid')).length, 2, 'four items overflow 640px');
      await page.$eval('[data-case="mid"]', (box) => (box.style.width = '1000px'));
      await frames(page, 3);
      assert.equal((await unavailable(page, 'mid')).length, 0, 'they fit once widened');
      await page.$eval('[data-case="mid"]', (box) => (box.style.width = '640px'));
      await frames(page, 3);
      assert.equal((await unavailable(page, 'mid')).length, 2, 'and overflow again');
      assert.equal((await unavailable(page, 'few')).length, 0);
      await page.evaluate(() => globalThis.__shelf.cases.few.setCount(10));
      await frames(page, 3);
      assert.equal((await unavailable(page, 'few')).length, 2, 'more items draw the arrows');
    }));
});

describe('Shelf keys', () => {
  it('scrolls the item a key reaches wholly into view', () =>
    inFixture(async (page) => {
      const { fit } = await geometry(page, 'wide');
      await page.focus(ITEM('wide', fit - 1));
      await page.keyboard.press('ArrowRight');
      await settled(page, 'wide');
      const now = await geometry(page, 'wide');
      const reached = now.items[fit];
      assert.ok(reached.left >= now.left - 1 && reached.right <= now.right + 1, 'wholly in view');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.item), `item-${fit}`);
    }));

  it('leaves a held-back end in place without wrapping', () =>
    inFixture(async (page) => {
      await page.focus(ITEM('wide', 0));
      await page.keyboard.press('ArrowLeft');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.item), 'item-0');
    }));
});

describe('Shelf in a right-to-left track', () => {
  it('starts at the right edge and steps a page to a whole item', () =>
    inFixture(async (page) => {
      const start = await geometry(page, 'rtl');
      assert.ok(
        Math.abs(start.items[0].right - (start.right - start.pad)) < 1.5,
        'starts at right'
      );
      assert.deepEqual(await unavailable(page, 'rtl'), [true, false]);
      await page.locator(ARROWS('rtl')).nth(NEXT).click();
      await settled(page, 'rtl');
      const after = await geometry(page, 'rtl');
      const landed = after.items.findIndex(
        (box) => Math.abs(box.right - (after.right - after.pad)) < 1.5
      );
      assert.equal(landed, start.fit);
    }));

  it('goes on with a second Next and comes back a page with Previous', () =>
    inFixture(async (page) => {
      const { fit } = await geometry(page, 'rtl');
      const landed = async () => {
        await settled(page, 'rtl');
        const now = await geometry(page, 'rtl');
        return now.items.findIndex((box) => Math.abs(box.right - (now.right - now.pad)) < 1.5);
      };
      const arrow = (which) => page.locator(ARROWS('rtl')).nth(which);
      await arrow(NEXT).click();
      assert.equal(await landed(), fit, 'the first Next');
      await arrow(NEXT).click();
      assert.equal(await landed(), fit * 2, 'the second Next goes on');
      await arrow(PREVIOUS).click();
      assert.equal(await landed(), fit, 'Previous returns a page');
    }));

  it('moves to the next item with Left', () =>
    inFixture(async (page) => {
      await page.focus(ITEM('rtl', 0));
      await page.keyboard.press('ArrowLeft');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.item), 'item-1');
    }));
});

describe('Shelf head', () => {
  it('hands focus on when the arrow holding it leaves', () =>
    inFixture(async (page) => {
      await page.evaluate(() => globalThis.__shelf.cases.few.setCount(10));
      await frames(page, 3);
      await page.locator(ARROWS('few')).nth(NEXT).focus();
      await page.evaluate(() => globalThis.__shelf.cases.few.setCount(2));
      await frames(page, 3);
      const onViewAll = await page.evaluate(() =>
        document.activeElement?.classList.contains('fabricate-button')
      );
      assert.ok(onViewAll, 'focus went to View all, not to the page');
    }));

  for (const width of [700, 500, 320]) {
    it(`keeps a long hint readable at ${width}px`, () =>
      inFixture(async (page) => {
        await page.$eval(
          '[data-case="long"]',
          (box, value) => (box.style.width = `${value}px`),
          width
        );
        await frames(page, 3);
        const hint = await page.$eval('[data-case="long"] .fab-shelf-hint', (node) => ({
          width: node.getBoundingClientRect().width,
          clipped: node.scrollWidth > node.clientWidth,
          title: node.getAttribute('title') === node.textContent,
        }));
        assert.ok(hint.width >= 40, `the hint keeps ${hint.width}px`);
        assert.ok(hint.title, 'it carries its text as a title');
        if (width <= 500) assert.ok(hint.clipped, 'it ellipsizes');
        if (width >= 500) {
          const title = await page.$eval('[data-case="long"] h2', (node) => node.offsetHeight);
          assert.ok(title < 30, 'the title stays on one line');
        }
      }));
  }
});

describe('Shelf with reduced motion', () => {
  it('steps at once', () =>
    inFixture(
      async (page) => {
        await page.locator(ARROWS('wide')).nth(NEXT).click();
        await frames(page, 2);
        const after = await geometry(page, 'wide');
        assert.ok(
          after.items.some((box) => Math.abs(box.left - (after.left + after.pad)) < 1.5),
          'already on a whole item two frames after the press'
        );
        assert.ok(after.items[0].left < after.left, 'and moved');
      },
      { viewport: VIEWPORT, reducedMotion: 'reduce' }
    ));
});
