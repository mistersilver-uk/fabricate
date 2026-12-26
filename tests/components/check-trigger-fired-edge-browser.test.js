/**
 * A fired trigger card keeps its accent edge while it is open: the page's stronger edge for the
 * card being edited gives way to the state the rule is in. Chromium computes the cascade over the
 * module sheet, because happy-dom cannot.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { colourOf, staticComponentPage } from '../helpers/staticComponentPage.js';

const card = (name, classes) =>
  `<div data-case="${name}" class="fabricate-rule-row manager-checks-breakage-trigger ${classes}"></div>`;

describe('a fired trigger card', () => {
  let browser;
  let page;

  before(async () => {
    browser = await chromium.launch();
    page = await browser.newPage();
    const hosts = [
      card('open', 'is-expanded'),
      card('fired', 'has-status'),
      card('open-fired', 'is-expanded has-status'),
    ];
    await page.setContent(staticComponentPage([], hosts), { waitUntil: 'load' });
  });

  after(async () => {
    await browser?.close();
  });

  const edge = (name) =>
    page.evaluate(
      (caseName) =>
        getComputedStyle(document.querySelector(`[data-case="${caseName}"]`)).borderTopColor,
      name
    );

  it('keeps the accent edge open, where an open card without a state takes the strong edge', async () => {
    const accent = await colourOf(page, '--fab-accent-border');
    assert.equal(await edge('fired'), accent, 'anti-vacuity: a closed fired card is accented');
    assert.equal(await edge('open-fired'), accent);
    assert.equal(await edge('open'), await colourOf(page, '--fab-border-strong'));
  });
});
