import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { assertWell } from '../helpers/containerLevels.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { managerText, withKeyedI18n } from '../helpers/recipeEditCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipe-item-overview-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/util/appLocalizer.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/ItemDropZone.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    // The shared eyebrow. All three field labels are `<Kicker>`s.
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/apps/manager/recipe-item/RecipeItemOverviewTab.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/recipe-item/RecipeItemOverviewTab.svelte',
});

const LINKED_ITEM = {
  uuid: 'Item.abc',
  name: 'Ashfall Compendium',
  img: 'a.png',
  type: 'Tome',
  description: 'A heavy tome.',
};
withKeyedI18n(harness);
before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('ItemDropZone emits the namespace root its rules are anchored on', () => {
  /* THE ONE ASSERTION IN THIS REPOSITORY THAT READS THE LINK FIELD'S RENDERED ROOT. */
  it('writes `fabricate-link-field` first on its root div, in the linked state', async () => {
    const root = await harness.mount({
      recipeItem: { id: 'ri1', enabled: true, caps: { item: {}, learn: {} } },
      linkedItem: LINKED_ITEM,
    });
    const zone = root.querySelector('[data-manager-item-drop-zone]');
    assert.ok(Boolean(zone), 'the tab must render the zone at all');
    assert.equal(zone.tagName.toLowerCase(), 'div');
    assert.equal(
      zone.className.replaceAll(/ ?svelte-[a-z0-9]+/g, ''),
      'fabricate-link-field manager-item-drop-zone is-linked',
      'the root must carry the primitive`s own namespace class FIRST -- every re-rooted rule in ' +
        '`styles/fabricate.css` names it as the leading compound -- then the zone`s own class, ' +
        'then whichever state the caller`s props put it in'
    );
  });

  it('writes it on the ROOT div and not on a nested one', async () => {
    // THE MUTATION CONTROL'S TARGET, stated as an assertion so the control has something to flip.
    const root = await harness.mount({
      recipeItem: { id: 'ri1', enabled: true, caps: { item: {}, learn: {} } },
      linkedItem: LINKED_ITEM,
    });
    const copy = root.querySelector('.manager-item-drop-zone-copy');
    assert.ok(Boolean(copy), 'the copy column must render, or this control has no subject');
    assert.ok(
      !copy.classList.contains('fabricate-link-field'),
      'the copy column carries the family root, which belongs on the zone`s own root div: every ' +
        'rule in the sheet roots at it as an ancestor of this column, so a root here matches ' +
        'nothing the column contains'
    );
    assert.ok(
      Boolean(copy.closest('.fabricate-link-field')),
      'and the column must still sit UNDER the root, which is the relationship the sheet encodes'
    );
  });

  it('renders the two faces of its DERIVED hook bag, one per link state, never both', async () => {
    // `data-recipe-item-link` and `data-recipe-item-dropzone` come from the one `hookAttrs` bag the
    // caller hands the primitive. They key on `item`, not on the caller's id, so this site's bag is
    // `$derived` on its own link state; a static object here would render both or neither, and
    // that is a state no mount of a single face can see.
    const linked = await harness.mount({
      recipeItem: { id: 'ri1', enabled: true, caps: { item: {}, learn: {} } },
      linkedItem: LINKED_ITEM,
    });
    const linkedZone = linked.querySelector('[data-manager-item-drop-zone]');
    assert.ok(linkedZone.hasAttribute('data-recipe-item-link'), 'the linked face names itself');
    assert.ok(
      !linkedZone.hasAttribute('data-recipe-item-dropzone'),
      'and it must not ALSO carry the empty face`s hook, which is what a static bag would do'
    );
    harness.remount();

    const unlinked = await harness.mount({
      recipeItem: { id: 'ri1', enabled: true, caps: { item: {}, learn: {} } },
      linkedItem: null,
    });
    const emptyZone = unlinked.querySelector('[data-manager-item-drop-zone]');
    assert.ok(emptyZone.hasAttribute('data-recipe-item-dropzone'), 'the empty face names itself');
    assert.ok(
      !emptyZone.hasAttribute('data-recipe-item-link'),
      'and it must not ALSO carry the linked face`s hook'
    );
    assert.equal(
      emptyZone.className.replaceAll(/ ?svelte-[a-z0-9]+/g, ''),
      'fabricate-link-field manager-item-drop-zone',
      'and the root still leads in the empty state, where `is-linked` is absent'
    );
  });
});

describe('RecipeItemOverviewTab (mounted)', () => {
  it('renders the filled link chip with name, copy and unlink (no raw UUID text)', async () => {
    const root = await harness.mount({
      recipeItem: { id: 'ri1', enabled: true, caps: { item: {}, learn: {} } },
      linkedItem: LINKED_ITEM,
    });
    assert.ok(root.querySelector('[data-recipe-item-link]'), 'expected the filled link chip');
    // The raw UUID text is no longer shown — the Copy button carries it.
    assert.ok(root.querySelector('[data-recipe-item-uuid]') === null);
    assert.ok(!root.querySelector('[data-item-drop-zone-uuid]'), 'nor does the zone draw it');
    assert.equal(
      root.querySelector('[data-recipe-item-name]').textContent.trim(),
      LINKED_ITEM.name
    );
    assert.equal(
      root.querySelector('[data-recipe-item-description]').textContent.trim(),
      LINKED_ITEM.description
    );
    assert.ok(root.querySelector('[data-recipe-item-copy-uuid]'));
    assert.ok(root.querySelector('[data-recipe-item-unlink]'));
    assert.ok(root.querySelector('[data-recipe-item-dropzone]') === null);
  });

  it('shows a drag-only drop zone and placeholder name when unlinked', async () => {
    const root = await harness.mount({
      recipeItem: { id: 'ri1', enabled: true, caps: { item: {}, learn: {} } },
      linkedItem: null,
    });
    const dropzone = root.querySelector('[data-recipe-item-dropzone]');
    assert.ok(dropzone, 'expected the empty drop zone');
    assert.ok(root.querySelector('[data-recipe-item-link]') === null);
    assert.equal(
      root.querySelector('[data-recipe-item-name]').textContent.trim(),
      managerText('RecipeItem.Overview.NamePlaceholder')
    );
  });

  it('does not open a picker and links only from a dropped Item UUID', async () => {
    const calls = [];
    const root = await harness.mount({
      recipeItem: { id: 'ri1', enabled: true, caps: { item: {}, learn: {} } },
      linkedItem: null,
      onLinkItem: (uuid) => calls.push(uuid),
    });
    const dropzone = root.querySelector('[data-recipe-item-dropzone]');
    dropzone.click();
    assert.ok(document.querySelector('.manager-item-picker-dialog') === null);
    assert.deepEqual(calls, []);

    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', {
      value: {
        getData: () =>
          JSON.stringify({
            type: 'Item',
            uuid: 'Compendium.fabricate.items.Item.primer',
          }),
      },
    });
    dropzone.dispatchEvent(drop);
    assert.deepEqual(calls, ['Compendium.fabricate.items.Item.primer']);

    // Rejects every payload that is not an Item naming a document.
    for (const payload of [
      { type: 'Actor', uuid: 'Actor.hero' },
      { type: 'Macro', uuid: 'Macro.dc' },
      { type: 'Item' },
      { type: 'Item', uuid: '   ' },
      { type: 'Item', pack: 'fabricate.items' },
    ]) {
      const rejectedDrop = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(rejectedDrop, 'dataTransfer', {
        value: { getData: () => JSON.stringify(payload) },
      });
      dropzone.dispatchEvent(rejectedDrop);
    }
    assert.deepEqual(
      calls,
      ['Compendium.fabricate.items.Item.primer'],
      'the shared Item drop zone rejects non-Item and document-less drag shapes'
    );

    // The legacy COMPENDIUM shape `{ pack, id }` — no `uuid`.
    const legacyDrop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(legacyDrop, 'dataTransfer', {
      value: {
        getData: () => JSON.stringify({ type: 'Item', pack: 'fabricate.items', id: 'legacy' }),
      },
    });
    dropzone.dispatchEvent(legacyDrop);
    assert.deepEqual(calls, [
      'Compendium.fabricate.items.Item.primer',
      'Compendium.fabricate.items.legacy',
    ]);
  });

  it('fires onUnlinkItem when Unlink is clicked', async () => {
    let unlinked = 0;
    const root = await harness.mount({
      recipeItem: { id: 'ri1', enabled: true, caps: { item: {}, learn: {} } },
      linkedItem: LINKED_ITEM,
      onUnlinkItem: () => {
        unlinked += 1;
      },
    });
    root.querySelector('[data-recipe-item-unlink]').click();
    assert.equal(unlinked, 1);
  });

  it('routes Copy UUID through the Manager clipboard/notification seam', async () => {
    const copied = [];
    const root = await harness.mount({
      recipeItem: { id: 'ri1', enabled: true, caps: { item: {}, learn: {} } },
      linkedItem: LINKED_ITEM,
      onCopyItemUuid: (uuid) => copied.push(uuid),
    });
    root.querySelector('[data-recipe-item-copy-uuid]').click();
    assert.deepEqual(copied, ['Item.abc']);
  });

  it('emits an enabled patch when the toggle is clicked', async () => {
    const patches = [];
    const root = await harness.mount({
      recipeItem: { id: 'ri1', enabled: true, caps: { item: {}, learn: {} } },
      linkedItem: LINKED_ITEM,
      onPatch: (patch) => patches.push(patch),
    });
    const toggle = root.querySelector('[data-recipe-item-enabled]');
    assert.ok(toggle.classList.contains('is-on'));
    toggle.click();
    assert.deepEqual(patches, [{ enabled: false }]);
  });

  it('draws the read-only values and the enabled row as wells, the placeholder as a state', async () => {
    const root = await harness.mount({
      recipeItem: { id: 'ri1', enabled: true, caps: { item: {}, learn: {} } },
      linkedItem: null,
    });
    const name = root.querySelector('[data-recipe-item-name]');
    assertWell(name, 'the name', { tone: '' });
    assert.ok(name.classList.contains('is-placeholder'), 'an unlinked name reads as a placeholder');
    assertWell(root.querySelector('[data-recipe-item-description]'), 'the description');
    const toggle = root.querySelector('[data-recipe-item-enabled]');
    assertWell(toggle.parentElement, 'the enabled row');
    assert.ok(Boolean(root.querySelector('.fab-kicker')), 'the field labels are kickers');
  });
});
