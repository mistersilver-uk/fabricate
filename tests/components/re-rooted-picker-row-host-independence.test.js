/*
 * THE REQUIREMENT ROW, RENDERED IN THREE HOSTS.
 * The same measurement as `re-rooted-controls-host-independence.test.js`, for the family the
 * row re-rooted at `fabricate-picker-row` and `fabricate-picker-row-panel`: one page holds the
 * row, its tag chip, tag adder and Rolled amount, and its portaled suggestion list, under a bare
 * host, an application host and the manager host, and each part's computed geometry and type must
 * agree in all three. The class strings are the shared helper's, which the mounted picker-row
 * matrix holds that the row and the open list emit; the row's is written out so its parts sit under
 * the row's root where the area-scope gate reads them, and held to the helper's below.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { COMPARED } from '../fixtures/published-components/comparedProperties.js';
import { PICKER_ROW_OWN_CLASSES, PICKER_ROW_PANEL_CLASSES } from '../helpers/pickerRowClasses.js';

const sheet = readStylesheet();

/** The three hosts, which differ ONLY in the class on the wrapping `<div>`. */
const HOSTS = Object.freeze([
  Object.freeze({ id: 'bare', className: '' }),
  Object.freeze({ id: 'app', className: 'fabricate fabricate-app' }),
  Object.freeze({ id: 'manager', className: 'fabricate fabricate-manager' }),
]);

/** The roots under measurement, and the element inside each host that is measured. */
const CONTROLS = Object.freeze([
  // THE REQUIREMENT ROW, whose root is the probe and whose parts are probed beside it: the lead
  // plate, the name field with its chosen subject and clear, the controls and the remove.
  Object.freeze({
    id: 'picker-row',
    classes: `${PICKER_ROW_OWN_CLASSES} is-component`,
    comparesBox: false,
    markup: (host) =>
      `<div class="fabricate-picker-row manager-recipe-ingredient-option-row is-component" data-recipe-option="" data-probe="${host}-picker-row"><span class="manager-recipe-option-lead is-component" aria-hidden="true" data-probe="${host}-picker-row-lead"><i class="fas fa-cube"></i></span><span class="manager-recipe-option-name-field" data-probe="${host}-picker-row-name"><span class="manager-recipe-option-chosen" data-probe="${host}-picker-row-chosen"><span class="manager-recipe-option-plate" data-probe="${host}-picker-row-plate"><i class="fas fa-cube manager-recipe-option-mark is-component" aria-hidden="true" data-probe="${host}-picker-row-mark"></i></span><span class="manager-recipe-option-chosen-name" data-probe="${host}-picker-row-chosen-name">Iron Ingot</span><button type="button" class="manager-recipe-option-clear" aria-label="Clear" data-probe="${host}-picker-row-clear"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></span></span><span class="manager-recipe-option-tags" data-recipe-option-tags=""><span class="manager-chip is-tag is-lit is-tag-run manager-recipe-tag-chip" data-recipe-tag="herb" data-probe="${host}-picker-row-tag-chip"><span>#herb</span><button type="button" class="manager-recipe-tag-remove" aria-label="Remove tag" data-probe="${host}-picker-row-tag-remove"><i class="fas fa-times" aria-hidden="true"></i></button></span><button type="button" class="manager-recipe-tag-trigger" aria-label="Add tag" data-probe="${host}-picker-row-tag-trigger"><i class="fa-solid fa-plus" aria-hidden="true"></i><span>Tag</span></button></span><input type="text" data-recipe-option-formula="" aria-label="Rolled amount" value="2d4" data-probe="${host}-picker-row-formula"><div class="manager-recipe-option-controls" data-probe="${host}-picker-row-controls"><button type="button" class="manager-recipe-option-remove" aria-label="Remove" data-probe="${host}-picker-row-remove"><i class="fas fa-xmark" aria-hidden="true"></i></button></div></div>`,
  }),
  // The portaled list is its own root, so it is probed as one, with a suggestion and its glyph.
  Object.freeze({
    id: 'picker-row-panel',
    classes: PICKER_ROW_PANEL_CLASSES,
    comparesBox: false,
    markup: (host) =>
      `<div><span class="${PICKER_ROW_PANEL_CLASSES}" role="listbox" aria-label="Components" data-probe="${host}-picker-row-panel"><button type="button" class="manager-recipe-option-suggestion" role="option" data-probe="${host}-picker-row-suggestion"><i class="fas fa-cube manager-recipe-option-mark is-component" aria-hidden="true" data-probe="${host}-picker-row-suggestion-mark"></i><span>Iron Ingot</span></button></span></div>`,
  }),
]);

test('the probe row is written with the classes the helper holds the row emits', () => {
  assert.ok(CONTROLS[0].markup('bare').startsWith(`<div class="${CONTROLS[0].classes}" `));
});

/** Probes measured across the three hosts that are not themselves `CONTROLS` entries. */
const EXTRA_PROBES = Object.freeze([
  // And the requirement row's: every part below is painted by a rule the re-rooting swapped.
  'picker-row-lead',
  'picker-row-name',
  'picker-row-chosen',
  'picker-row-plate',
  'picker-row-mark',
  'picker-row-chosen-name',
  'picker-row-clear',
  'picker-row-controls',
  'picker-row-remove',
  'picker-row-tag-chip',
  'picker-row-tag-remove',
  'picker-row-tag-trigger',
  'picker-row-formula',
  'picker-row-suggestion',
  'picker-row-suggestion-mark',
]);

/** Probes that are a Font Awesome glyph this core-less harness does not load, so lay out at 0x0. */
const GLYPH_ONLY_PROBES = Object.freeze([
  'picker-row-mark',
  'picker-row-suggestion-mark',
  'picker-row-tag-remove',
]);

/** What the comparison reads on the requirement row and its parts. */
const PICKER_ROW_COMPARED = Object.freeze([
  'display',
  'flex-wrap',
  'align-items',
  'gap',
  'min-height',
  'min-width',
  'padding-top',
  'padding-left',
  'border-top-width',
  'border-top-style',
  'border-top-color',
  'border-radius',
  'background-color',
  'box-sizing',
]);
const PICKER_ROW_LEAD_COMPARED = Object.freeze([
  'display',
  'align-items',
  'justify-content',
  'width',
  'height',
  'border-top-width',
  'border-top-style',
  'border-radius',
  'background-color',
  'font-size',
]);
const PICKER_ROW_NAME_COMPARED = Object.freeze([
  'position',
  'display',
  'align-items',
  'flex-grow',
  'gap',
  'min-width',
]);
const PICKER_ROW_CHOSEN_COMPARED = Object.freeze([
  'display',
  'align-items',
  'gap',
  'min-height',
  'border-top-width',
  'border-top-style',
  'border-top-color',
  'border-radius',
  'background-color',
]);
const PICKER_ROW_PLATE_COMPARED = Object.freeze([
  'display',
  'align-items',
  'justify-content',
  'width',
  'height',
  'border-radius',
]);
const PICKER_ROW_CLEAR_COMPARED = Object.freeze([
  'display',
  'align-items',
  'justify-content',
  'width',
  'height',
  'border-top-width',
  'border-radius',
  'color',
  'background-color',
]);
const PICKER_ROW_CONTROLS_COMPARED = Object.freeze([
  'display',
  'align-items',
  'gap',
  'flex-shrink',
]);
const PICKER_ROW_NAME_TEXT_COMPARED = Object.freeze([
  'min-width',
  'overflow',
  'text-overflow',
  'white-space',
]);
const PICKER_ROW_PANEL_COMPARED = Object.freeze([
  'position',
  'z-index',
  'display',
  'flex-direction',
  'gap',
  'max-height',
  'padding-top',
  'border-top-width',
  'border-top-style',
  'border-top-color',
  'border-radius',
  'background-color',
  'overflow-y',
]);
const PICKER_ROW_TAG_TRIGGER_COMPARED = Object.freeze([
  'display',
  'align-items',
  'gap',
  'height',
  'padding-left',
  'border-top-style',
  'border-top-width',
  'border-radius',
  'color',
  'font-size',
  'font-weight',
  'white-space',
  'cursor',
]);
const PICKER_ROW_TAG_CHIP_COMPARED = Object.freeze(['height', 'margin-top', 'flex-shrink']);
const PICKER_ROW_TAG_REMOVE_COMPARED = Object.freeze([
  'display',
  'align-items',
  'justify-content',
  'padding-left',
  'border-top-width',
  'font-size',
  'cursor',
]);
const PICKER_ROW_FORMULA_COMPARED = Object.freeze([
  'box-sizing',
  'width',
  'height',
  'padding-left',
  'border-top-width',
  'border-radius',
  'background-color',
  'color',
]);
const PICKER_ROW_SUGGESTION_COMPARED = Object.freeze([
  'display',
  'align-items',
  'justify-content',
  'gap',
  'width',
  'height',
  'padding-left',
  'border-top-width',
  'border-radius',
  'color',
  'font-size',
  'font-weight',
  'text-align',
  'cursor',
]);
const PICKER_ROW_MARK_COMPARED = Object.freeze(['color']);

const COMPARED_BY_CONTROL = Object.freeze({
  'picker-row': PICKER_ROW_COMPARED,
  'picker-row-lead': PICKER_ROW_LEAD_COMPARED,
  'picker-row-name': PICKER_ROW_NAME_COMPARED,
  'picker-row-chosen': PICKER_ROW_CHOSEN_COMPARED,
  'picker-row-plate': PICKER_ROW_PLATE_COMPARED,
  'picker-row-mark': PICKER_ROW_MARK_COMPARED,
  'picker-row-chosen-name': PICKER_ROW_NAME_TEXT_COMPARED,
  'picker-row-clear': PICKER_ROW_CLEAR_COMPARED,
  'picker-row-controls': PICKER_ROW_CONTROLS_COMPARED,
  'picker-row-remove': PICKER_ROW_CLEAR_COMPARED,
  'picker-row-tag-chip': PICKER_ROW_TAG_CHIP_COMPARED,
  'picker-row-tag-remove': PICKER_ROW_TAG_REMOVE_COMPARED,
  'picker-row-tag-trigger': PICKER_ROW_TAG_TRIGGER_COMPARED,
  'picker-row-formula': PICKER_ROW_FORMULA_COMPARED,
  'picker-row-panel': PICKER_ROW_PANEL_COMPARED,
  'picker-row-suggestion': PICKER_ROW_SUGGESTION_COMPARED,
  'picker-row-suggestion-mark': PICKER_ROW_MARK_COMPARED,
});

const ALL_COMPARED = Object.freeze([
  ...new Set([...COMPARED, ...Object.values(COMPARED_BY_CONTROL).flat()]),
]);

/** One page holding all three hosts, the module sheet loaded unlayered. */
function document_(css) {
  const hosts = HOSTS.map(
    (host) =>
      `<div class="${host.className}" data-host="${host.id}">` +
      // A NEUTRAL, CLASSLESS SLOT between the host and the probe: `.fabricate-manager` is a grid
      // container, so its children would otherwise be grid ITEMS and compute `min-height` as `auto`.
      `<div>${CONTROLS.map((control) => control.markup(host.id)).join('')}</div>` +
      '</div>'
  ).join('');
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    '<style>html, body { margin: 0; padding: 0; }' +
    'body { --font-body: "Signika", sans-serif; font-family: var(--font-body); font-size: 16px; }</style>' +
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

/** The compared properties for every probe in every host, from one page load. */
async function measure(css) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  try {
    await tab.setContent(document_(css));
    return await tab.evaluate(
      ({ hosts, controls, compared }) => {
        const out = {};
        for (const control of controls) {
          out[control] = {};
          for (const host of hosts) {
            const node = globalThis.document.querySelector(`[data-probe="${host}-${control}"]`);
            if (!node) {
              out[control][host] = null;
              continue;
            }
            const style = globalThis.getComputedStyle(node);
            const box = node.getBoundingClientRect();
            out[control][host] = {
              ...Object.fromEntries(
                compared.map((property) => [property, style.getPropertyValue(property)])
              ),
              'rendered-size': `${Math.round(box.width)}x${Math.round(box.height)}`,
            };
          }
        }
        return out;
      },
      {
        hosts: HOSTS.map((host) => host.id),
        controls: [...CONTROLS.map((control) => control.id), ...EXTRA_PROBES],
        compared: ALL_COMPARED,
      }
    );
  } finally {
    await tab.close();
  }
}

/** Every probe held to the three-host equality, and whether its laid-out BOX is compared too. */
const MEASURED_PROBES = Object.freeze([
  ...CONTROLS.map((control) =>
    Object.freeze({ id: control.id, comparesBox: control.comparesBox !== false })
  ),
  ...EXTRA_PROBES.map((id) => Object.freeze({ id, comparesBox: !GLYPH_ONLY_PROBES.includes(id) })),
]);

test('each part of the requirement row computes the same geometry and type in all three hosts', async () => {
  const measured = await measure(sheet);

  for (const { id: control, comparesBox } of MEASURED_PROBES) {
    for (const { id: host } of HOSTS) {
      assert.ok(measured[control]?.[host], `the ${host} host rendered no ${control} probe`);
    }
    const compared = COMPARED_BY_CONTROL[control] ?? COMPARED;
    for (const property of compared) {
      const values = HOSTS.map((host) => measured[control][host.id][property]);
      // An engine that returned `""` would make the equality hold over three empty strings.
      assert.ok(
        values.some((value) => value !== ''),
        `${control}: every host computed an empty \`${property}\`, so comparing them proves nothing`
      );
      assert.equal(
        new Set(values).size,
        1,
        `${control} computes a different \`${property}\` depending on which application class is ` +
          `above it — ${HOSTS.map((host, index) => `${host.id}=${values[index]}`).join(', ')}. A ` +
          'rule in this family still depends on an application root.'
      );
    }

    if (!comparesBox) continue;
    const boxes = HOSTS.map((host) => measured[control][host.id]['rendered-size']);
    assert.ok(
      boxes.every((box) => box !== '0x0'),
      `${control} laid out at 0x0 in every host, so comparing the boxes proves nothing`
    );
    assert.equal(
      new Set(boxes).size,
      1,
      `${control} renders a different border box depending on which application class is above ` +
        `it — ${HOSTS.map((host, index) => `${host.id}=${boxes[index]}`).join(', ')}`
    );
  }
});
