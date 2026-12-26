import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';

import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { describeBrowserListState } from '../helpers/browserListStateCases.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const VOCABULARIES = 'FABRICATE.Admin.Manager.Environment.Vocabularies';

// EnvironmentsBrowserView's Settings tab renders the biome vocabulary panel, which
// mounts IconPicker + (conditionally) TintPicker side by side, plus every
// retained Gathering and World content views EnvironmentsBrowserView statically imports. A `.svelte`
// or `.js` the mounted tree renders but this allowlist omits does NOT fail the
// suite — it HANGS (reported as `# cancelled`).
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-env-biome-popover-',
  rawModules: [
    'src/ui/svelte/apps/manager/gathering-task/gatheringSwitchOffCopy.js',
    'src/ui/svelte/apps/manager/gathering-settings/gatheringModeChangeWarning.js',
    // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    'src/gatheringImageDefaults.js',
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/apps/manager/recordPickerOptions.js',
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/components/stepperLabels.js',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/util/disclosurePhrase.js',
    'src/ui/svelte/util/gatheringFormat.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/labelInName.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
    'src/ui/svelte/util/foundryIconCatalogue.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/svelte/util/dropUtils.js',
    // The browse view-state the environments browser and its two gathering children
    // read.
    'src/ui/model/managerBrowserViewState.js',
    'src/ui/model/browserPagination.js',
    // The shared colour-token constant + its localized labels. Both colour
    // components import it, and both are compiled below.
    'src/ui/svelte/util/managerColorTokens.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/svelte/actions/dragDrop.js',
    // `ActionMenu`'s own import-free leaves.
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/util/actionMenuLayout.js',
    // The Times of day panel's time-of-day bar.
    'src/ui/svelte/apps/manager/environment/timeOfDayBandModel.js',
    'src/systems/normalize/gatheringConditionOptions.js',
    'src/utils/scalars.js',
    'src/ui/presenters/worldTimeLabel.js',
    'src/ui/svelte/util/rangeBarGeometry.js',
    'src/ui/svelte/util/rangeBarText.js',
  ],
  // The browse-list wiring is a runes composable, reached by this view and by the
  // two gathering browsers it compiles below, so it is compiled rather than copied. An omission
  // cancels this suite rather than failing it.
  runeModules: ['src/ui/svelte/apps/manager/browserListState.svelte.js'],
  compiledModules: [
    // The shared `<Select>`'s whole compiled closure.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/IconButton.svelte',
    // THE shared overflow action menu. All three browsers in this tree render one
    // per row, and it renders `IconButton` above as its trigger and `Kicker` as
    // its heading.
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/ActionMenu.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    ...PAGINATION_COMPILED_MODULES,
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/components/IconPicker.svelte',
    'src/ui/svelte/components/TintPickerButton.svelte',
    'src/ui/svelte/components/TintSwatches.svelte',
    'src/ui/svelte/components/TintPicker.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    // The parties pane's refusal banner is the shared notice.
    'src/ui/svelte/components/Notice.svelte',
    // The environment list's loading and error forms, over the notice.
    'src/ui/svelte/components/ListState.svelte',
    'src/ui/svelte/components/FilterBar.svelte',
    'src/ui/svelte/apps/manager/GatheringTasksBrowserView.svelte',
    'src/ui/svelte/apps/manager/gathering-task/GatheringTaskStatusCell.svelte',
    'src/ui/svelte/apps/manager/GatheringEventsBrowserView.svelte',
    'src/ui/svelte/apps/manager/GatheringEconomyView.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/RadioCardGroup.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/ListRow.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/apps/manager/InlineRenameField.svelte',
    'src/ui/svelte/apps/manager/RealmOverridePicker.svelte',
    // The three card components of the parties tab.
    'src/ui/svelte/apps/manager/PartyMemberRow.svelte',
    'src/ui/svelte/apps/manager/PartyAddMemberPanel.svelte',
    'src/ui/svelte/apps/manager/PartyTravelActorPanel.svelte',
    'src/ui/svelte/apps/manager/PartyExpandedBody.svelte',
    'src/ui/svelte/apps/manager/GatheringPartiesTab.svelte',
    'src/ui/svelte/apps/manager/RealmEnvironmentsEditor.svelte',
    'src/ui/svelte/apps/manager/GatheringRealmsTab.svelte',
    'src/ui/svelte/apps/manager/MapRegionLinkPicker.svelte',
    'src/ui/svelte/apps/manager/GatheringMapLinksTab.svelte',
    'src/ui/svelte/components/RangeBarMarker.svelte',
    'src/ui/svelte/components/ThresholdBandStrip.svelte',
    'src/ui/svelte/apps/manager/environment/TimeOfDayBar.svelte',
    'src/ui/svelte/apps/manager/environment/GatheringConditionPanel.svelte',
    // The empty environment list's first steps.
    'src/ui/svelte/apps/manager/environment/EnvironmentsEmptyActions.svelte',
    'src/ui/svelte/apps/manager/EnvironmentsBrowserView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/EnvironmentsBrowserView.svelte',
});

const gatheringConfig = {
  systems: {
    alchemy: {
      vocabularies: {
        biomes: {
          values: [
            {
              id: 'forest',
              label: 'Moon Forest',
              icon: 'fas fa-tree',
              colorToken: 'sage',
              customColor: '',
            },
          ],
        },
      },
    },
  },
};

function biomeTrigger(target) {
  return target.querySelector(
    '[data-gathering-vocabulary-panel="biomes"] [data-gathering-vocabulary-value="forest"] .manager-biome-combined-trigger'
  );
}

// The panel compound: the inline strip also carries `fabricate-color-picker-popover`, never both.
const COLOR_PANEL = '.fabricate-color-picker-popover.fabricate-picker-popover';

function colorPopover(target) {
  return target.querySelector(COLOR_PANEL);
}

/** Lets `close()`'s `tick()`-deferred focus return land. */
async function settleFocus() {
  flushSync();
  await tick();
  await new Promise((resolveTurn) => setTimeout(resolveTurn, 0));
  flushSync();
}

async function mountSettingsTab() {
  const target = await harness.mount({
    activeGatheringTab: 'settings',
    selectedSystemId: 'alchemy',
    selectedSystemName: 'Alchemy',
    gatheringConfig,
  });
  openConditions(target);
  return target;
}

/** Gathering settings opens on Readiness: the condition panels are on its Conditions tab. */
function openConditions(root) {
  root.querySelector('#manager-gathering-settings-tab-conditions')?.click();
  flushSync();
}

// Stubs the trigger's rect (the popover-positioning math reads it) and marks the
// mounted root as the manager shell so `resolveOverlayHost` — which `anchoredPopover`
// calls on the view's behalf
// — walks up to a host. WITHOUT this the portal no-ops and the popover never leaves the
// trigger's own DOM subtree, which would silently defeat the regression this suite
// exists to catch, since the real bug only exists once the popover is portaled away
// from the trigger.
// happy-dom gives every element a zero rect and the string branch KEEPS it: minLeft becomes 16
// and maxRight −16, a zero-width band that `computeIconPickerPopoverLayout` answers `null` for
// it, and the action then CLEARS the style, so the panel renders
// with `style=""` and a positioning regression is invisible. These numbers are a manager
// column inset 60px from the left of a 1280px window: they are arbitrary, but they must
// be non-degenerate for the arithmetic below to have an answer.
function stageManagerShell(target, triggerLeft = 140) {
  target.classList.add('fabricate-manager');
  const managerMain = target.querySelector('.manager-main');
  managerMain.getBoundingClientRect = () => ({
    left: 60,
    top: 40,
    right: 1220,
    bottom: 760,
    width: 1160,
    height: 720,
  });
  const trigger = biomeTrigger(target);
  trigger.getBoundingClientRect = () => ({
    left: triggerLeft,
    top: 100,
    right: triggerLeft + 30,
    bottom: 130,
    width: 30,
    height: 30,
  });
  return trigger;
}

// Opening the popover also runs the effect that applies `anchoredPopover`.
async function openBiomePopover(trigger) {
  trigger.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  flushSync();
  await tick();
  flushSync();
}

// File-level, because this harness serves the shared crafting-system switch run below as
// well as the popover describe; a `before` inside one describe never reaches another.
let restoreCopy;
before(async () => {
  await harness.setup();
  restoreCopy = installKeyedI18n();
  // The popover binds its listeners to, and reads the viewport of, its own `document.defaultView`,
  // happy-dom's real Window, apart from the flattened `globalThis`.
  // `defineProperty` and not `view.innerWidth = 1280`.
  const view = document.defaultView;
  Object.defineProperty(view, 'innerWidth', { value: 1280, configurable: true });
  Object.defineProperty(view, 'innerHeight', { value: 800, configurable: true });
});
after(() => {
  restoreCopy();
  harness.teardown();
});
afterEach(harness.remount);

describe('EnvironmentsBrowserView biome colour popover dismissal', () => {
  it("right-clicking the open popover's own trigger closes it instead of reopening it", async () => {
    const target = await mountSettingsTab();
    const trigger = stageManagerShell(target);

    await openBiomePopover(trigger);
    const opened = colorPopover(target);
    assert.ok(opened, 'first right-click opens the popover');
    // `assert.ok(a === b)` and not `assert.equal(a, b)`.
    assert.ok(
      opened.parentElement === target,
      'the popover is portaled out of the trigger row into the manager shell'
    );

    // A real right-click fires `mousedown` (which runs the capture-phase
    // outside-click listeners), THEN `contextmenu`, on the same target — see
    // src/ui/svelte/actions/dismissOnOutsideClick.js. Before the fix, the mousedown
    // dismissed the popover (the trigger was treated as "outside" it) and the
    // subsequent contextmenu then reopened it in the same gesture.
    trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    trigger.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    flushSync();
    await tick();
    flushSync();

    assert.ok(
      !colorPopover(target),
      'a second right-click on the trigger closes the popover instead of reopening it'
    );
    await settleFocus();
    assert.ok(document.activeElement === trigger, 'and focus is back on the biome icon');
  });

  it('still dismisses the popover on a genuine outside click', async () => {
    const target = await mountSettingsTab();
    const trigger = stageManagerShell(target);

    await openBiomePopover(trigger);
    assert.ok(colorPopover(target), 'popover opens on right-click');

    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    flushSync();

    assert.ok(!colorPopover(target), 'an outside mousedown still dismisses the popover');
  });

  it('still dismisses the popover on Escape while open', async () => {
    const target = await mountSettingsTab();
    const trigger = stageManagerShell(target);

    await openBiomePopover(trigger);
    assert.ok(colorPopover(target), 'popover opens on right-click');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();

    assert.ok(!colorPopover(target), 'Escape still dismisses the popover');
    await settleFocus();
    assert.ok(document.activeElement === trigger, 'and returns focus to the anchor');
  });

  // A deleted anchor: deleting the open biome unmounts its icon while the one picker
  // stays mounted, so focus must land on the pill list rather than fall to `body`.
  it('a deleted anchor closes the panel and focuses the pill list', async () => {
    const seeded = (values) => ({
      systems: { alchemy: { vocabularies: { biomes: { values } } } },
    });
    const forest = gatheringConfig.systems.alchemy.vocabularies.biomes.values[0];
    const marsh = { id: 'marsh', label: 'Salt Marsh', icon: 'fas fa-water', colorToken: 'mist' };
    const target = await harness.mount({
      activeGatheringTab: 'settings',
      selectedSystemId: 'alchemy',
      selectedSystemName: 'Alchemy',
      gatheringConfig: seeded([forest, marsh]),
    });
    openConditions(target);
    await openBiomePopover(stageManagerShell(target));
    assert.ok(colorPopover(target), 'popover opens on right-click');

    await harness.setProps({ gatheringConfig: seeded([marsh]) });
    await settleFocus();

    assert.ok(!colorPopover(target), 'losing its anchor closes the panel');
    const list = target
      .querySelector('[data-gathering-vocabulary-panel="biomes"]')
      .querySelector(':scope .manager-condition-pill-list');
    assert.ok(document.activeElement === list, 'focus lands on the pill list');
    assert.equal(list.getAttribute('role'), 'group');
    assert.equal(list.getAttribute('aria-label'), localized(`${VOCABULARIES}.Values`));
  });

  // THE POSITIONING HALF. Every case above is about DISMISSAL.
  //   bounds  `.manager-main` at left 60 / right 1220, inset 16 → minLeft 76, maxRight 1204
  //   width   the primitive's band 240/340, and the trigger is narrower → 240
  //   left    horizontalAlign 'left' → the trigger's own 140, inside [76, 1204 − 240]
  //   height  preferred 380, and the space below the trigger (800 − 130 − 6 − 16 = 648) exceeds it
  //   top     the trigger's bottom 130 plus the 6px gap → 136, so the placement is 'bottom'
  it('positions the portaled panel where the deleted block would have', async () => {
    const target = await mountSettingsTab();
    const trigger = stageManagerShell(target);

    await openBiomePopover(trigger);
    const opened = colorPopover(target);
    assert.ok(opened, 'popover opens on right-click');

    assert.equal(
      opened.getAttribute('style'),
      'left: 140px; right: auto; width: 240px; min-width: 240px; max-width: 240px; ' +
        'max-height: 380px; top: 136px; bottom: auto;'
    );
  });

  // THE CLAMP, on the one geometry that can see it. The case above measures a panel with room on
  // both sides, where `bounds: MANAGER_MAIN_SELECTOR` and the action's default window margin
  // return the same number — so deleting the `bounds` option entirely leaves it green, and the
  // boundary the conversion had to carry over from the deleted block would be unguarded.
  it('clamps the panel to the manager column and not to the window', async () => {
    const target = await mountSettingsTab();
    const trigger = stageManagerShell(target, 1020);

    await openBiomePopover(trigger);
    const opened = colorPopover(target);
    assert.ok(opened, 'popover opens on right-click');

    assert.equal(
      opened.getAttribute('style'),
      'left: 964px; right: auto; width: 240px; min-width: 240px; max-width: 240px; ' +
        'max-height: 380px; top: 136px; bottom: auto;'
    );
  });

  it('a click inside the popover does not dismiss it', async () => {
    const target = await mountSettingsTab();
    const trigger = stageManagerShell(target);

    await openBiomePopover(trigger);
    const popover = colorPopover(target);
    assert.ok(popover, 'popover opens on right-click');

    popover.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    flushSync();

    assert.ok(colorPopover(target), 'a mousedown inside the popover leaves it open');
  });
});

// Free hex is opt-in: the biome option record carries a `customColor` sibling, so
// both biome pickers pass `allowCustom`, and a dropped opt-in would silently lose the field.
describe('EnvironmentsBrowserView biome pickers offer the free hex', () => {
  /** The hex field's input inside the open palette, named by its `customHexLabel` caption. */
  function customHexInput() {
    const input = globalThis.document.querySelector(
      `${COLOR_PANEL} label.manager-color-custom input[data-manager-custom-color]`
    );
    const caption = localized(`${VOCABULARIES}.CustomHex`);
    return input?.closest('label').textContent.trim() === caption ? input : null;
  }

  it('the new-biome colour button opens a palette with the hex field', async () => {
    const target = await mountSettingsTab();
    const trigger = target.querySelector(
      `[aria-label="${localized(`${VOCABULARIES}.NewBiomeColor`)}"]`
    );
    assert.ok(trigger, 'the new-biome colour trigger renders');

    trigger.click();
    flushSync();
    await tick();
    flushSync();

    assert.ok(customHexInput(), 'the new-biome palette offers a text input named "Custom hex"');
  });

  it("a biome's colour edit popover offers the hex field", async () => {
    const target = await mountSettingsTab();
    const trigger = stageManagerShell(target);

    await openBiomePopover(trigger);
    assert.ok(colorPopover(target), 'popover opens on right-click');

    assert.ok(customHexInput(), 'the edit palette offers a text input named "Custom hex"');
  });
});

// `EnvironmentsBrowserView` renders the two gathering browsers itself and threads their lifted
// state through, so all three instantiations below mount the same component.
const SWITCH_SYSTEM = 'sys-first';

/** One gathering vocabulary the biome add-form can render against. */
const biomeVocabulary = {
  values: [
    {
      id: 'forest',
      label: 'Moon Forest',
      icon: 'fas fa-tree',
      colorToken: 'sage',
      customColor: '',
    },
  ],
};

const gatheringRows = (key, rowCount, namePrefix) => ({
  systems: {
    [SWITCH_SYSTEM]: {
      vocabularies: { biomes: biomeVocabulary },
      [key]: Array.from({ length: rowCount }, (_, index) => ({
        id: `${key}-${index + 1}`,
        name: `${namePrefix} ${index + 1}`,
        enabled: true,
        biomes: ['forest'],
      })),
    },
  },
});

describeBrowserListState({
  label: 'EnvironmentsBrowserView',
  harness,
  props: ({ rowCount, selectedSystemId, browserState }) => ({
    activeGatheringTab: 'environments',
    selectedSystemId,
    selectedSystemName: 'Alchemy',
    gatheringConfig: gatheringRows('environments', 0, 'Glade'),
    environments: Array.from({ length: rowCount }, (_, index) => ({
      id: `env-${index + 1}`,
      name: `Glade ${index + 1}`,
      enabled: true,
      selectionMode: 'weighted',
      risk: 'safe',
      biomes: ['forest'],
    })),
    browserState,
  }),
  // Every filter axis names a vocabulary the new system does not share.
  resetAxes: {
    searchTerm: ['moon', ''],
    statusFilter: ['active', 'all'],
    selectionFilter: ['weighted', 'all'],
    riskFilter: ['deadly', 'all'],
    biomeFilter: ['forest', 'all'],
  },
  // The page is the one this view deliberately keeps: its resets only ever widen the corpus, so
  // the clamp never fires and a GM reading page two stays on page two.
  preservedAxes: { pageIndex: 1, pageSize: 1 },
  clampsPage: true,
  localDraft: {
    props: ({ selectedSystemId, browserState }) => ({
      activeGatheringTab: 'settings',
      selectedSystemId,
      selectedSystemName: 'Alchemy',
      gatheringConfig: gatheringRows('environments', 0, 'Glade'),
      browserState,
    }),
    selector: `[data-gathering-vocabulary-panel="biomes"] form input[aria-label="${localized(`${VOCABULARIES}.AddBiome`)}"]`,
    typed: 'Mushroom forest',
    why: 'a half-typed biome name belongs to the system it was being added to, so the switch clears it',
    open: openConditions,
  },
});

describeBrowserListState({
  label: 'GatheringTasksBrowserView',
  harness,
  props: ({ rowCount, selectedSystemId, browserState }) => ({
    activeGatheringTab: 'tasks',
    selectedSystemId,
    selectedSystemName: 'Alchemy',
    gatheringConfig: gatheringRows('tasks', rowCount, 'Forage'),
    gatheringTasksBrowserState: browserState,
    taskStudio: { systemId: selectedSystemId },
  }),
  resetAxes: {
    searchTerm: ['forage', ''],
    statusFilter: ['active', 'all'],
    biomeFilter: ['forest', 'all'],
    availabilityFilter: ['limited', 'all'],
    pageIndex: [1, 0],
  },
  preservedAxes: { pageSize: 1 },
  clampsPage: true,
});

describeBrowserListState({
  label: 'GatheringEventsBrowserView',
  harness,
  props: ({ rowCount, selectedSystemId, browserState }) => ({
    activeGatheringTab: 'encounters',
    selectedSystemId,
    selectedSystemName: 'Alchemy',
    gatheringConfig: gatheringRows('events', rowCount, 'Ambush'),
    gatheringEventsBrowserState: browserState,
  }),
  resetAxes: {
    searchTerm: ['ambush', ''],
    statusFilter: ['active', 'all'],
    biomeFilter: ['forest', 'all'],
    dangerFilter: ['deadly', 'all'],
    pageIndex: [1, 0],
  },
  preservedAxes: { pageSize: 1 },
  clampsPage: true,
});
