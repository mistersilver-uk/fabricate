/**
 * The published `StatusToggle` at `unavailable` keeps its Tab stop, so its keyboard ring must keep
 * its full strength: the disabled face dims the track and the reading, never the button, whose
 * `opacity` would dim the ring drawn on it. Read off the pixels Chromium paints 3px outside the
 * focused button, in the accent, at full strength, beside a pressable switch's.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { publishedAxPage } from '../helpers/publishedAxPage.js';

const SWITCH = Object.freeze({ on: true, label: 'Offered', semantics: 'switch', onclick() {} });

let page;

before(async () => {
  page = await publishedAxPage({
    tmpPrefix: 'fabricate-toggle-unavailable-ring-',
    cases: [
      ['pressable', 'StatusToggle', SWITCH],
      ['closed', 'StatusToggle', { ...SWITCH, unavailable: true }],
    ],
    css: '[data-case]{padding:16px;background:var(--fab-bg-1)}',
  });
});

after(async () => {
  await page?.close();
});

/** The accent, the pixel 3px left of the focused button, and the button's and track's opacity. */
async function ringOf(name) {
  const selector = `[data-case="${name}"] button`;
  await page.tab.focus(selector);
  // eslint-disable-next-line unicorn/prefer-uint8array-base64 -- Node 22 has no Uint8Array#toBase64.
  const shot = (await page.tab.screenshot()).toString('base64');
  return page.tab.evaluate(
    async ([data, at]) => {
      const button = document.querySelector(at);
      const { left, top, bottom } = button.getBoundingClientRect();
      const canvas = document.createElement('canvas');
      canvas.width = innerWidth;
      canvas.height = innerHeight;
      const drawing = canvas.getContext('2d', { willReadFrequently: true });
      const pixel = (x, y) => [...drawing.getImageData(Math.floor(x), Math.floor(y), 1, 1).data];
      drawing.fillStyle = getComputedStyle(button).getPropertyValue('--fab-accent').trim();
      drawing.fillRect(0, 0, 1, 1);
      const accent = pixel(0, 0);
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      drawing.drawImage(image, 0, 0);
      return {
        visible: button.matches(':focus-visible'),
        accent,
        ring: pixel(left - 3, (top + bottom) / 2),
        opacity: getComputedStyle(button).opacity,
        track: getComputedStyle(button.querySelector('.manager-status-toggle-track')).opacity,
      };
    },
    [shot, selector]
  );
}

describe('the unavailable switch’s keyboard ring', () => {
  for (const name of ['pressable', 'closed']) {
    it(`is the accent at full strength on the ${name} switch`, async () => {
      const read = await ringOf(name);
      assert.equal(read.visible, true);
      assert.deepEqual(read.ring, read.accent, 'the ring is painted at full strength');
      assert.equal(read.opacity, '1', 'the button itself is never dimmed');
    });
  }

  it('dims the closed switch’s track instead', async () => {
    const read = await ringOf('closed');
    assert.equal(read.track, '0.45');
  });
});
