/**
 * The Component Rules editor's identity callout.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { COMPONENT_SCOPE_LEAF_MODULES } from '../helpers/componentScopeMountModules.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-component-identity-strip-',
  rawModules: [
    // The callout writes the attribution sentence itself.
    ...COMPONENT_SCOPE_LEAF_MODULES,
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/utils/componentCategories.js',
    // The one implementation behind both category shims; imports nothing.
    'src/utils/categoryNormalization.js',
  ],
  compiledModules: [
    // The manager's one chip. A `.svelte` the tree renders but the harness omits
    // HANGS the suite rather than failing it.
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/apps/manager/component/ComponentIdentityStrip.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/component/ComponentIdentityStrip.svelte',
});

const COMP = 'FABRICATE.Admin.Manager.Component';
const SYSTEM = 'Mythwright Forge';
const SWAPPED_NAME = 'Silver Ore';
let restoreI18n;

const LINKED = {
  id: 'c1',
  name: 'Iron Ore',
  img: 'icons/commodities/metal/ore-chunk-grey.webp',
  description: 'Unrefined metal.',
  registeredItemUuidDisplay: 'Compendium.fabricate.items.iron-ore',
  hasRegisteredItemUuid: true,
  sourceMissing: false,
};

function track(overrides = {}) {
  const opened = [];
  return {
    opened,
    props: {
      component: { ...LINKED },
      hasWorldEntry: true,
      memberCount: 3,
      systemName: SYSTEM,
      onOpenWorldEntry: (id) => opened.push(id),
      ...overrides,
    },
  };
}

describe('ComponentIdentityStrip — the reference callout', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('preserves BOTH data-component-edit-section hooks the smoke harness hard-waits on', async () => {
    // `scripts/foundry-test-run.mjs` waits on "identity" and "source". The "source"
    // wait aborts the smoke run before every downstream frame, and a failing smoke step is never
    // waivable. None of this is visible to `npm test` — hence this pin.
    const { props } = track();
    const target = await harness.mount(props);
    assert.ok(target.querySelector('[data-component-edit-section="identity"]'));
    assert.ok(target.querySelector('[data-component-edit-section="source"]'));
    harness.remount();
  });

  it('resolves the "source" hook in the state that WITHHOLDS the exit', async () => {
    // The half of the hook contract a happy-path fixture cannot see. The exit is withheld for a
    // component with no catalogue entry, so a hook parked on that button would resolve in the
    // common case and abort the smoke run the first time a legacy world reached this screen.
    const { props } = track({ hasWorldEntry: false });
    const target = await harness.mount(props);
    assert.ok(
      !target.querySelector('[data-component-edit-action="open-world-entry"]'),
      'the exit really is absent in this state — otherwise the assertion below is vacuous'
    );
    assert.ok(target.querySelector('[data-component-edit-section="source"]'));
    harness.remount();
  });

  it('draws ONE callout: the name, the World catalogue pill, the note and one exit', async () => {
    // The banner is one callout, not two stacked cards.
    const { props } = track();
    const target = await harness.mount(props);

    assert.equal(
      target.querySelector('[data-component-edit-field="name"]').textContent.trim(),
      LINKED.name
    );
    assert.equal(
      target.querySelector('[data-component-world-pill]').textContent.trim(),
      localized(`${COMP}.WorldCataloguePill`)
    );
    assert.equal(
      target.querySelector('[data-component-identity-note]').textContent.trim(),
      rendered(`${COMP}.SharedNoteEditor`, { count: 2, system: SYSTEM }),
      'the attribution sentence clamps to OTHER systems and names the one being edited'
    );
    assert.equal(
      target.querySelectorAll('[data-component-edit-action="open-world-entry"]').length,
      1,
      'and the card has exactly one exit'
    );
    harness.remount();
  });

  it('states no sharing for a component one system holds, and counts one other for two', async () => {
    // An imported component starts held by its system alone.
    const noteFor = async (memberCount) => {
      const target = await harness.mount(track({ memberCount }).props);
      const note = target.querySelector('[data-component-identity-note]').textContent.trim();
      harness.remount();
      return note;
    };

    assert.equal(
      await noteFor(1),
      rendered(`${COMP}.SharedNoteEditorNone`, { system: SYSTEM })
    );
    assert.equal(
      await noteFor(2),
      rendered(`${COMP}.SharedNoteEditorOne`, { count: 1, system: SYSTEM })
    );
  });

  it('and that pill is the reference MICRO scale, taken from the primitive', async () => {
    // The reference draws it at `padding: 2px 8px`, a stadium corner and `600 9px`, which is
    // `Chip`'s shipped `density="list"` to within the one pixel of vertical padding that
    // component's docblock records. The class is the assertion because the geometry is declared
    // in `Chip.svelte`'s scoped block and nowhere else: a caller that restated it in the global
    // sheet would be INERT, which is exactly what the deleted
    // `.manager-chip.manager-component-world-pill` rule was — that sheet is imported at
    // `layer(modules)` and the primitive's block is unlayered, so all six of its declarations
    // lose and every one of them lands on the default.
    const { props } = track();
    const target = await harness.mount(props);
    const pill = target.querySelector('[data-component-world-pill]');
    assert.ok(
      pill.classList.contains('is-list'),
      `the pill takes the micro scale from the primitive; it carried "${pill.className}"`
    );
    assert.ok(
      !pill.classList.contains('manager-component-world-pill'),
      'and it no longer carries the hook of a rule that could never paint it'
    );
    harness.remount();
  });

  it('and it is a FLAT PLATE in the info family, not a wash on a panel of that family', async () => {
    // The reference draws this badge inside its info-soft callout and does not tint
    // it: a flat `--bg1` surface behind an info hairline with info ink, so it reads as a
    // separate surface sitting ON the panel. `tone="info"` alone cannot say that — it would put
    // an info-soft fill on an info-soft callout, and the badge would
    // dissolve into the card, which is why this pill carries no tone.
    const { props } = track();
    const target = await harness.mount(props);
    const pill = target.querySelector('[data-component-world-pill]');
    assert.ok(
      pill.classList.contains('is-info'),
      `the badge belongs to the info family, which owns its hairline and its ink; ` +
        `it carried "${pill.className}"`
    );
    assert.ok(
      pill.classList.contains('is-outlined'),
      `and that family arrives as a PLATE rather than a wash; it carried "${pill.className}"`
    );
    assert.ok(
      pill.classList.contains('is-list'),
      'and both paint axes compose with the micro scale rather than displacing it'
    );
    harness.remount();
  });

  it('has no source drop target, no source kebab and no premise note', async () => {
    // The source Item is authored on the world entry, so the strip draws none of these.
    const { props } = track();
    const target = await harness.mount(props);
    assert.ok(!target.querySelector('[data-component-edit-action="replace-source"]'));
    assert.ok(!target.querySelector('[data-component-source-dropzone]'));
    assert.ok(!target.querySelector('.manager-component-overflow-trigger'));
    assert.ok(!target.querySelector('[data-component-identity-premise]'));
    assert.ok(
      !target.querySelector('[data-component-edit-action="open-source"]'),
      'and the name is no longer a control that opens the linked Item sheet'
    );
    harness.remount();
  });

  it('its exit invokes the navigation prop with the component id', async () => {
    // The prop defaults to a no-op at the call site.
    const { opened, props } = track();
    const target = await harness.mount(props);
    target.querySelector('[data-component-edit-action="open-world-entry"]').click();
    assert.deepEqual(opened, ['c1']);
    assert.ok(Boolean(target), 'the click was dispatched against a real mount');
    harness.remount();
  });

  it('withholds the pill, the note and the exit with no catalogue entry, and says so', async () => {
    const { props } = track({ hasWorldEntry: false });
    const target = await harness.mount(props);
    assert.ok(!target.querySelector('[data-component-world-pill]'));
    assert.ok(!target.querySelector('[data-component-identity-note]'));
    assert.equal(
      target.querySelector('[data-component-identity-unlinked-hint]').textContent.trim(),
      rendered(`${COMP}.Identity.NoCatalogueEntry`, { system: SYSTEM }),
      'a component the world corpus has no record of is not claimed to be shared'
    );
    harness.remount();
  });

  it('reads the LIVE prop, so a world-side identity edit re-renders here', async () => {
    // `ComponentEditView` re-seeds its drafts only when `componentKey` changes.
    const { props } = track();
    const first = await harness.mount(props);
    assert.equal(
      first.querySelector('[data-component-edit-field="name"]').textContent.trim(),
      LINKED.name,
      'the control reading, before the swap'
    );
    const swapped = await harness.mount({
      ...props,
      component: { ...LINKED, name: SWAPPED_NAME },
    });
    assert.equal(
      swapped.querySelector('[data-component-edit-field="name"]').textContent.trim(),
      SWAPPED_NAME,
      'the callout follows the live prop'
    );
    harness.remount();
  });
});

describe('ComponentIdentityStrip — source fields never enter the draft', () => {
  it('the editor never carries source fields through isDirty/draftSignature/buildUpdates', () => {
    // A SOURCE-TEXT assertion on purpose. The failure this guards is invisible at
    // runtime: staging a swap into the draft still "works" — it just skips the durable
    // identity restamping, and nothing observable breaks until crafting misbehaves in
    // an unrelated surface later.
    const source = readFileSync(
      resolve(repoRoot, 'src/ui/svelte/apps/manager/ComponentEditView.svelte'),
      'utf8'
    );
    const script = source.split('</script>')[0] || source;

    for (const sourceField of [
      'registeredItemUuid',
      'originItemUuid',
      'aliasItemUuids',
      'sourceMissing',
      'hasRegisteredItemUuid',
    ]) {
      assert.ok(
        !script.includes(sourceField),
        `the component editor's script must not touch the source field '${sourceField}' — ` +
          'source actions commit immediately through services.on*, they are never staged'
      );
    }

    // buildUpdates emits exactly the AUTHORED fields, and no source among them.
    const buildUpdates = script.slice(
      script.indexOf('function buildUpdates()'),
      script.indexOf('function buildDraftSummary()')
    );
    assert.ok(buildUpdates.length > 0, 'expected to locate buildUpdates');
    for (const emitted of ['updates.category', 'updates.tags', 'updates.essences', 'updates.salvage']) {
      assert.ok(buildUpdates.includes(emitted), `buildUpdates should emit ${emitted}`);
    }
    assert.ok(
      !/updates\.(name|img|description|registeredItemUuid|originItemUuid)/.test(buildUpdates),
      'buildUpdates must never emit a source-owned or item-owned field'
    );
  });
});
