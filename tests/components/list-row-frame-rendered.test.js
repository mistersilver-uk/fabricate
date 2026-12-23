/**
 * `<ListRow frame="none">` drawn in Chromium: no border or radius of its own, at any tone, and with
 * `flush` no side inset either.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const component = (name) => `src/ui/svelte/components/${name}.svelte`;
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-list-row-frame-rendered-',
  compiledModules: ['Medallion', 'ListRow'].map(component),
  componentPath: component('ListRow'),
});
const CASES = Object.freeze({
  box: { name: 'Ada' },
  none: { name: 'Ada', frame: 'none' },
  flush: { name: 'Ada', frame: 'flush' },
  flushBare: { name: 'Ada', frame: 'flush', markSize: 0, onOpen() {} },
  flushMarked: { name: 'Ada', frame: 'flush', onOpen() {} },
  positive: { name: 'Ada', frame: 'none', tone: 'positive' },
  selected: { name: 'Ada', frame: 'none', selected: true },
});

describe('ListRow frame, rendered', () => {
  let browser;
  let page;

  before(async () => {
    await harness.setup();
    const hosts = [];
    try {
      for (const [id, props] of Object.entries(CASES)) {
        hosts.push(`<div data-case="${id}">${(await harness.mount(props)).innerHTML}</div>`);
        harness.remount();
      }
    } finally {
      harness.teardown();
    }
    browser = await chromium.launch();
    page = await browser.newPage();
    await page.setContent(
      `${renderedPageHead(['Medallion'])}<body class="game"><div class="fabricate fabricate-app">${hosts.join('')}</div></body></html>`,
      { waitUntil: 'load' }
    );
  });
  after(async () => {
    await browser?.close();
  });

  const box = (id) =>
    page.$eval(`[data-case="${id}"] .fabricate-list-row`, (row) => {
      const style = getComputedStyle(row);
      return [style.borderTopWidth, style.borderTopLeftRadius, style.backgroundColor];
    });

  it('computes a 1px border and 9px radius by default', async () => {
    const [width, radius] = await box('box');
    assert.deepEqual([width, radius], ['1px', '9px']);
  });

  it('keeps the side inset frameless and drops it flush, with the same height', async () => {
    const read = (id) =>
      page.$eval(`[data-case="${id}"] .fabricate-list-row`, (row) => {
        const { paddingLeft, paddingRight } = getComputedStyle(row);
        return { sides: [paddingLeft, paddingRight], height: row.getBoundingClientRect().height };
      });
    const none = await read('none');
    const flush = await read('flush');
    assert.deepEqual(none.sides, ['12px', '12px']);
    assert.deepEqual(flush.sides, ['0px', '0px']);
    assert.equal(flush.height, none.height);
  });

  it('starts the name at the row’s left edge when markSize is 0, and past the mark otherwise', async () => {
    const left = (id) =>
      page.$eval(`[data-case="${id}"] .fabricate-list-row`, (row) => {
        const name = row.querySelector('.fabricate-list-row-name');
        return name.getBoundingClientRect().left - row.getBoundingClientRect().left;
      });
    assert.equal(await left('flushBare'), 0);
    assert.ok((await left('flushMarked')) >= 22, 'the 22px mark and its gap come first');
  });

  it('computes no border or radius frameless, at a tone and selected too, and no fill at a tone', async () => {
    for (const id of ['none', 'flush', 'positive']) {
      const [width, radius, fill] = await box(id);
      assert.deepEqual([width, radius, fill], ['0px', '0px', 'rgba(0, 0, 0, 0)'], id);
    }
    const [width, radius] = await box('selected');
    assert.deepEqual([width, radius], ['0px', '0px'], 'a selected face keeps only its wash');
  });
});
