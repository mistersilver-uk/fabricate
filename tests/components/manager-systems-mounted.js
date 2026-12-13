/** The crafting-system routes: the library, System Settings, System Overview and world rules. */

import { afterEach, before, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { flushSync, mount, tick, unmount } from 'svelte';
import { get } from 'svelte/store';
import { assertNoElement } from '../helpers/svelte-dom.js';
import { CURRENCY_MACRO_KEYS } from '../../src/systems/currencyProfile.js';
// A converted control is a shared `<Select>`.
import {
  assertSelectHasResolvedName,
  assertSelectPanelNamedByTrigger,
  chooseSelectOption,
  chooseSelectOptionByKeyboard,
  closeSelectPanel,
  selectOptionLabels,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';
import { createStore } from '../helpers/manager/managerStoreFake.js';
import { createKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import {
  assertResolutionCard,
  callsWithoutRouteScopedClear,
  createManagerQueries,
} from '../helpers/manager/managerQueries.js';
import { createManagerMounts } from '../helpers/manager/managerMount.js';
import {
  managerComponents,
  settle,
  settleBetweenTests,
  titledIconButtons,
  assertNoTitledIconButton,
  compareStrings,
  labCaseSelector,
  useKeyedLocalization,
} from './manager-mounted-shared.js';

let Component;
let SystemEditViewComponent;
let CraftingSettingsViewComponent;
let mounted;
let target;
let mountedStore;

// The locators read `target` through a getter rather than a captured element.
const queries = createManagerQueries(() => target);
const { assertHeaderBackIsGhost, gatheringSubitem, navButton, runRowMenuCommand } = queries;
const { mountCurrencyEditor, mountManager, mountSystemSettings } = createManagerMounts({
  queries,
  component: () => Component,
  adopt: (nextMounted, nextTarget) => {
    mounted = nextMounted;
    target = nextTarget;
  },
  adoptStore: (store) => {
    mountedStore = store;
  },
});
// Keyed copy filling slots, so a shell-composed `{name}` keeps its data; `afterEach` restores it.
const useKeyedCopy = () => useKeyedLocalization(createKeyedI18n({ fillSlots: true }));
const shows = (key) => mentions(target.textContent, key);
const navTo = (key) => navButton(localized(key));
const GATHERING_TABS = 'FABRICATE.Admin.Manager.Environment.GatheringTabs';
const gatheringTab = (tab) => gatheringSubitem(localized(`${GATHERING_TABS}.${tab}`));
/** The mount shows each key, whatever data fills it. */
function assertShows(...keys) {
  for (const key of keys) assert.ok(shows(key), key);
}

/** Register this route’s cases in `manager-mounted.test.js`’s one describe. */
export function registerSystemsCases() {
  before(async () => {
    ({ Component, SystemEditViewComponent, CraftingSettingsViewComponent } =
      await managerComponents());
  });

  afterEach(async () => {
    const titled = titledIconButtons();
    if (mounted) {
      unmount(mounted);
      mounted = null;
    }
    target?.remove();
    target = null;
    await settleBetweenTests();
    assertNoTitledIconButton(titled);
  });

  function mountSystemEditView(props) {
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(SystemEditViewComponent, { target, props });
    flushSync();
    return target;
  }

  /** The view over a still route-model double: `settings` overrides what a case is about. */
  function mountCraftingSettingsView({ selectedSystem, settings = {} }) {
    target = document.createElement('div');
    document.body.appendChild(target);
    const saved = selectedSystem.resolutionMode || 'simple';
    const model = {
      saved,
      mode: saved,
      isDirty: false,
      saving: false,
      runCount: 0,
      warning: null,
      stage: () => {},
      discard: () => {},
      save: async () => true,
      setVisibilityMode: () => {},
      setSalvageResolutionMode: () => {},
      ...settings,
    };
    mounted = mount(CraftingSettingsViewComponent, {
      target,
      props: { selectedSystem, settings: model },
    });
    flushSync();
    return target;
  }

  it('CraftingSettingsView renders the recipe resolution and flat visibility-mode cards', () => {
    // The recipe resolution + flat visibility-mode controls live on the gated
    // Crafting > Settings page. Visibility is a single flat
    // enum (global/restricted/item/knowledge), not the old listMode card.
    const baseSystem = {
      id: 'sys1',
      name: 'System One',
      resolutionMode: 'simple',
      visibilityMode: 'knowledge',
      features: {},
    };
    mountCraftingSettingsView({ selectedSystem: baseSystem });
    assert.ok(
      target.querySelector('[data-crafting-resolution-mode]'),
      'the resolution-mode card renders on Crafting Settings'
    );
    assert.ok(
      target.querySelector('[data-crafting-visibility-section]'),
      'the flat visibility-mode section renders'
    );
    // All four visibility modes are offered.
    const visibilityOptions = Array.from(
      target.querySelectorAll('[data-crafting-visibility-mode-option]')
    ).map((option) => option.getAttribute('data-crafting-visibility-mode-option'));
    for (const mode of ['global', 'restricted', 'item', 'knowledge']) {
      assert.ok(visibilityOptions.includes(mode), `visibility option "${mode}" is offered`);
    }
    // One column: the Effect on this system aside is gone.
    assert.ok(
      !target.querySelector('[data-crafting-settings-context], [data-crafting-effect]'),
      'no effect panel renders beside the cards'
    );
  });

  it('CraftingSettingsView does not render the alchemy check-mode sub-section, which lives on the Checks tab', () => {
    // The alchemy check-mode selector relocated to the top of the Checks tab's
    // Crafting sub-tab, so the Crafting Settings page must not render it even for
    // an alchemy system.
    mountCraftingSettingsView({
      selectedSystem: {
        id: 'sys1',
        name: 'Alchemy System',
        resolutionMode: 'alchemy',
        visibilityMode: 'knowledge',
        alchemy: { checkMode: 'none' },
        features: {},
      },
    });
    assert.ok(
      target.querySelector('[data-crafting-alchemy-checkmode-section]') === null,
      'the settings page does not render the alchemy check-mode sub-section'
    );
    assert.ok(
      target.querySelector('[data-crafting-alchemy-checkmode]') === null,
      'the settings page does not render the alchemy check-mode selector'
    );
    // The Recipe resolution card itself still renders on the settings page.
    assert.ok(
      target.querySelector('[data-crafting-resolution-section]'),
      'the recipe resolution section still renders on the settings page'
    );
  });

  it('SystemEditView: refund-on-player-cancel renders after Time requirements and is disabled while it is off', () => {
    // A player can only cancel a TIMED craft.
    mountSystemEditView({
      selectedSystem: {
        id: 'sys1',
        name: 'System One',
        resolutionMode: 'simple',
        features: { refundOnPlayerCancel: true },
        requirements: { time: { enabled: false } },
      },
    });
    const refund = target.querySelector('[data-system-refund-toggle]');
    assert.ok(refund, 'the refund-on-player-cancel toggle renders');
    assert.equal(refund.disabled, true, 'the toggle is disabled while Time requirements is off');
    const tile = target.querySelector('[data-feature-key="refundOnPlayerCancel"]');
    assert.ok(tile.classList.contains('is-feature-disabled'), 'the tile is greyed while disabled');
    const timeTile = target.querySelector('[data-feature-key="time"]');
    assert.ok(
      timeTile.compareDocumentPosition(tile) & Node.DOCUMENT_POSITION_FOLLOWING,
      'the refund tile is rendered AFTER the Time requirements tile'
    );
  });

  it('SystemEditView: Multi-step is Locked off under saved alchemy, and a press forwards nothing', async () => {
    useKeyedCopy();
    const toggles = [];
    const mountIn = (resolutionMode) =>
      mountSystemEditView({
        selectedSystem: {
          id: 'sys1',
          name: 'System One',
          resolutionMode,
          // A flag the clamp would have turned off still reads off while locked.
          features: { multiStepRecipes: resolutionMode === 'alchemy' },
        },
        onToggleFeature: async (...args) => {
          toggles.push(args);
          return true;
        },
      });
    mountIn('alchemy');
    const tile = target.querySelector('[data-feature-key="multiStepRecipes"]');
    const toggle = tile.querySelector('.fabricate-toggle');
    assert.ok(tile.classList.contains('is-feature-disabled'), 'the tile is greyed');
    assert.equal(toggle.disabled, false, 'never natively disabled, so it keeps focus');
    assert.equal(toggle.getAttribute('aria-disabled'), 'true');
    assert.equal(toggle.getAttribute('aria-pressed'), 'false');
    const off = localized('FABRICATE.Admin.Manager.SystemEdit.FeatureOff');
    assert.equal(toggle.textContent.trim(), off, 'the capped reading stays On or Off');
    const reason = target.querySelector(`[id="${toggle.getAttribute('aria-describedby')}"]`);
    assert.equal(
      reason?.textContent.trim(),
      localized('FABRICATE.Admin.Manager.Feature.MultiStepRecipesLocked')
    );
    toggle.click();
    await tick();
    assert.deepEqual(toggles, [], 'the locked switch forwards nothing');
    unmount(mounted);
    target.remove();

    mountIn('simple');
    const live = target.querySelector('[data-feature-key="multiStepRecipes"]');
    assert.ok(!live.classList.contains('is-feature-disabled'));
    live.querySelector('.fabricate-toggle').click();
    await tick();
    assert.deepEqual(toggles, [['multiStepRecipes', true]], 'outside alchemy the press writes');
  });

  it('SystemEditView: only Multi-step is Locked off under saved alchemy, by its legacy token too', async () => {
    useKeyedCopy();
    const toggles = [];
    const mountIn = (resolutionMode) =>
      mountSystemEditView({
        selectedSystem: {
          id: 'sys1',
          name: 'System One',
          resolutionMode,
          features: { gathering: true, salvage: false, multiStepRecipes: false },
        },
        onToggleFeature: async (...args) => {
          toggles.push(args);
          return true;
        },
      });
    const tile = (key) => target.querySelector(`[data-feature-key="${key}"]`);
    mountIn('alchemy');
    const readings = { gathering: 'FeatureOn', salvage: 'FeatureOff' };
    for (const [key, reading] of Object.entries(readings)) {
      const toggle = tile(key).querySelector('.fabricate-toggle');
      const expected = localized(`FABRICATE.Admin.Manager.SystemEdit.${reading}`);
      assert.equal(toggle.textContent.trim(), expected, `${key} reads its own state`);
      assert.ok(!tile(key).classList.contains('is-feature-disabled'), `${key} tile is not greyed`);
      assert.ok(!toggle.hasAttribute('aria-disabled'), `${key} switch stays operable`);
      assert.ok(!toggle.hasAttribute('aria-describedby'), `${key} switch carries no lock reason`);
      toggle.click();
    }
    await tick();
    assert.deepEqual(toggles, [
      ['gathering', false],
      ['salvage', true],
    ]);
    unmount(mounted);
    target.remove();

    mountIn('cauldron');
    assert.ok(tile('multiStepRecipes').classList.contains('is-feature-disabled'));
    const locked = tile('multiStepRecipes').querySelector('.fabricate-toggle');
    assert.equal(locked.getAttribute('aria-disabled'), 'true');
    locked.click();
    await tick();
    assert.equal(toggles.length, 2, 'the locked switch forwarded nothing more');
  });

  it('SystemEditView: refund-on-player-cancel is interactive when Time requirements is on', () => {
    mountSystemEditView({
      selectedSystem: {
        id: 'sys1',
        name: 'System One',
        resolutionMode: 'simple',
        features: { refundOnPlayerCancel: true },
        requirements: { time: { enabled: true } },
      },
    });
    const refund = target.querySelector('[data-system-refund-toggle]');
    assert.ok(refund, 'the refund toggle renders');
    assert.equal(refund.disabled, false, 'the toggle is interactive when Time requirements is on');
  });

  it('renders Systems Library current gathering condition shortcuts for enabled dimensions', () => {
    const calls = [];
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: {
        store: createStore(calls),
        services: { openCurrentAdmin: () => {} },
      },
    });
    flushSync();

    const card = target.querySelector('[data-systems-gathering-conditions]');
    assert.ok(card, 'selected gathering system should show condition shortcut card');
    assert.equal(card.querySelectorAll('[data-systems-gathering-condition]').length, 2);
    assert.ok(card.querySelector('[data-systems-gathering-condition="timeOfDay"]'));
    assert.ok(card.querySelector('[data-systems-gathering-condition="weather"]'));
    assert.ok(card.textContent.includes('Global conditions'));
    assert.ok(card.textContent.includes('Current time of day'));
    assert.ok(card.textContent.includes('Current weather'));
    // Each shortcut is a `<Select>` named by its caption's stable id.
    const weather = '[data-systems-gathering-condition="weather"] .fabricate-select-trigger';
    assert.equal(card.querySelectorAll('select').length, 0, 'no native select is left');
    assert.deepEqual(selectOptionLabels(target, weather), ['Clear Sky', 'Storm Rain']);
    closeSelectPanel(target, weather);
    for (const [kind, name] of [
      ['timeOfDay', 'Current time of day'],
      ['weather', 'Current weather'],
    ]) {
      const trigger = `[data-systems-gathering-condition="${kind}"] .fabricate-select-trigger`;
      assert.equal(assertSelectHasResolvedName(target, trigger), name, `${kind} keeps its name`);
      assert.equal(
        assertSelectPanelNamedByTrigger(target, trigger),
        `manager-system-condition-${kind}-caption`
      );
    }

    const timeOfDay = '[data-systems-gathering-condition="timeOfDay"] .fabricate-select-trigger';
    assert.equal(selectTriggerText(target, weather), 'Clear Sky', 'each shows its current value');
    assert.equal(selectTriggerText(target, timeOfDay), 'High Day');
    assert.equal(target.querySelector(weather).getAttribute('title'), 'Clear Sky');
    target.querySelector('#manager-system-condition-weather-caption').click();
    flushSync();
    assert.ok(
      document.activeElement === target.querySelector(weather),
      'the caption focuses its trigger'
    );

    chooseSelectOption(target, weather, 'heavy-rain');
    chooseSelectOption(target, timeOfDay, 'night');
    assert.deepEqual(
      calls.filter((call) => call[0] === 'updateGatheringConditions'),
      [
        ['updateGatheringConditions', { weather: 'heavy-rain', systemId: 'alchemy' }],
        ['updateGatheringConditions', { timeOfDay: 'night', systemId: 'alchemy' }],
      ],
      'each shortcut writes its own condition'
    );
  });

  it('picks a Systems Library condition shortcut from the keyboard', async () => {
    const calls = [];
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: { store: createStore(calls), services: { openCurrentAdmin: () => {} } },
    });
    flushSync();
    await chooseSelectOptionByKeyboard(
      target,
      '[data-systems-gathering-condition="weather"] .fabricate-select-trigger',
      'heavy-rain'
    );
    assert.deepEqual(
      calls.filter((call) => call[0] === 'updateGatheringConditions'),
      [['updateGatheringConditions', { weather: 'heavy-rain', systemId: 'alchemy' }]],
      'Escape wrote nothing; Enter wrote once'
    );
  });

  it('hides Systems Library condition shortcuts when gathering or both condition dimensions are disabled', () => {
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: {
        store: createStore([], {
          selectedFeatures: {
            essences: true,
            effectTransfer: true,
            itemTags: true,
            gathering: false,
            recipeCategories: true,
          },
        }),
        services: { openCurrentAdmin: () => {} },
      },
    });
    flushSync();
    assert.ok(target.querySelector('[data-systems-gathering-conditions]') === null);

    unmount(mounted);
    mounted = null;
    target.remove();
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: {
        store: createStore([], {
          gatheringConfig: {
            systems: {
              alchemy: {
                conditions: {
                  weather: {
                    enabled: false,
                    current: 'clear',
                    values: [{ id: 'clear', label: 'Clear Sky', icon: 'fas fa-sun' }],
                  },
                  timeOfDay: {
                    enabled: false,
                    current: 'day',
                    values: [{ id: 'day', label: 'High Day', icon: 'fas fa-sun' }],
                  },
                },
              },
            },
          },
        }),
        services: { openCurrentAdmin: () => {} },
      },
    });
    flushSync();
    assert.ok(target.querySelector('[data-systems-gathering-conditions]') === null);
  });

  it('shows only the enabled Systems Library condition shortcut dimension', () => {
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: {
        store: createStore([], {
          gatheringConfig: {
            systems: {
              alchemy: {
                conditions: {
                  weather: {
                    enabled: true,
                    current: 'heavy-rain',
                    values: [
                      { id: 'clear', label: 'Clear Sky', icon: 'fas fa-sun' },
                      { id: 'heavy-rain', label: 'Storm Rain', icon: 'fas fa-cloud-showers-heavy' },
                    ],
                  },
                  timeOfDay: {
                    enabled: false,
                    current: 'day',
                    values: [{ id: 'day', label: 'High Day', icon: 'fas fa-sun' }],
                  },
                },
              },
            },
          },
        }),
        services: { openCurrentAdmin: () => {} },
      },
    });
    flushSync();

    const card = target.querySelector('[data-systems-gathering-conditions]');
    assert.ok(card);
    assert.equal(card.querySelectorAll('[data-systems-gathering-condition]').length, 1);
    assert.ok(card.querySelector('[data-systems-gathering-condition="weather"]'));
    assert.ok(card.querySelector('[data-systems-gathering-condition="timeOfDay"]') === null);
  });

  it('shows the unselected systems library only when no crafting systems exist', () => {
    useKeyedCopy();
    mountManager([], { noSystems: true });

    const navLabels = Array.from(target.querySelectorAll('.manager-nav-label')).map((label) =>
      label.textContent.trim()
    );
    // 'Parties', 'Travel', 'Rules & Resources' and 'Downtime': all four World entries are ungated.
    assert.deepEqual(navLabels, [
      localized('FABRICATE.Admin.Manager.Scoped.ComponentCatalogueTitle'),
      localized('FABRICATE.Admin.Manager.Scoped.VocabularyTitle'),
      localized('FABRICATE.Admin.Manager.Scoped.EssenceCatalogueTitle'),
      localized('FABRICATE.Admin.Manager.Scoped.ToolCatalogueTitle'),
      localized('FABRICATE.Admin.Manager.Travel.Tabs.Parties'),
      localized('FABRICATE.Admin.Manager.World.TravelNav'),
      localized('FABRICATE.Admin.Manager.World.RulesNav'),
      localized('FABRICATE.Admin.Manager.World.Downtime.Nav'),
    ]);
    assertShows(
      'FABRICATE.Admin.Manager.Nav.Systems',
      'FABRICATE.Admin.Manager.EmptyTitle',
      'FABRICATE.Admin.Manager.EmptySetup.Title',
      'FABRICATE.Admin.Manager.EmptySetup.StepSystem',
      'FABRICATE.Admin.Manager.EmptySetup.Quickstart'
    );
    assert.equal(shows('FABRICATE.Admin.Manager.SelectSystem'), false);
    assert.equal(target.querySelectorAll('.manager-setup-card').length, 1);
  });

  it('shows systems loading instead of the empty systems setup while startup is pending', () => {
    useKeyedCopy();
    mountManager([], { noSystems: true, systemsLoading: true });

    // The list's loading form: the hook names the busy region, whose status line
    // states the load; the `{shown} of {total}` chip would claim a false 0 of 0.
    const region = target.querySelector(':scope .manager-table-scroll [data-systems-loading]');
    assert.ok(region, 'the loading region keeps its hook');
    assert.equal(region.getAttribute('aria-busy'), 'true');
    assert.equal(
      region.querySelector('[role="status"]')?.textContent,
      localized('FABRICATE.Admin.Manager.LoadingSystems')
    );
    assert.ok(region.querySelectorAll('.fabricate-list-state-row').length > 0, 'rows draw');
    assert.equal(region.querySelectorAll('.fabricate-list-state-row.is-dense').length, 0);
    assert.equal(target.querySelectorAll(':scope .manager-table-scroll .manager-empty').length, 0);
    assert.equal(shows('FABRICATE.Admin.Manager.SearchCount'), false);
    assert.ok(
      Boolean(target.querySelector(labCaseSelector('manager-systems-loading'))),
      'the manager-systems-loading frame asserts this form'
    );
    assert.equal(shows('FABRICATE.Admin.Manager.EmptyTitle'), false);
    assert.equal(shows('FABRICATE.Admin.Manager.EmptySetup.Title'), false);
  });

  it('toggles systems library row status without selecting the row', async () => {
    const calls = [];
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: {
        store: createStore(calls),
        services: { openCurrentAdmin: () => {} },
      },
    });
    flushSync();

    const smithingToggle = target.querySelector('[aria-label="Enable Smithing"]');
    assert.ok(smithingToggle, 'disabled system row should expose an enable toggle');
    assert.equal(smithingToggle.getAttribute('aria-pressed'), 'false');
    assert.ok(smithingToggle.classList.contains('is-off'));

    smithingToggle.click();
    await tick();
    flushSync();

    assert.deepEqual(calls.slice(-1), [['toggleSystemEnabled', 'smithing', true]]);
    // Selection reads as `aria-current` on the `listitem`. `aria-selected` is not
    // valid outside a listbox, and the unselected row carries the attribute at all rather than
    // announcing itself as "not selected".
    assert.equal(
      target.querySelector('[data-system-id="alchemy"]').getAttribute('aria-current'),
      'true'
    );
    assert.equal(
      target.querySelector('[data-system-id="smithing"]').hasAttribute('aria-current'),
      false
    );
    assert.equal(
      target.querySelector('[aria-label="Disable Smithing"]').getAttribute('aria-pressed'),
      'true'
    );

    const alchemyToggle = target.querySelector('[aria-label="Disable Alchemy"]');
    assert.ok(alchemyToggle, 'active system row should expose a disable toggle');
    alchemyToggle.click();
    await tick();
    flushSync();

    assert.deepEqual(calls.slice(-1), [['toggleSystemEnabled', 'alchemy', false]]);
    assert.equal(
      target.querySelector('[aria-label="Enable Alchemy"]').getAttribute('aria-pressed'),
      'false'
    );
  });

  // The library toolbar's status filter. It carries no `data-*` hook of its own — its
  // toolbar holds one filter — so it is addressed by the `aria-label` its `<select>` carried and
  // which the trigger keeps, the demoted caption never having been its accessible name.
  it('narrows the systems library by status through the converted toolbar filter', async () => {
    const calls = [];
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: { store: createStore(calls), services: { openCurrentAdmin: () => {} } },
    });
    flushSync();

    const filter = '[aria-label="Filter systems by status"]';
    assert.equal(assertSelectHasResolvedName(target, filter), 'Filter systems by status');
    assert.deepEqual(selectOptionValues(target, filter), ['all', 'active', 'disabled']);
    assert.deepEqual(selectOptionLabels(target, filter), ['All systems', 'Active', 'Disabled']);
    assert.ok(
      !target.querySelector(filter).closest('label'),
      'the caption is a demoted `<span>`: inside a `<label>` its own mousedown would dismiss the ' +
        'panel and the forwarded click would re-open it'
    );

    const rows = () =>
      [...target.querySelectorAll('.manager-system-row')].map((row) =>
        row.getAttribute('data-system-id')
      );
    assert.deepEqual(rows(), ['alchemy', 'smithing'], 'both fixture systems list unfiltered');

    chooseSelectOption(target, filter, 'disabled');
    await tick();
    flushSync();
    assert.deepEqual(rows(), ['smithing'], 'only the disabled system survives the filter');

    chooseSelectOption(target, filter, 'active');
    await tick();
    flushSync();
    assert.deepEqual(rows(), ['alchemy']);
  });

  it('feature-gates selected-system placeholder navigation', () => {
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: {
        store: createStore([], { selectedFeatures: {} }),
        services: { openCurrentAdmin: () => {} },
      },
    });
    flushSync();

    assert.deepEqual(
      Array.from(target.querySelectorAll('.manager-nav-label')).map((label) =>
        label.textContent.trim()
      ),
      [
        'System Overview',
        'Crafting',
        'Component Rules',
        'Tags & Categories',
        'Tool Rules',
        'Checks',
        // The four world scoped-entity leaves.
        'Component catalogue',
        'Tags & Categories',
        'Essence Catalogue',
        'Tools Catalogue',
        // No 'Downtime' here: the World > Downtime group is gated behind
        // `fabricate.experimentalFeatures`, which this store fixture leaves at its default off.
        'Parties',
        // World > Travel and World > Currency sit under Parties and
        // are ungated, like Downtime.
        'Realms & travel',
        'Rules & Resources',
        'Downtime',
      ]
    );

    const environmentFact = target.querySelector('[data-count-id="environments"]');
    assert.equal(
      environmentFact.textContent.trim().replace(/\s+/g, ' '),
      'Gathering environments Off'
    );
    assert.equal(
      environmentFact.querySelector('.manager-fact-label')?.textContent.trim(),
      'Gathering environments'
    );
    assert.equal(environmentFact.querySelector('strong.is-disabled')?.textContent.trim(), 'Off');
  });

  it('routes selected-system breadcrumb to settings and returns to system library without clearing selection', async () => {
    useKeyedCopy();
    const calls = [];
    mountManager(calls, { experimentalFeaturesEnabled: true });

    const recipesNav = navTo('FABRICATE.Admin.Manager.Nav.Crafting');
    assert.equal(recipesNav.disabled, false);
    // Parent total = 2 recipes + 2 books & scrolls items in the default fixture.
    assert.equal(recipesNav.querySelector('.manager-nav-count')?.textContent.trim(), '4');
    for (const label of [localized('FABRICATE.Admin.Manager.Nav.Graph')]) {
      const plannedNav = navButton(label);
      assert.equal(plannedNav.disabled, true);
      const planned = plannedNav.querySelector('.manager-nav-planned')?.textContent.trim();
      assert.equal(planned, localized('FABRICATE.Admin.Manager.Soon'));
      // The planned-view word is not the record-count vehicle.
      assert.ok(
        !plannedNav.querySelector('.manager-nav-count'),
        'a placeholder row draws no record count'
      );
    }

    navTo('FABRICATE.Admin.Manager.Nav.Crafting').click();
    await tick();
    flushSync();
    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'recipes');

    const systemCrumb = Array.from(target.querySelectorAll('.manager-breadcrumbs button')).find(
      (button) => button.textContent.trim() === 'Alchemy'
    );
    systemCrumb.click();
    await Promise.resolve();
    await tick();
    flushSync();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'system-edit');
    assert.ok(target.querySelector('.manager-system-edit-form'));
    // The lone header action on this route.
    assertHeaderBackIsGhost('[data-system-edit-back]', 'system-edit');

    // The rail's crafting-system card selects.
    const scopeCard = target.querySelector('.manager-scope-card');
    assert.ok(scopeCard, 'selected system scope card should render');
    const scopeSelect = scopeCard.querySelector('[data-manager-scope-select]');
    assert.ok(scopeSelect, 'the rail card should expose a system select');
    assert.equal(scopeSelect.getAttribute('role'), 'combobox', 'it is the shared Select');
    assert.equal(
      assertSelectHasResolvedName(target, '[data-manager-scope-select]'),
      localized('FABRICATE.Admin.Manager.SelectSystem'),
      'the trigger keeps the name the native select had'
    );
    assert.ok(
      selectOptionValues(target, '[data-manager-scope-select]').includes('alchemy'),
      'the select lists the systems the manager knows about'
    );
    assert.equal(
      target.querySelector(':scope .fabricate-select-popover [aria-selected="true"]')?.dataset
        .popoverOption,
      'alchemy',
      'the select names the selected system'
    );
    closeSelectPanel(target, '[data-manager-scope-select]');
    assert.ok(
      scopeCard.querySelector('.manager-scope-name') === null,
      'the static name span is retired, not merely hidden'
    );

    const returnButton = scopeCard.querySelector('.manager-scope-return');
    assert.ok(returnButton, 'selected system scope should expose a return-to-library button');
    const returnName = localized('FABRICATE.Admin.Manager.ReturnToSystemLibrary');
    assert.equal(returnButton.getAttribute('aria-label'), returnName);
    assert.equal(returnButton.getAttribute('title'), returnName);
    assert.ok(mentions(returnButton.textContent, 'FABRICATE.Admin.Manager.AllCraftingSystems'));

    const callsBeforeReturn = callsWithoutRouteScopedClear(calls).length;
    returnButton.click();
    await Promise.resolve();
    await tick();
    flushSync();

    assert.equal(
      callsWithoutRouteScopedClear(calls).length,
      callsBeforeReturn,
      'returning to system library should not call selectSystem'
    );
    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'systems');
    assert.ok(
      target.querySelector('.manager-scope-card'),
      'selected system scope should remain visible'
    );
    assert.equal(
      target.querySelector('[data-system-id="alchemy"]').getAttribute('aria-current'),
      'true'
    );
    // The Crafting group is still open, so its sub-tabs are listed.
    assert.deepEqual(
      Array.from(target.querySelectorAll('.manager-nav-label')).map((label) =>
        label.textContent.trim()
      ),
      [
        'FABRICATE.Admin.Manager.SystemEdit.Nav',
        'FABRICATE.Admin.Manager.Nav.Crafting',
        'FABRICATE.Admin.Manager.Nav.Recipes',
        'FABRICATE.Admin.Manager.Nav.BooksScrolls',
        'FABRICATE.Admin.Manager.Nav.Knowledge',
        'FABRICATE.Admin.Manager.Crafting.CraftingTabs.Settings',
        'FABRICATE.Admin.Manager.Nav.ComponentRules',
        'FABRICATE.Admin.Manager.Nav.TagsCategories',
        'FABRICATE.Admin.Manager.Nav.EssenceRules',
        'FABRICATE.Admin.Manager.Nav.ToolRules',
        'FABRICATE.Admin.Manager.Nav.Checks',
        'FABRICATE.Admin.Manager.Nav.Environments',
        'FABRICATE.Admin.Manager.Nav.Graph',
        // The four world scoped-entity leaves.
        'FABRICATE.Admin.Manager.Scoped.ComponentCatalogueTitle',
        'FABRICATE.Admin.Manager.Scoped.VocabularyTitle',
        'FABRICATE.Admin.Manager.Scoped.EssenceCatalogueTitle',
        'FABRICATE.Admin.Manager.Scoped.ToolCatalogueTitle',
        'FABRICATE.Admin.Manager.Travel.Tabs.Parties',
        'FABRICATE.Admin.Manager.World.TravelNav',
        'FABRICATE.Admin.Manager.World.RulesNav',
        'FABRICATE.Admin.Manager.World.Downtime.Nav',
      ].map((key) => localized(key))
    );
    // The system library's own page copy is the shell's.
    assert.ok(shows('FABRICATE.Admin.Manager.SystemLibraryHint'));
  });

  // Creating a crafting system already SELECTED it in the store.
  it('creating a crafting system opens the System Overview of the NEW system', async () => {
    const calls = [];
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: { store: createStore(calls, {}), services: { openCurrentAdmin: () => {} } },
    });
    flushSync();

    assert.equal(
      target.querySelector('.fabricate-manager').dataset.managerView,
      'systems',
      'pre-condition: the manager opens on the systems library'
    );

    target.querySelector('.manager-header-actions .fabricate-button.is-primary').click();
    await Promise.resolve();
    await tick();
    flushSync();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'system-edit');
    // The whole point: the NEW system, not whichever one happened to be selected before.
    assert.equal(
      target.querySelector('#manager-system-name')?.value,
      'New Crafting System',
      'the overview shows the system that was just created'
    );
  });

  // …but only when a system was actually created. Backing out of the dirty-environment
  // confirm returns `false`, and navigating anyway would abandon the very edit the GM just
  // chose to keep.
  it('a cancelled crafting-system create stays on the systems library', async () => {
    const calls = [];
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: {
        store: createStore(calls, { createSystemResult: false }),
        services: { openCurrentAdmin: () => {} },
      },
    });
    flushSync();

    target.querySelector('.manager-header-actions .fabricate-button.is-primary').click();
    await Promise.resolve();
    await tick();
    flushSync();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'systems');
  });

  it('shows setup guidance and keeps create routing when a gathering system has no environments', async () => {
    useKeyedCopy();
    const calls = [];
    mountManager(calls, { emptyEnvironments: true });

    navTo('FABRICATE.Admin.Manager.Nav.Environments').click();
    await tick();
    flushSync();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'environments');
    const gatheringItems = Array.from(target.querySelectorAll('.manager-nav-subitem'));
    assert.deepEqual(
      gatheringItems.map((item) => item.querySelector('.manager-nav-label')?.textContent.trim()),
      ['Environments', 'Tasks', 'Encounters', 'Settings'].map((tab) =>
        localized(`${GATHERING_TABS}.${tab}`)
      )
    );
    assert.deepEqual(
      gatheringItems.map(
        (item) => item.querySelector('.manager-nav-count')?.textContent.trim() ?? null
      ),
      ['0', '3', '0', null]
    );
    assert.equal(gatheringTab('Environments').getAttribute('aria-current'), 'page');
    assertShows(
      'FABRICATE.Admin.Manager.Environment.EmptyTitle',
      'FABRICATE.Admin.Manager.Environment.EmptyHint',
      'FABRICATE.Admin.Manager.Environment.GatheringTabs.OpenTasks',
      'FABRICATE.Admin.Manager.Environment.GatheringTabs.OpenEvents',
      'FABRICATE.Admin.Manager.Environment.EmptySetup.Title',
      'FABRICATE.Admin.Manager.Environment.EmptySetup.StepTasks',
      'FABRICATE.Admin.Manager.Environment.EmptySetup.StepEvents',
      'FABRICATE.Admin.Manager.Environment.EmptySetup.StepCreate',
      'FABRICATE.Admin.Manager.Environment.EmptySetup.GatheringDocs'
    );

    Array.from(target.querySelectorAll('.manager-table-scroll .fabricate-button'))
      .find((button) => mentions(button.textContent, `${GATHERING_TABS}.OpenTasks`))
      .click();
    await tick();
    flushSync();

    assert.equal(gatheringTab('Tasks').getAttribute('aria-current'), 'page');
    assert.ok(target.textContent.includes('Gather Moon Herbs'));
    assert.ok(target.querySelector('[data-gathering-tasks-browser]'));
    assert.ok(target.querySelector('[data-gathering-task-inspector]'));
    const inspector = target.querySelector('.manager-inspector').textContent;
    assert.equal(
      mentions(inspector, 'FABRICATE.Admin.Manager.Environment.EmptySetup.Title'),
      false
    );

    gatheringTab('Environments').click();
    await tick();
    flushSync();

    Array.from(target.querySelectorAll('.manager-table-scroll .fabricate-button'))
      .find((button) => mentions(button.textContent, `${GATHERING_TABS}.OpenEvents`))
      .click();
    await tick();
    flushSync();

    assert.equal(gatheringTab('Encounters').getAttribute('aria-current'), 'page');
    assert.ok(
      target.querySelector('[data-gathering-events-browser]'),
      'Review events button should land on the event library'
    );

    gatheringTab('Environments').click();
    await tick();
    flushSync();

    target.querySelector('.manager-table-scroll .fabricate-button.is-primary').click();
    await tick();
    flushSync();

    assert.equal(
      target.querySelector('.fabricate-manager').dataset.managerView,
      'environment-edit'
    );
    assert.ok(calls.some((call) => call[0] === 'createEnvironmentDraft'));
    assertHeaderBackIsGhost('[data-environment-edit-back]', 'environment-edit');
  });

  it('shows create guidance when the gathering task library is empty', async () => {
    useKeyedCopy();
    const calls = [];
    mountManager(calls, { emptyGatheringTasks: true });

    navTo('FABRICATE.Admin.Manager.Nav.Environments').click();
    await tick();
    flushSync();
    gatheringTab('Tasks').click();
    await tick();
    flushSync();

    assert.ok(shows('FABRICATE.Admin.Manager.Environment.Tasks.EmptyTitle'));
    assert.ok(shows('FABRICATE.Admin.Manager.Environment.Tasks.EmptyHint'));
    target.querySelector('[data-gathering-tasks-browser] .fabricate-button.is-primary').click();
    await tick();
    flushSync();

    assert.deepEqual(
      calls.find((call) => call[0] === 'addGatheringLibraryTask'),
      ['addGatheringLibraryTask', 'alchemy']
    );
  });

  it('shows setup guidance when a system has no recipes', async () => {
    useKeyedCopy();
    const calls = [];
    mountManager(calls, { emptyRecipes: true, experimentalFeaturesEnabled: true });

    const recipesNav = navTo('FABRICATE.Admin.Manager.Nav.Crafting');
    assert.equal(recipesNav.disabled, false);
    // No recipes, but the fixture's 2 books & scrolls items still count toward the
    // Crafting parent total; the setup guidance below is keyed on empty recipes, not
    // this badge.
    assert.equal(recipesNav.querySelector('.manager-nav-count')?.textContent.trim(), '2');
    for (const label of [localized('FABRICATE.Admin.Manager.Nav.Graph')]) {
      const plannedNav = navButton(label);
      assert.equal(plannedNav.disabled, true);
      const planned = plannedNav.querySelector('.manager-nav-planned')?.textContent.trim();
      assert.equal(planned, localized('FABRICATE.Admin.Manager.Soon'));
      // The planned-view word is not the record-count vehicle.
      assert.ok(
        !plannedNav.querySelector('.manager-nav-count'),
        'a placeholder row draws no record count'
      );
    }

    navTo('FABRICATE.Admin.Manager.Nav.Crafting').click();
    await tick();
    flushSync();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'recipes');
    assertShows(
      'FABRICATE.Admin.Manager.Recipe.EmptyTitle',
      'FABRICATE.Admin.Manager.Recipe.EmptySetup.Title',
      'FABRICATE.Admin.Manager.Recipe.EmptySetup.StepStructure',
      'FABRICATE.Admin.Manager.Recipe.EmptySetup.RecipeDocs'
    );
    assert.equal(shows('FABRICATE.Admin.Manager.Recipe.SelectRecipe'), false);

    // The Recipe Editor was removed, so the empty state no longer offers a
    // Create Recipe button.
    assert.ok(
      target.querySelector('.manager-table-scroll .fabricate-button.is-primary') === null,
      'empty recipe state should not offer a create button'
    );
    assert.ok(
      !calls.some((call) => call[0] === 'createRecipe'),
      'createRecipe should no longer be wired'
    );
  });

  it('points empty recipe setup to Components when the system has no components', async () => {
    useKeyedCopy();
    const calls = [];
    mountManager(calls, {
      emptyRecipes: true,
      emptyComponents: true,
      experimentalFeaturesEnabled: true,
    });

    navTo('FABRICATE.Admin.Manager.Nav.Crafting').click();
    await tick();
    flushSync();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'recipes');
    assertShows(
      'FABRICATE.Admin.Manager.Recipe.EmptyTitle',
      'FABRICATE.Admin.Manager.Recipe.EmptySetup.NoComponentsHint',
      'FABRICATE.Admin.Manager.Recipe.EmptySetup.NoComponentsStepComponents',
      'FABRICATE.Admin.Manager.Recipe.EmptySetup.AddComponents'
    );
    assert.equal(shows('FABRICATE.Admin.Manager.Recipe.EmptySetup.StepStructure'), false);

    Array.from(target.querySelectorAll('.manager-setup-links .fabricate-button'))
      .find((button) =>
        mentions(button.textContent, 'FABRICATE.Admin.Manager.Recipe.EmptySetup.AddComponents')
      )
      .click();
    await tick();
    flushSync();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'components');
    assert.ok(shows('FABRICATE.Admin.Manager.Component.EmptyTitle'));
  });

  it('shows setup guidance and keeps import affordance when a system has no components', async () => {
    useKeyedCopy();
    const calls = [];
    mountManager(
      calls,
      { emptyComponents: true },
      { onDropItem: (data) => calls.push(['dropItem', data]) }
    );

    navTo('FABRICATE.Admin.Manager.Nav.ComponentRules').click();
    await tick();
    flushSync();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'components');
    assertShows(
      'FABRICATE.Admin.Manager.Component.EmptyTitle',
      'FABRICATE.Admin.Manager.Component.EmptySetup.Title',
      'FABRICATE.Admin.Manager.Component.EmptySetup.StepImport',
      'FABRICATE.Admin.Manager.Component.EmptySetup.ComponentDocs'
    );
    assert.ok(target.querySelector('.manager-component-drop-zone'));
    assert.equal(shows('FABRICATE.Admin.Manager.Component.SelectComponent'), false);
  });

  it('shows setup guidance, and offers no create, when a system has no essences', async () => {
    useKeyedCopy();
    const calls = [];
    mountManager(calls, { emptyEssences: true });

    navTo('FABRICATE.Admin.Manager.Nav.EssenceRules').click();
    await tick();
    flushSync();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'essences');
    assertShows(
      'FABRICATE.Admin.Manager.Essence.EmptyTitle',
      'FABRICATE.Admin.Manager.Essence.EmptySetup.Kicker',
      'FABRICATE.Admin.Manager.Essence.EmptySetup.Title',
      'FABRICATE.Admin.Manager.Essence.EmptySetup.StepCreate',
      'FABRICATE.Admin.Manager.Essence.EmptySetup.EssenceDocs'
    );
    assert.equal(shows('FABRICATE.Admin.Manager.Essence.SelectEssence'), false);

    // And still no create, even here. An empty system is
    // the one state where a create button on this header is most tempting, and it is still the
    // wrong layer: an essence is a world record, and the route out is the setup card's own copy
    // plus the rail's Essence Catalogue entry.
    assert.ok(
      !target.querySelector('.manager-header-actions .fabricate-button'),
      'the Essence Rules header carries no action on an empty system either'
    );
    assert.equal(
      target.querySelector('.fabricate-manager').dataset.managerView,
      'essences',
      'NON-VACUITY: the route is the essence list, so the empty header is a measurement'
    );
  });

  it('drops the library to page one when a search narrows the corpus under the page', async () => {
    // The clamp effect is the only thing that can move the page here: this toolbar's search box
    // writes the term and no page reset, so an unclamped page two over a one-row result renders
    // nothing at all.
    const store = createStore([]);
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, { target, props: { store, services: {} } });
    flushSync();

    store.viewState.update((state) => ({
      ...state,
      systems: Array.from({ length: 12 }, (unused, index) => ({
        id: `sys-${String(index + 1).padStart(2, '0')}`,
        name: `System ${String(index + 1).padStart(2, '0')}`,
        description: 'A crafting system.',
        enabled: true,
        resolutionMode: 'simple',
        features: {},
        featureCount: 0,
        componentCount: 0,
        recipeCount: 0,
        currencyEnabled: false,
        selected: false,
      })),
    }));
    await tick();
    flushSync();

    assert.ok(
      Boolean(target.querySelector(':scope .fabricate-pagination .fabricate-icon-button')),
      'the pager steps through the shared icon button'
    );
    target.querySelector('[data-pagination-next]').click();
    await tick();
    flushSync();
    assert.deepEqual(
      [...target.querySelectorAll('.manager-system-row')].map((row) => row.dataset.systemId),
      ['sys-11', 'sys-12'],
      'the control: twelve systems over a page of ten put the tail on page two'
    );

    const search = target.querySelector('input[type="search"]');
    search.value = 'System 01';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    flushSync();

    assert.deepEqual(
      [...target.querySelectorAll('.manager-system-row')].map((row) => row.dataset.systemId),
      ['sys-01'],
      'the one match renders, which a page-two window over one row could not show'
    );
  });

  it('supports search, row selection, in-place system edit, and row actions', async () => {
    const calls = [];
    let onEditSystemCalled = false;
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: {
        store: createStore(calls),
        services: {
          onEditSystem: () => {
            onEditSystemCalled = true;
          },
        },
      },
    });
    flushSync();

    const search = target.querySelector('input[type="search"]');
    search.value = 'smith';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    flushSync();
    assert.equal(target.querySelectorAll('.manager-system-row').length, 1);
    assert.ok(target.textContent.includes('Smithing'));

    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    flushSync();

    // The row itself is inert. It is a `listitem`, not a clickable `role="row"` `<div>`: the
    // selecting control is the identity `<button>` inside it, and a click on a plain cell
    // selects nothing. Both halves are exercised, because a check that only presses the button
    // cannot see a whole-row handler surviving beside it.
    target.querySelector('[data-system-id="smithing"] .manager-labeled-cell').click();
    await tick();
    flushSync();
    assert.equal(
      callsWithoutRouteScopedClear(calls).some((call) => call[0] === 'selectSystem'),
      false,
      'a click on a non-identity cell should no longer select the row'
    );

    target.querySelector('[data-system-id="smithing"] .manager-system-identity').click();
    await tick();
    flushSync();
    target.querySelector('[data-system-id="smithing"] .manager-system-identity').click();
    await tick();
    flushSync();
    await runRowMenuCommand('[data-system-id="smithing"]', 'Export system');
    target.querySelector('[aria-label="Edit Smithing"]').click();
    await Promise.resolve();
    await Promise.resolve();
    await tick();
    flushSync();

    assert.equal(onEditSystemCalled, false);
    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'system-edit');
    assert.ok(target.textContent.includes('System Overview'));
    // The Settings tab is the default, so its form renders immediately.
    assert.equal(
      target.querySelector('[data-system-tab="settings"]')?.getAttribute('aria-selected'),
      'true'
    );
    assert.ok(target.querySelector('.manager-system-edit-form'));
    assert.deepEqual(callsWithoutRouteScopedClear(calls).slice(-4), [
      ['selectSystem', 'smithing'],
      ['selectSystem', 'smithing'],
      ['exportSystem', 'smithing'],
      ['selectSystem', 'smithing'],
    ]);
  });

  it('writes system edit controls through existing admin-store callbacks', async () => {
    const calls = [];
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: {
        store: createStore(calls),
        services: { openCurrentAdmin: () => {} },
      },
    });
    flushSync();

    target.querySelector('[aria-label="Edit Alchemy"]').click();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await tick();
    flushSync();

    const name = target.querySelector('#manager-system-name');
    const description = target.querySelector('#manager-system-description');
    name.value = 'Greater Alchemy';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    description.value = 'Updated potion work';
    description.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    // The Unsaved chip lights while the identity form differs from the persisted
    // system and renders BEFORE the Save details button in DOM order.
    const heading = target.querySelector('.manager-edit-card-heading');
    const dirtyChip = heading.querySelector('[data-system-details-dirty]');
    assert.ok(dirtyChip, 'the Unsaved chip lights while the identity form is dirty');
    assert.ok(
      dirtyChip.classList.contains('is-action'),
      'the chip takes the action density of the Save details button beside it'
    );
    assert.ok(
      dirtyChip.compareDocumentPosition(heading.querySelector('button[type="submit"]')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      'the chip precedes the Save details button'
    );

    target
      .querySelector('.manager-system-edit-form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    flushSync();

    // Resolution mode lives on the gated Crafting > Settings page.
    assert.ok(
      target.querySelector('#manager-system-resolution-mode') === null,
      'the resolution-mode card is no longer on System Overview'
    );

    target.querySelector('[data-feature-key="gathering"] .fabricate-toggle').click();

    assert.ok(
      calls.some(
        (call) =>
          call[0] === 'saveSystemDetails' &&
          call[1] === 'Greater Alchemy' &&
          call[2] === 'Updated potion work'
      )
    );
    // Save re-publishes the projection, so the chip clears naturally (no reseed).
    assert.ok(
      target.querySelector('[data-system-details-dirty]') === null,
      'the Unsaved chip clears after Save persists'
    );
    assert.ok(
      calls.some(
        (call) => call[0] === 'toggleFeature' && call[1] === 'gathering' && call[2] === false
      )
    );
  });

  // Mount the manager, capture its store.
  async function mountSystemEditForDirtyGuard(options = {}) {
    const calls = [];
    const store = createStore(calls, options);
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: { store, services: { openCurrentAdmin: () => {} } },
    });
    flushSync();
    target.querySelector('[aria-label="Edit Alchemy"]').click();
    await Promise.resolve();
    await Promise.resolve();
    await tick();
    flushSync();
    return { calls, store };
  }

  function typeSystemName(value) {
    const name = target.querySelector('#manager-system-name');
    name.value = value;
    name.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    return name;
  }

  it('keeps the dirty system details chip lit when the same system re-publishes', async () => {
    const { store } = await mountSystemEditForDirtyGuard();
    typeSystemName('Greater Alchemy');
    assert.ok(target.querySelector('[data-system-details-dirty]'), 'the chip lights when dirty');

    // The admin store's async phase-2 publish hands down a NEW selectedSystem
    // object with the SAME id and same persisted values; identity-gated seeding
    // must not clobber the in-progress edit.
    store.viewState.update((state) => ({
      ...state,
      selectedSystem: { ...state.selectedSystem },
    }));
    flushSync();

    assert.equal(
      target.querySelector('#manager-system-name').value,
      'Greater Alchemy',
      'the typed name survives the same-id re-publish'
    );
    assert.ok(
      target.querySelector('[data-system-details-dirty]'),
      'the chip stays lit after the re-publish'
    );
  });

  it('reseeds the system details inputs and clears the chip on a system-identity change', async () => {
    const { store } = await mountSystemEditForDirtyGuard();
    typeSystemName('Greater Alchemy');
    assert.ok(target.querySelector('[data-system-details-dirty]'), 'dirty before the switch');

    // A DIFFERENT system id (mirrors selecting another system) must reseed.
    store.viewState.update((state) => ({
      ...state,
      selectedSystem: {
        ...state.selectedSystem,
        id: 'smithing',
        name: 'Smithing',
        description: 'Heavy equipment work',
      },
    }));
    flushSync();

    assert.equal(
      target.querySelector('#manager-system-name').value,
      'Smithing',
      'the inputs reseed to the new system'
    );
    assert.ok(
      target.querySelector('[data-system-details-dirty]') === null,
      'the chip clears on the identity change'
    );
  });

  it('does not prompt when navigating away from a clean system details form', async () => {
    const { calls } = await mountSystemEditForDirtyGuard();
    navButton('Component Rules').click();
    await settle();
    assert.ok(
      !calls.some((call) => call[0] === 'confirmDiscardDirtySystemDetailsDraft'),
      'a clean form does not raise the discard prompt'
    );
    assert.ok(
      target.querySelector('.manager-system-edit-form') === null,
      'navigation proceeds off the settings form'
    );
  });

  it('prompts and stays put when navigating away from a dirty system details form is cancelled', async () => {
    const { calls } = await mountSystemEditForDirtyGuard({
      confirmDiscardSystemDetailsResult: 'cancel',
    });
    typeSystemName('Greater Alchemy');
    navButton('Component Rules').click();
    await settle();
    assert.ok(
      calls.some((call) => call[0] === 'confirmDiscardDirtySystemDetailsDraft'),
      'the discard guard prompts'
    );
    assert.ok(
      target.querySelector('.manager-system-edit-form'),
      'Keep editing leaves the GM on the settings form'
    );
    assert.ok(!calls.some((call) => call[0] === 'saveSystemDetails'), 'Keep editing does not save');
  });

  it('saves the lifted system details draft when navigation chooses save', async () => {
    const { calls } = await mountSystemEditForDirtyGuard({
      confirmDiscardSystemDetailsResult: 'save',
    });
    typeSystemName('Greater Alchemy');
    navButton('Component Rules').click();
    await settle();
    assert.ok(
      calls.some(
        (call) =>
          call[0] === 'saveSystemDetails' &&
          call[1] === 'Greater Alchemy' &&
          call[2] === 'Potion and essence work'
      ),
      'Save persists the typed name/description from the lifted draft'
    );
    assert.ok(
      target.querySelector('.manager-system-edit-form') === null,
      'navigation proceeds after a successful save'
    );
  });

  it('stays on the system details form when a Save-on-navigate fails', async () => {
    const { calls } = await mountSystemEditForDirtyGuard({
      confirmDiscardSystemDetailsResult: 'save',
      saveSystemDetailsResult: false,
    });
    typeSystemName('Greater Alchemy');
    navButton('Component Rules').click();
    await settle();
    assert.ok(
      calls.some((call) => call[0] === 'saveSystemDetails'),
      'a save is attempted'
    );
    assert.ok(
      target.querySelector('.manager-system-edit-form'),
      'a failed save keeps the GM on the settings form (result !== false gate)'
    );
  });

  it('reverts the system details inputs on discard-and-navigate', async () => {
    const { calls } = await mountSystemEditForDirtyGuard({
      confirmDiscardSystemDetailsResult: 'discard',
    });
    typeSystemName('Greater Alchemy');
    navButton('Component Rules').click();
    await settle();
    assert.ok(
      calls.some((call) => call[0] === 'confirmDiscardDirtySystemDetailsDraft'),
      'discard prompts'
    );
    assert.ok(!calls.some((call) => call[0] === 'saveSystemDetails'), 'discard does not save');
    assert.ok(
      target.querySelector('.manager-system-edit-form') === null,
      'navigation proceeds after discard'
    );

    // Re-open the settings form: the inputs show the persisted value again and the
    // chip is clear (the discard bumped the reseed nonce and cleared dirty).
    navButton('System Overview').click();
    await settle();
    assert.equal(
      target.querySelector('#manager-system-name').value,
      'Alchemy',
      'the inputs revert to the persisted value'
    );
    assert.ok(
      target.querySelector('[data-system-details-dirty]') === null,
      'the chip is clear on re-entry'
    );
  });

  it('prompts the discard guard when switching systems on a dirty details form', async () => {
    const { calls } = await mountSystemEditForDirtyGuard({
      confirmDiscardSystemDetailsResult: 'cancel',
    });
    typeSystemName('Greater Alchemy');
    chooseSelectOption(target, '[data-manager-scope-select]', 'smithing');
    await settle();
    assert.ok(
      calls.some((call) => call[0] === 'confirmDiscardDirtySystemDetailsDraft'),
      'switching systems on a dirty form raises the same prompt'
    );
  });

  it('does not prompt the discard guard when the blocker link re-enters the same view', async () => {
    const { calls } = await mountSystemEditForDirtyGuard({
      systemValidation: {
        issues: [
          {
            kind: 'system',
            entityId: null,
            entityName: 'Alchemy',
            severity: 'critical',
            blocks: 'system',
            code: 'progressiveNoCheck',
            message: 'Progressive mode requires a configured progressive crafting check.',
            nav: { view: 'system-overview' },
          },
        ],
        counts: { critical: 1, warning: 0, info: 0, blockers: 1 },
        blocksSystem: true,
      },
    });
    typeSystemName('Greater Alchemy');
    assert.ok(target.querySelector('[data-system-details-dirty]'), 'the form is dirty');

    // The blocker link routes through confirmRouteExit('system-edit').
    target.querySelector(':scope [data-system-edit-blocker] [data-notice-action]').click();
    await settle();

    assert.ok(
      !calls.some((call) => call[0] === 'confirmDiscardDirtySystemDetailsDraft'),
      'a same-view navigation does not raise the discard prompt'
    );
    assert.equal(
      target.querySelector('[data-system-tab="validation"]').getAttribute('aria-selected'),
      'true',
      'the Validation tab opens'
    );

    // Back on Settings the typed value and the lit chip are still there.
    target.querySelector('[data-system-tab="settings"]').click();
    await settle();
    assert.equal(
      target.querySelector('#manager-system-name').value,
      'Greater Alchemy',
      'the typed name survives the same-view navigation'
    );
    assert.ok(
      target.querySelector('[data-system-details-dirty]'),
      'the chip is still lit after returning to Settings'
    );
  });

  // A report carrying a system blocker plus a deep-linkable recipe issue.
  const overviewReport = {
    issues: [
      {
        kind: 'system',
        entityId: null,
        entityName: 'Alchemy',
        severity: 'critical',
        blocks: 'system',
        code: 'progressiveNoCheck',
        message: 'Progressive mode requires a configured progressive crafting check.',
        nav: { view: 'system-overview' },
      },
      {
        kind: 'recipe',
        entityId: 'r1',
        entityName: 'Healing Draught',
        severity: 'warning',
        blocks: 'enable',
        code: 'noResultGroup',
        message: 'A step is missing a result group.',
        nav: { view: 'recipe-edit' },
      },
    ],
    counts: { critical: 1, warning: 1, info: 0, blockers: 1 },
    blocksSystem: true,
  };

  // The overview with keyed copy, opened by the Alchemy row's own Edit action.
  async function mountKeyedOverview() {
    useKeyedCopy();
    const calls = [];
    mountManager(calls, { systemValidation: overviewReport, experimentalFeaturesEnabled: true });
    const { name } = get(mountedStore.viewState).systems.find(({ id }) => id === 'alchemy');
    const edit = rendered('FABRICATE.Admin.Manager.EditNamed', { name });
    [...target.querySelectorAll(':scope [data-system-id="alchemy"] button')]
      .find((button) => button.getAttribute('aria-label') === edit)
      .click();
    await settle();
    assert.equal(queries.managerTitle(), name, 'the Edit action opens the Alchemy system');
    return { calls };
  }

  it('opens the System Overview page on the Settings tab by default', async () => {
    await mountKeyedOverview();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'system-edit');
    const settingsTab = target.querySelector('[data-system-tab="settings"]');
    const validationTab = target.querySelector('[data-system-tab="validation"]');
    assert.ok(settingsTab, 'Settings tab renders');
    assert.ok(validationTab, 'Validation tab renders');
    assert.equal(settingsTab.getAttribute('aria-selected'), 'true', 'Settings is the default tab');
    assert.equal(validationTab.getAttribute('aria-selected'), 'false');
    assert.ok(target.querySelector('.manager-system-edit-form'), 'the settings form renders');
    assert.ok(
      target.querySelector('[data-system-edit-blocker]'),
      'the system-blocker banner stays on the Settings tab'
    );
    assert.ok(
      target.querySelector('[data-system-overview]') === null,
      'the validation list is not rendered while Settings is active'
    );
    // The renamed nav item carries the open-issue count (critical + warning = 2), its unit read.
    const navBadge = navTo('FABRICATE.Admin.Manager.SystemEdit.Nav').querySelector(
      '.manager-nav-count'
    );
    const { critical, warning } = overviewReport.counts;
    const issues = localized('FABRICATE.Admin.Manager.SystemOverview.CountBadgeAria');
    assert.equal(navBadge?.textContent.trim(), `${critical + warning} ${issues}`);
    // The Validation tab carries a danger + warning badge of open issues.
    assert.equal(
      validationTab.querySelector('.manager-environment-tab-badge.is-danger')?.textContent.trim(),
      '1'
    );
    assert.equal(
      validationTab.querySelector('.manager-environment-tab-badge.is-warning')?.textContent.trim(),
      '1'
    );
    // And in the order the surface beneath the tab reads them. The counts row on the
    // validation surface follows the design system's closed, ordered vocabulary - pass,
    // then warning, then blocking - so a tab strip badging blocking-then-warning above it would
    // state one screen's two figures in two orders. Read as a sequence of tones rather than by
    // querying each tone in turn, as the two clauses above do, which cannot see a wrong order.
    assert.deepEqual(
      [...validationTab.querySelectorAll('.manager-environment-tab-badge')].map((badge) =>
        badge.classList.contains('is-warning') ? 'warning' : 'blocking'
      ),
      ['warning', 'blocking'],
      'the tab badges run warning then blocking, as the counts row below them does'
    );
  });

  it('renders the kind-grouped validation list on the Validation tab and deep-links an issue', async () => {
    const { calls } = await mountKeyedOverview();

    target.querySelector('[data-system-tab="validation"]').click();
    await tick();
    flushSync();

    assert.equal(
      target.querySelector('[data-system-tab="validation"]').getAttribute('aria-selected'),
      'true'
    );
    assert.ok(
      target.querySelector('[data-system-overview]'),
      'the validation list renders in the Validation panel'
    );
    assert.ok(
      target.querySelector('[data-system-overview-group="system"]'),
      'the system-blocker group renders'
    );
    assert.ok(
      target.querySelector('[data-system-overview-blocker]'),
      'the validation list keeps its blocker note'
    );
    // THE COUNTS ARE THE SHARED SURFACE'S, INSIDE THE VALIDATION CONTAINER.
    const overviewCounts = target.querySelector('[data-system-overview-counts]');
    assert.ok(overviewCounts, 'the passing/warning/blocking tiles render');
    const countsHost = overviewCounts.closest('[data-editor-validation-surface]')?.parentElement;
    assert.ok(countsHost?.hasAttribute('data-system-overview'), 'counts sit in the hosted surface');
    // THE VOCABULARY IS CLOSED: pass, then warning, then blocking.
    assert.deepEqual(
      [...overviewCounts.querySelectorAll('[data-overview-count]')].map((chip) =>
        chip.getAttribute('data-overview-count')
      ),
      ['passing', 'warning', 'blocking'],
      'the counts render the spec vocabulary, in the spec order'
    );
    assert.deepEqual(
      [...target.querySelectorAll('[data-overview-issue]')].map((row) =>
        row.getAttribute('data-overview-severity')
      ),
      ['critical', 'warning'],
      'every issue stays listed under its group with its own severity, counted or not'
    );

    const recipeLink = target.querySelector(
      '[data-overview-issue="noResultGroup"] [data-overview-link="recipe"]'
    );
    assert.ok(recipeLink, 'the recipe issue exposes a deep-link button');
    recipeLink.click();
    await Promise.resolve();
    await Promise.resolve();
    await tick();
    flushSync();
    assert.equal(
      target.querySelector('.fabricate-manager').dataset.managerView,
      'recipe-edit',
      'the deep link routes to the recipe editor'
    );
  });

  it("switches to the Validation tab when the Settings tab's blocker link is clicked", async () => {
    await mountKeyedOverview();

    // The blocker is a non-blocking warning Notice in the stacking region, and its
    // open-overview link is the Notice's own action.
    const blocker = target.querySelector('[data-system-edit-blocker]');
    assert.ok(blocker?.matches('.fab-notice.is-warning[data-notice-position="stack"]'));
    assert.equal(blocker.getAttribute('role'), 'status', 'a standing state, not an alert');
    const blockerLink = blocker.querySelector('[data-notice-action]');
    assert.equal(
      blockerLink?.textContent,
      localized('FABRICATE.Admin.Manager.SystemEdit.BlockerLink')
    );
    const detailsSave = target.querySelector('[data-system-details-save]');
    assert.ok(Boolean(detailsSave), 'the Identity card renders its Save details submit');
    assert.ok(
      detailsSave.classList.contains('is-primary') && !detailsSave.classList.contains('is-ghost'),
      `and the Save beside it stays the primary, got ${detailsSave.className}`
    );
    assert.equal(
      detailsSave.getAttribute('type'),
      'submit',
      'Save details submits its own form, so the conversion must keep it a submit'
    );
    blockerLink.click();
    await tick();
    flushSync();

    assert.equal(
      target.querySelector('[data-system-tab="validation"]').getAttribute('aria-selected'),
      'true',
      'the blocker link opens the Validation tab in place'
    );
    assert.ok(target.querySelector('[data-system-overview]'), 'the validation list is shown');
  });

  it('renders the salvage resolution-mode card (simple/progressive/routed) and routes its change', async () => {
    // The resolution cards live on the gated Crafting > Settings page.
    const calls = [];
    mountCraftingSettingsView({
      selectedSystem: {
        id: 'sys1',
        name: 'Alchemy',
        resolutionMode: 'alchemy',
        features: { salvage: true },
        recipeVisibility: { listMode: 'global' },
        showRecipeVisibilityKnowledgeOptions: false,
      },
      settings: {
        setSalvageResolutionMode: (mode) => {
          calls.push(['setSalvageResolutionMode', mode]);
          return true;
        },
      },
    });

    const salvageCard = target.querySelector('[data-crafting-salvage-resolution-mode]');
    const rows = assertResolutionCard(salvageCard, {
      optionAttr: 'data-crafting-salvage-resolution-mode-option',
      groupName: 'manager-crafting-salvage-resolution-mode',
      expectedValues: ['simple', 'progressive', 'routed'],
    });
    assert.equal(rows.length, 3, 'salvage card offers exactly three options');

    // Simple is the default, so it is the checked radio for a simple/absent system.
    const checked = salvageCard.querySelector(
      'input[type="radio"][name="manager-crafting-salvage-resolution-mode"]:checked'
    );
    assert.ok(checked, 'a salvage radio is checked for a simple/absent system');
    assert.equal(
      checked.closest('[data-crafting-salvage-resolution-mode-option]').dataset
        .craftingSalvageResolutionModeOption,
      'simple',
      'simple is the default selected salvage mode'
    );

    const routedRadio = salvageCard.querySelector(
      '[data-crafting-salvage-resolution-mode-option="routed"] input[type="radio"]'
    );
    routedRadio.checked = true;
    routedRadio.dispatchEvent(new Event('change', { bubbles: true }));
    await Promise.resolve();
    await tick();
    flushSync();

    assert.ok(
      calls.some((call) => call[0] === 'setSalvageResolutionMode' && call[1] === 'routed'),
      'selecting the routed radio persists the canonical routed value'
    );
  });

  it('renders the Salvage feature toggle and routes its change', async () => {
    const { calls } = await mountSystemSettings();
    const tile = target.querySelector('[data-feature-key="salvage"]');
    assert.ok(tile, 'the salvage feature toggle renders in System Settings');
    // The default fixture has salvage on, so toggling sends false.
    tile.querySelector('.fabricate-toggle').click();
    assert.ok(
      calls.some(
        (call) => call[0] === 'toggleFeature' && call[1] === 'salvage' && call[2] === false
      ),
      'toggling the salvage tile routes toggleFeature(salvage, false)'
    );
  });

  it('hides the salvage resolution-mode card when the salvage feature is off (toggle stays available)', async () => {
    await mountSystemSettings({
      selectedFeatures: {
        essences: true,
        itemTags: true,
        recipeCategories: true,
        gathering: true,
        salvage: false,
      },
    });
    assert.ok(
      target.querySelector('[data-system-salvage-resolution-mode]') === null,
      'the salvage resolution card is hidden when salvage is off'
    );
    const tile = target.querySelector('[data-feature-key="salvage"]');
    assert.ok(tile, 'the salvage toggle still renders so the GM can turn salvage back on');
    assert.equal(
      tile.querySelector('.fabricate-toggle').getAttribute('aria-pressed'),
      'false',
      'the salvage toggle reads as off'
    );
  });

  it('gives every feature tile an icon chip whose state class tracks the feature', async () => {
    await mountSystemSettings({
      selectedFeatures: {
        essences: true,
        itemTags: true,
        recipeCategories: true,
        gathering: true,
        salvage: false,
      },
    });

    for (const tile of target.querySelectorAll('[data-feature-key]')) {
      const chip = tile.querySelector('.manager-feature-tile-icon');
      const key = tile.getAttribute('data-feature-key');
      assert.ok(chip, `the ${key} tile renders an icon chip`);
      assert.ok(
        chip.querySelector('i')?.className.trim(),
        `the ${key} chip renders a non-empty icon glyph`
      );
      // The chip is decorative: the toggle already carries the state accessibly.
      assert.equal(chip.getAttribute('aria-hidden'), 'true', `the ${key} chip is hidden from AT`);
    }

    assert.ok(
      target
        .querySelector('[data-feature-key="essences"] .manager-feature-tile-icon')
        .classList.contains('is-on'),
      'an enabled feature reads as on in the chip'
    );
    assert.ok(
      target
        .querySelector('[data-feature-key="salvage"] .manager-feature-tile-icon')
        .classList.contains('is-off'),
      'a disabled feature reads as off in the chip'
    );
  });

  it('flips the feature chip state class when the feature toggles', async () => {
    await mountSystemSettings({
      selectedFeatures: {
        essences: true,
        itemTags: true,
        recipeCategories: true,
        gathering: true,
        salvage: false,
      },
    });
    const chipClasses = () =>
      target.querySelector('[data-feature-key="salvage"] .manager-feature-tile-icon').classList;
    assert.ok(chipClasses().contains('is-off'), 'the salvage chip starts off');

    await mountSystemSettings({
      selectedFeatures: {
        essences: true,
        itemTags: true,
        recipeCategories: true,
        gathering: true,
        salvage: true,
      },
    });
    assert.ok(
      chipClasses().contains('is-on'),
      'the salvage chip reads on once the feature is enabled'
    );
  });

  it('renders the currency spend-strategy control with three options and routes its change', async () => {
    useKeyedCopy();
    const { calls } = await mountCurrencyEditor({
      selectedCurrency: {
        enabled: true,
        spendStrategy: 'actorProperty',
        providerId: '',
        macros: { canAfford: '', increment: '', decrement: '' },
        units: [],
      },
    });

    const strategy = '[data-world-currency-strategy-select]';
    assert.ok(target.querySelector(strategy), 'the spend-strategy control should render');
    assert.deepEqual(
      selectOptionValues(target, strategy),
      ['actorProperty', 'actorInventory', 'macro'],
      'three peer spend strategies should be offered, in their pre-conversion order'
    );
    assert.deepEqual(
      selectOptionLabels(target, strategy),
      ['ActorProperty', 'ActorInventory', 'Macro'].map((strategy) =>
        localized(`FABRICATE.Admin.Manager.CurrencyUnits.SpendStrategy${strategy}`)
      ),
      'and the same rendered text the `<option>` elements drew, fallback strings included'
    );
    // THE NAME NARROWED, DELIBERATELY.
    assert.equal(
      assertSelectHasResolvedName(target, strategy),
      localized('FABRICATE.Admin.Manager.CurrencyUnits.SpendStrategy')
    );
    // The single shared strategy hint reflects the selected strategy, and stays where it is.
    assert.ok(
      target.querySelector('[data-world-currency-strategy-hint]'),
      'a strategy hint should render'
    );
    chooseSelectOption(target, strategy, 'macro');
    await tick();
    flushSync();
    assert.ok(calls.some((call) => call[0] === 'setCurrencySpendStrategy' && call[1] === 'macro'));
  });

  it('mounts the macro strategy with a drop zone per macro slot and no inventory-mode select', async () => {
    await mountCurrencyEditor({
      selectedCurrency: {
        enabled: true,
        spendStrategy: 'macro',
        providerId: '',
        macros: {},
        units: [],
      },
    });

    const macroRow = target.querySelector('[data-world-currency-macros]');
    assert.ok(macroRow, 'macro zones container should render');
    // The drop zones share one single-row container.
    assert.ok(
      macroRow.classList.contains('manager-currency-macro-row'),
      'the macro drop zones should share the single-row container'
    );
    // Counted from the DECLARED vocabulary rather than from a literal.
    const expected = CURRENCY_MACRO_KEYS.length;
    const dropzones = macroRow.querySelectorAll('[data-world-currency-macro-dropzone]');
    assert.equal(dropzones.length, expected, 'macro strategy should show one zone per macro slot');
    assert.equal(
      target.querySelectorAll('[data-world-currency-macro-dropzone]').length,
      expected,
      'every drop zone lives inside the single-row container'
    );
    assert.deepEqual(
      [...dropzones]
        .map((zone) => zone.getAttribute('data-world-currency-macro-dropzone'))
        .sort(compareStrings),
      [...CURRENCY_MACRO_KEYS].sort(compareStrings),
      'and each zone is bound to a declared slot'
    );
    // The removed nested inventory-mode select must not render.
    assert.ok(target.querySelector('[data-world-currency-inventory-mode-select]') === null);
  });

  it('gives each empty macro drop zone a field-specific accessible name', async () => {
    await mountCurrencyEditor({
      selectedCurrency: {
        enabled: true,
        spendStrategy: 'macro',
        providerId: '',
        macros: {},
        units: [],
      },
    });

    const expected = CURRENCY_MACRO_KEYS.length;
    const dropzones = [...target.querySelectorAll('[data-world-currency-macro-dropzone]')];
    assert.equal(dropzones.length, expected, 'macro strategy should show one zone per macro slot');
    const labels = dropzones.map((zone) => zone.getAttribute('aria-label'));
    // Every empty drop zone must expose a non-empty, distinct accessible name (not the shared hint).
    assert.ok(
      labels.every((label) => label && label.length > 0),
      'each drop zone should have an aria-label'
    );
    assert.equal(
      new Set(labels).size,
      expected,
      'the drop-zone aria-labels should be distinct from one another'
    );
  });

  it('shows a no-provider callout for actorInventory on a no-provider system and keeps units editable', async () => {
    // dnd5e has no registered provider.
    await mountCurrencyEditor({
      foundrySystemId: 'dnd5e',
      selectedCurrency: {
        enabled: true,
        spendStrategy: 'actorInventory',
        providerId: '',
        macros: { canAfford: '', increment: '', decrement: '' },
        units: [
          {
            id: 'gp',
            label: 'Gold',
            abbreviation: 'gp',
            icon: 'fa-solid fa-coins',
            denomination: 'gp',
            contains: [],
          },
        ],
      },
    });

    // No provider select is offered; the no-provider callout renders instead.
    assert.ok(
      target.querySelector('[data-world-currency-provider-select]') === null,
      'no provider select should render for a no-provider system'
    );
    assert.ok(
      target.querySelector('[data-world-currency-no-provider]'),
      'the no-provider callout should appear, steering the GM to the macro strategy'
    );
    // The removed inventory-mode select must not render.
    assert.ok(
      target.querySelector('[data-world-currency-inventory-mode-select]') === null,
      'the nested inventory-mode select should be gone'
    );
    // Units stay GM-editable (not read-only) on a no-provider system.
    assert.ok(
      target.querySelector(
        '.manager-currency-unit-card .manager-character-modifier-card-header-actions'
      ),
      'Add/Seed header actions should remain available for a no-provider system'
    );
  });

  it('removes the sub-unit section under the macro strategy and shows the conversion hint', async () => {
    await mountCurrencyEditor({
      selectedCurrency: {
        enabled: true,
        spendStrategy: 'macro',
        providerId: '',
        macros: { canAfford: '', increment: '', decrement: '' },
        units: [
          {
            id: 'gp',
            label: 'Gold',
            abbreviation: 'gp',
            icon: 'fa-solid fa-coins',
            contains: [{ unitId: 'sp', amount: 10 }],
          },
          {
            id: 'sp',
            label: 'Silver',
            abbreviation: 'sp',
            icon: 'fa-solid fa-coins',
            contains: [],
          },
        ],
      },
    });

    // Expand the gp unit's editor.
    const card = target.querySelector('.manager-currency-unit-card');
    card.querySelector('[data-world-currency-unit="gp"] [aria-label="Edit currency unit"]').click();
    await tick();
    flushSync();

    // No sub-unit section renders (no heading, builder, chips, or warnings) and the macro-conversion
    // hint is shown instead.
    assert.ok(
      card.querySelector('.manager-currency-subunit-section') === null,
      'no sub-unit section in macro mode'
    );
    assert.ok(
      card.querySelector('.manager-currency-subunit-builder') === null,
      'no add-sub-unit builder in macro mode'
    );
    assert.equal(
      card.querySelectorAll('[data-world-currency-subunit]').length,
      0,
      'no sub-unit chips in macro mode'
    );
    assert.ok(
      card.querySelector('[data-world-currency-unit-macro-note]'),
      'macro-conversion hint should render'
    );
  });

  // Pins the SystemEditView mirror of canAddCurrencySubUnit (currencyCanAddSubUnit /
  // currencyReachableUnitIds) that drives the add-sub-unit <select> options. The shared helper in
  // src/systems/currencyProfile.js is unit-tested, but this UI mirror has no behavioral test, so it
  // could silently drift. The dropdown only renders for the currently expanded unit, so each case
  // mounts the editor in actorProperty mode (sub-unit section editable), expands the target unit via
  // its edit pen, and asserts the actual rendered <option> values (each value is the unit id).
  async function offeredSubUnitOptionIds(units, expandUnitId) {
    if (mounted) unmount(mounted);
    if (target?.parentNode) target.remove();
    await mountCurrencyEditor({
      selectedCurrency: {
        enabled: true,
        spendStrategy: 'actorProperty',
        providerId: '',
        macros: { canAfford: '', increment: '', decrement: '' },
        units,
      },
    });
    const card = target.querySelector('.manager-currency-unit-card');
    card
      .querySelector(
        `[data-world-currency-unit="${expandUnitId}"] [aria-label="Edit currency unit"]`
      )
      .click();
    await tick();
    flushSync();
    // NEITHER ABSENCE IS AN ANSWER. A missing builder or a missing trigger used to return `[]`,
    // and `[]` satisfies every "must not be offered" clause below — which is the vacuity that let
    // the conversion's own regression sit green until a positive clause caught it. A helper that
    // cannot see the control must SAY SO, because the clauses that read it are negatives and a
    // negative cannot tell "not offered" from "nothing was read".
    assert.ok(
      card.querySelector('.manager-currency-subunit-builder'),
      `expanding ${expandUnitId} rendered no add-sub-unit builder, so every clause reading this ` +
        'helper would pass on an empty list rather than on the option set it is about'
    );
    // The rows of the open panel, not `<option>` children. This control is the shared
    // `<Select>` and `SearchablePopover` portals its list onto the application root,
    // so the rows are not descendants of the builder at all. An `<option>` query would return an
    // empty array, and the three "must not be offered" clauses below would pass
    // vacuously on it; the one positive clause is what rules that out.
    const trigger = `[data-world-currency-unit="${expandUnitId}"] .manager-currency-subunit-builder .fabricate-select-trigger`;
    assert.ok(
      target.querySelector(trigger),
      `the add-sub-unit builder for ${expandUnitId} rendered no converted trigger to open, so ` +
        'the option set below would be read from a control that is not there'
    );
    return selectOptionValues(target, trigger);
  }

  it('drives the add-sub-unit dropdown from disjoint reachable sets for chain, diamond, and cross-parent cases', async () => {
    // Chain P->A->B->C: editing P must exclude C (deeper descendant), A (already contained).
    const chainUnits = [
      {
        id: 'P',
        label: 'Platinum',
        abbreviation: 'P',
        actorPath: 'system.currency.p',
        contains: [{ unitId: 'A', amount: 10 }],
      },
      {
        id: 'A',
        label: 'Gold',
        abbreviation: 'A',
        actorPath: 'system.currency.a',
        contains: [{ unitId: 'B', amount: 10 }],
      },
      {
        id: 'B',
        label: 'Silver',
        abbreviation: 'B',
        actorPath: 'system.currency.b',
        contains: [{ unitId: 'C', amount: 10 }],
      },
      { id: 'C', label: 'Copper', abbreviation: 'C', actorPath: 'system.currency.c', contains: [] },
      // THE POSITIVE THIS SET OTHERWISE LACKS. Every other clause here is a negative.
      {
        id: 'X',
        label: 'Unrelated',
        abbreviation: 'X',
        actorPath: 'system.currency.x',
        contains: [],
      },
    ];
    const chainOffered = await offeredSubUnitOptionIds(chainUnits, 'P');
    assert.ok(
      chainOffered.includes('X'),
      'chain: X (unrelated to P in either direction) SHOULD be offered when editing P — and it ' +
        'is what makes the three exclusions below claims about an option set rather than about ' +
        'an empty one'
    );
    assert.ok(
      !chainOffered.includes('C'),
      'chain: C (deeper descendant of P) must not be offered when editing P'
    );
    assert.ok(
      !chainOffered.includes('A'),
      'chain: A (already contained by P) must not be offered when editing P'
    );
    assert.ok(
      !chainOffered.includes('B'),
      'chain: B (deeper descendant of P) must not be offered when editing P'
    );

    // Diamond: cp; sp->cp; gp->sp; ep->sp. Editing gp (already reaches gp->sp->cp) must exclude ep
    // (adding ep would create a second gp->sp path) and cp (already reachable).
    const diamondUnits = [
      {
        id: 'cp',
        label: 'Copper',
        abbreviation: 'cp',
        actorPath: 'system.currency.cp',
        contains: [],
      },
      {
        id: 'sp',
        label: 'Silver',
        abbreviation: 'sp',
        actorPath: 'system.currency.sp',
        contains: [{ unitId: 'cp', amount: 10 }],
      },
      {
        id: 'gp',
        label: 'Gold',
        abbreviation: 'gp',
        actorPath: 'system.currency.gp',
        contains: [{ unitId: 'sp', amount: 10 }],
      },
      {
        id: 'ep',
        label: 'Electrum',
        abbreviation: 'ep',
        actorPath: 'system.currency.ep',
        contains: [{ unitId: 'sp', amount: 5 }],
      },
      // The same positive, for the same reason: both exclusions below are negatives.
      {
        id: 'X',
        label: 'Unrelated',
        abbreviation: 'X',
        actorPath: 'system.currency.x',
        contains: [],
      },
    ];
    const diamondOffered = await offeredSubUnitOptionIds(diamondUnits, 'gp');
    assert.ok(
      diamondOffered.includes('X'),
      'diamond: X (unrelated to gp in either direction) SHOULD be offered when editing gp'
    );
    assert.ok(
      !diamondOffered.includes('ep'),
      'diamond: ep must not be offered when editing gp (would create a second gp->sp path)'
    );
    assert.ok(
      !diamondOffered.includes('cp'),
      'diamond: cp must not be offered when editing gp (already reachable gp->sp->cp)'
    );

    // Cross-parent (allowed): a fresh unrelated unit pp (no contains) SHOULD be offered sp.
    const crossParentUnits = [
      ...diamondUnits,
      {
        id: 'pp',
        label: 'Platinum',
        abbreviation: 'pp',
        actorPath: 'system.currency.pp',
        contains: [],
      },
    ];
    const crossParentOffered = await offeredSubUnitOptionIds(crossParentUnits, 'pp');
    assert.ok(
      crossParentOffered.includes('sp'),
      'cross-parent: sp SHOULD be offered when editing the unrelated pp (legitimate shared child)'
    );
  });

  it('renders actorInventory provider units as a read-only provider-managed list', async () => {
    await mountCurrencyEditor({
      foundrySystemId: 'pf2e',
      selectedCurrency: {
        enabled: true,
        spendStrategy: 'actorInventory',
        providerId: 'pf2e-inventory',
        macros: { canAfford: '', increment: '', decrement: '' },
        units: [
          {
            id: 'gp',
            label: 'Gold',
            abbreviation: 'gp',
            icon: 'fa-solid fa-coins',
            denomination: 'gp',
            contains: [{ unitId: 'sp', amount: 10 }],
          },
          {
            id: 'sp',
            label: 'Silver',
            abbreviation: 'sp',
            icon: 'fa-solid fa-coins',
            denomination: 'sp',
            contains: [],
          },
        ],
      },
    });

    // The provider-managed callout renders and the Add/Seed header actions are hidden.
    assert.ok(
      target.querySelector('[data-world-currency-provider-managed]'),
      'provider-managed callout should render'
    );
    assert.ok(
      target.querySelector(
        '.manager-currency-unit-card .manager-character-modifier-card-header-actions'
      ) === null,
      'Add and Seed header actions should be hidden in provider mode'
    );
    // Units render read-only: no pen/edit, delete, or remove controls, no editable amount inputs.
    const card = target.querySelector('.manager-currency-unit-card');
    assert.ok(card.querySelector('[data-world-currency-unit="gp"]'), 'gp unit should render');
    assert.equal(
      card.querySelectorAll('.manager-currency-provider-managed-summary .fabricate-icon-button')
        .length,
      0,
      'no edit/delete icon buttons in read-only summary'
    );
    assert.equal(
      card.querySelectorAll('.manager-currency-subunit-amount').length,
      0,
      'no editable amount inputs in read-only mode'
    );
    assert.equal(
      card.querySelectorAll('[data-chip-remove]').length,
      0,
      'no remove-cross controls in read-only mode'
    );
    // Provider read-only units present label / abbreviation / denomination as static field/value
    // pairs and render NO sub-unit chips.
    assert.equal(
      card.querySelectorAll('[data-world-currency-subunit]').length,
      0,
      'no sub-unit chips in provider read-only mode'
    );
    const gpUnit = card.querySelector('[data-world-currency-unit="gp"]');
    assert.equal(
      gpUnit.querySelector('[data-world-currency-readonly-label]').textContent.trim(),
      'Gold'
    );
    assert.equal(
      gpUnit.querySelector('[data-world-currency-abbreviation]').textContent.trim(),
      'gp'
    );
    assert.equal(
      gpUnit.querySelector('[data-world-currency-denomination]').textContent.trim(),
      'gp'
    );
  });

  it('renders the currency feature toggle in Optional features and routes its change', async () => {
    const { calls } = await mountSystemSettings({
      selectedCurrency: {
        enabled: false,
        spendStrategy: 'actorProperty',
        providerId: '',
        macros: { canAfford: '', increment: '', decrement: '' },
        units: [],
      },
    });

    const tile = target.querySelector('[data-feature-key="currency"]');
    assert.ok(tile, 'currency toggle tile should render in Optional features');
    const toggle = tile.querySelector('[data-system-currency-toggle]');
    assert.ok(toggle, 'currency toggle button should render');
    assert.equal(toggle.getAttribute('aria-pressed'), 'false', 'toggle reflects disabled currency');
    assert.ok(tile.querySelector('small'), 'currency tile should include a hint');

    toggle.click();
    await tick();
    flushSync();
    assert.ok(
      calls.some(
        (call) => call[0] === 'toggleRequirement' && call[1] === 'currency' && call[2] === true
      ),
      'clicking the toggle should enable currency through toggleRequirement'
    );
  });

  it('renders the time-requirements feature toggle in Optional features and routes its change', async () => {
    const { calls } = await mountSystemSettings({
      selectedCurrency: {
        enabled: false,
        spendStrategy: 'actorProperty',
        providerId: '',
        macros: { canAfford: '', increment: '', decrement: '' },
        units: [],
      },
    });

    const tile = target.querySelector('[data-feature-key="time"]');
    assert.ok(tile, 'time toggle tile should render in Optional features');
    const toggle = tile.querySelector('[data-system-time-toggle]');
    assert.ok(toggle, 'time toggle button should render');
    // Time requirements default ON, so an absent flag reads as enabled.
    assert.equal(
      toggle.getAttribute('aria-pressed'),
      'true',
      'toggle reflects default-on time requirements'
    );
    assert.ok(tile.querySelector('small'), 'time tile should include a hint');

    toggle.click();
    await tick();
    flushSync();
    assert.ok(
      calls.some(
        (call) => call[0] === 'toggleRequirement' && call[1] === 'time' && call[2] === false
      ),
      'clicking the on toggle should disable time requirements through toggleRequirement'
    );
  });

  it('counts PARTICIPATING systems in the World Currency subtitle', async () => {
    // The affordance exists to stop a GM misdiagnosing an unadopted ladder as a broken one.
    useKeyedCopy();
    await mountCurrencyEditor({
      selectedCurrency: {
        enabled: true,
        spendStrategy: 'actorProperty',
        providerId: '',
        macros: { canAfford: '', increment: '', decrement: '' },
        units: [{ id: 'gp', label: 'Gold' }],
      },
    });

    // The one-coin form; one of the two fixture systems opts in.
    assert.equal(
      target.querySelector('.manager-subtitle')?.textContent,
      rendered('FABRICATE.Admin.Manager.World.Currency.SubtitleOne', { systems: '1', total: '2' })
    );
  });

  it('counts the coins once the World Currency ladder holds more than one', async () => {
    useKeyedCopy();
    const units = [
      { id: 'gp', label: 'Gold' },
      { id: 'sp', label: 'Silver' },
    ];
    const macros = { canAfford: '', increment: '', decrement: '' };
    const selectedCurrency = { enabled: true, spendStrategy: 'actorProperty', macros, units };
    await mountCurrencyEditor({ selectedCurrency: { ...selectedCurrency, providerId: '' } });

    assert.equal(
      target.querySelector('.manager-subtitle')?.textContent,
      rendered('FABRICATE.Admin.Manager.World.Currency.Subtitle', {
        count: String(units.length),
        systems: '1',
        total: '2',
      })
    );
  });

  it('says the ladder is empty rather than counting zero coins', async () => {
    useKeyedCopy();
    await mountCurrencyEditor();

    assert.equal(
      target.querySelector('.manager-subtitle')?.textContent,
      localized('FABRICATE.Admin.Manager.World.Currency.SubtitleEmpty')
    );
  });

  it('offers NO crafting-system actions on the World Currency page', async () => {
    // The page-header actions fall through to Import / Export / Create for any route without a
    // branch of its own. Those act on CRAFTING SYSTEMS, so on a route that has no selected system
    // "Create" would create one and "Export" would sit permanently disabled. The route's own two
    // actions live on the card header, where the provider read-only gating that hides them is.
    useKeyedCopy();
    await mountCurrencyEditor();

    assertNoElement(
      target,
      '.manager-header-actions',
      'the currency page must not offer crafting-system actions'
    );
    assert.ok(
      [...target.querySelectorAll('button')].some((button) =>
        mentions(button.textContent, 'FABRICATE.Admin.Manager.CurrencyUnits.Add')
      ),
      'its own actions still render, on the card'
    );
  });

  it('renders World Currency full width, with no inspector aside', async () => {
    // The shell's shared `.manager-inspector` falls through to a generic "Select a system" panel
    // for any route it is not explicitly excluded from. Omitting this route from that exclusion
    // list gave the currency editor a permanent 300px column of unrelated content beside it — on
    // a page that has no selected system at all.
    await mountCurrencyEditor();

    assert.ok(target.querySelector('[data-world-currency-page]'), 'the route rendered');
    assertNoElement(
      target,
      '.manager-body > .manager-inspector',
      'World Currency is full width, like World Parties'
    );
  });

  it('keeps the World Currency ladder ungated by any system\u2019s participation toggle', async () => {
    // Currency is WORLD scope now. The ladder is authored once, for the whole world.
    for (const enabled of [false, true]) {
      await mountCurrencyEditor({
        selectedCurrency: {
          enabled,
          spendStrategy: 'actorProperty',
          providerId: '',
          macros: { canAfford: '', increment: '', decrement: '' },
          units: [],
        },
      });

      assert.ok(
        target.querySelector('[data-world-currency-units]'),
        `the Currency Units card should render with the system toggle ${enabled ? 'on' : 'off'}`
      );
      // The participation toggle stays on System Settings.
      assertNoElement(
        target,
        '[data-feature-key="currency"]',
        'the per-system currency toggle tile does not belong on the world page'
      );

      if (mounted) {
        unmount(mounted);
        mounted = null;
      }
      target?.remove();
      target = null;
    }
  });

  it('rolls back system edit controls when existing store callbacks reject changes', async () => {
    const calls = [];
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(Component, {
      target,
      props: {
        store: createStore(calls, { resolutionModeResult: false, toggleFeatureResult: false }),
        services: { openCurrentAdmin: () => {} },
      },
    });
    flushSync();

    target.querySelector('[aria-label="Edit Alchemy"]').click();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await tick();
    flushSync();

    assert.ok(target.querySelector('[data-feature-key="complexRecipes"]') === null);
    assert.ok(target.querySelector('[data-feature-key="craftingChecks"]') === null);
    assert.ok(target.querySelector('[data-feature-key="outcomeRouting"]') === null);

    // Resolution-mode rollback lives on the Crafting Settings page.
    const gathering = target.querySelector('[data-feature-key="gathering"] .fabricate-toggle');
    assert.equal(gathering.getAttribute('aria-pressed'), 'true');
    gathering.click();
    await Promise.resolve();
    await tick();
    flushSync();
    assert.equal(gathering.getAttribute('aria-pressed'), 'true');

    assert.ok(
      calls.some(
        (call) => call[0] === 'toggleFeature' && call[1] === 'gathering' && call[2] === false
      )
    );
  });

  it('CraftingSettingsView stages a pressed resolution mode and writes nothing', async () => {
    const staged = [];
    mountCraftingSettingsView({
      selectedSystem: {
        id: 'sys1',
        name: 'Alchemy',
        resolutionMode: 'alchemy',
        features: {},
      },
      settings: {
        stage: (mode) => {
          staged.push(mode);
        },
        save: async () => assert.fail('a press never saves'),
      },
    });

    const modeCard = target.querySelector('#manager-crafting-resolution-mode');
    const progressiveRadio = modeCard.querySelector(
      '[data-crafting-resolution-mode-option="progressive"] input[type="radio"]'
    );
    progressiveRadio.checked = true;
    progressiveRadio.dispatchEvent(new Event('change', { bubbles: true }));
    await Promise.resolve();
    await tick();
    flushSync();

    assert.deepEqual(staged, ['progressive'], 'the press stages the mode on the route model');
    assert.equal(
      modeCard.querySelector('input[type="radio"][name="manager-crafting-resolution-mode"]:checked')
        ?.value,
      'alchemy',
      'a still model keeps the saved radio checked'
    );
  });
}
