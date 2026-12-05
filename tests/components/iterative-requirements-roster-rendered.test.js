/**
 * The Requirements tab's "Who can attempt it" roster drawn in Chromium: one flush well holds a
 * list reset of its markers, and a single hairline divides each row from the one above it.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';
import { flushSync, mount, unmount } from 'svelte';

import { staticComponentPage } from '../helpers/staticComponentPage.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const TAB = 'src/ui/svelte/apps/manager/recipe/iterative/IterativeRequirementsTab.svelte';
const WELL = 'src/ui/svelte/components/Well.svelte';
const ROWS = ['Ada', 'Bram', 'Cass', 'Dov'].map((name) => ({
  id: name.toLowerCase(),
  name,
  unmet: [],
  controlledBy: [{ id: 'u', name: 'Matthew' }],
}));

describe('the roster list, drawn', () => {
  let browser;
  let page;

  before(async () => {
    const Tab = await managerComponent(TAB);
    const target = document.createElement('div');
    document.body.append(target);
    const view = mount(Tab, {
      target,
      props: {
        recipe: { id: 'r', iterative: {} },
        iterative: { characterPrerequisites: [], attemptRoster: () => ROWS },
      },
    });
    flushSync();
    const markup = target.innerHTML;
    unmount(view);
    target.remove();
    disposeManagerSuite();
    browser = await chromium.launch();
    page = await browser.newPage({ viewport: { width: 900, height: 900 } });
    await page.setContent(
      staticComponentPage([TAB, WELL], [`<div data-case="roster">${markup}</div>`]),
      { waitUntil: 'load' }
    );
  });
  after(async () => {
    await browser?.close();
  });

  it('keeps the well flush at its 1px, radius 9 frame and the list free of markers and padding', async () => {
    const drawn = await page.evaluate(() => {
      const well = getComputedStyle(document.querySelector('[data-iterative-attempt-frame]'));
      const list = getComputedStyle(document.querySelector('[data-iterative-attempt-roster]'));
      return [
        [well.paddingTop, well.paddingLeft, well.borderTopWidth, well.borderTopLeftRadius],
        [list.listStyleType, list.paddingLeft],
      ];
    });
    assert.deepEqual(drawn, [
      ['0px', '0px', '1px', '9px'],
      ['none', '0px'],
    ]);
  });

  it('draws one 1px rule above each row after the first, and none above the first', async () => {
    const rules = await page.$$eval('[data-iterative-attempt-item]', (items) =>
      items.map((item) => getComputedStyle(item).borderTopWidth)
    );
    assert.equal(rules.length, ROWS.length);
    assert.deepEqual(rules, ['0px', '1px', '1px', '1px']);
  });
});
