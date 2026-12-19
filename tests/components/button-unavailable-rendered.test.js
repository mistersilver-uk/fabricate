/**
 * The published `Button`'s `unavailable` in Chromium, on the markup the seam draws, under the
 * module sheet: in each visual role it paints the disabled face, at rest and under the pointer
 * alike, while the keyboard still reaches it by Tab, and Chromium's own accessibility tree states
 * it disabled, named by its label and described by its reason.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { publishedAxPage } from '../helpers/publishedAxPage.js';

const ROLES = Object.freeze([
  'neutral',
  'primary',
  'ghost',
  'dashed',
  'danger',
  'warning',
  'info',
  'accent',
  'urgent',
  'confirm',
]);
const LABEL = 'Claim rewards';
const REASON = 'Finish the activity to claim its rewards.';

let page;

before(async () => {
  page = await publishedAxPage({
    tmpPrefix: 'fabricate-button-unavailable-rendered-',
    cases: [
      ...ROLES.flatMap((role) => [
        [
          `unavailable-${role}`,
          'Button',
          { role, children: LABEL, onclick() {}, unavailable: true },
        ],
        [`disabled-${role}`, 'Button', { role, children: LABEL, onclick() {}, disabled: true }],
      ]),
      [
        'described',
        'Button',
        { children: LABEL, onclick() {}, unavailable: true, description: REASON },
      ],
    ],
    before: '<button type="button" id="ahead">Ahead</button>',
  });
});

after(async () => {
  await page?.close();
});

/** The painted face of the case's button, now. */
const faceOf = (id) =>
  page.tab.evaluate((caseId) => {
    const style = getComputedStyle(document.querySelector(`[data-case="${caseId}"] button`));
    return {
      color: style.color,
      background: style.backgroundColor,
      border: style.borderTopColor,
      opacity: style.opacity,
      cursor: style.cursor,
    };
  }, id);

describe('the published Button, unavailable, in Chromium', () => {
  for (const role of ROLES) {
    it(`paints the ${role} role’s disabled face at rest and under the pointer`, async () => {
      await page.tab.mouse.move(0, 0);
      const disabled = await faceOf(`disabled-${role}`);
      const rest = await faceOf(`unavailable-${role}`);
      await page.tab.hover(`[data-case="unavailable-${role}"] button`);
      const hovered = await faceOf(`unavailable-${role}`);
      await page.tab.mouse.move(0, 0);
      assert.deepEqual(rest, disabled, 'at rest');
      assert.deepEqual(hovered, disabled, 'under the pointer');
    });
  }

  it('is reached by Tab, where a disabled button is passed over', async () => {
    await page.tab.focus('#ahead');
    const reached = [];
    for (let step = 0; step < 3; step += 1) {
      await page.tab.keyboard.press('Tab');
      reached.push(
        await page.tab.evaluate(
          () => document.activeElement.closest('[data-case]')?.dataset.case ?? ''
        )
      );
    }
    assert.deepEqual(reached, ['unavailable-neutral', 'unavailable-primary', 'unavailable-ghost']);
  });

  it('is stated disabled in the accessibility tree, named by its label and described by its reason', async () => {
    assert.deepEqual(await page.axOf('[data-case="described"] button'), {
      role: 'button',
      name: LABEL,
      description: REASON,
    });
    const disabled = await page.tab.evaluate(
      () => document.querySelector('[data-case="described"] button').ariaDisabled
    );
    assert.equal(disabled, 'true');
  });
});
