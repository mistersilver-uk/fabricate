/**
 * `PickerRow`'s create offer for a kind other than `tags`: the last suggestion, drawn only where the
 * caller states `createTemplates[kind]` and the typed name matches no entry; choosing it hands the
 * caller `onCreate(kind, name)` and writes nothing. Asserted by the `data-recipe-option-create` hook.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n } from '../helpers/localizedCopy.js';
import {
  PICKER_ROW_MODULES,
  click,
  rowMounter,
  settle,
  type,
  unnamed,
} from '../helpers/pickerRowFixtures.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-row-create-',
  ...PICKER_ROW_MODULES,
});
const mountRow = rowMounter(harness);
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

const CATALOGUE = Object.freeze({
  standing: [
    { id: 'f-guild', label: 'Guild', icon: 'fa-solid fa-handshake' },
    { id: 'f-crown', label: 'Crown', icon: 'fa-solid fa-handshake' },
  ],
});
const CONTRACT = { kinds: ['standing'] };
const TEMPLATES = Object.freeze({ standing: 'New faction “{name}”' });
const CREATE = '[data-recipe-option-create]';
const OPTION = '[role="option"]';

/** A standing row with the create seam wired, its `onCreate` calls recorded. */
async function mountCreating(extra = {}) {
  const creates = [];
  const mounted = await mountRow(CONTRACT, unnamed('standing'), {
    catalogue: CATALOGUE,
    createTemplates: TEMPLATES,
    onCreate: (...args) => {
      creates.push(args);
    },
    ...extra,
  });
  const search = mounted.target.querySelector('[data-recipe-option-search]');
  const doc = mounted.target.ownerDocument;
  return { ...mounted, creates, search, offer: () => doc.querySelector(CREATE), doc };
}

describe('PickerRow: the create offer for a kind other than tags', () => {
  it('is the last option, named from the template, once the name matches no entry', async () => {
    const { search, offer, doc } = await mountCreating();
    await type(search, 'G');
    const options = [...doc.querySelectorAll(OPTION)];
    assert.ok(options.length > 1, 'the matching faction is offered beside the create');
    assert.equal(options.at(-1), offer(), 'the create comes last');
    assert.equal(offer().title, 'New faction “G”');
  });

  it('is not drawn without the kind’s template, nor without onCreate', async () => {
    const bare = await mountCreating({ createTemplates: {} });
    await type(bare.search, 'Thieves');
    assert.equal(bare.offer(), null, 'no template for the kind');
    harness.remount();
    const tagsOnly = await mountCreating({ createTemplates: { tags: 'New tag “{name}”' } });
    await type(tagsOnly.search, 'Thieves');
    assert.equal(tagsOnly.offer(), null, 'the tag template is the tag field’s');
    harness.remount();
    const unwired = await mountCreating({ onCreate: undefined });
    await type(unwired.search, 'Thieves');
    assert.equal(unwired.offer(), null, 'nothing to hand the name to');
  });

  it('hides on a blank name and on an entry’s label in any case', async () => {
    const { search, offer } = await mountCreating();
    await type(search, ' '.repeat(3));
    assert.equal(offer(), null, 'a blank name');
    await type(search, 'gUILD');
    assert.equal(offer(), null, 'the faction already exists');
    await type(search, 'Guilds');
    assert.ok(offer(), 'a near miss is a new name');
  });

  it('hands the trimmed name to onCreate once and writes nothing', async () => {
    const { search, offer, creates, changes } = await mountCreating();
    await type(search, '  Thieves  ');
    await click(offer());
    assert.deepEqual(creates, [['standing', 'Thieves']]);
    assert.deepEqual(changes, [], 'the caller adds the record and updates the row');
    assert.equal(search.value, '', 'the query is spent');
  });

  it('keeps a $ in the name literal, in the offer and in what it hands over', async () => {
    const { search, offer, creates } = await mountCreating();
    await type(search, "$& $1 $'");
    assert.equal(offer().title, "New faction “$& $1 $'”");
    await click(offer());
    assert.deepEqual(creates, [['standing', "$& $1 $'"]]);
  });

  it('Enter on a matching name chooses the match and creates nothing', async () => {
    const { search, creates, applied } = await mountCreating();
    await type(search, 'cro');
    search.dispatchEvent(
      new globalThis.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    await settle();
    assert.equal((await applied('enter')).id, 'f-crown');
    assert.deepEqual(creates, []);
  });
});
