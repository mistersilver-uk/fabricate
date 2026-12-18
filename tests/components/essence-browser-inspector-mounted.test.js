/** The selected-essence inspector's rail sections, mounted on their own. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { installMacroHooks } from '../helpers/macroHooksFake.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const ON_CRAFT = 'FABRICATE.Admin.Manager.Essence';
let restoreI18n;

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-essence-inspector-',
  componentPath: 'src/ui/svelte/apps/manager/essences/EssenceBrowserInspector.svelte',
  rawModules: [
    ...STATUS_TONE_RAW_MODULES,
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/apps/manager/scoped/scopedStudio.js',
    'src/ui/svelte/apps/manager/scoped/essenceScoped.js',
    'src/ui/svelte/apps/manager/essences/essenceStudio.js',
    'src/ui/model/essenceValidation.js',
    'src/ui/model/macroReference.js',
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/svelte/stores/worldScopeProjection.js',
    'src/systems/worldVocabulary.js',
    'src/ui/model/vocabularyUsage.js',
    'src/utils/ingredientOptionLeaves.js',
    'src/utils/componentCategories.js',
    'src/utils/categoryNormalization.js',
    'src/utils/recipeCategories.js',
    'src/systems/componentScope.js',
    'src/systems/essenceScope.js',
    'src/systems/toolScope.js',
    'src/systems/scopedDefinitions.js',
    'src/systems/SettingsBackedStore.js',
    'src/systems/scopedDefinitionStore.js',
    'src/utils/scalars.js',
    'src/systems/worldScopeEntityGrouping.js',
    'src/utils/definitionIndex.js',
    'src/utils/sourceReferenceUnion.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    'src/ui/svelte/util/appLocalizer.js',
  ],
  compiledModules: [
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/Field.svelte',
    ...PAGINATION_COMPILED_MODULES,
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/ArmedDangerButton.svelte',
    'src/ui/svelte/components/EssenceSourceSelector.svelte',
    'src/ui/svelte/apps/manager/scoped/MembershipActions.svelte',
    'src/ui/svelte/apps/manager/scoped/SystemRulesRoster.svelte',
    'src/ui/svelte/components/Rail.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/apps/manager/IconFactRow.svelte',
    'src/ui/svelte/apps/manager/InspectorPanel.svelte',
    'src/ui/svelte/apps/manager/essences/EssenceBrowserInspector.svelte',
  ],
});

const ESSENCE = {
  id: 'earth',
  name: 'Earth',
  enabled: true,
  colorToken: '',
  componentUsageCount: 0,
};

/** What the section's `aria-labelledby` names, or null when it is not a named group. */
const named = (section) =>
  section.getAttribute('role') === 'group'
    ? globalThis.document.querySelector(`[id="${section.getAttribute('aria-labelledby')}"]`)
        ?.textContent
    : null;

describe('EssenceBrowserInspector rail sections', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('names the on-craft section for its system', async () => {
    const systemName = 'Alchemy';
    const root = await harness.mount({ essence: ESSENCE, showSourceUi: true, systemName });
    assert.equal(
      named(root.querySelector('[data-essence-section="oncraft"]')),
      rendered(`${ON_CRAFT}.OnCraftIn`, { system: systemName })
    );
  });

  it('falls back to a bare "On craft" with no system name', async () => {
    const root = await harness.mount({ essence: ESSENCE, showSourceUi: true });
    assert.equal(
      named(root.querySelector('[data-essence-section="oncraft"]')),
      localized(`${ON_CRAFT}.Tabs.OnCraft`)
    );
  });

  it('leaves the hero, stats, actions and systems sections unnamed', async () => {
    const root = await harness.mount({
      essence: ESSENCE,
      showSourceUi: true,
      systemName: 'Alchemy',
      systemRows: [{ systemId: 'sys-a', systemName: 'Alchemy', member: true, enabled: true }],
      memberCount: 1,
      rosterSize: 1,
    });
    const sections = [
      '[data-essence-browser-inspector]',
      ...['stats', 'systems', 'actions'].map((id) => `[data-essence-section="${id}"]`),
    ];
    for (const selector of sections) {
      const section = root.querySelector(`.fab-rail${selector}`);
      assert.ok(section, `NON-VACUITY: ${selector} renders as a rail section`);
      assert.equal(named(section), null, `${selector} stays unnamed`);
      assert.ok(!section.hasAttribute('aria-labelledby'));
    }
  });
});

describe('EssenceBrowserInspector macro card follows a renamed macro', () => {
  const UUID = 'Macro.binding';
  const LINKED = { ...ESSENCE, propertyMacroUuid: UUID, hasPropertyMacro: true };
  let hooks;
  let docs;
  let previousFromUuid;

  const settle = async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
    await new Promise((done) => setTimeout(done, 0));
  };
  const card = (root) => root.querySelector('[data-essence-oncraft-card="macro"]');
  const mountLinked = () =>
    harness.mount({ essence: LINKED, showSourceUi: true, showPropertyMacroUi: true });
  const fire = async (name, doc, changes = null) => {
    globalThis.Hooks.callAll(name, doc, changes);
    await settle();
  };

  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  beforeEach(() => {
    hooks = installMacroHooks();
    docs = new Map([[UUID, { uuid: UUID, name: 'Binder', type: 'script' }]]);
    previousFromUuid = globalThis.fromUuid;
    Object.assign(globalThis, { fromUuid: async (uuid) => docs.get(uuid) ?? null });
  });
  afterEach(() => {
    hooks.restore();
    harness.remount();
    if (previousFromUuid) Object.assign(globalThis, { fromUuid: previousFromUuid });
    else delete globalThis.fromUuid;
  });

  it('titles the card with the renamed macro', async () => {
    const root = await mountLinked();
    await settle();
    assert.match(card(root).textContent, /Binder/);
    docs.set(UUID, { uuid: UUID, name: 'Binder 2', type: 'script' });
    await fire('updateMacro', docs.get(UUID), { name: 'Binder 2' });
    assert.match(card(root).textContent, /Binder 2/);
  });

  it('falls back to the uuid segment for a deleted macro, whatever a late rename says', async () => {
    const root = await mountLinked();
    await settle();
    const gone = docs.get(UUID);
    docs.delete(UUID);
    await fire('deleteMacro', gone);
    assert.ok(card(root).textContent.includes('binding'));
    assert.ok(!card(root).textContent.includes('Binder'));
    await fire('updateMacro', { ...gone, name: 'Late' }, { name: 'Late' });
    assert.ok(card(root).textContent.includes('binding'));
    assert.ok(!card(root).textContent.includes('Late'));
  });

  it('drops its subscriptions on unmount', async () => {
    const root = await mountLinked();
    await settle();
    assert.equal(hooks.live(), 2);
    harness.remount();
    assert.equal(hooks.live(), 0);
    await fire('updateMacro', docs.get(UUID), { name: 'Gone' });
    assert.ok(!root.textContent.includes('Gone'));
  });

  it('shows the id label with no fromUuid, and still subscribes', async () => {
    delete globalThis.fromUuid;
    const root = await mountLinked();
    await settle();
    assert.ok(card(root).textContent.includes('binding'));
    assert.equal(hooks.live(), 2);
  });
});
