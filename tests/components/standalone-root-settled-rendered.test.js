/**
 * The standalone measurement's `settled` in Chromium: it holds Font Awesome's endless `fa-spin`
 * glyph at its first frame and passes over it, and any other endless animation holds it, so a
 * shard that draws one fails.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { settled } from '../helpers/standaloneRootMeasurement.js';

const PAGE = `<!doctype html>
<style>
  @keyframes turn { to { transform: rotate(360deg); } }
  @keyframes pulse { to { opacity: 0.4; } }
  .fa-spin { display: inline-block; animation: turn 1s infinite linear; }
  .pulse { animation: pulse 1s infinite alternate; }
</style>
<div id="spinning"><i class="fa-spin">*</i></div>
<div id="pulsing"><span class="pulse">*</span></div>`;

/** Whether `promise` settles within `ms`, resolving or rejecting. */
const settlesWithin = (promise, ms) =>
  Promise.race([
    promise.then(
      () => true,
      () => true
    ),
    new Promise((done) => setTimeout(() => done(false), ms)),
  ]);

describe('settled under endless animations', () => {
  let browser;
  let tab;
  before(async () => {
    browser = await chromium.launch();
    tab = await browser.newPage();
    await tab.setContent(PAGE);
  });
  after(async () => {
    await browser?.close();
  });

  it('returns past an fa-spin glyph that never finishes, held at its first frame', async () => {
    assert.equal(await settlesWithin(settled(tab, ['#spinning']), 5000), true);
    const held = await tab.evaluate(() =>
      document
        .querySelector('#spinning i')
        .getAnimations()
        .map(({ playState, currentTime }) => [playState, currentTime])
    );
    assert.deepEqual(held, [['paused', 0]]);
  });

  it('is held by any other endless animation', async () => {
    assert.equal(await settlesWithin(settled(tab, ['#pulsing']), 1500), false);
  });
});
