/**
 * The published `InspectorCard`'s `ariaLabel` in Chromium's own accessibility tree: a card with no
 * visible title is a region named by it, a card with a title is named by nothing the label says
 * (the title's heading stays the only name the card has), and a blank label names no region.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';

const { mountEntry } = publishedEntrySeam('fab-card-label-rendered-');
const CASES = Object.freeze({
  named: { ariaLabel: 'Standing', children: true },
  titled: { ariaLabel: 'Standing', title: 'Ashen Company', children: true },
  blank: { ariaLabel: ' '.repeat(3), children: true },
  bare: { children: true },
});

describe('the published InspectorCard ariaLabel, in the accessibility tree', () => {
  let browser;
  let tab;

  before(async () => {
    const hosts = [];
    for (const [id, props] of Object.entries(CASES)) {
      const { target, handle } = mountEntry('InspectorCard', props);
      await settle();
      if (props.children) handle.slot('children').innerHTML = '<p>Body</p>';
      hosts.push(`<div data-case="${id}">${target.innerHTML}</div>`);
      handle.destroy();
    }
    browser = await chromium.launch();
    tab = await browser.newPage({ viewport: { width: 480, height: 900 } });
    await tab.setContent(
      `${renderedPageHead(['Kicker'])}<body class="game"><div class="fabricate fabricate-app">${hosts.join('')}</div></body></html>`,
      { waitUntil: 'load' }
    );
  });

  after(async () => {
    await browser?.close();
  });

  const regions = (id) => tab.locator(`[data-case="${id}"]`).getByRole('region').count();

  it('names a card with no title as a region', async () => {
    assert.equal(await regions('named'), 1);
    assert.equal(
      await tab.locator('[data-case="named"]').getByRole('region', { name: 'Standing' }).count(),
      1
    );
  });

  it('never lets the label override a visible title, so the card is no region it names', async () => {
    assert.equal(
      await tab.locator('[data-case="titled"]').getByRole('region', { name: 'Standing' }).count(),
      0
    );
    assert.equal(await tab.locator('[data-case="titled"] [aria-label]').count(), 0);
    assert.equal(
      await tab
        .locator('[data-case="titled"]')
        .getByRole('heading', { name: 'Ashen Company' })
        .count(),
      1
    );
  });

  for (const id of ['blank', 'bare']) {
    it(`names no region for ${id}`, async () => {
      assert.equal(await regions(id), 0);
    });
  }
});
