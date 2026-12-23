/**
 * The published `StatusToggle` at `unavailable`, on Fabricate's real runtime in Chromium, mounted
 * through the page-session seam by `tests/fixtures/status-toggle-unavailable/mount.js`: a real
 * Enter, Space or click on the closed switch calls nothing, while the same presses on a pressable
 * switch each call `onclick` once, and the closed switch keeps its Tab stop.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createViteFixtureServer } from '../helpers/vite-fixture-server.js';

const fixtureServer = createViteFixtureServer({ styleMountPrefix: '/@toggle-styles/' });
let page;

before(async () => {
  await fixtureServer.start();
  page = await fixtureServer.newPage({ viewport: { width: 600, height: 400 } });
  await page.goto(fixtureServer.url('/tests/fixtures/status-toggle-unavailable/index.html'), {
    waitUntil: 'load',
  });
  await page.waitForFunction(() => globalThis.__toggleReady === true);
});

after(async () => {
  await fixtureServer.stop();
});

const switchOf = (key) => `[data-case="${key}"] button`;
const callsOf = (key) => page.evaluate((id) => globalThis.__toggle.calls[id], key);

/** Enter, Space and a real pointer press on `key`'s switch, and the calls they made. */
async function pressAll(key) {
  await page.focus(switchOf(key));
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  // Playwright would otherwise wait on an aria-disabled element.
  await page.click(switchOf(key), { force: true });
  return callsOf(key);
}

describe('the published unavailable switch on the keyboard, on the real runtime', () => {
  it('calls onclick once for each of Enter, Space and a click on a pressable switch', async () => {
    assert.equal(await pressAll('open'), 3);
  });

  it('calls nothing for Enter, Space or a click on an unavailable one, which keeps its Tab stop', async () => {
    assert.equal(await pressAll('closed'), 0);
    await page.focus(switchOf('open'));
    await page.keyboard.press('Tab');
    const reached = await page.evaluate(
      () => document.activeElement.closest('[data-case]')?.dataset.case ?? 'page'
    );
    assert.equal(reached, 'closed');
  });
});
