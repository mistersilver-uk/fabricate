/** `EssenceBehaviorPreview` mounted, in isolation. */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { makeEssenceRow } from '../helpers/makeEssenceRow.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const ESSENCE = 'FABRICATE.Admin.Manager.Essence';
let restoreI18n;

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-essence-preview-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    // The preview builds its two synthetic tiles with this pure helper, which imports nothing.
    'src/ui/svelte/util/essencePreviewRow.js',
    // InventoryItemCard's own image leaf.
    'src/ui/svelte/util/craftingImageDefaults.js',
    // The essence colour fold, shared by the card tile, its pips and the inspector.
    'src/ui/svelte/util/essenceTint.js',
    'src/ui/svelte/apps/manager/essences/essenceStudio.js',
    'src/ui/model/essenceValidation.js',
    'src/utils/scalars.js',
  ],
  compiledModules: [
    // `Chip.svelte` travels with it.
    'src/ui/svelte/apps/manager/IconFactRow.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/Callout.svelte',
    // The REAL player tile the "How players see it" card mounts for both samples. A `.svelte` in
    // the closure but absent HANGS the suite (# cancelled) rather than failing it. It is a ListRow
    // card, and ListRow imports Medallion statically.
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/ListRow.svelte',
    'src/ui/svelte/apps/inventory/InventoryItemCard.svelte',
    'src/ui/svelte/apps/manager/essences/EssenceBehaviorPreview.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/essences/EssenceBehaviorPreview.svelte',
});

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});

describe('EssenceBehaviorPreview — "How players see it" mounts the real player tiles', () => {
  it('renders the essence tile AND its carrying component, plus the rules and live note', async () => {
    const root = await harness.mount({
      essence: makeEssenceRow({ id: 'fire', name: 'Fire', icon: 'fas fa-fire' }),
      previewCarrier: { id: 'ember-ash', name: 'Ember Ash', img: 'ember-ash.webp' },
    });

    // The essence's own inventory tile: the REAL card's essence-glyph branch.
    const tile = root.querySelector('[data-essence-preview-tile]');
    assert.ok(tile, 'the essence tile cell renders');
    assert.ok(
      tile.querySelector('.inventory-card-essence i.fa-fire'),
      'as the real essence-glyph tile'
    );
    assert.match(
      tile.querySelector('.inventory-card-name').textContent,
      /Fire/,
      "carrying the essence's name"
    );

    // The real carrying component pairs its name and artwork while carrying the pip.
    const component = root.querySelector('[data-essence-preview-component]');
    assert.ok(component, 'the carrying-component cell renders');
    const art = component.querySelector('.inventory-card-art img');
    assert.ok(
      art?.getAttribute('src').includes('ember-ash.webp'),
      'on the matching component artwork'
    );
    const pip = component.querySelector('[data-inventory-pip="essence"]');
    assert.ok(pip, 'and it carries the essence as a pip');
    assert.ok(pip.querySelector('i.fa-fire'), "the pip is the essence's own glyph");
    assert.match(
      component.querySelector('.inventory-card-name').textContent,
      /Ember Ash/,
      'named after the real carrier passed in'
    );

    // The behaviour rules list and the live-update note both survive.
    assert.ok(
      root.querySelector('[data-essence-preview-rule]'),
      'the effective-behaviour rules render'
    );
    const live = root.querySelector('[data-essence-preview-live]');
    assert.equal(live?.getAttribute('data-callout-tone'), 'info', 'the live note, an info callout');

    // Both real tiles are mounted `interactive={false}` — a preview.
    const appears = root.querySelector('[data-essence-preview-appears]');
    assert.ok(
      appears.querySelector('button') === null,
      'the preview subtree mounts no <button> at all'
    );
    assert.ok(
      appears.querySelector('[aria-pressed]') === null,
      'and nothing in it carries aria-pressed'
    );
    assert.ok(
      tile.querySelector('.inventory-card-button.is-static'),
      'the essence tile card body renders as a non-interactive static wrapper'
    );
    assert.ok(
      component.querySelector('.inventory-card-button.is-static'),
      'as does the fake carrying component'
    );
    assert.equal(
      appears.querySelectorAll('div.fabricate-list-row-open.inventory-card-button.is-static').length,
      2,
      "both are ListRow's inert form"
    );
    for (const control of appears.querySelectorAll('.inventory-card-button')) {
      assert.equal(control.tagName, 'DIV', 'a preview card draws no control');
    }
    assert.ok(
      !appears.querySelector('[data-keyboard-focus]'),
      'and nothing in it declares itself focused to Foundry'
    );
    harness.remount();
  });

  it('tints the preview essence tile to the essence colour when one is chosen', async () => {
    // The preview mounts the REAL player tile.
    const root = await harness.mount({
      essence: makeEssenceRow({ id: 'fire', name: 'Fire', colorToken: '--fab-tag-mauve' }),
    });
    const tile = root.querySelector('[data-essence-preview-tile] .inventory-card-essence');
    assert.ok(tile, 'the essence tile renders');
    assert.equal(tile.getAttribute('data-inventory-essence-tint'), 'mauve');
    assert.match(
      tile.getAttribute('style') || '',
      /--fab-essence-tint:\s*var\(--fab-tag-mauve\)/,
      'the real tile carries the tint var, so the preview matches the player app'
    );
    harness.remount();
  });

  it('uses the localized Inventory tile fallback only when no carrier exists', async () => {
    const root = await harness.mount({
      essence: makeEssenceRow({ id: 'fire', name: 'Fire' }),
    });
    const component = root.querySelector('[data-essence-preview-component]');
    assert.equal(
      component.querySelector('.inventory-card-name').textContent.trim(),
      localized(`${ESSENCE}.Preview.InventoryTileName`)
    );
    assert.match(
      component.querySelector('.inventory-card-art img').getAttribute('src'),
      /pack-engraved-leather-leaf-tan\.webp$/
    );
    harness.remount();
  });

  it('leaves the preview essence tile untinted (accent) when the essence has no colour', async () => {
    const root = await harness.mount({
      essence: makeEssenceRow({ id: 'fire', name: 'Fire' }),
    });
    const tile = root.querySelector('[data-essence-preview-tile] .inventory-card-essence');
    assert.ok(tile, 'the essence tile renders');
    assert.equal(tile.hasAttribute('data-inventory-essence-tint'), false);
    assert.doesNotMatch(tile.getAttribute('style') || '', /--fab-essence-tint/);
    harness.remount();
  });

  it('tints the "On a component" preview pip to the essence colour when one is chosen', async () => {
    // The carrying component's essence PIP takes the essence's own colour, not the fixed
    // `--fab-text`. `buildEssencePreviewRow` shapes `colorToken` onto the pip, and
    // `InventoryItemCard` emits the `--fab-pip-tint`
    // inline var for it — the same mechanism the essence tile above already uses.
    const root = await harness.mount({
      essence: makeEssenceRow({ id: 'fire', name: 'Fire', colorToken: '--fab-tag-mauve' }),
      previewCarrier: { id: 'ember-ash', name: 'Ember Ash', img: 'ember-ash.webp' },
    });
    const pip = root.querySelector(
      '[data-essence-preview-component] [data-inventory-pip="essence"]'
    );
    assert.ok(pip, 'the carrying component renders the essence pip');
    assert.equal(pip.getAttribute('data-inventory-pip-tint'), 'mauve');
    assert.match(
      pip.getAttribute('style') || '',
      /--fab-pip-tint:\s*var\(--fab-tag-mauve\)/,
      'the pip carries the tint var, so the preview matches the coloured player pip'
    );
    harness.remount();
  });

  it('leaves the "On a component" preview pip untinted when the essence has no colour', async () => {
    const root = await harness.mount({
      essence: makeEssenceRow({ id: 'fire', name: 'Fire' }),
      previewCarrier: { id: 'ember-ash', name: 'Ember Ash', img: 'ember-ash.webp' },
    });
    const pip = root.querySelector(
      '[data-essence-preview-component] [data-inventory-pip="essence"]'
    );
    assert.ok(pip, 'the carrying component renders the essence pip');
    assert.equal(pip.hasAttribute('data-inventory-pip-tint'), false);
    assert.doesNotMatch(pip.getAttribute('style') || '', /--fab-pip-tint/);
    harness.remount();
  });

  it('flags a disabled essence with the Disabled pill in the card header', async () => {
    const root = await harness.mount({
      essence: makeEssenceRow({ id: 'aether', name: 'Aether', enabled: false }),
    });
    assert.ok(
      mentions(
        root.querySelector('.manager-essence-preview-appears-head').textContent,
        `${ESSENCE}.Status.Disabled`
      ),
      'the disabled state is still surfaced beside the "How players see it" kicker'
    );
    assert.ok(root.querySelector('[data-essence-preview-tile]'), 'and the real tile still renders');
    harness.remount();

    const enabled = await harness.mount({
      essence: makeEssenceRow({ id: 'aether', name: 'Aether', enabled: true }),
    });
    assert.ok(
      !mentions(
        enabled.querySelector('.manager-essence-preview-appears-head').textContent,
        `${ESSENCE}.Status.Disabled`
      ),
      'an enabled essence carries no Disabled pill'
    );
    harness.remount();
  });

  it('draws the whole panel, and the three retired suppression props are inert', async () => {
    // ── THE INSPECTOR PATH ──────────────────────────────────────────────────────────────────
    // `showIdentity` / `showLiveNote` / `showEffectiveKicker` have no callers: the browser
    // inspector draws the reference's `ON CRAFT IN <system>` cards itself, so passing all
    // three `false` changes nothing here.
    const root = await harness.mount({
      essence: makeEssenceRow({ id: 'fire', name: 'Fire' }),
      showIdentity: false,
      showLiveNote: false,
      showEffectiveKicker: false,
    });
    // `assert.ok(!el)`, never `assert.equal(el, null)`.
    assert.ok(Boolean(root.querySelector('[data-essence-preview-appears]')), 'the card renders');
    assert.ok(Boolean(root.querySelector('.inventory-card')), 'and the real player tiles mount');
    assert.ok(Boolean(root.querySelector('[data-essence-preview-live]')), 'and the live note');
    assert.ok(root.querySelector('[data-essence-preview-rule]'), 'and the rules list');
    harness.remount();
  });

  it('words the two behaviour rows for the LAYER it is describing', async () => {
    // ── Layered wording ─────────────────────────────────────────────────────────────────────
    // At world scope the reference says who INHERITS — `Default effects from Starlit Filament`
    // over `Systems that inherit copy these onto anything crafted with it`
    // (`tmp/proto/essence-entry.png`). Wording of `Transfers active effects / From None`
    // at both scopes would mention no system or inheritance, so a GM editing a record every
    // crafting system copies could not tell that from this panel.
    const essence = makeEssenceRow({
      id: 'aether',
      name: 'Aether',
      hasEffectTransfer: true,
      hasPropertyMacro: true,
    });
    const shared = {
      essence,
      effectTransferEnabled: true,
      propertyMacrosEnabled: true,
      sourceName: 'Starlit Filament',
      macroName: 'Brittle Temper',
    };

    const world = await harness.mount({ ...shared, scope: 'world' });
    const worldRows = [...world.querySelectorAll('[data-essence-preview-rule]')].map((row) =>
      row.textContent.replace(/\s+/g, ' ').trim()
    );
    const worldText = worldRows.join(' | ');
    for (const expected of [
      rendered(`${ESSENCE}.Preview.DefaultEffects`, { name: shared.sourceName }),
      localized(`${ESSENCE}.Preview.DefaultEffectsHint`),
      rendered(`${ESSENCE}.Preview.DefaultMacro`, { name: shared.macroName }),
      localized(`${ESSENCE}.Preview.DefaultMacroHint`),
    ]) {
      assert.ok(worldText.includes(expected), expected);
    }
    harness.remount();

    // NEGATIVE CONTROL: the system-scope wording is untouched.
    const system = await harness.mount(shared);
    const systemRows = [...system.querySelectorAll('[data-essence-preview-rule]')]
      .map((row) => row.textContent.replace(/\s+/g, ' ').trim())
      .join(' | ');
    assert.ok(mentions(systemRows, `${ESSENCE}.Preview.Transfers`));
    assert.ok(!mentions(systemRows, `${ESSENCE}.Preview.DefaultEffects`));
    assert.ok(!mentions(systemRows, `${ESSENCE}.Preview.DefaultMacro`));
    harness.remount();
  });
});
