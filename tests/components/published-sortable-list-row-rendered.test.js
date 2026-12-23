/**
 * The published `SortableList` `row` slot in Chromium, mounted through the page-session seam by
 * `tests/fixtures/sortable-list-row/mount.js` under a Vite dev server, with a name field, a
 * duration field and a line of text in each row: at 1280px the companion's parts, the ordinal, the
 * moves and the delete share one line; at 480px the line wraps and the grip, the moves and the
 * delete stay inside the row where a pointer reaches them; real keys and the pointer in the
 * fields never move a row, while the grip's keys do, and focus lands on the moved row's grip.
 * Limit: no screen reader is run, so the announcement is read from its live region.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createViteFixtureServer } from '../helpers/vite-fixture-server.js';

const server = createViteFixtureServer({ styleMountPrefix: '/@sortable-list-row-styles/' });

before(() => server.start());
after(() => server.stop());

async function inFixture(query, body, viewport = { width: 1280, height: 800 }) {
  const page = await server.newPage({ viewport });
  const errors = [];
  page.on('pageerror', (error) => {
    errors.push(String(error));
  });
  try {
    await page.goto(server.url(`/tests/fixtures/sortable-list-row/index.html?${query}`));
    await page.waitForFunction(() => globalThis.__rowsReady === true);
    const answer = await body(page);
    assert.deepEqual(errors, [], 'no page error');
    return answer;
  } finally {
    await page.close();
  }
}

const reorders = (page) => page.evaluate(() => [...globalThis.__rows.reorders]);
const toggles = (page) => page.evaluate(() => [...globalThis.__rows.toggles]);
const order = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-sortable-ordinal]')].map(
      (node) => node.dataset.sortableOrdinal
    )
  );

/** What one row draws: each part's box against the line's, and whether a press at its centre reaches it. */
const readRow = (page, id) =>
  page.evaluate((rowId) => {
    const row = document.querySelector(`[data-sortable-grip="${rowId}"]`).closest('li');
    const rowBox = row.getBoundingClientRect();
    const parts = {
      grip: `[data-sortable-grip="${rowId}"]`,
      ordinal: `[data-sortable-ordinal="${rowId}"]`,
      name: '.fixture-name',
      time: '.fixture-time',
      up: '[data-sortable-move="up"]',
      down: '[data-sortable-move="down"]',
      rocker: '.fabricate-sortable-list-rocker',
      remove: `[data-sortable-remove="${rowId}"]`,
    };
    const read = {};
    for (const [part, selector] of Object.entries(parts)) {
      const node = row.querySelector(selector);
      const box = node.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      read[part] = {
        mid: box.top + box.height / 2,
        fromEnd: rowBox.right - box.right,
        inside: box.left >= rowBox.left && box.right <= rowBox.right && box.bottom <= rowBox.bottom,
        reached: Boolean(hit && node.contains(hit)),
      };
    }
    return { read, height: rowBox.height };
  }, id);

describe('the published SortableList row slot at 1280px', () => {
  it('draws the ordinal, the fields, the moves and the delete on one line', () =>
    inFixture('', async (page) => {
      const { read } = await readRow(page, 'cast');
      const { up: _up, down: _down, ...single } = read;
      const mids = Object.values(single).map(({ mid }) => Math.round(mid));
      assert.ok(Math.max(...mids) - Math.min(...mids) <= 12, 'one line of controls');
      for (const [part, { inside, reached }] of Object.entries(read)) {
        assert.ok(inside && reached, `${part} is inside the row and reached by a press`);
      }
    }));
});

describe('the published SortableList row slot at 480px', () => {
  const viewport = { width: 480, height: 800 };

  it('wraps the line and keeps the grip, the moves and the delete inside the row, reached by a press', () =>
    inFixture(
      '',
      async (page) => {
        const wide = await server.newPage({ viewport: { width: 1280, height: 800 } });
        await wide.goto(server.url('/tests/fixtures/sortable-list-row/index.html'));
        await wide.waitForFunction(() => globalThis.__rowsReady === true);
        const oneLine = (await readRow(wide, 'cast')).height;
        await wide.close();
        const { read, height } = await readRow(page, 'cast');
        assert.ok(height > oneLine + 10, 'the narrow row is taller: its line wrapped');
        for (const [part, { inside, reached }] of Object.entries(read)) {
          assert.ok(inside && reached, `${part} is inside the row and reached by a press`);
        }
        assert.ok(read.rocker.mid > read.name.mid + 10, 'the moves are on the second line');
        assert.ok(
          read.remove.fromEnd < 20,
          `the delete is ${read.remove.fromEnd}px from the row's end`
        );
        const width = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(width <= 480, 'the page does not scroll sideways');
      },
      viewport
    ));
});

describe('the keys and the pointer in the published SortableList row slot', () => {
  it('type in a field, press Space, Enter and the arrows there, and move or toggle no row', () =>
    inFixture('', async (page) => {
      await page.focus('[aria-label="Name of Cast"]');
      await page.keyboard.press('End');
      await page.keyboard.type(' now');
      for (const key of ['ArrowUp', 'ArrowDown', 'Space', 'Enter', 'Home']) {
        await page.keyboard.press(key);
      }
      assert.equal(
        await page.inputValue('[aria-label="Name of Cast"]'),
        'Cast now ',
        'the field took the typing and the Space, and nothing else'
      );
      assert.deepEqual([await reorders(page), await toggles(page)], [[], []]);
      assert.deepEqual(await order(page), ['prep', 'cast', 'cure']);
    }));

  it('select a field’s text by dragging across it and over the next row, and move no row', () =>
    inFixture('', async (page) => {
      const from = await page.locator('[aria-label="Name of Cast"]').boundingBox();
      const to = await page.locator('[aria-label="Name of Cure"]').boundingBox();
      await page.mouse.move(from.x + 20, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(to.x + 60, to.y + to.height / 2, { steps: 8 });
      await page.mouse.up();
      assert.deepEqual(await reorders(page), []);
      assert.deepEqual(await order(page), ['prep', 'cast', 'cure']);
    }));

  it('leave text dropped on a field to the field, and claim only a row lifted by its grip', () =>
    inFixture('', async (page) => {
      const claimed = await page.evaluate(() => {
        const field = document.querySelector('[aria-label="Name of Cast"]');
        const grip = document.querySelector('[data-sortable-grip="cure"]');
        const fire = (node, type) => {
          const event = new DragEvent(type, {
            bubbles: true,
            cancelable: true,
            dataTransfer: new DataTransfer(),
          });
          node.dispatchEvent(event);
          return event.defaultPrevented;
        };
        const text = [fire(field, 'dragover'), fire(field, 'drop')];
        fire(grip, 'dragstart');
        return { text, row: [fire(field, 'dragover'), fire(field, 'drop')] };
      });
      assert.deepEqual(claimed, { text: [false, false], row: [true, true] });
      assert.deepEqual(await reorders(page), [[2, 1]]);
    }));

  it('still move a row by the grip’s arrow key, announce it by its label, and focus its grip', () =>
    inFixture('', async (page) => {
      await page.focus('[data-sortable-grip="cast"]');
      await page.keyboard.press('ArrowUp');
      await page.waitForFunction(
        () => document.querySelector('[data-sortable-list-status]').textContent !== ''
      );
      assert.deepEqual(await reorders(page), [[1, 0]]);
      assert.deepEqual(await order(page), ['cast', 'prep', 'cure']);
      assert.ok(
        (await page.textContent('[data-sortable-list-status]')).includes('Cast'),
        'the sentence names the item by its label'
      );
      assert.equal(
        await page.evaluate(() => document.activeElement?.dataset.sortableGrip),
        'cast',
        'focus is on the moved row’s grip'
      );
    }));

  it('still move a row by a rocker press, and draw the row slot with alwaysOpen and a body', () =>
    inFixture('open=1', async (page) => {
      await page.click(
        '[data-sortable-grip="cure"] >> xpath=ancestor::li >> [data-sortable-move="up"]'
      );
      assert.deepEqual(await reorders(page), [[2, 1]]);
      assert.equal(await page.locator('.fabricate-sortable-list-body:visible').count(), 3);
      assert.equal(await page.locator('.fixture-name').count(), 3);
    }));
});
