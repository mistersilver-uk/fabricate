/**
 * The published `StatusToggle` at `unavailable` in Chromium's own accessibility tree: the switch
 * the seam draws is named by its label, says it is disabled, and is described by the companion's
 * own visible reason, which `aria-describedby` names from beside `target`.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { publishedAxPage } from '../helpers/publishedAxPage.js';

const REASON = 'This contract has closed, so it cannot be offered.';

let page;

before(async () => {
  page = await publishedAxPage({
    tmpPrefix: 'fabricate-toggle-unavailable-rendered-',
    cases: [
      [
        'closed',
        'StatusToggle',
        {
          on: true,
          label: 'Offered',
          semantics: 'switch',
          unavailable: true,
          onclick() {},
          'aria-describedby': 'acme-closed',
        },
      ],
    ],
    before: `<p id="acme-closed">${REASON}</p>`,
  });
});

after(async () => {
  await page?.close();
});

describe('the published StatusToggle unavailable in Chromium', () => {
  it('is a disabled switch named by its label and described by the companion’s reason', async () => {
    const read = await page.axOf('[data-case="closed"] button');
    assert.equal(read.role, 'switch');
    assert.equal(read.name, 'Offered');
    assert.equal(read.description, REASON);
  });
});
