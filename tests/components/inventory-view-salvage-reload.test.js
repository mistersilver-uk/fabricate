/** InventoryView's salvage reload, bulk selection and stage order, mounted. */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';

import {
  ADDITIONAL_DICE_NOTICE_RAW_MODULES,
  CHECK_EVIDENCE_RAW_MODULES,
  MARKS_AND_NOTICES_COMPILED_MODULES,
  PLAYER_APP_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { createKeyedHarness } from '../helpers/keyedLocalizerHarness.js';
import { localized, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-inventory-salvage-reload-',
  rawModules: [
    'src/ui/svelte/util/rollPromptOrigin.js',
    // The salvage action's state the inspector header and panel share.
    'src/ui/svelte/apps/inventory/detail/salvage/salvageAction.js',
    // The one tone map the converted status pills read at a dynamic site.
    ...STATUS_TONE_RAW_MODULES,
    // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...CHECK_EVIDENCE_RAW_MODULES,
    // The salvage sub-stores word an additional-dice refusal through the presenter.
    ...ADDITIONAL_DICE_NOTICE_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/craftingImageDefaults.js',
    'src/ui/svelte/util/craftingArtResolution.js',
    // The essence colour fold, shared by the card tile, its pips and the inspector.
    'src/ui/svelte/util/essenceTint.js',
    'src/ui/svelte/util/bookRecipeBrowse.js',
    'src/ui/svelte/util/disclosurePhrase.js',
    'src/ui/svelte/util/recipeItemAccessBadge.js',
    // The pure yield projection the bulk sub-store reads.
    'src/ui/svelte/util/salvageYieldRows.js',
    // The shared salvage-failure fallback literal, read by SalvageRollSummary.
    'src/systems/salvageMessages.js',
    // The REAL store imports these two leaves (unlike the mocked-store suite).
    'src/utils/progressiveResultOrder.js',
    'src/utils/progressiveStageThresholds.js',
    // And these three complication leaves.
    'src/utils/progressiveStageComplications.js',
    'src/utils/complicationPlan.js',
    'src/utils/componentComplications.js',
    'src/ui/svelte/apps/crafting/itemDetailsContext.js',
    'src/ui/presenters/itemDetailsKeys.js',
  ],
  runeModules: [
    'src/ui/svelte/stores/browseListing.svelte.js',
    'src/ui/svelte/stores/playerResultOrder.svelte.js',
    // The two sub-stores the browse store composes. An omission hangs this suite
    // (# cancelled) rather than failing it, which is why the closure validator names them.
    'src/ui/svelte/stores/inventoryBulkActions.svelte.js',
    'src/ui/svelte/stores/inventorySalvageExecution.svelte.js',
    'src/ui/svelte/stores/inventoryStore.svelte.js',
  ],
  compiledModules: [
    // The player window's own shared roster, spread rather than listed.
    ...PLAYER_APP_COMPILED_MODULES,
    ...PAGINATION_COMPILED_MODULES,
    // The shared `<Select>`'s whole compiled closure, spread rather than copied.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/IconButton.svelte',
    ...MARKS_AND_NOTICES_COMPILED_MODULES,
    'src/ui/svelte/apps/inventory/InventoryItemCard.svelte',
    'src/ui/svelte/apps/inventory/InventoryFilters.svelte',
    'src/ui/svelte/apps/inventory/InventoryGrid.svelte',
    'src/ui/svelte/apps/inventory/detail/InventoryDetailHeader.svelte',
    'src/ui/svelte/apps/inventory/detail/InventoryDetailPager.svelte',
    'src/ui/svelte/apps/inventory/detail/InventoryBookDetail.svelte',
    'src/ui/svelte/components/SortableList.svelte',
    'src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte',
    'src/ui/svelte/apps/crafting/detail/ProgressiveStageBand.svelte',
    'src/ui/svelte/apps/crafting/detail/ProgressiveOrderNote.svelte',
    // The shared complication summary row and the leaf it renders.
    'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
    'src/ui/svelte/components/RowDisclosure.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageRollSummary.svelte',
    'src/ui/svelte/apps/crafting/detail/AwardPill.svelte',
    'src/ui/svelte/apps/crafting/detail/CheckEvidenceRows.svelte',
    'src/ui/svelte/components/DiceTiles.svelte',
    'src/ui/svelte/components/FactRow.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageSimpleBody.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageRoutedBody.svelte',
    // The shared ladder the routed body draws, and the row each recovered result is.
    'src/ui/svelte/components/OutcomeLadder.svelte',
    'src/ui/svelte/components/ListRow.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageProgressiveBody.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageMisconfiguredBody.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageToolRequirements.svelte',
    'src/ui/svelte/apps/inventory/detail/InventorySalvagePanel.svelte',
    // The multi-system participation selector InventoryComponentDetail imports.
    // It is a `.svelte` leaf; an omission hangs this suite (# cancelled), never fails.
    'src/ui/svelte/apps/inventory/detail/InventorySystemSelector.svelte',
    // The Info | Salvage strip.
    'src/ui/svelte/components/EditorTabs.svelte',
    // The inspector's cross-reference lists.
    'src/ui/svelte/components/XrefList.svelte',
    'src/ui/svelte/apps/inventory/detail/InventoryComponentDetail.svelte',
    'src/ui/svelte/apps/inventory/InventoryDetail.svelte',
    // The bulk tree. `InventoryView` renders the panel as a sibling of
    // `InventoryDetail`, so these are static imports of the view itself; an omission
    // HANGS this suite (# cancelled), and a speculative entry throws outright.
    'src/ui/svelte/apps/inventory/bulk/InventoryBulkRow.svelte',
    'src/ui/svelte/apps/inventory/bulk/InventoryBulkSection.svelte',
    // The "What could go wrong" group card. `InventoryBulkPanel` imports it
    // statically, and it renders the shared `ComplicationSummaryRow` already listed above.
    'src/ui/svelte/apps/inventory/bulk/InventoryBulkComplicationGroup.svelte',
    'src/ui/svelte/apps/inventory/bulk/InventoryBulkReport.svelte',
    'src/ui/svelte/apps/inventory/bulk/InventoryBulkPanel.svelte',
    'src/ui/svelte/apps/inventory/InventoryView.svelte',
    'src/ui/svelte/components/DetailsButton.svelte',
  ],
  // The production host is the player window. This tree renders a
  // picker, which resolves its portal host by walking up to the nearest Fabricate application
  // root. `rootClass` IS that host: on the `fabricate-manager` default the panel would portal to
  // a root no production mount of this component can reach, and every `target.querySelector` for
  // a row would miss.
  rootClass: 'fabricate-app',
  componentPath: 'src/ui/svelte/apps/inventory/InventoryView.svelte',
});

let createInventoryStore;

function salvageRow() {
  return {
    key: 'sys:c1',
    componentId: 'c1',
    systemId: 'sys',
    name: 'Iron Ore',
    img: null,
    icon: null,
    tags: [],
    tier: null,
    isEssenceSource: false,
    isTool: false,
    totalQuantity: 1,
    sources: [{ actorId: 'a1', actorName: 'Akra', actorImg: null, quantity: 1 }],
    essences: [],
    usedBy: [],
    requiredFor: [],
    producedBy: [],
    contributors: [],
    salvage: {
      enabled: true,
      mode: 'simple',
      checkUsable: false,
      misconfigured: false,
      // The builder emits BOTH of these on every salvage projection
      // (`_buildSalvage`), and the bulk partition reads `toolsAvailable` as a blocked
      // reason — an omission here would read as a `toolsUnavailable` row rather than a
      // queueable one.
      toolStates: [],
      toolsAvailable: true,
      allowPlayerResultReorder: true,
      results: [{ id: 'r1', componentId: 'c2', name: 'Iron Shard', img: null, quantity: 2 }],
      routedOutcomes: [],
      stages: [],
      awardMode: null,
      targetActorId: 'a1',
    },
  };
}

/**
 * The progressive variant of that row. Only a progressive, reorderable stage list
 * renders the Reset affordance and the reorder live region, and no View Lab case reaches either
 * state, so the two tests at the end of this file are their only pins.
 */
function progressiveSalvageRow(stageIds = ['s1', 's2']) {
  const base = salvageRow();
  return {
    ...base,
    salvage: {
      ...base.salvage,
      mode: 'progressive',
      checkUsable: true,
      results: [],
      awardMode: 'equal',
      stages: [
        {
          id: stageIds[0],
          componentId: 'c2',
          name: 'Iron Shard',
          img: null,
          difficulty: 2,
          threshold: 2,
        },
        {
          id: stageIds[1],
          componentId: 'c3',
          name: 'Slag',
          img: null,
          difficulty: 3,
          threshold: 5,
        },
      ],
    },
  };
}

// A second, unrelated owned item so the listing is never EMPTY after the last copy
// of the salvaged component leaves it (an empty listing would render the no-items
// state and hide the inspector entirely). This mirrors reality and the store's own tests.
function otherRow() {
  return {
    key: 'sys:c9',
    componentId: 'c9',
    systemId: 'sys',
    name: 'Zzz Filler',
    img: null,
    icon: null,
    tags: [],
    tier: null,
    isEssenceSource: false,
    isTool: false,
    totalQuantity: 3,
    sources: [{ actorId: 'a1', actorName: 'Akra', actorImg: null, quantity: 3 }],
    essences: [],
    usedBy: [],
    requiredFor: [],
    producedBy: [],
    contributors: [],
    salvage: null,
  };
}

function makeServices(overrides = {}) {
  // Single copy of the salvage row; salvaging it drops it from the listing.
  let rows = overrides.rows ?? [salvageRow(), otherRow()];
  const services = {
    getSelectedCraftingActorId: () => 'hero',
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => [],
    getProgressiveResultOrder: () => ({}),
    listInventoryForActor: async () => ({ selectedActorId: 'hero', rows }),
    salvageComponent: async () => {
      // The engine consumed the only copy: the salvage row leaves the listing.
      rows = [otherRow()];
      return {
        success: true,
        results: [{ name: 'Iron Shard', img: null }],
        message: 'Salvaged Iron Ore',
      };
    },
    notify: () => {},
    craftingSources: { load: () => {}, setCraftingActor: () => {}, selectedSourceIds: [] },
    actorBar: { selectedActorId: 'hero' },
    navigateToCraftingRecipe: () => {},
    ...overrides.services,
  };
  return services;
}

async function settle() {
  flushSync();
  await tick();
  await tick();
  flushSync();
}

const keyed = createKeyedHarness(harness);

describe('InventoryView — salvage reload keeps the tab and reads the remaining honestly', () => {
  before(async () => {
    await keyed.setup();
    ({ createInventoryStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/inventoryStore.svelte.js'
    ));
  });
  after(keyed.teardown);
  afterEach(harness.remount);

  it('stays on Salvage after the roll and shows a depleted, no-"Salvage again" ribbon', async () => {
    const services = makeServices();
    services.inventory = createInventoryStore({ services });
    const target = await keyed.mount({ services });
    await settle();

    // Select the salvageable component and open its Salvage tab.
    services.inventory.select('sys:c1');
    await settle();
    const salvageTab = target.querySelector('[data-inventory-detail-tab="salvage"]');
    assert.ok(salvageTab, 'the salvageable component shows a Salvage tab');
    salvageTab.click();
    await settle();
    assert.ok(target.querySelector('[data-inventory-salvage-panel]'), 'the Salvage panel is open');

    // Roll: one press rolls and commits. The store reloads with the copy consumed.
    target.querySelector('[data-inventory-salvage-action]').click();
    await settle();
    await settle();

    // Defect 2: the inspector stayed on Salvage (did NOT jump to Info).
    assert.equal(
      target.querySelector('[data-inventory-detail-tab="salvage"]').getAttribute('aria-selected'),
      'true',
      'the Salvage tab is still the active tab after the roll'
    );
    assert.ok(
      target.querySelector('#inventory-detail-panel-salvage'),
      'the Salvage panel is still the rendered body, not Info'
    );

    // The success ribbon is shown (the player must see what they recovered)...
    assert.ok(target.querySelector('[data-inventory-salvage-ribbon]'), 'the success ribbon shows');
    // Defect 3: ...but there is nothing left to salvage, so no way back to rolling.
    assert.ok(
      target.querySelector('[data-inventory-salvage-again]') === null,
      'no "Salvage again" when the last copy is gone'
    );
    assert.ok(
      target.querySelector('[data-inventory-salvage-depleted]'),
      'a depleted note replaces the way back'
    );

    // Defect 3: the header reads "None remaining", not a stale "1 total".
    const total = target.querySelector('.inventory-detail-total');
    assert.ok(total, 'the header total line renders');
    assert.equal(
      total.textContent.trim(),
      localized('FABRICATE.App.Inventory.Detail.TotalDepleted'),
      'the depleted total, never the stale counted "N total"'
    );
  });

  it('reopens Salvage on a REMOUNT while a result is held (survives a dialog-driven remount)', async () => {
    const services = makeServices();
    services.inventory = createInventoryStore({ services });
    let target = await keyed.mount({ services });
    await settle();

    services.inventory.select('sys:c1');
    await settle();
    target.querySelector('[data-inventory-detail-tab="salvage"]').click();
    await settle();

    target.querySelector('[data-inventory-salvage-action]').click();
    await settle();
    await settle();
    assert.ok(services.inventory.salvageResult, 'the store holds a result after the roll');

    // Fresh component tree, same store: the remount a dialog drives.
    harness.remount();
    target = await keyed.mount({ services });
    await settle();

    const salvageTab = target.querySelector('[data-inventory-detail-tab="salvage"]');
    assert.ok(salvageTab, 'the held salvageable component still shows its Salvage tab');
    assert.equal(
      salvageTab.getAttribute('aria-selected'),
      'true',
      'a fresh mount with a held result opens Salvage, not Info'
    );
    assert.ok(
      target.querySelector('[data-inventory-salvage-ribbon]'),
      'and the success ribbon is on that reopened tab'
    );
  });

  // Bulk salvage, driven through the same real store.

  /** Dispatch a real bubbling event on `node` with the modifier keys set. */
  function fire(node, type, init = {}) {
    const EventClass = type.startsWith('key')
      ? node.ownerDocument.defaultView.KeyboardEvent
      : node.ownerDocument.defaultView.MouseEvent;
    node.dispatchEvent(new EventClass(type, { bubbles: true, cancelable: true, ...init }));
  }

  /** Mount the view over a real store with the salvage row already inspected. */
  async function mountWithInspectedRow() {
    const services = makeServices();
    services.inventory = createInventoryStore({ services });
    const target = await keyed.mount({ services });
    await settle();
    services.inventory.select('sys:c1');
    await settle();
    return { target, services };
  }

  it('a shift-click enters bulk: the panel renders and the detail body does not', async () => {
    const { target, services } = await mountWithInspectedRow();
    assert.ok(target.querySelector('[data-inventory-detail="sys:c1"]'), 'the inspector is open');

    fire(target.querySelector('[data-inventory-card="sys:c9"] button'), 'click', {
      shiftKey: true,
    });
    await settle();

    // Acceptance 1: the FIRST shift-click promotes the inspected card, so both are in.
    assert.deepEqual(services.inventory.bulkSelectedKeys, ['sys:c1', 'sys:c9']);
    assert.ok(target.querySelector('[data-inventory-bulk-panel]'), 'the panel replaced the body');
    assert.ok(
      !target.querySelector('[data-inventory-detail="sys:c1"]'),
      'and the single-item inspector is gone, not merely hidden behind it'
    );
    assert.ok(
      target.querySelector('[data-inventory-card-bulk-selected]'),
      'the grid marks the selected cards'
    );
  });

  it('Shift+Enter on a card does exactly the same thing', async () => {
    const { target, services } = await mountWithInspectedRow();

    fire(target.querySelector('[data-inventory-card="sys:c9"] button'), 'keydown', {
      key: 'Enter',
      shiftKey: true,
    });
    await settle();

    assert.deepEqual(services.inventory.bulkSelectedKeys, ['sys:c1', 'sys:c9']);
    assert.ok(target.querySelector('[data-inventory-bulk-panel]'));
  });

  it('partitions the selection: the salvageable row queues, the rest is blocked', async () => {
    // `Zzz Filler` carries no salvage config at all, so it is `salvageDisabled` — the
    // blocked half — while `Iron Ore` queues. One gesture, two lists.
    const { target } = await mountWithInspectedRow();
    fire(target.querySelector('[data-inventory-card="sys:c9"] button'), 'click', {
      shiftKey: true,
    });
    await settle();

    assert.ok(target.querySelector('[data-inventory-bulk-queue-row="sys:c1"]'), 'Iron Ore queues');
    assert.ok(
      target.querySelector('[data-inventory-bulk-blocked-row="salvageDisabled"]'),
      'and the unsalvageable row names its reason'
    );
  });

  it('Escape leaves bulk and restores the inspector', async () => {
    const { target, services } = await mountWithInspectedRow();
    fire(target.querySelector('[data-inventory-card="sys:c9"] button'), 'click', {
      shiftKey: true,
    });
    await settle();
    assert.ok(target.querySelector('[data-inventory-bulk-panel]'), 'bulk is active');

    fire(target.querySelector('[data-inventory-grid]'), 'keydown', { key: 'Escape' });
    await settle();

    assert.deepEqual(services.inventory.bulkSelectedKeys, []);
    assert.ok(!target.querySelector('[data-inventory-bulk-panel]'), 'the panel is gone');
    assert.ok(
      target.querySelector('[data-inventory-detail="sys:c1"]'),
      'and Clear/Escape return to the SAME card, because selectedKey is retained'
    );
  });

  it('a plain click leaves bulk and inspects the clicked card', async () => {
    const { target, services } = await mountWithInspectedRow();
    fire(target.querySelector('[data-inventory-card="sys:c9"] button'), 'click', {
      shiftKey: true,
    });
    await settle();

    fire(target.querySelector('[data-inventory-card="sys:c9"] button'), 'click');
    await settle();

    assert.deepEqual(services.inventory.bulkSelectedKeys, []);
    assert.ok(
      target.querySelector('[data-inventory-detail="sys:c9"]'),
      'inspecting the clicked one'
    );
  });

  // The two order states no View Lab case reaches. A frame can photograph a stage
  // list, but not the Reset control's enablement or the live region a rejected write writes into,
  // so each is pinned here by name instead.

  const MOVE_DOWN = '[data-progressive-stage] [data-sortable-move="down"]';
  const REVERT = 'Could not save your order. Restored the last saved order.';
  const regionAfterList = (target) =>
    [target.querySelector('[data-recipe-section="progressive-stages"]')?.nextElementSibling].find(
      (node) => node?.matches('[data-sortable-list-status]')
    ) ?? null;

  /** Mount over a real store holding the PROGRESSIVE row, with its Salvage tab open. */
  async function mountWithProgressiveSalvage(services) {
    services.inventory = createInventoryStore({ services });
    const target = await keyed.mount({ services });
    await settle();
    services.inventory.select('sys:c1');
    await settle();
    target.querySelector('[data-inventory-detail-tab="salvage"]').click();
    await settle();
    return target;
  }

  it("Reset is ENABLED only once the rendered order is the player's own", async () => {
    const services = makeServices({ rows: [progressiveSalvageRow(), otherRow()] });
    const target = await mountWithProgressiveSalvage(services);

    const reset = target.querySelector('[data-progressive-order-reset]');
    assert.ok(Boolean(reset), 'the reorderable stage list offers Reset');
    assert.equal(
      reset.getAttribute('aria-disabled'),
      'true',
      'unavailable — not hidden — while the order is still the GM’s'
    );

    target.querySelector(MOVE_DOWN).click();
    await settle();

    assert.equal(services.inventory.salvageOrderIsCustom, true, 'the store sees a custom order');
    assert.equal(
      target.querySelector('[data-progressive-order-reset]').getAttribute('aria-disabled'),
      null,
      'and the control the player needs to undo it is now pressable'
    );
  });

  it('a REJECTED order write announces its revert through the stage list live region', async () => {
    const services = makeServices({
      rows: [progressiveSalvageRow(), otherRow()],
      services: {
        setProgressiveResultOrder: async () => {
          throw new Error('setting rejected');
        },
        progressiveOrderRevertMessage: () => REVERT,
      },
    });
    const target = await mountWithProgressiveSalvage(services);

    target.querySelector(MOVE_DOWN).click();
    await settle();
    await services.inventory.flushSalvageOrder();
    await settle();

    assert.equal(
      regionAfterList(target).textContent.trim(),
      REVERT,
      'a keyboard user reordering by chevron never looks at a toast, so the revert lands here'
    );
    assert.equal(target.querySelectorAll('[data-sortable-list-status]').length, 1, 'one region');
    assert.deepEqual(
      [...target.querySelectorAll('[data-progressive-stage]')].map((row) =>
        row.getAttribute('data-progressive-stage')
      ),
      ['s1', 's2'],
      'and the rows are back in the GM’s authored order'
    );
  });

  it('a reset to the GM’s order is announced through the same region', async () => {
    const services = makeServices({ rows: [progressiveSalvageRow(), otherRow()] });
    const target = await mountWithProgressiveSalvage(services);

    target.querySelector(MOVE_DOWN).click();
    await settle();
    target.querySelector('[data-progressive-order-reset]').click();
    await settle();

    assert.equal(
      regionAfterList(target).textContent.trim(),
      localized('FABRICATE.App.Crafting.Detail.StageOrderResetAnnouncement'),
      'the rows change under a keyboard user with no other signal'
    );
  });

  /** The progressive row over a real store whose order writes are recorded, Salvage tab open. */
  async function mountRecordingWrites() {
    const writes = [];
    const services = makeServices({
      rows: [progressiveSalvageRow(), otherRow()],
      services: {
        setProgressiveResultOrder: async (key, ids) => {
          writes.push(ids);
        },
      },
    });
    const target = await mountWithProgressiveSalvage(services);
    return { target, services, writes };
  }

  const firstGrip = (target) =>
    target.querySelector('[data-progressive-stage]').querySelector('[data-sortable-grip]');
  const stageOrder = (target) =>
    [...target.querySelectorAll('[data-progressive-stage]')].map((row) =>
      row.getAttribute('data-progressive-stage')
    );

  it('ArrowDown on a stage grip reorders, keeps focus on that grip and speaks the move', async () => {
    const { target, services, writes } = await mountRecordingWrites();

    fire(firstGrip(target), 'keydown', { key: 'ArrowDown' });
    await settle();

    assert.deepEqual(stageOrder(target), ['s2', 's1'], 'the reorder lands');
    assert.equal(
      target.ownerDocument.activeElement?.getAttribute('data-sortable-grip'),
      's1',
      'focus follows the moved stage’s grip'
    );
    assert.equal(
      regionAfterList(target).textContent.trim(),
      rendered('FABRICATE.Admin.Manager.ListErgonomics.ReorderedAnnouncement', {
        name: progressiveSalvageRow().salvage.stages[0].name,
        position: 2,
        total: 2,
      }),
      'the region after the list carries the shared sentence'
    );
    assert.deepEqual(writes, [], 'a key move is the burst the debounce coalesces');
    await services.inventory.flushSalvageOrder();
  });

  it('a drop from the grip writes the order at once, without waiting out the debounce', async () => {
    const { target, writes } = await mountRecordingWrites();

    fire(firstGrip(target), 'dragstart');
    fire(target.querySelectorAll('[data-progressive-stage]')[1], 'drop');
    await settle();

    assert.deepEqual(writes, [['s2', 's1']], 'the drop settled the write through the flush');
  });

  it('a pending revert is not re-spoken by the next participation’s stage list', async () => {
    // The tab survives a participation switch, so this list changes subject without unmounting.
    const row = progressiveSalvageRow();
    const second = progressiveSalvageRow(['s5', 's6']).salvage;
    row.systems = [
      {
        systemId: 'sys',
        systemName: 'One',
        componentId: 'c1',
        salvage: row.salvage,
        ownedQuantity: 1,
      },
      { systemId: 'sys2', systemName: 'Two', componentId: 'c1', salvage: second, ownedQuantity: 1 },
    ];
    const services = makeServices({
      rows: [row, otherRow()],
      services: {
        setProgressiveResultOrder: () => Promise.reject(new Error('setting rejected')),
        progressiveOrderRevertMessage: () => REVERT,
      },
    });
    const target = await mountWithProgressiveSalvage(services);
    target.querySelector(MOVE_DOWN).click();
    await settle();
    await services.inventory.flushSalvageOrder();
    await settle();
    assert.equal(regionAfterList(target).textContent.trim(), REVERT, 'precondition: spoken');

    services.inventory.selectSystem('sys2');
    await settle();
    assert.equal(
      target.querySelector('[data-progressive-stage]').getAttribute('data-progressive-stage'),
      's5',
      'precondition: the other participation’s stages render on the same tab'
    );
    assert.equal(regionAfterList(target).textContent.trim(), '', 'its list starts silent');
  });

  it('InventoryDetail imports NOTHING from the bulk tree — the router bypass', async () => {
    // The same assertion the mocked-store suite makes.
    const { readFileSync } = await import('node:fs');
    const detail = readFileSync(
      resolve(repoRoot, 'src/ui/svelte/apps/inventory/InventoryDetail.svelte'),
      'utf8'
    );
    assert.equal(detail.includes('/bulk/'), false, 'no bulk import of any kind');
    assert.equal(detail.includes('InventoryBulk'), false, 'nor a bulk component by name');
  });
});
