/**
 * The harness accepts Foundry's licence page although Foundry draws its form after the page loads, and still tells
 * an unlicensed boot apart from a page with no form at all.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { acceptLicenseIfPresent } from '../scripts/lib/foundryBrowserBoot.js';

const ORIGIN = 'https://foundry.test';
const EULA =
  '<form action="/setup"><input type="checkbox" name="agree"><button type="submit">Agree</button></form>';
const KEY_FORM = '<form><input name="licenseKey"><button type="submit">Submit Key</button></form>';

/** A licence page that draws `form` only some time after it has loaded, as a slow host does. */
const latePage = (form) =>
  `<body><script>setTimeout(() => { document.body.innerHTML = ${JSON.stringify(form)}; }, 400)</script></body>`;

describe('the harness licence step', () => {
  let browser;
  before(async () => {
    browser = await chromium.launch();
  });
  after(() => browser?.close());

  async function accept(form) {
    const page = await browser.newPage();
    const steps = [];
    await page.route(`${ORIGIN}/**`, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: route.request().url().endsWith('/license') ? latePage(form) : '<body>setup</body>',
      })
    );
    await page.goto(`${ORIGIN}/license`);
    const reporter = {
      log() {},
      screenshot: async () => {},
      recordStep: (step) => {
        steps.push(step);
      },
    };
    try {
      await acceptLicenseIfPresent(page, { reporter });
      return { path: new URL(page.url()).pathname, steps };
    } finally {
      await page.close();
    }
  }

  it('waits for a late agreement form, and accepts it', async () => {
    const { path, steps } = await accept(EULA);
    assert.equal(path, '/setup');
    assert.deepEqual(steps, [{ step: 'license-accepted', passed: true }]);
  });

  it('names an unlicensed boot when the late form asks for a key', async () => {
    await assert.rejects(accept(KEY_FORM), /FOUNDRY_LICENSE_KEY/);
  });
});
