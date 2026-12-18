/*
 * THE DURATION FIELD, RENDERED IN THREE HOSTS.
 * The same measurement as `re-rooted-controls-host-independence.test.js`, in a file of its own
 * so that suite does not grow past its size ratchet, for the duration field's family, which is
 * rooted at `fabricate-duration-field` and its panel at `fabricate-duration-field-panel`: the
 * inline form's column, its compact reading, its unit columns, a unit card and its label, the
 * popover form's root and trigger, and the panel's columns, under a bare host, an application
 * host and the manager host. Each part's computed style must agree in all three, so a field a
 * companion mounts outside the manager draws as the recipe editor's. The same page measured
 * against the sheet with those rules rooted at the manager instead must differ, which proves the
 * probe reads the rules it claims to.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';

const sheet = readStylesheet();

/** The three hosts, which differ only in the class on the wrapping `<div>`. */
const HOSTS = Object.freeze([
  Object.freeze({ id: 'bare', className: '' }),
  Object.freeze({ id: 'app', className: 'fabricate fabricate-app' }),
  Object.freeze({ id: 'manager', className: 'fabricate fabricate-manager' }),
]);

/** Each probed part of the field, and the computed properties compared on it. */
const PROBES = Object.freeze({
  inline: Object.freeze(['display', 'flex-direction', 'row-gap']),
  label: Object.freeze(['font-size', 'color']),
  columns: Object.freeze(['display', 'grid-template-columns', 'column-gap']),
  column: Object.freeze([
    'display',
    'flex-direction',
    'padding-top',
    'border-top-style',
    'border-top-left-radius',
    'background-color',
  ]),
  unit: Object.freeze(['font-size', 'font-weight', 'letter-spacing', 'text-transform', 'color']),
  popover: Object.freeze(['display', 'position']),
  trigger: Object.freeze(['height', 'border-top-left-radius', 'cursor']),
  panel: Object.freeze(['width']),
  'panel-columns': Object.freeze(['display', 'grid-template-columns']),
});

/** Both forms and a panel, as the field draws them, three units wide. */
const field = (host) =>
  `<div class="fabricate-duration-field manager-recipe-duration-steppers" role="group" data-probe="${host}-inline">` +
  `<span class="manager-recipe-duration-label" data-probe="${host}-label">2 day</span>` +
  `<div class="manager-recipe-duration-columns" style="--fab-duration-field-units: 3" data-probe="${host}-columns">` +
  `<div class="manager-recipe-duration-column" data-probe="${host}-column"><span class="manager-recipe-duration-column-label" data-probe="${host}-unit">Day</span></div>` +
  '<div class="manager-recipe-duration-column"></div><div class="manager-recipe-duration-column"></div>' +
  '</div></div>' +
  `<div class="fabricate-duration-field is-popover" data-probe="${host}-popover">` +
  `<button type="button" class="manager-chip fabricate-duration-field-trigger" data-probe="${host}-trigger">6 hours</button></div>` +
  `<div class="fabricate-duration-field-panel" style="--fab-duration-field-units: 3" data-probe="${host}-panel">` +
  `<div class="manager-recipe-duration-columns" data-probe="${host}-panel-columns"><div class="manager-recipe-duration-column"></div></div></div>`;

/** One page holding all three hosts, the module sheet loaded unlayered. */
function document_(css) {
  const hosts = HOSTS.map(
    (host) =>
      `<div class="${host.className}" data-host="${host.id}" style="width: 420px"><div>${field(host.id)}</div></div>`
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
  const tab = await browser.newPage({ viewport: { width: 1600, height: 720 } });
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

test('each part of the duration field computes the same style in all three hosts', async () => {
  const measured = await measure(sheet);
  for (const probe of Object.keys(PROBES)) {
    for (const { id: host } of HOSTS) {
      assert.ok(measured[probe][host], `the ${host} host rendered no ${probe} probe`);
    }
    assert.deepEqual(
      hostDependent(measured, probe),
      [],
      `the duration field's ${probe} draws differently depending on which application class is ` +
        `above it: ${JSON.stringify(measured[probe])}. A rule in its family still depends on an ` +
        'application root.'
    );
  }
  assert.equal(measured.columns.bare['display'], 'grid', 'the family really styled the probe');
  assert.equal(measured.trigger.bare.height, '34px', 'the trigger is the 34px pill');
  assert.equal(measured.panel.bare.width, '168px', 'the panel is 56px a unit');
});

test('the probe tells the field rooted at the manager apart, so its equality is not vacuous', async () => {
  const managerRooted = sheet.replaceAll(
    /(^|[}\s,])\.fabricate-duration-field(-panel)?(?=[.\s{,])/g,
    '$1.fabricate-manager .fabricate-duration-field$2'
  );
  assert.notEqual(managerRooted, sheet, 'the sheet no longer roots the field at its own class');
  const measured = await measure(managerRooted);
  for (const probe of Object.keys(PROBES)) {
    assert.notDeepEqual(
      hostDependent(measured, probe),
      [],
      `the duration field's ${probe} drew alike in every host with its rules rooted at the ` +
        'manager, so the probe does not read the rules it claims to'
    );
  }
});
