/**
 * The published `InspectorCard`'s `divided` in Chromium, on the markup the seam draws at 1280px and
 * 480px: a 1px rule in the border colour between the children a companion drew, with equal space
 * above and below it and none before the first child or after the last; one child, no child and a
 * hidden first child draw no rule where there is nothing to divide; the rule stays drawn under
 * forced colours.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';

const { mountEntry } = publishedEntrySeam('fab-card-divided-rendered-');
const ROW = (text, attributes = '') =>
  `<div data-row ${attributes} style="height:32px">${text}</div>`;
const CASES = Object.freeze({
  three: [ROW('a') + ROW('b') + ROW('c')],
  one: [ROW('a')],
  none: [''],
  hiddenFirst: [ROW('a', 'hidden') + ROW('b') + ROW('c')],
});
const WIDTHS = Object.freeze([1280, 480]);

describe('the published InspectorCard divided, rendered', () => {
  let browser;
  let tab;

  before(async () => {
    const hosts = [];
    for (const width of WIDTHS) {
      for (const [id, [rows]] of Object.entries(CASES)) {
        const { target, handle } = mountEntry('InspectorCard', {
          title: 'Running it',
          children: true,
          divided: true,
        });
        await settle();
        handle.slot('children').innerHTML = rows;
        hosts.push(
          `<div data-case="${id}-${width}" style="width:${width - 16}px">${target.innerHTML}</div>`
        );
        handle.destroy();
      }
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
      const rows = [...host.querySelectorAll('[data-row]')].filter((row) => !row.hidden);
      const probe = document.createElement('span');
      probe.style.color = 'var(--fab-border)';
      host.append(probe);
      const border = getComputedStyle(probe).color;
      probe.remove();
      return {
        rules: rows.map((row) => {
          const style = getComputedStyle(row);
          const box = row.getBoundingClientRect();
          return {
            width: style.borderTopWidth,
            style: style.borderTopStyle,
            colour: style.borderTopColor,
            top: box.top,
            bottom: box.bottom,
            padTop: Number.parseFloat(style.paddingTop),
            marginTop: Number.parseFloat(style.marginTop),
          };
        }),
        border,
        bodyHeight: host.querySelector('.fab-card-body').getBoundingClientRect().height,
      };
    }, id);

  for (const width of WIDTHS) {
    it(`draws a 1px border rule between three children, none before the first, at ${width}px`, async () => {
      const { rules, border } = await read(`three-${width}`);
      assert.deepEqual(
        rules.map(({ width: w }) => w),
        ['0px', '1px', '1px']
      );
      for (const rule of rules.slice(1)) {
        assert.equal(rule.style, 'solid');
        assert.equal(rule.colour, border);
      }
    });

    it(`puts the same space above and below each rule at ${width}px`, async () => {
      const { rules } = await read(`three-${width}`);
      for (const [index, rule] of rules.slice(1).entries()) {
        assert.equal(rule.marginTop, rule.padTop, `rule ${index + 1}: space above equals below`);
        assert.ok(rule.padTop > 0);
        assert.equal(Math.round(rule.top - rules[index].bottom), rule.marginTop);
      }
    });

    it(`draws no rule for one child, a hidden first child or none, at ${width}px`, async () => {
      assert.deepEqual(
        (await read(`one-${width}`)).rules.map(({ width: w }) => w),
        ['0px']
      );
      assert.deepEqual(
        (await read(`hiddenFirst-${width}`)).rules.map(({ width: w }) => w),
        ['0px', '1px']
      );
      assert.deepEqual((await read(`none-${width}`)).rules, []);
      assert.equal((await read(`none-${width}`)).bodyHeight, 0);
    });
  }

  it('keeps the rule drawn under forced colours', async () => {
    await tab.emulateMedia({ forcedColors: 'active' });
    try {
      const { rules } = await read('three-1280');
      for (const rule of rules.slice(1)) {
        assert.equal(rule.width, '1px');
        assert.equal(rule.style, 'solid');
        assert.notEqual(rule.colour, 'rgba(0, 0, 0, 0)');
      }
    } finally {
      await tab.emulateMedia({ forcedColors: 'none' });
    }
  });
});
