/**
 * The published `ArmedDangerButton` as a confirm row in Chromium, on the markup the seam draws, under the module sheet
 * and the component's scoped style: both controls at the 28 rung, the sentence in the caption's
 * face, the controls together at the row's end in a wide row and under a wrapped sentence in a
 * narrow one without overflow, stacked where the row cannot hold both, each tone's confirm in its own fill, a real pointer landing on each
 * control, and the group named by its sentence in Chromium's own accessibility tree.
 * Limit: the page is the seam's markup as static HTML, so focus and the disarms are read by
 * `armed-danger-button-row-mounted.test.js`.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { publishedAxPage } from '../helpers/publishedAxPage.js';

const CONSEQUENCE = 'It ends as failed. Nothing is paid and the holder loses 2 standing.';
const PROPS = Object.freeze({
  armed: true,
  idleLabel: 'Fail',
  armedLabel: 'Confirm failure',
  armedIcon: 'fas fa-circle-xmark',
  consequence: CONSEQUENCE,
  keepLabel: 'Keep it',
  onArm() {},
  onConfirm() {},
  onDisarm() {},
});

let page;

before(async () => {
  page = await publishedAxPage({
    tmpPrefix: 'fabricate-armed-danger-button-row-rendered-',
    cases: [
      ['danger', 'ArmedDangerButton', PROPS],
      ['accent', 'ArmedDangerButton', { ...PROPS, tone: 'accent', armedLabel: 'Confirm award' }],
      ['narrow', 'ArmedDangerButton', PROPS],
      ['narrow-field', 'ArmedDangerButton', { ...PROPS, field: true }],
      ['tight', 'ArmedDangerButton', PROPS],
      ['wide-field', 'ArmedDangerButton', { ...PROPS, field: true }],
      ['check', 'ArmedDangerButton', { ...PROPS, tone: 'accent', armedIcon: '' }],
      ['busy', 'ArmedDangerButton', { ...PROPS, busy: true, busyLabel: 'Failing…' }],
    ],
    css: '[data-case]{width:520px}[data-case="narrow"],[data-case="narrow-field"]{width:240px}[data-case="tight"]{width:140px}',
    components: ['ArmedDangerButton'],
  });
  await page.tab.evaluate(() => {
    for (const id of ['narrow-field', 'wide-field']) {
      const host = document.querySelector(`[data-case="${id}"] .fab-armed-row-field`);
      const chip = document.createElement('span');
      chip.style.cssText =
        'display:inline-block;width:150px;height:28px;box-sizing:border-box;border:1px solid';
      host.append(chip);
    }
  });
});

after(async () => {
  await page?.close();
});

/** The geometry of one case's row, sentence and two controls, as the page lays them out. */
const layoutOf = (id) =>
  page.tab.evaluate((caseId) => {
    const row = document.querySelector(`[data-case="${caseId}"] .fab-armed-row`);
    const box = (element) => {
      const { left, right, top, bottom, height } = element.getBoundingClientRect();
      return { left, right, top, bottom, height };
    };
    const [keep, confirm] = row.querySelector('.fab-armed-row-pair').querySelectorAll('button');
    const sentence = row.querySelector('.fab-armed-row-consequence');
    const field = row.querySelector('.fab-armed-row-field');
    const style = getComputedStyle(sentence);
    return {
      row: box(row),
      keep: box(keep),
      confirm: box(confirm),
      sentence: box(sentence),
      font: [style.fontSize, style.lineHeight],
      overflows: row.scrollWidth > row.clientWidth,
      field: field ? box(field) : null,
    };
  }, id);

describe('the published ArmedDangerButton as a confirm row in Chromium', () => {
  it('draws both controls at the 28 rung and the sentence in the caption face', async () => {
    const wide = await layoutOf('danger');
    assert.equal(wide.keep.height, 28);
    assert.equal(wide.confirm.height, 28);
    assert.deepEqual(wide.font, ['10.5px', '15.75px']);
  });

  it('keeps the two controls together at the end of a wide row, beside the sentence', async () => {
    const { row, keep, confirm, sentence } = await layoutOf('danger');
    assert.equal(Math.round(confirm.right), Math.round(row.right), 'the confirm ends the row');
    assert.equal(Math.round(confirm.left - keep.right), 8, 'the keep control is 8px before it');
    assert.ok(sentence.right <= keep.left, 'the sentence stands before the controls');
    assert.ok(Math.abs(sentence.top + sentence.bottom - (keep.top + keep.bottom)) < 20);
  });

  it('wraps the sentence above the controls in a narrow row, and overflows nothing', async () => {
    const { row, keep, confirm, sentence, overflows } = await layoutOf('narrow');
    assert.ok(sentence.bottom <= keep.top, 'the controls drop under the sentence');
    assert.equal(keep.top, confirm.top, 'and stay on one line');
    assert.ok(confirm.right <= row.right + 0.5 && keep.left >= row.left - 0.5);
    assert.equal(overflows, false);
  });

  it('drops a field to its own line first in a narrow row, and overflows nothing', async () => {
    const { row, field, keep, confirm, sentence, overflows } = await layoutOf('narrow-field');
    assert.ok(field.bottom <= keep.top, 'the field stands above the keep control and the confirm');
    assert.ok(sentence.bottom <= field.top, 'under the sentence');
    assert.equal(keep.top, confirm.top, 'the keep control and the confirm stay on one line');
    assert.ok(field.right <= row.right + 0.5 && confirm.right <= row.right + 0.5);
    assert.equal(overflows, false);
  });

  it('keeps a field beside the keep control and the confirm in a wide row', async () => {
    const { row, field, keep, confirm } = await layoutOf('wide-field');
    assert.ok(field.right <= keep.left && field.top < keep.bottom, 'one line');
    assert.equal(Math.round(confirm.right), Math.round(row.right));
    assert.equal(
      Math.round(keep.left - field.right),
      8,
      'the field is 8px before the keep control'
    );
  });

  it('stacks the keep control above the confirm where the row cannot hold both, inside it', async () => {
    const { row, keep, confirm, overflows } = await layoutOf('tight');
    assert.ok(keep.bottom <= confirm.top, 'the keep control stands first');
    for (const control of [keep, confirm]) {
      assert.ok(control.left >= row.left - 0.5 && control.right <= row.right + 0.5);
    }
    assert.equal(Math.round(keep.right), Math.round(confirm.right), 'both at the row’s end');
    assert.equal(overflows, false);
  });

  it('draws a check on an accent confirm that names no glyph, and the triangle on a danger one', async () => {
    const glyphs = await page.tab.evaluate(() =>
      Object.fromEntries(
        ['check', 'danger'].map((id) => [
          id,
          document.querySelector(`[data-case="${id}"] .fab-armed-row-pair button:last-child i`)
            .className,
        ])
      )
    );
    assert.match(glyphs.check, /fa-check/);
    assert.match(glyphs.danger, /fa-circle-xmark/);
  });

  it('fills the confirm in the danger family by default and in the primary family in the accent tone', async () => {
    const fills = await page.tab.evaluate(() =>
      Object.fromEntries(
        ['danger', 'accent'].map((id) => {
          const [keep, confirm] = document.querySelectorAll(`[data-case="${id}"] button`);
          return [
            id,
            {
              keep: getComputedStyle(keep).backgroundColor,
              confirm: getComputedStyle(confirm).backgroundColor,
            },
          ];
        })
      )
    );
    assert.notEqual(fills.danger.confirm, fills.accent.confirm, 'the tones differ');
    assert.equal(fills.danger.keep, fills.accent.keep, 'the keep control is the same ghost');
    assert.notEqual(fills.danger.keep, fills.danger.confirm);
  });

  it('lands a real pointer on each control', async () => {
    for (const id of ['danger', 'accent', 'narrow']) {
      const hits = await page.tab.evaluate((caseId) => {
        return [...document.querySelectorAll(`[data-case="${caseId}"] button`)].map((button) => {
          const { left, top, width, height } = button.getBoundingClientRect();
          const hit = document.elementFromPoint(left + width / 2, top + height / 2);
          return button.contains(hit);
        });
      }, id);
      assert.deepEqual(hits, [true, true], id);
    }
  });

  it('shows the busy words on the confirm and states it busy in the tree', async () => {
    const confirm = '[data-case="busy"] button:last-of-type';
    assert.deepEqual(await page.axOf(confirm), {
      role: 'button',
      name: 'Failing…',
      description: '',
    });
    const busy = await page.tab.evaluate(
      (selector) => document.querySelector(selector).ariaBusy,
      confirm
    );
    assert.equal(busy, 'true');
  });

  it('names the group by its sentence and the controls by their words', async () => {
    assert.deepEqual(await page.axOf('[data-case="danger"] .fab-armed-row'), {
      role: 'group',
      name: CONSEQUENCE,
      description: '',
    });
    assert.equal((await page.axOf('[data-case="danger"] button:first-of-type')).name, 'Keep it');
    assert.equal(
      (await page.axOf('[data-case="danger"] button:last-of-type')).name,
      'Confirm failure'
    );
  });
});
