/**
 * The published `Select`'s `icon`, read in Chromium on the markup the seam draws, under the module
 * sheet: the glyph is drawn, hidden from the accessibility tree, before the label in the closed
 * trigger at each size, and a blank or absent `icon` draws none.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { publishedAxPage } from '../helpers/publishedAxPage.js';

const BASE = Object.freeze({
  options: [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
  ],
  value: 'a',
  ariaLabel: 'Greek letter',
  onChange() {},
});
const SIZES = Object.freeze(['form', 'inline', 'toolbar']);
const CASES = Object.freeze([
  ...SIZES.map((size) => [size, 'Select', { ...BASE, size, icon: 'fas fa-gem' }]),
  ['blank', 'Select', { ...BASE, icon: '' }],
  ['absent', 'Select', BASE],
]);

let page;

before(async () => {
  page = await publishedAxPage({ tmpPrefix: 'fabricate-select-icon-rendered-', cases: CASES });
});

after(async () => {
  await page?.close();
});

const glyphOf = (id) =>
  page.tab.evaluate((caseId) => {
    const trigger = document.querySelector(`[data-case="${caseId}"] button`);
    const glyph = trigger.querySelector('i.fa-gem');
    if (!glyph) return null;
    const label = trigger.textContent.trim();
    const words = [...trigger.querySelectorAll('*')].find(
      (node) => node.children.length === 0 && node.textContent.trim() === label
    );
    return {
      hidden: glyph.getAttribute('aria-hidden'),
      before: Boolean(glyph.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING),
      label,
    };
  }, id);

describe('the published Select’s trigger icon in Chromium', () => {
  for (const size of SIZES) {
    it(`draws the glyph, hidden, before the label at ${size}`, async () => {
      const glyph = await glyphOf(size);
      assert.ok(glyph, 'the glyph is drawn');
      assert.equal(glyph.hidden, 'true');
      assert.equal(glyph.label, 'Alpha');
      assert.ok(glyph.before, 'it leads the label');
    });
  }

  it('draws none for a blank or absent icon', async () => {
    assert.equal(await glyphOf('blank'), null);
    assert.equal(await glyphOf('absent'), null);
  });
});
