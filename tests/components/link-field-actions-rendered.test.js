/**
 * The linked link field's caller actions as Chromium lays them out: a row before the stacked
 * copy and unlink buttons, centred on the card's height, with the name still truncating, and, in
 * a field 260px wide or narrower, everything on its own wrapping row below the copy.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { scopedComponentCss } from '../helpers/scoped-component-css.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const ZONE = 'src/ui/svelte/components/ItemDropZone.svelte';
const MEDALLION = 'src/ui/svelte/components/Medallion.svelte';
const noop = () => {};
const OWN = { copyLabel: 'Copy uuid', unlinkLabel: 'Unlink', onCopy: noop, onUnlink: noop };
const TEXT = { id: 'sheet', label: 'Open the character sheet' };
const ICON = { id: 'pin', label: 'Pin', icon: 'fas fa-thumbtack' };
const NAME = 'Blacksmith'.repeat(8);
const WIDTHS = Object.freeze({ wide: 560, middling: 340, narrow: 260 });

const GLYPH_BOX = String.raw`.fas{display:inline-block;line-height:1}.fas::before{content:"\25A0"}`;
const page = (markup) => `<!doctype html><html><head><meta charset="utf-8">
<style>${readFileSync(resolve(repoRoot, 'tests/fixtures/foundry-core-min.css'), 'utf8')}</style>
<style>@layer modules {${readStylesheet()}}</style>
<style>${scopedComponentCss(resolve(repoRoot, ZONE)).css}</style>
<style>${scopedComponentCss(resolve(repoRoot, MEDALLION)).css}</style>
<style>${GLYPH_BOX}</style>
</head><body class="game"><div class="fabricate fabricate-manager" style="width:900px">
${Object.entries(markup)
  .map(([key, [width, html]]) => `<div data-case="${key}" style="width:${width}px">${html}</div>`)
  .join('\n')}
</div></body></html>`;

const VARIANTS = {
  none: { name: 'Anvil', actions: [] },
  one: { name: 'Anvil', actions: [TEXT] },
  two: { name: 'Anvil', actions: [TEXT, ICON] },
  long: { name: NAME, actions: [TEXT, ICON] },
};

const measure = () =>
  Object.fromEntries(
    [...document.querySelectorAll('[data-case]')].map((host) => {
      const box = (node) => node.getBoundingClientRect().toJSON();
      const zone = host.querySelector('.manager-item-drop-zone');
      return [
        host.dataset.case,
        {
          zone: box(zone),
          overflow: zone.scrollWidth - zone.clientWidth,
          copy: box(host.querySelector('.manager-item-drop-zone-copy')),
          name: box(host.querySelector(':scope .manager-item-drop-zone-copy > strong')),
          actions: box(host.querySelector('.manager-item-drop-zone-actions')),
          buttons: [...host.querySelectorAll(':scope .manager-item-drop-zone-actions button')].map(
            box
          ),
          extras: [...host.querySelectorAll('[data-item-drop-zone-action]')].map(box),
        },
      ];
    })
  );

let browser;
let measured;

before(async () => {
  const harness = createMountedComponentHarness({
    repoRoot,
    tmpPrefix: 'fabricate-link-field-actions-',
    rawModules: [
      ...FOUNDRY_BRIDGE_RAW_MODULES,
      'src/ui/svelte/actions/dragDrop.js',
      'src/ui/svelte/util/dropUtils.js',
      'src/ui/svelte/util/appLocalizer.js',
    ],
    compiledModules: [
      'src/ui/svelte/components/Button.svelte',
      'src/ui/svelte/components/IconButton.svelte',
      MEDALLION,
      ZONE,
    ],
    componentPath: ZONE,
  });
  const markup = {};
  await harness.setup();
  try {
    for (const [width, px] of Object.entries(WIDTHS)) {
      for (const [variant, { name, actions }] of Object.entries(VARIANTS)) {
        const props = { value: { uuid: 'Item.kR3n', name }, ...OWN, actions, onAction: noop };
        markup[`${width}-${variant}`] = [px, (await harness.mount(props)).innerHTML];
        harness.remount();
      }
    }
  } finally {
    harness.teardown();
  }
  browser = await chromium.launch();
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.setContent(page(markup), { waitUntil: 'load' });
  measured = await tab.evaluate(measure);
});
after(() => browser?.close());

const inside = (inner, outer) => inner.left >= outer.left - 1 && inner.right <= outer.right + 1;
const same = (values) => Math.max(...values) - Math.min(...values) <= 1;

for (const width of ['wide', 'middling']) {
  for (const variant of ['one', 'two', 'long']) {
    it(`${variant}: the actions lie in a row before the stacked copy and unlink at a ${width} field`, () => {
      const { zone, copy, name, actions, buttons, extras, overflow } =
        measured[`${width}-${variant}`];
      const [copyButton, unlinkButton] = buttons.slice(-2);
      assert.ok(overflow <= 0, 'the card does not overflow sideways');
      assert.ok(
        buttons.every((button) => inside(button, zone)),
        'every button is inside the card'
      );
      if (width === 'wide') {
        assert.ok(
          same(extras.map((box) => box.top + box.height / 2)),
          'the caller actions share one row'
        );
        assert.ok(
          extras.every((box) => box.right <= copyButton.left + 1),
          'the row precedes the stack'
        );
      }
      assert.ok(copyButton.bottom <= unlinkButton.top + 1, 'copy sits above unlink');
      assert.ok(same([copyButton.left, unlinkButton.left]), 'copy and unlink share a column');
      assert.ok(
        unlinkButton.right >= Math.max(...buttons.map((box) => box.right)) - 1,
        'unlink trails'
      );
      const centre = (box) => box.top + box.height / 2;
      assert.ok(Math.abs(centre(actions) - centre(zone)) <= 2, 'the group is centred on the card');
      assert.ok(
        name.right <= actions.left + 1 && inside(name, copy),
        'the name ends before the actions'
      );
    });
  }

  it(`a card with no caller actions keeps its stacked pair at a ${width} field`, () => {
    const { buttons, actions } = measured[`${width}-none`];
    assert.equal(buttons.length, 2);
    assert.ok(buttons[0].bottom <= buttons[1].top + 1 && same([buttons[0].left, buttons[1].left]));
    assert.ok(actions.width <= buttons[0].width + 1, 'the group is one button wide');
  });
}

for (const variant of ['one', 'two', 'long']) {
  it(`${variant}: at the 260px field everything takes its own row below the copy`, () => {
    const { zone, copy, buttons, overflow } = measured[`narrow-${variant}`];
    assert.ok(overflow <= 0, 'the card does not overflow sideways');
    assert.ok(buttons.every((button) => inside(button, zone) && button.top >= copy.bottom - 1));
    assert.ok(same(buttons.slice(-2).map((button) => button.top)), 'copy and unlink share one row');
  });
}
