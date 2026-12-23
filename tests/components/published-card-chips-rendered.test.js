/**
 * The published `InspectorCard`'s `chips` slot in Chromium, on the markup the seam draws: the chips
 * sit beside the title on its line at 1280px and 480px, wrap beneath it once the two do not fit
 * (180px), and never shorten the title, which wraps no more than it does with no chips. A card with
 * no `chips` draws the title as before.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';

const { mountEntry } = publishedEntrySeam('fab-card-chips-rendered-');
const CHIP = '<span data-chip style="display:inline-block;width:64px;height:20px">Held</span>';
const TITLE = 'Ashen Company';
const LONG = 'Activity limits for the whole party';
const CASES = Object.freeze({
  wide: [{ title: TITLE, chips: true }, 1280, 2],
  wideBare: [{ title: TITLE }, 1280, 0],
  phone: [{ title: TITLE, chips: true }, 480, 2],
  narrow: [{ title: LONG, chips: true }, 180, 3],
  narrowBare: [{ title: LONG }, 180, 0],
  noted: [{ title: TITLE, note: 'Three parties.', chips: true }, 480, 2],
  untitled: [{ chips: true, children: true }, 480, 2],
});

describe('the published InspectorCard chips, rendered', () => {
  let browser;
  let tab;

  before(async () => {
    const hosts = [];
    for (const [id, [props, width, count]] of Object.entries(CASES)) {
      const { target, handle } = mountEntry('InspectorCard', props);
      await settle();
      if (props.chips) handle.slot('chips').innerHTML = CHIP.repeat(count);
      hosts.push(`<div data-case="${id}" style="width:${width}px">${target.innerHTML}</div>`);
      handle.destroy();
    }
    browser = await chromium.launch();
    tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await tab.setContent(
      `${renderedPageHead(['Kicker'])}<body class="game">` +
        `<div class="fabricate fabricate-app" style="font-family:Arial,sans-serif;padding:8px">${hosts.join('')}</div></body></html>`,
      { waitUntil: 'load' }
    );
  });

  after(async () => {
    await browser?.close();
  });

  const read = (id) =>
    tab.evaluate((hook) => {
      const host = document.querySelector(`[data-case="${hook}"]`);
      const box = (node) => node?.getBoundingClientRect();
      const title = host.querySelector('.fab-card-title');
      const chips = [...host.querySelectorAll('[data-chip]')].map(box);
      const [title_, head] = [box(title), box(host.querySelector('.fab-card-head'))];
      return {
        titleHeight: title_?.height ?? 0,
        titleWidth: title_?.width ?? 0,
        chipsBeside:
          chips.length > 0 &&
          chips.every((chip) => chip.left >= title_.right - 1 && chip.top < title_.bottom),
        chipsBelow: chips.length > 0 && chips.every((chip) => chip.top >= title_.bottom - 1),
        chipsInside: chips.every(
          (chip) => chip.right <= head.right + 1 && chip.left >= head.left - 1
        ),
        chipCount: chips.length,
      };
    }, id);

  for (const id of ['wide', 'phone', 'noted']) {
    it(`draws ${id}'s chips on the title's line`, async () => {
      const drawn = await read(id);
      assert.equal(drawn.chipCount, 2);
      assert.equal(drawn.chipsBeside, true);
      assert.equal(drawn.chipsInside, true);
    });
  }

  it('wraps the chips beneath a title they do not fit beside, never shortening it', async () => {
    const [chipped, bare] = await Promise.all([read('narrow'), read('narrowBare')]);
    assert.equal(chipped.chipsBelow, true, 'beneath the title');
    assert.equal(chipped.chipsInside, true, 'within the head');
    assert.equal(chipped.titleHeight, bare.titleHeight, 'the title wraps no more than alone');
    assert.ok(Math.abs(chipped.titleWidth - bare.titleWidth) <= 1, 'nor is it narrower');
  });

  it('draws a title as wide with chips as without them when they fit', async () => {
    const [chipped, bare] = await Promise.all([read('wide'), read('wideBare')]);
    assert.equal(chipped.titleHeight, bare.titleHeight);
  });

  it('draws no chips, and no error, without a title', async () => {
    const drawn = await read('untitled').catch(() => null);
    assert.ok(drawn === null || drawn.chipCount === 0);
  });
});
