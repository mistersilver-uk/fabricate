/**
 * The published `ListRow`'s `ariaLabel` in Chromium's own accessibility tree: the open button's
 * content is one native button, so without it the button is named by everything it draws, the
 * name, the badges and the facts, and then described by the facts again. With it the button is
 * named by the label alone, which keeps the visible name, and the facts are said once, as its
 * description.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { publishedAxPage } from '../helpers/publishedAxPage.js';

const ROW = Object.freeze({ name: 'Smithy board', onOpen() {}, badges: true, meta: true });
const SLOTS = Object.freeze({
  badges: '<span>Open</span>',
  meta: '<span>3 crews</span> <span>Day 12</span>',
});
const FACTS = '3 crews Day 12';

let page;

before(async () => {
  page = await publishedAxPage({
    tmpPrefix: 'fabricate-list-row-label-rendered-',
    cases: [
      ['plain', 'ListRow', ROW, SLOTS],
      ['labelled', 'ListRow', { ...ROW, ariaLabel: 'Open the Smithy board' }, SLOTS],
    ],
  });
});

after(async () => {
  await page?.close();
});

describe('the published ListRow ariaLabel in Chromium', () => {
  it('without it, names the button by all it draws and describes it by the facts again', async () => {
    const read = await page.axOf('[data-case="plain"] button');
    assert.ok(read.name.includes('Smithy board') && read.name.includes('Day 12'), read.name);
    assert.equal(read.description, FACTS);
  });

  it('with it, names the button by the label and says the facts once, as the description', async () => {
    const read = await page.axOf('[data-case="labelled"] button');
    assert.equal(read.role, 'button');
    assert.equal(read.name, 'Open the Smithy board');
    assert.equal(read.description, FACTS);
  });
});
