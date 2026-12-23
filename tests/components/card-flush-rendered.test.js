/**
 * The published `InspectorCard`'s `flush` with `fill`, in Chromium, on the markup the seam draws:
 * a list's card whose divided `LogList` runs to the card's edges in a body that scrolls, and whose
 * compact `Pagination` at its `edge`, mounted in the footer, closes the card at its foot with its
 * own rule across the card's whole width, the footer adding neither a second rule nor an inset.
 * Measured with a few rows, which leave the pager at the foot, and with enough to scroll.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';

const { ui, freshTarget } = publishedEntrySeam('fab-card-flush-rendered-');
const PANE = { width: 360, height: 420 };

const entries = (count) =>
  Array.from({ length: count }, (_, at) => ({
    key: `run-${at}`,
    text: `Charcoal for the Forge ${at + 1}`,
    sub: 'Odo Fenwick',
    when: `Day ${at + 1}`,
    icon: 'fa-circle-check',
    ink: 'success',
  }));

const pager = (total) => ({
  totalCount: total,
  pageSize: 25,
  pageSizeOptions: [10, 25, 50],
  ariaLabel: 'History pages',
  navLabel: 'History page navigation',
  previousLabel: 'Previous history page',
  nextLabel: 'Next history page',
  perPageLabel: 'Per page',
  rangeTemplate: '{first}–{last} of {total} entries',
  pageTemplate: 'Page {page} of {total}',
  density: 'compact',
  edge: true,
  persistent: true,
  onPageChange() {},
  onPageSizeChange() {},
});

/** The seam's card holding `count` divided rows over an edge pager, as markup. */
async function drawnCard(count, cardProps = {}, pagerProps = {}) {
  const target = freshTarget();
  const card = ui().mount('InspectorCard', {
    target,
    props: {
      fill: true,
      flush: true,
      bodyLabel: 'Ended work',
      children: true,
      footer: true,
      ...cardProps,
    },
  });
  await settle();
  const list = ui().mount('LogList', {
    target: card.slot('children'),
    props: { ariaLabel: 'Ended work', entries: entries(count), layout: 'divided' },
  });
  const bar = ui().mount('Pagination', {
    target: card.slot('footer'),
    props: { ...pager(count), ...pagerProps },
  });
  await settle();
  const markup = target.innerHTML;
  for (const handle of [bar, list, card]) handle.destroy();
  return markup;
}

describe('InspectorCard flush and fill, rendered', () => {
  let browser;
  let tab;

  before(async () => {
    const cells = [];
    for (const [name, count] of [
      ['few', 3],
      ['many', 40],
    ]) {
      cells.push(
        `<div data-case="${name}" style="display:grid;grid-template-rows:minmax(0,1fr);` +
          `width:${PANE.width}px;height:${PANE.height}px;margin-bottom:8px">` +
          `${await drawnCard(count)}</div>`
      );
    }
    const titled = await drawnCard(3, { title: 'History' });
    const plain = await drawnCard(3, { fill: false, flush: false });
    cells.push(`<div data-case="titled">${titled}</div>`, `<div data-case="plain">${plain}</div>`);
    // `flush` takes the literal `true` alone; a footer with no edge pager keeps its own inset.
    for (const [name, flush] of [
      ['stringy', 'true'],
      ['one', 1],
    ]) {
      cells.push(`<div data-case="${name}">${await drawnCard(3, { fill: false, flush })}</div>`);
    }
    const inset = await drawnCard(3, { fill: false }, { edge: false });
    cells.push(`<div data-case="inset">${inset}</div>`);
    browser = await chromium.launch();
    tab = await browser.newPage({ viewport: { width: 900, height: 1400 } });
    await tab.setContent(
      `${renderedPageHead(['LogList', 'Medallion', 'Chip', 'Kicker'])}<body class="game">` +
        `<div class="fabricate fabricate-app" style="font-family:Arial,sans-serif">` +
        `${cells.join('')}</div></body></html>`,
      { waitUntil: 'load' }
    );
  });

  after(async () => {
    await browser?.close();
  });

  const read = (name) =>
    tab.evaluate((key) => {
      const pane = document.querySelector(`[data-case="${key}"]`);
      const card = pane.querySelector('.fabricate-card');
      const box = (node) => node.getBoundingClientRect();
      const body = card.querySelector(':scope > .fab-card-body');
      const footer = card.querySelector(':scope > .fab-card-footer');
      const bar = card.querySelector('.fabricate-pagination');
      const rows = [...card.querySelectorAll('.fab-log-list-entry')];
      const inner = (node) => {
        const style = getComputedStyle(node);
        const rect = box(node);
        return {
          left: rect.left + parseFloat(style.borderLeftWidth),
          right: rect.right - parseFloat(style.borderRightWidth),
          bottom: rect.bottom - parseFloat(style.borderBottomWidth),
        };
      };
      const edge = inner(card);
      const footerStyle = getComputedStyle(footer);
      return {
        pane: box(pane).height,
        card: box(card).height,
        rowsToEdges: rows.every(
          (row) =>
            Math.abs(box(row).left - edge.left) < 0.5 && Math.abs(box(row).right - edge.right) < 0.5
        ),
        barToEdges:
          Math.abs(box(bar).left - edge.left) < 0.5 && Math.abs(box(bar).right - edge.right) < 0.5,
        barAtFoot: Math.abs(box(bar).bottom - edge.bottom) < 0.5,
        barRule: getComputedStyle(bar).borderTopWidth,
        barInset: [getComputedStyle(bar).paddingLeft, getComputedStyle(bar).paddingRight],
        footerRule: footerStyle.borderTopWidth,
        footerPadding: footerStyle.padding,
        bodyScrolls: body.scrollHeight > body.clientHeight + 1,
        bodyOverflow: getComputedStyle(body).overflowY,
        bodyMeetsBar: Math.abs(box(body).bottom - box(bar).top) < 0.5,
        lastRowInside: box(rows.at(-1)).bottom <= box(bar).top + 0.5,
      };
    }, name);

  for (const [name, scrolls] of [
    ['few', false],
    ['many', true],
  ]) {
    it(`runs the ${name} rows and the edge pager to the card's edges`, async () => {
      const at = await read(name);
      assert.equal(Math.round(at.card), at.pane, 'the card fills its pane');
      assert.ok(at.rowsToEdges, 'each row runs to the card’s inner edges');
      assert.ok(at.barToEdges, 'the pager runs to the card’s inner edges');
      assert.ok(at.barAtFoot, 'the pager sits at the card’s foot');
      assert.equal(at.barRule, '1px', 'the pager draws the one rule');
      assert.equal(at.footerRule, '0px', 'the footer draws no second rule');
      assert.equal(at.footerPadding, '0px', 'and no inset of its own');
      assert.deepEqual(at.barInset, ['12px', '12px'], 'the pager insets its own content 12px');
      assert.ok(at.bodyMeetsBar, 'the rows’ box meets the pager');
      assert.equal(at.bodyScrolls, scrolls, `the rows ${scrolls ? '' : 'do not '}scroll`);
      if (!scrolls) assert.ok(at.lastRowInside, 'a short page ends above the pager');
    });
  }

  it('draws the scrolling body’s ring inside the card, where a flush card has no padding', async () => {
    // The component writes the stop while the body overflows (`published-card-fill-mounted.test.js`).
    await tab.evaluate(() =>
      document.querySelector('[data-case="many"] .fab-card-body').setAttribute('tabindex', '0')
    );
    await tab.focus('[data-case="many"] .fab-card-body');
    const ring = await tab.evaluate(() => {
      const style = getComputedStyle(document.activeElement);
      return {
        visible: document.activeElement.matches(':focus-visible'),
        ring: [style.outlineStyle, style.outlineWidth, style.outlineOffset].join(' '),
      };
    });
    assert.deepEqual(ring, { visible: true, ring: 'solid 2px -2px' });
  });

  it('insets a flush card’s head and leaves a card that is neither flush nor filled as it was', async () => {
    const [head, padding] = await tab.evaluate(() => [
      getComputedStyle(document.querySelector('[data-case="titled"] .fab-card-head')).padding,
      getComputedStyle(document.querySelector('[data-case="plain"] .fabricate-card')).padding,
    ]);
    assert.equal(head, '16px 16px 8px');
    assert.equal(padding, '16px');
  });

  it('draws the padded card for any flush but the literal true', async () => {
    const paddings = await tab.evaluate(() =>
      ['stringy', 'one'].map(
        (key) =>
          getComputedStyle(document.querySelector(`[data-case="${key}"] .fabricate-card`)).padding
      )
    );
    assert.deepEqual(paddings, ['16px', '16px']);
  });

  it('insets a flush card’s footer that holds no edge pager, under its rule', async () => {
    const footer = await tab.evaluate(() => {
      const style = getComputedStyle(
        document.querySelector('[data-case="inset"] .fab-card-footer')
      );
      return [style.padding, style.borderTopWidth];
    });
    assert.deepEqual(footer, ['12px 16px 16px', '1px']);
  });
});
