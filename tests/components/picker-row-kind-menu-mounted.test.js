/**
 * `PickerRowKindMenu`'s copy is the caller's: the ingredient side keeps "Accept
 * instead" and its hint, and a result row passes its own eyebrow and hint. The trigger is named by
 * its visible word, then the eyebrow, so its name holds what it shows.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  KIND_MENU_COMPILED_MODULES,
  KIND_MENU_RAW_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const RECIPE = 'FABRICATE.Admin.Manager.Recipe';
let restoreI18n;

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-kind-menu-',
  rawModules: [
    ...KIND_MENU_RAW_MODULES,
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    'src/ui/svelte/components/pickerRowKinds.js',
  ],
  compiledModules: KIND_MENU_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/components/PickerRowKindMenu.svelte',
});

const settle = () => new Promise((done) => setTimeout(done, 0));

async function openMenu(props) {
  const target = await harness.mount({ kinds: ['component', 'currency', 'knowledge'], ...props });
  const trigger = target.querySelector('.manager-recipe-or-trigger');
  trigger.click();
  await settle();
  const heading = target.ownerDocument.querySelector('.manager-action-menu-heading');
  return { trigger, heading: heading?.textContent.trim() ?? null };
}

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('PickerRowKindMenu: the caller’s eyebrow and hint', () => {
  it('reads the ingredient side’s copy when the caller passes none', async () => {
    const { trigger, heading } = await openMenu({});
    assert.equal(heading, localized(`${RECIPE}.AcceptInstead`));
    assert.equal(
      trigger.getAttribute('aria-label'),
      rendered(`${RECIPE}.OrTriggerName`, {
        word: localized(`${RECIPE}.OrTrigger`),
        heading: localized(`${RECIPE}.AcceptInstead`),
      })
    );
    assert.equal(trigger.getAttribute('title'), localized(`${RECIPE}.OrTriggerHint`));
  });

  it('draws the trigger as text alone, with no glyph', async () => {
    const { trigger } = await openMenu({});
    assert.equal(trigger.querySelectorAll('i, svg').length, 0, 'no branch glyph');
    assert.equal(trigger.textContent.trim(), localized(`${RECIPE}.OrTrigger`));
  });

  it('heads the panel, names the trigger and titles it with a result row’s copy', async () => {
    const copy = {
      heading: 'Add an alternative',
      hint: 'Offer another reward in place of this one.',
    };
    const { trigger, heading } = await openMenu(copy);
    assert.equal(heading, copy.heading);
    assert.equal(
      trigger.getAttribute('aria-label'),
      rendered(`${RECIPE}.OrTriggerName`, {
        word: localized(`${RECIPE}.OrTrigger`),
        heading: copy.heading,
      })
    );
    assert.equal(trigger.getAttribute('title'), copy.hint);
    const entries = [...trigger.ownerDocument.querySelectorAll('[role="menuitem"]')];
    assert.deepEqual(
      entries.map((entry) => entry.textContent.trim()),
      [
        localized(`${RECIPE}.ComponentTypeLabel`),
        localized(`${RECIPE}.CurrencyTypeLabel`),
        localized(`${RECIPE}.KnowledgeTypeLabel`),
      ]
    );
  });
});
