/**
 * `PickerRow`'s `allowAllOf`: the `and` control in the convert slot, its menu of part kinds under a
 * heading naming the row, and the rows that draw none. Copy is asserted by key and data.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { INGREDIENT_KINDS } from '../../src/ui/svelte/components/pickerRowKinds.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import {
  CONVERT,
  PICKER_ROW_MODULES,
  SURFACES,
  click,
  labelOf,
  rowMounter,
  settle,
  unnamed,
} from '../helpers/pickerRowFixtures.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-row-all-of-',
  ...PICKER_ROW_MODULES,
});
const mountRow = rowMounter(harness);
const ALL_OF = 'FABRICATE.Admin.Manager.Recipe.AllOf';
const MEMBER = { ...SURFACES['recipe ingredient'], allowAny: false };
let restoreI18n;

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const menuItems = () => [
  ...globalThis.document.querySelectorAll('.manager-recipe-or-menu [role="menuitem"]'),
];
const menuHeading = () => {
  const list = globalThis.document.querySelector('.manager-recipe-or-menu [role="menu"]');
  return globalThis.document
    .querySelector(`[id="${list.getAttribute('aria-labelledby')}"]`)
    ?.textContent.trim();
};
const iron = { ...unnamed('component'), id: 'c-iron' };

/** The trigger's name is its visible word then the menu heading; the add sentence is its tooltip. */
function assertNamed(trigger, heading, add, data) {
  assert.equal(
    trigger.getAttribute('aria-label'),
    rendered('FABRICATE.Admin.Manager.Recipe.OrTriggerName', {
      word: localized(`${ALL_OF}.Trigger`),
      heading: rendered(`${ALL_OF}.${heading}`, data),
    })
  );
  assert.equal(trigger.getAttribute('title'), rendered(`${ALL_OF}.${add}`, data));
}

describe('PickerRow: allowAllOf draws the and control', () => {
  it('names the trigger word first, titles it from the row, and opens the part kinds under its heading', async () => {
    const chosen = [];
    const { target } = await mountRow(MEMBER, iron, {
      allowAllOf: true,
      onSelect: (kind) => {
        chosen.push(kind);
      },
    });
    const name = labelOf('component', 'c-iron');
    const trigger = target.querySelector(CONVERT);
    assert.ok(trigger, 'the and control is drawn');
    assert.equal(trigger.tagName, 'BUTTON');
    assert.equal(trigger.textContent.trim(), localized(`${ALL_OF}.Trigger`));
    assertNamed(trigger, 'Heading', 'AddNamed', { name });

    await click(trigger);
    assert.equal(menuHeading(), rendered(`${ALL_OF}.Heading`, { name }));
    assert.deepEqual(
      menuItems().map((item) => item.getAttribute('data-menu-item')),
      ['alternative-component', 'alternative-tag', 'alternative-currency'],
      'every surface kind but essence and tool'
    );
    menuItems()[1].click();
    await settle();
    assert.deepEqual(chosen, ['tags']);
  });

  it('names an unpicked row as this kind, in lower case', async () => {
    const { target } = await mountRow(MEMBER, unnamed('tags'), { allowAllOf: true });
    const kind = localized('FABRICATE.Admin.Manager.Recipe.TagTypeLabel').toLocaleLowerCase();
    const trigger = target.querySelector(CONVERT);
    assertNamed(trigger, 'HeadingThis', 'AddThis', { kind });
    await click(trigger);
    assert.equal(menuHeading(), rendered(`${ALL_OF}.HeadingThis`, { kind }));
  });

  it('names a tag row by its tags, joined', async () => {
    const tagged = { ...unnamed('tags'), tags: ['hardwood', 'seasoned'] };
    const { target } = await mountRow(MEMBER, tagged, { allowAllOf: true });
    const name = 'hardwood, seasoned';
    const trigger = target.querySelector(CONVERT);
    assertNamed(trigger, 'Heading', 'AddNamed', { name });
    await click(trigger);
    assert.equal(menuHeading(), rendered(`${ALL_OF}.Heading`, { name }));
  });

  it('closes on Escape with focus back on the trigger and nothing chosen', async () => {
    const chosen = [];
    const { target } = await mountRow(MEMBER, iron, {
      allowAllOf: true,
      onSelect: (kind) => {
        chosen.push(kind);
      },
    });
    const trigger = target.querySelector(CONVERT);
    await click(trigger);
    const doc = target.ownerDocument;
    doc.dispatchEvent(
      new doc.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    await settle();
    assert.equal(menuItems().length, 0, 'the menu closed');
    assert.ok(doc.activeElement === trigger, 'focus is back on and');
    assert.deepEqual(chosen, []);
  });
});

describe('PickerRow: the rows that draw no and', () => {
  it('an essence row, which cannot be a part', async () => {
    const { target } = await mountRow(MEMBER, unnamed('essence'), { allowAllOf: true });
    assert.ok(!target.querySelector(CONVERT), 'no convert control');
  });

  it('a row offering no part kind', async () => {
    const { target } = await mountRow({ kinds: ['tool'] }, unnamed('tool'), { allowAllOf: true });
    assert.ok(!target.querySelector(CONVERT), 'no convert control');
  });

  it('a row with allowAny keeps or… and its whole menu', async () => {
    const { target } = await mountRow(SURFACES['recipe ingredient'], iron, { allowAllOf: true });
    const trigger = target.querySelector(CONVERT);
    assert.equal(trigger.textContent.trim(), localized('FABRICATE.Admin.Manager.Recipe.OrTrigger'));
    await click(trigger);
    assert.equal(menuItems().length, INGREDIENT_KINDS.length, 'essence stays offered');
  });

  it('a row without allowAllOf', async () => {
    const { target } = await mountRow(MEMBER, iron);
    assert.ok(!target.querySelector(CONVERT), 'no convert control');
  });
});
