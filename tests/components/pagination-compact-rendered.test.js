/**
 * The published `Pagination`'s `ruled` and a compact pager's range, measured in Chromium on the
 * markup the seam draws, under the module sheet: `ruled: false` takes the top rule off at either
 * density and nothing else, and a compact pager short of room shortens its
 * range to 60px on one row, and only below that wraps the controls under it.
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
const COMPACT = Object.freeze({ ...PAGER, density: 'compact' });

const CASES = Object.freeze([
  ['ruled', 'Pagination', COMPACT],
  ['unruled', 'Pagination', { ...COMPACT, ruled: false }],
  ['default-unruled', 'Pagination', { ...PAGER, ruled: false }],
  ['default-ruled', 'Pagination', PAGER],
  ['text-false', 'Pagination', { ...COMPACT, ruled: 'false' }],
  ['zero', 'Pagination', { ...COMPACT, ruled: 0 }],
  ['wide', 'Pagination', COMPACT],
  ['snug', 'Pagination', COMPACT],
  ['narrow', 'Pagination', COMPACT],
  ['tight', 'Pagination', COMPACT],
]);

let page;

before(async () => {
  page = await publishedAxPage({
    tmpPrefix: 'fabricate-pagination-compact-rendered-',
    cases: CASES,
    css: '[data-case="wide"]{width:700px}[data-case="snug"]{width:320px}[data-case="narrow"]{width:240px}[data-case="tight"]{width:150px}',
  });
});

after(async () => {
  await page?.close();
});

const measure = (id) =>
  page.tab.evaluate((caseId) => {
    const root = document.querySelector(`[data-case="${caseId}"] .fabricate-pagination`);
    const box = (selector) => {
      const node = root.querySelector(selector);
      const rect = node.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, node };
    };
    const summary = box('[data-pagination-summary]');
    const rootRect = root.getBoundingClientRect();
    return {
      rule: getComputedStyle(root).borderTopWidth,
      summaryClipped: summary.node.scrollWidth > summary.node.clientWidth,
      summaryWidth: summary.right - summary.left,
      rootScrollOverflow: root.scrollWidth - root.clientWidth,
      overflowsRight: ['.manager-pagination-nav', '.manager-pagination-size'].some(
        (selector) => box(selector).right > rootRect.right + 0.5
      ),
      sameRow: ['.manager-pagination-nav', '.manager-pagination-size'].every(
        (selector) => Math.abs(box(selector).top - summary.top) < 12
      ),
    };
  }, id);

describe('the published Pagination’s top rule in Chromium', () => {
  it('draws the rule by default at either density', async () => {
    assert.equal((await measure('ruled')).rule, '1px');
    assert.equal((await measure('default-ruled')).rule, '1px');
    for (const id of ['text-false', 'zero']) assert.equal((await measure(id)).rule, '1px', id);
  });

  it('draws none under ruled: false, at either density', async () => {
    assert.equal((await measure('unruled')).rule, '0px');
    assert.equal((await measure('default-unruled')).rule, '0px');
  });
});

describe('a compact published Pagination’s range in Chromium', () => {
  it('stays on one row with its range whole when there is room', async () => {
    const wide = await measure('wide');
    assert.ok(wide.sameRow, 'one row');
    assert.ok(!wide.summaryClipped, 'range whole');
  });

  it('stays on one row, its range shortened, while the range keeps 60px', async () => {
    const snug = await measure('snug');
    assert.ok(snug.sameRow, 'one row');
    assert.ok(snug.summaryClipped, 'range shortened');
    assert.ok(snug.summaryWidth >= 60, `the range keeps ${snug.summaryWidth}px`);
  });

  it('keeps its range whole and wraps the controls under it when narrow', async () => {
    for (const id of ['narrow', 'tight']) {
      const narrow = await measure(id);
      assert.ok(narrow.summaryWidth > 40, `${id}: the range is drawn`);
      assert.ok(!narrow.summaryClipped, `${id}: the range is not truncated`);
      assert.ok(!narrow.sameRow, `${id}: the controls wrapped`);
      assert.ok(!narrow.overflowsRight, `${id}: nothing spills past the pager`);
    }
  });
});
