/**
 * The published `SearchField`'s `countSpokenLabel`: beside a short visible count, such as "1/9",
 * the status region holds the spoken form, such as "1 of 9 characters", as visually hidden text,
 * and hides the short one from assistive technology, so a screen reader hears one sentence and the
 * eye sees the short count. Without a count, or with a blank spoken form, the region is drawn as
 * before. Chromium measures that the spoken form takes no room and the short count is shown.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { chromium } from 'playwright';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';

const { ui, mountEntry } = publishedEntrySeam('fabricate-published-search-spoken-');
const NAMED = Object.freeze({ ariaLabel: 'Search characters', placeholder: 'Name' });
const SPOKEN = '1 of 9 characters';

/** A search field mounted with `props`: its handle and its count region. */
function mountSearch(props = {}) {
  const { target, handle } = mountEntry('SearchField', { ...NAMED, ...props });
  return { target, handle, region: () => target.querySelector('.fabricate-search-count') };
}

/** The region's children as `tag[aria-hidden]` and their text. */
const partsOf = (region) =>
  [...region.children].map((node) => [
    node.getAttribute('aria-hidden') === 'true' ? 'hidden' : node.className,
    node.textContent,
  ]);

describe('the published SearchField countSpokenLabel', () => {
  it('describes it as an optional data key after countLabel', () => {
    const { props } = ui().describe('SearchField');
    const keys = Object.keys(props);
    assert.equal(keys.indexOf('countSpokenLabel'), keys.indexOf('countLabel') + 1);
    assert.deepEqual(props.countSpokenLabel, { kind: 'data', required: false });
  });

  it('speaks the long form in the status region, the short one shown and hidden from it', async () => {
    const { handle, region } = mountSearch({ countLabel: '1/9', countSpokenLabel: SPOKEN });
    await settle();
    assert.equal(region().getAttribute('role'), 'status');
    assert.deepEqual(partsOf(region()), [
      ['hidden', '1/9'],
      ['fabricate-search-count-spoken', SPOKEN],
    ]);
    handle.destroy();
  });

  it('writes the next spoken form into the same region on an update', async () => {
    const { handle, region } = mountSearch({ countLabel: '1/9', countSpokenLabel: SPOKEN });
    await settle();
    const drawn = region();
    const next = { ...NAMED, countLabel: '3/9', countSpokenLabel: '3 of 9 characters' };
    assert.equal(handle.update(next), true);
    await settle();
    assert.ok(region() === drawn, 'the same region');
    assert.deepEqual(partsOf(drawn), [
      ['hidden', '3/9'],
      ['fabricate-search-count-spoken', '3 of 9 characters'],
    ]);
    handle.destroy();
  });

  for (const [what, props] of [
    ['a count with no spoken form', { countLabel: '1/9' }],
    ['a blank spoken form', { countLabel: '1/9', countSpokenLabel: '  ' }],
  ]) {
    it(`draws the count as before for ${what}`, async () => {
      const { handle, region } = mountSearch(props);
      await settle();
      const added = region().querySelector('[aria-hidden], .fabricate-search-count-spoken');
      assert.equal(added, null, 'nothing hidden and nothing added');
      assert.equal(region().textContent, '1/9');
      handle.destroy();
    });
  }

  it('draws nothing for a spoken form with no count', async () => {
    const { handle, region } = mountSearch({ countSpokenLabel: SPOKEN });
    await settle();
    assert.equal(region().textContent, '', 'the region stays empty');
    handle.destroy();
  });

  it('shows the short count and gives the spoken form no room, in Chromium', async () => {
    const { target, handle } = mountSearch({ countLabel: '1/9', countSpokenLabel: SPOKEN });
    await settle();
    const markup = target.innerHTML;
    handle.destroy();
    const browser = await chromium.launch();
    try {
      const tab = await browser.newPage({ viewport: { width: 640, height: 300 } });
      // No Fabricate root: the published field draws alike under a companion's own.
      await tab.setContent(
        `${renderedPageHead([])}<body class="game"><div style="display:flex;width:320px">` +
          `${markup}</div></body></html>`
      );
      const read = await tab.evaluate(() => {
        const region = document.querySelector('.fabricate-search-count');
        const [shown, spoken] = region.children;
        const box = spoken.getBoundingClientRect();
        return {
          shown: shown.getBoundingClientRect().width > 0,
          spoken: [box.width, box.height, getComputedStyle(spoken).position],
          region: Math.round(region.getBoundingClientRect().width),
          shownWidth: Math.round(shown.getBoundingClientRect().width),
        };
      });
      assert.ok(read.shown, 'the short count is drawn');
      assert.deepEqual(read.spoken, [1, 1, 'absolute'], 'the spoken form takes no room');
      assert.equal(read.region, read.shownWidth, 'the region is as wide as the short count');
      // Visually hidden: the page paints the same pixels with the spoken form and without it.
      const withSpoken = await tab.screenshot();
      await tab.evaluate(() => {
        const spoken = document.querySelector('.fabricate-search-count-spoken');
        spoken.style.visibility = 'hidden';
      });
      const without = await tab.screenshot();
      assert.equal(withSpoken.equals(without), true, 'the spoken form paints nothing');
    } finally {
      await browser.close();
    }
  });
});
