/**
 * The published `Pagination`'s `showPage`, measured in Chromium on the markup the seam draws, under
 * the module sheet: a compact bar with more than one page draws "Page 1 of 3" between its arrows, the
 * label gives way to the visually hidden form it had before where the bar is too narrow, the range is
 * always kept, and nothing else draws it.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { publishedAxPage } from '../helpers/publishedAxPage.js';

const PAGER = Object.freeze({
  totalCount: 60,
  pageSize: 25,
  pageSizeOptions: [10, 25, 50],
  ariaLabel: 'Recipe pages',
  navLabel: 'Recipe page navigation',
  previousLabel: 'Previous recipes page',
  nextLabel: 'Next recipes page',
  perPageLabel: 'Per page',
  rangeTemplate: '{first}–{last} of {total} recipes',
  pageTemplate: 'Page {page} of {total}',
  onPageChange() {},
  onPageSizeChange() {},
});
const SHOWN = Object.freeze({ ...PAGER, density: 'compact', showPage: true });
const NO_SIZE = Object.freeze({ ...SHOWN, pageSizeOptions: [25] });

const CASES = Object.freeze([
  ['off', 'Pagination', { ...PAGER, density: 'compact' }],
  ['wide', 'Pagination', SHOWN],
  ['window', 'Pagination', SHOWN],
  ['snug', 'Pagination', SHOWN],
  ['narrow', 'Pagination', SHOWN],
  ['no-size', 'Pagination', NO_SIZE],
  ['one-page', 'Pagination', { ...SHOWN, totalCount: 10 }],
  ['persistent-one-page', 'Pagination', { ...SHOWN, totalCount: 10, persistent: true }],
  ['default', 'Pagination', { ...PAGER, showPage: true }],
  ['text-true', 'Pagination', { ...PAGER, density: 'compact', showPage: 'true' }],
  ['no-size-narrow', 'Pagination', NO_SIZE],
]);

let page;

before(async () => {
  page = await publishedAxPage({
    tmpPrefix: 'fabricate-pagination-page-label-',
    cases: CASES,
    css:
      '[data-case="wide"]{width:700px}[data-case="window"]{width:440px}[data-case="snug"]{width:320px}' +
      '[data-case="narrow"]{width:240px}[data-case="no-size"]{width:300px}[data-case="no-size-narrow"]{width:200px}',
  });
});

after(async () => {
  await page?.close();
});

const measure = (id) =>
  page.tab.evaluate((caseId) => {
    const root = document.querySelector(`[data-case="${caseId}"] .fabricate-pagination`);
    const label = root?.querySelector('[data-pagination-page]');
    if (!label) return { drawn: false };
    const rect = (node) => node.getBoundingClientRect();
    const summary = root.querySelector('[data-pagination-summary]');
    const prev = rect(root.querySelector('[data-pagination-prev]'));
    const next = rect(root.querySelector('[data-pagination-next]'));
    const own = rect(label);
    const style = getComputedStyle(label);
    return {
      drawn: own.width > 4 && own.height > 4,
      between: own.left >= prev.right - 0.5 && own.right <= next.left + 0.5,
      sameRow: Math.abs(own.top - prev.top) < 14 && Math.abs(own.top - rect(summary).top) < 14,
      inTree: style.display !== 'none' && style.visibility !== 'hidden',
      text: label.textContent.trim(),
      rangeWhole: summary.scrollWidth <= summary.clientWidth,
      rangeWidth: rect(summary).width,
      rootOverflow: root.scrollWidth - root.clientWidth,
    };
  }, id);

describe('a compact published Pagination’s page label in Chromium', () => {
  it('stays hidden without showPage, as before', async () => {
    const off = await measure('off');
    assert.ok(!off.drawn, 'not drawn');
    assert.ok(off.inTree, 'still in the accessibility tree');
  });

  it('draws between the arrows on one row with the range whole, with room', async () => {
    for (const id of ['wide', 'window']) {
      const shown = await measure(id);
      assert.ok(shown.drawn, `${id}: drawn`);
      assert.ok(shown.between, `${id}: between the arrows`);
      assert.ok(shown.sameRow, `${id}: one row`);
      assert.equal(shown.text, 'Page 1 of 3');
      assert.ok(shown.rangeWhole, `${id}: range whole`);
    }
  });

  it('gives way, still in the accessibility tree, where the bar is too narrow, keeping the range', async () => {
    for (const id of ['snug', 'narrow', 'no-size-narrow']) {
      const gone = await measure(id);
      assert.ok(!gone.drawn, `${id}: not drawn`);
      assert.ok(gone.inTree, `${id}: kept in the tree`);
      assert.equal(gone.text, 'Page 1 of 3');
      assert.ok(gone.rangeWidth > 40, `${id}: range kept at ${gone.rangeWidth}px`);
    }
  });

  it('draws without the per-page control where it fits in less room', async () => {
    const shown = await measure('no-size');
    assert.ok(shown.drawn && shown.between && shown.rangeWhole);
  });

  it('draws only with more than one page, and only for the literal true on a compact bar', async () => {
    for (const id of ['one-page', 'persistent-one-page', 'default', 'text-true']) {
      const result = await measure(id);
      const expected = id === 'default';
      assert.equal(result.drawn, expected, id);
    }
  });

  it('stays drawn in forced colours', async () => {
    await page.tab.emulateMedia({ forcedColors: 'active' });
    try {
      assert.ok((await measure('wide')).drawn);
      assert.ok(!(await measure('narrow')).drawn);
    } finally {
      await page.tab.emulateMedia({ forcedColors: 'none' });
    }
  });
});
