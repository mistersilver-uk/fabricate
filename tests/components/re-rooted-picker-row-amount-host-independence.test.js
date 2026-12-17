/*
 * THE REQUIREMENT ROW'S AMOUNT, RENDERED IN THREE HOSTS.
 * The same measurement as `re-rooted-picker-row-host-independence.test.js`, for the amount's own
 * classes, which are rooted at `fabricate-picker-row`: the controls cluster, the Fixed quantity,
 * its unit and invalid message, and the read-only quantity, under a bare host, an application host
 * and the manager host. Each part's computed style must agree in all three, so a row a companion
 * mounts outside the manager draws its amount as the manager does. The same page measured against
 * the sheet with those rules rooted at the manager instead must differ, which proves the probe
 * reads the rules it claims to.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';

const sheet = readStylesheet();

/** The three hosts, which differ ONLY in the class on the wrapping `<div>`. */
const HOSTS = Object.freeze([
  Object.freeze({ id: 'bare', className: '' }),
  Object.freeze({ id: 'app', className: 'fabricate fabricate-app' }),
  Object.freeze({ id: 'manager', className: 'fabricate fabricate-manager' }),
]);

/** Each probed part of the amount, and the computed properties compared on it. */
const PROBES = Object.freeze({
  controls: Object.freeze(['display', 'flex-wrap', 'row-gap', 'align-items', 'gap', 'flex-shrink']),
  quantity: Object.freeze(['font-family']),
  unit: Object.freeze([
    'flex-shrink',
    'max-width',
    'overflow',
    'color',
    'font-size',
    'font-weight',
    'white-space',
    'text-overflow',
  ]),
  invalid: Object.freeze(['color', 'font-size', 'order', 'flex-basis', 'contain']),
  readonly: Object.freeze(['display', 'align-items', 'color', 'font-variant-numeric']),
});

/** A Fixed amount with its unit and an invalid message, and a read-only amount, in their rows. */
const amountRows = (host) =>
  `<div class="fabricate-picker-row manager-recipe-ingredient-option-row is-component" data-recipe-option=""><div class="manager-recipe-option-controls" data-probe="${host}-controls"><input type="number" class="manager-recipe-option-quantity" value="2" data-probe="${host}-quantity"><span class="manager-recipe-option-unit" title="gp" data-probe="${host}-unit">gp</span><span class="manager-recipe-option-invalid" data-probe="${host}-invalid">Too many</span></div></div>` +
  `<div class="fabricate-picker-row manager-recipe-ingredient-option-row is-currency" data-recipe-option=""><div class="manager-recipe-option-controls"><span class="manager-recipe-option-quantity is-readonly" data-probe="${host}-readonly">3</span></div></div>`;

/** One page holding all three hosts, the module sheet loaded unlayered. */
function document_(css) {
  const hosts = HOSTS.map(
    (host) =>
      `<div class="${host.className}" data-host="${host.id}"><div>${amountRows(host.id)}</div></div>`
  ).join('');
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    '<style>html, body { margin: 0; padding: 0; } body { font-size: 16px; }</style>' +
    `<style id="module-sheet">${css}</style>` +
    `</head><body>${hosts}</body></html>`
  );
}

let browser;

before(async () => {
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
});

/** Each probe's compared properties in each host, from one page load. */
async function measure(css) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  try {
    await tab.setContent(document_(css));
    return await tab.evaluate(
      ({ hosts, probes }) => {
        const out = {};
        for (const [probe, properties] of Object.entries(probes)) {
          out[probe] = {};
          for (const host of hosts) {
            const node = globalThis.document.querySelector(`[data-probe="${host}-${probe}"]`);
            const style = node && globalThis.getComputedStyle(node);
            out[probe][host] =
              style &&
              Object.fromEntries(
                properties.map((property) => [property, style.getPropertyValue(property)])
              );
          }
        }
        return out;
      },
      { hosts: HOSTS.map((host) => host.id), probes: PROBES }
    );
  } finally {
    await tab.close();
  }
}

/** The properties of a probe whose value depends on the host above it. */
function hostDependent(measured, probe) {
  return PROBES[probe].filter(
    (property) => new Set(HOSTS.map((host) => measured[probe][host.id][property])).size > 1
  );
}

test('each part of the amount computes the same style in all three hosts', async () => {
  const measured = await measure(sheet);
  for (const probe of Object.keys(PROBES)) {
    for (const { id: host } of HOSTS) {
      assert.ok(measured[probe][host], `the ${host} host rendered no ${probe} probe`);
    }
    assert.deepEqual(
      hostDependent(measured, probe),
      [],
      `the amount's ${probe} draws differently depending on which application class is above ` +
        `it: ${JSON.stringify(measured[probe])}. A rule in its family still depends on an ` +
        'application root.'
    );
  }
});

test('the probe tells the amount rooted at the manager apart, so its equality is not vacuous', async () => {
  const appRooted = sheet.replaceAll(
    /\.fabricate-picker-row (\.manager-recipe-option-(?:controls|quantity|unit|invalid))/g,
    '.fabricate-manager $1'
  );
  assert.notEqual(appRooted, sheet, 'the sheet no longer roots the amount at the row');
  const measured = await measure(appRooted);
  for (const probe of Object.keys(PROBES)) {
    assert.notDeepEqual(
      hostDependent(measured, probe),
      [],
      `the amount's ${probe} drew alike in every host with its rules rooted at the manager, so ` +
        'the probe does not read the rules it claims to'
    );
  }
});
