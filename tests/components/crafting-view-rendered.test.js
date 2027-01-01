/**
 * The crafting view in Chromium: the recipe list is two columns on a wide page and one on a narrow
 * one, and draws more rows as it scrolls; one pane shows at a content width of 960px or less
 * and two or three above it; and the drawer's scrim and rows take the pointer at the widths the
 * window reaches, with no horizontal overflow.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { CRAFTING_NARROW_MAX } from '../../src/ui/svelte/apps/crafting/craftingLayout.js';
import { near } from '../helpers/railFooterAssertions.js';
import { createViteFixtureServer } from '../helpers/vite-fixture-server.js';

const fixtureServer = createViteFixtureServer({ styleMountPrefix: '/@crafting-view-styles/' });

before(async () => {
  await fixtureServer.start();
});

after(async () => {
  await fixtureServer.stop();
});

const READY =
  'html[data-crafting-view-ready="true"] [data-crafting-state="populated"] [data-recipe-id]';
// The fixture's host sits beside a 72px stand-in rail, so the content box is `width - 72`.
const RAIL = 72;
const windowFor = (content) => content + RAIL;

/** Open the fixture at a window `width`, run `check(page)` and close the page. */
async function withView({ width, count = 13, selected = '' }, check) {
  const page = await fixtureServer.newPage({
    viewport: { width: Math.ceil(width) + 40, height: 900 },
  });
  try {
    const address = new URL(fixtureServer.url('/tests/fixtures/crafting-view/index.html'));
    address.searchParams.set('width', String(width));
    address.searchParams.set('count', String(count));
    if (selected) address.searchParams.set('selected', selected);
    await page.goto(address.href);
    await page.waitForSelector(READY, { state: 'attached' });
    await page.waitForFunction(() => document.querySelector('[data-crafting-page]'));
    return await check(page);
  } finally {
    await page.close();
  }
}

/** The named boxes' edges, in page coordinates, with the computed values the layout rules state. */
const measure = (page, selectors) =>
  page.evaluate((named) => {
    const style = (element, name) => getComputedStyle(element)[name];
    return Object.fromEntries(
      Object.entries(named).map(([name, selector]) => {
        const element = document.querySelector(selector);
        if (!element) return [name, null];
        const { left, top, right, bottom } = element.getBoundingClientRect();
        return [
          name,
          {
            left,
            top,
            right,
            bottom,
            display: style(element, 'display'),
            visibility: style(element, 'visibility'),
            inert: element.hasAttribute('inert'),
            borderLeft: style(element, 'borderLeftWidth'),
            radius: style(element, 'borderRadius'),
          },
        ];
      })
    );
  }, selectors);

const BOXES = {
  host: '[data-host]',
  column: '[data-crafting-column]',
  page: '[data-crafting-page]',
  pane: '[data-crafting-detail]',
  list: '.crafting-browser-list',
  browse: '.crafting-view-bar',
};

const overflow = (page) =>
  page.evaluate(() => {
    const wider = (element) => element.scrollWidth > element.clientWidth;
    return {
      document: wider(document.documentElement),
      host: wider(document.querySelector('[data-host]')),
      container: wider(document.querySelector('.crafting-view-container')),
      page: wider(document.querySelector('[data-crafting-page]')),
    };
  });

/** The left and top edge of each of the first `take` rows, and how many rows are drawn. */
const rowBoxes = (page, take = 4) =>
  page.evaluate((limit) => {
    const rows = [...document.querySelectorAll('.crafting-browser-list [data-recipe-id]')];
    return {
      drawn: rows.length,
      boxes: rows.slice(0, limit).map((row) => {
        const { left, top } = row.getBoundingClientRect();
        return { left, top };
      }),
    };
  }, take);

describe('crafting view, rendered: the recipe list', () => {
  it('reads left to right and then down in two columns on a wide page', async () => {
    await withView({ width: windowFor(1200), selected: 'none' }, async (page) => {
      const { boxes } = await rowBoxes(page);
      near(boxes[0].top, boxes[1].top, 'the second row sits beside the first');
      assert.ok(boxes[1].left > boxes[0].left + 100, 'in a second column');
      near(boxes[2].left, boxes[0].left, 'the third row starts the next line');
      assert.ok(boxes[2].top > boxes[0].top, 'below the first');
    });
  });

  it('falls back to one column when an open pane narrows the page', async () => {
    await withView({ width: windowFor(1200) }, async (page) => {
      const { boxes } = await rowBoxes(page);
      near(boxes[1].left, boxes[0].left, 'the rows share one column');
      assert.ok(boxes[1].top > boxes[0].top);
    });
  });

  it('is one column at the narrow width', async () => {
    await withView({ width: windowFor(700), selected: 'none' }, async (page) => {
      const { boxes } = await rowBoxes(page);
      near(boxes[1].left, boxes[0].left, 'the rows share one column');
      assert.deepEqual(Object.values(await overflow(page)), [false, false, false, false]);
    });
  });

  it('scrolls on its own, and draws more rows as it nears its end', async () => {
    await withView({ width: windowFor(1200), count: 300, selected: 'none' }, async (page) => {
      const first = (await rowBoxes(page)).drawn;
      assert.ok(first >= 50 && first < 300, 'a first batch, not the whole list');
      const scrolls = await page.evaluate(() => {
        const list = document.querySelector('.crafting-browser-list');
        list.scrollTop = list.scrollHeight;
        return list.scrollHeight > list.clientHeight;
      });
      assert.ok(scrolls, 'the list is the scroller');
      await page.waitForFunction(
        (count) =>
          document.querySelectorAll('.crafting-browser-list [data-recipe-id]').length > count,
        first
      );
    });
  });

  it('keeps the page padding below a list too short to scroll', async () => {
    await withView({ width: windowFor(1200), count: 12, selected: 'none' }, async (page) => {
      const { page: main, list } = await measure(page, BOXES);
      assert.ok(main.bottom - list.bottom >= 16, 'the list ends inside the padding');
    });
  });
});

describe('crafting view, rendered: one pane at the narrow width', () => {
  // A fractional content box is judged by the query on its exact width, so the script must not
  // round it: 960.3px is still wider than the limit.
  for (const content of [
    CRAFTING_NARROW_MAX + 1,
    CRAFTING_NARROW_MAX + 0.3,
    CRAFTING_NARROW_MAX + 0.5,
  ]) {
    it(`shows the page, the details and the column side by side at ${content}px`, async () => {
      await withView({ width: windowFor(content) }, async (page) => {
        const { column, page: main, pane, browse } = await measure(page, BOXES);
        assert.equal(column.visibility, 'visible');
        assert.equal(main.visibility, 'visible');
        assert.ok(pane.left >= main.right - 1, 'the details sit beside the page');
        assert.equal(browse.display, 'none', 'no Browse button is needed');
        assert.equal(main.inert || column.inert || pane.inert, false);
      });
    });
  }

  it('lets the details replace the page at the width, and the script agrees with the query', async () => {
    await withView({ width: windowFor(CRAFTING_NARROW_MAX) }, async (page) => {
      const { host, column, page: main, pane } = await measure(page, BOXES);
      assert.equal(main.visibility, 'hidden', 'the page steps aside');
      assert.equal(main.inert, true, 'and is out of the keyboard order');
      assert.equal(pane.visibility, 'visible');
      near(pane.left, host.left, 'the details take the whole width');
      assert.equal(column.visibility, 'hidden', 'the column waits as a drawer');
      assert.equal(column.inert, true);
    });
  });

  it('brings the page back when no recipe is open', async () => {
    await withView({ width: windowFor(CRAFTING_NARROW_MAX), selected: 'none' }, async (page) => {
      const { page: main, browse } = await measure(page, BOXES);
      assert.equal(main.visibility, 'visible');
      assert.notEqual(browse.display, 'none', 'Browse opens the column');
    });
  });
});

describe('crafting view, rendered: the drawer', () => {
  for (const content of [700, CRAFTING_NARROW_MAX]) {
    it(`opens over the page at ${content}px, takes the pointer and closes from the scrim`, async () => {
      await withView({ width: windowFor(content), selected: 'none' }, async (page) => {
        // Foundry gives every button a fixed height, which the scrim has to override.
        await page.addStyleTag({ content: '@layer foundry { button { height: 32px; } }' });
        assert.deepEqual(Object.values(await overflow(page)), [false, false, false, false]);
        await page.click('[data-crafting-browse]');
        const { host, column } = await measure(page, BOXES);
        assert.equal(column.visibility, 'visible');
        assert.ok(column.right <= host.right, 'the drawer stays inside the window');
        const hits = await page.evaluate(
          ({ left, top, right, bottom, hostRight }) => {
            const at = (x, y) => document.elementFromPoint(x, y);
            const row = document.querySelector('[data-crafting-page-link="shopping"]');
            const box = row.getBoundingClientRect();
            return {
              row: row.contains(at(box.left + box.width / 2, box.top + box.height / 2)),
              scrim: Boolean(
                at((right + hostRight) / 2, (top + bottom) / 2)?.closest('[data-crafting-scrim]')
              ),
              column: Boolean(at((left + right) / 2, top + 2)?.closest('[data-crafting-column]')),
            };
          },
          { ...column, hostRight: host.right }
        );
        assert.deepEqual(hits, { row: true, scrim: true, column: true });
        assert.deepEqual(Object.values(await overflow(page)), [false, false, false, false]);
        await page.mouse.click((column.right + host.right) / 2, (column.top + column.bottom) / 2);
        const closed = await measure(page, BOXES);
        assert.equal(closed.column.visibility, 'hidden', 'the scrim closed it');
      });
    });
  }

  it('leaves no horizontal overflow at the wide width either', async () => {
    await withView({ width: windowFor(1280) }, async (page) => {
      assert.deepEqual(Object.values(await overflow(page)), [false, false, false, false]);
    });
  });
});
