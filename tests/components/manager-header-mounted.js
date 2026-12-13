// ratchet-exempt(file-size): the rise is the generated header census, where every state the systems header draws gains the Export menu's wrapper and chevron, and the Export menu's own cases
/** The manager page header: its trail, identity heading and action ladder, per route. */

import { afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { flushSync, tick, unmount } from 'svelte';

import { createManagerExtensionsRegistry } from '../../src/ui/managerExtensions.js';
import { createKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  useKeyedLocalization,
  useShippedLocalization,
} from '../helpers/manager/managerLocalization.js';
import { downtimeProvider } from '../helpers/manager/managerStoreFake.js';
import {
  createManagerQueries,
  headerSaveControl,
  setInputValue,
} from '../helpers/manager/managerQueries.js';
import { createManagerMounts } from '../helpers/manager/managerMount.js';
import { makeSettingsSeam } from '../helpers/settings.js';
import { censusDelta, censusOf, writeCensus } from '../helpers/domCensus.js';
import {
  GATHERING_EVENTS,
  ITERATIVE_SYSTEM,
  WORLD_COMPONENTS,
  WORLD_ESSENCES,
  WORLD_HUB_PARTIES,
  WORLD_MODIFIERS,
  WORLD_PREREQUISITES,
  WORLD_TOOLS,
  worldScopeLeg,
} from './manager-header-fixtures.js';
import {
  booksScrollsFixtures,
  managerComponents,
  settleBetweenTests,
  titledIconButtons,
  assertNoTitledIconButton,
} from './manager-mounted-shared.js';

let Component;
let mounted;
let target;
let store;

// The locators read `target` through a getter rather than a captured element.
const queries = createManagerQueries(() => target);
const { labelledControl, navButton, railItem, worldNavItem, worldTravelItem } = queries;
const { mountDowntimeManager, mountManager, openRecipeEditor } = createManagerMounts({
  queries,
  component: () => Component,
  adopt: (nextMounted, nextTarget) => {
    mounted = nextMounted;
    target = nextTarget;
  },
  adoptStore: (nextStore) => {
    store = nextStore;
  },
});

// ── The page header's rendered DOM, pinned per reachable state ───────────────────────────────
// The walk, the delta and the literal writer are `tests/helpers/domCensus.js`, shared with the
// nav rail's census.
const CENSUS_REGENERATE =
  'UPDATE_HEADER_CENSUS=1 node --conditions=browser --test tests/components/manager-mounted.test.js';
const CENSUS_FILE = resolve(import.meta.dirname, 'manager-header-mounted.js');
const CENSUS_NAME = 'header';
// The state every other is pinned as a difference from; it must be the first entry of
// `CENSUS_STATES`, because `writeCensus` emits the baseline before the deltas taken against it.
const CENSUS_BASE_STATE = 'the system library, which is the route a fresh manager opens on';

/** Settle a route move: the guards it awaits, then the effect flush that renders the result. */
async function settleHeader() {
  for (let index = 0; index < 24; index += 1) await Promise.resolve();
  await tick();
  flushSync();
  await tick();
  flushSync();
}

const managerView = () => target.querySelector('.fabricate-manager').dataset.managerView;

/**
 * The one `<header>` on screen, found by `PageHeader`'s root. The Tool Studio route
 * draws its own through the same primitive, so the selector reaches both and the count is what
 * says which.
 */
function headerCensus(host) {
  const headers = host.querySelectorAll('header.fabricate-page-header');
  assert.equal(headers.length, 1, `the census found ${headers.length} page headers, not one`);
  const lines = censusOf(headers[0]);
  assert.ok(lines.length > 4, `the census walked ${lines.length} elements; the scan broke`);
  return lines;
}

/**
 * The page header's frame, checked per state so a census regeneration cannot accept its loss:
 * the trail is the header's own child, and its actions and action chips stand on the 38 rung.
 *
 * @returns {{buttons: number, chips: number}} how many controls the state put on the rung
 */
function assertHeaderFrame(host, state) {
  const header = host.querySelector('header.fabricate-page-header');
  const trail = header.querySelector('.manager-breadcrumbs');
  assert.ok(!trail || trail.parentElement === header, `"${state}": the trail left the header row`);
  const buttons = [...header.querySelectorAll('.fabricate-button')].filter(
    (button) => !button.matches('[data-premium-icons-ad-link]')
  );
  for (const button of buttons) {
    assert.ok(button.classList.contains('is-size-38'), `"${state}": ${button.className}`);
  }
  const chips = [...header.querySelectorAll(':scope .manager-header-actions .manager-chip')];
  for (const chip of chips) {
    assert.ok(chip.classList.contains('is-header'), `"${state}": ${chip.className}`);
  }
  return { buttons: buttons.length, chips: chips.length };
}

/** Publish a world-scope corpus onto the mounted store, which is how the entry routes get rows. */
async function seedWorldScope(legs) {
  store.viewState.update((state) => ({
    ...state,
    worldScope: { ...state.worldScope, ...legs },
  }));
  await settleHeader();
}

/** Open one world catalogue row's entry editor the way a GM does: rail leaf, then the row's pen. */
async function openScopedEntry(leaf, rowId) {
  worldNavItem(leaf).click();
  await settleHeader();
  const open = target.querySelector(
    `[data-scoped-list-row="${rowId}"] [data-scoped-list-action="open-entry"]`
  );
  assert.ok(Boolean(open), `the ${leaf} catalogue rendered no open-entry action for \`${rowId}\``);
  open.click();
  await settleHeader();
}

/** Open the fixture component's editor from the Component Rules catalogue. */
async function openComponentEditor() {
  railItem('manager-nav-component-rules').click();
  await settleHeader();
  target.querySelector('[data-component-edit="c1"]').click();
  await settleHeader();
}

/** Open one of World > Rules & Resources' three pages: the rail parent, then its leaf. */
async function openWorldRulesPage(destination) {
  worldNavItem('rules').click();
  await settleHeader();
  target.querySelector(`[data-world-rules-item="${destination}"]`).click();
  await settleHeader();
}

/** Open the selected system's essence rules editor on `water`, from the rail. */
async function openSystemEssenceEditor() {
  railItem('manager-nav-essence-rules').click();
  await settleHeader();
  target.querySelector('[data-essence-id="water"] [data-essence-edit="water"]').click();
  await settleHeader();
}

/** Land on the Gathering route and switch to one of its rail tabs. */
async function openGatheringTab(id) {
  railItem('manager-nav-gathering').click();
  await settleHeader();
  railItem(`manager-gathering-nav-${id}`).click();
  await settleHeader();
}

/** Open the fixture gathering task's editor and dirty its name, which is what enables Save. */
async function openGatheringTaskEditor() {
  await openGatheringTab('tasks');
  editPen('[data-gathering-task-id="task-herbs"]', 'Tasks.EditNamed', 'Gather Moon Herbs').click();
  await settleHeader();
  setInputValue(target.querySelector('[data-gathering-task-field="name"]'), 'Gather Sun Herbs');
  await settleHeader();
}

/** The companion chrome the premium Downtime state is dressed by, drill-down included. */
const COMPANION_CHROME = Object.freeze({
  title: 'Marn the Quartermaster',
  subtitle: 'Crew member · two projects in flight',
  breadcrumb: 'Marn',
  actionsLabel: 'Crew member actions',
  image: 'icons/commodities/treasure/token-gold-gem.webp',
  status: { label: 'Unsaved', tone: 'warning' },
  actions: Object.freeze([
    { id: 'back', label: 'Back to crew', tone: 'ghost', icon: 'fas fa-arrow-left', onSelect: () => {} },
    { id: 'guide', label: 'Guide', href: 'https://example.invalid/guide', icon: 'fas fa-book' },
    { id: 'save', label: 'Save', tone: 'primary', disabled: true, onSelect: () => {} },
  ]),
});

/** Mount the Downtime route over a registered companion, and hand back its mount contexts. */
async function mountCompanionDowntime() {
  const registry = createManagerExtensionsRegistry();
  const mounts = [];
  registry.publicApi.registerWorldNavProvider(
    downtimeProvider({
      prefix: 'Guild',
      ids: ['ledger', 'crew'],
      tab: (id) => ({
        title: `${id} title`,
        subtitle: `${id} subtitle`,
        breadcrumb: `${id} crumb`,
        actionsLabel: `${id} actions`,
        actions: [{ id: 'new', label: 'New entry', tone: 'primary', onSelect: () => {} }],
      }),
      mount: ({ context }) => {
        mounts.push(context);
      },
    })
  );
  mountDowntimeManager([], {}, {}, { managerExtensions: registry });
  worldNavItem('downtime').click();
  await settleHeader();
  assert.equal(mounts.length, 1, 'the companion never mounted, so its chrome is unreachable');
  return mounts;
}

/** A save the store never answers, which is how the saving state holds still to be pinned. */
const NEVER_SETTLES = () => new Promise(() => {});

/** The advert needs no experimental setting, so its cases mount with it off. */
const ADVERT_SETTING_OFF = Object.freeze({ experimentalFeaturesEnabled: false });
const DISMISSED_WORLD = Object.freeze({
  getSetting: (key) => key === 'premiumIconsAdDismissed',
  setSetting: async () => {},
});

/** Land on the world Component catalogue through its rail leaf. */
async function openWorldComponentCatalogue() {
  await seedWorldScope({ component: worldScopeLeg(WORLD_COMPONENTS) });
  worldNavItem('component-catalogue').click();
  await settleHeader();
}

/** Two errors, so the Save tooltip's join is pinned as a join rather than as one sentence. */
const TASK_INVALID = () => ({
  valid: false,
  errors: ['Name a gathering task', 'Give the task at least one drop'],
  resultErrors: [],
});

const hook = (selector, why) => assert.ok(Boolean(target.querySelector(selector)), why);

/** A row's edit pen, named by its `Environment.<key>` label over `name` in the active copy. */
const editPen = (scope, key, name) => {
  const template = globalThis.game.i18n.localize(`FABRICATE.Admin.Manager.Environment.${key}`);
  return labelledControl(scope, template.replace('{name}', name));
};

/** Mount an iterative system and open one of its Crafting entries. */
async function openIterativeRoute(entry) {
  mountManager([], ITERATIVE_SYSTEM);
  railItem('manager-nav-crafting').click();
  await settleHeader();
  railItem(`manager-crafting-nav-${entry}`).click();
  await settleHeader();
}

/** The heading's `Manager.<key>`, in the active copy, tells apart one route's tab-strip states. */
const titled = (key, why) =>
  assert.equal(
    target.querySelector('.manager-title').textContent.trim(),
    globalThis.game.i18n.localize(`FABRICATE.Admin.Manager.${key}`),
    why
  );

/** And the Save tooltip is what distinguishes a valid draft from a refused one. */
const saveTitled = (expected, why) =>
  assert.equal(headerSaveControl(target).title, expected, why);

/**
 * Every state the header draws, as `{ view, open, prove }`. `view` is asserted against the
 * rendered route token and `prove` against the hook that distinguishes this state from its
 * siblings, before the census is taken: a navigation that silently went nowhere, or a keystroke
 * that never dirtied a draft, would otherwise freeze one state under another's name and thirty
 * such rows would agree with each other.
 */
const CENSUS_STATES = {
  [CENSUS_BASE_STATE]: {
    view: 'systems',
    open: () => {
      mountManager();
    },
  },
  'Crafting > Recipes, the browse route with its create action': {
    view: 'recipes',
    open: async () => {
      mountManager();
      railItem('manager-nav-crafting').click();
      await settleHeader();
    },
  },
  'the recipe editor, clean, whose heading names the record rather than the route': {
    view: 'recipe-edit',
    open: async () => {
      await openRecipeEditor([]);
    },
  },
  'the recipe editor with a dirty draft, which adds the unsaved chip': {
    view: 'recipe-edit',
    open: async () => {
      await openRecipeEditor([]);
      setInputValue(target.querySelector('.manager-main [data-recipe-field="name"]'), 'Elixir');
      await settleHeader();
    },
    prove: () => hook('.manager-header-actions .manager-chip', 'the draft never went dirty'),
  },
  'the recipe editor mid-save, which spins its Save glyph': {
    view: 'recipe-edit',
    open: async () => {
      await openRecipeEditor([], { updateRecipeResult: NEVER_SETTLES() });
      setInputValue(target.querySelector('.manager-main [data-recipe-field="name"]'), 'Elixir');
      await settleHeader();
      headerSaveControl(target).click();
      await settleHeader();
    },
    prove: () => hook('.manager-header-actions .fa-spinner', 'the save resolved, so nothing spins'),
  },
  'the recipe item editor, dirty, after a save the store refused': {
    view: 'recipe-item-edit',
    open: async () => {
      mountManager([], {
        experimentalFeaturesEnabled: true,
        recipeItemDefinitions: booksScrollsFixtures,
        saveRecipeItemReject: true,
      });
      railItem('manager-nav-crafting').click();
      await settleHeader();
      railItem('manager-crafting-nav-books-scrolls').click();
      await settleHeader();
      target.querySelector('[data-books-scrolls-edit="ri1"]').click();
      await settleHeader();
      target.querySelector('[data-recipe-item-enabled]').click();
      await settleHeader();
      target.querySelector('[data-recipe-item-save]').click();
      await settleHeader();
    },
    prove: () => hook('[data-recipe-item-save-error]', 'the refused save announced nothing'),
  },
  'Component Rules, whose catalogue action is the 38px icon button': {
    view: 'components',
    open: async () => {
      mountManager();
      railItem('manager-nav-component-rules').click();
      await settleHeader();
    },
  },
  'the component editor, which draws the shared editor header actions': {
    view: 'component-edit',
    open: async () => {
      mountManager();
      await openComponentEditor();
    },
    prove: () => hook('[data-component-edit-heading]', 'the identity heading did not render'),
  },
  'the component editor with a dirty draft, which adds the unsaved chip and enables Save': {
    view: 'component-edit',
    open: async () => {
      mountManager();
      await openComponentEditor();
      // The component editor has no name field: its identity is the linked item's. Its draft is
      // the tag, category, essence, salvage and complication set, so a tag the fixture does not
      // carry is the shortest edit that dirties it.
      target.querySelector('[data-component-edit-tag-toggle="herb"]').click();
      await settleHeader();
    },
    prove: () => hook('.manager-header-actions .manager-chip', 'the draft never went dirty'),
  },
  'Knowledge, the first of the routes whose action group renders empty': {
    view: 'knowledge',
    open: async () => {
      mountManager([], { experimentalFeaturesEnabled: true });
      railItem('manager-nav-crafting').click();
      await settleHeader();
      railItem('manager-crafting-nav-knowledge').click();
      await settleHeader();
    },
  },
  'Tags & Categories, the second empty action group': {
    view: 'tags',
    open: async () => {
      mountManager();
      railItem('manager-nav-tags').click();
      await settleHeader();
    },
  },
  'Essence Rules, the third empty action group': {
    view: 'essences',
    open: async () => {
      mountManager();
      railItem('manager-nav-essence-rules').click();
      await settleHeader();
    },
  },
  'the essence editor on the system rules route, with no world record behind it': {
    view: 'essence-edit',
    open: async () => {
      mountManager();
      await openSystemEssenceEditor();
    },
  },
  'the essence editor with a dirty draft, which adds the unsaved chip and enables Save': {
    view: 'essence-edit',
    open: async () => {
      mountManager();
      await openSystemEssenceEditor();
      setInputValue(target.querySelector('#manager-essence-edit-name'), 'Rain');
      await settleHeader();
    },
    prove: () => hook('[data-essence-edit-dirty]', 'the draft never went dirty'),
  },
  'the essence editor in world rules mode, which heads the screen with the world record': {
    view: 'essence-edit',
    open: async () => {
      mountManager();
      await seedWorldScope({ essence: worldScopeLeg(WORLD_ESSENCES) });
      await openSystemEssenceEditor();
    },
    prove: () => hook('[data-essence-edit-heading]', 'the world rules heading did not render'),
  },
  'Checks, whose Save is disabled until the draft is dirty': {
    view: 'checks-crafting',
    open: async () => {
      mountManager([], { alchemyConfig: { checkMode: 'simple' } });
      railItem('manager-nav-checks').click();
      await settleHeader();
    },
  },
  'Checks with a staged edit, which adds the unsaved chip and enables Save': {
    view: 'checks-crafting',
    open: async () => {
      mountManager([], { alchemyConfig: { checkMode: 'simple' } });
      railItem('manager-nav-checks').click();
      await settleHeader();
      target.querySelector('[data-checks-active-toggle]').click();
      await settleHeader();
    },
    prove: () => hook('[data-checks-save]:not([disabled])', 'the toggle staged nothing'),
  },
};

/** The states pinned under the shipped copy, against the same baseline state. */
const SHIPPED_CENSUS_STATES = {
  [CENSUS_BASE_STATE]: CENSUS_STATES[CENSUS_BASE_STATE],
  'Gathering > Environments, the tab the page titles itself after': {
    view: 'environments',
    open: async () => {
      mountManager();
      railItem('manager-nav-gathering').click();
      await settleHeader();
    },
    prove: () => titled('Environment.Library', 'the Environments tab never came up'),
  },
  'Gathering > Tasks, the same route under the tab with its own create action': {
    view: 'environments',
    open: async () => {
      mountManager();
      await openGatheringTab('tasks');
    },
    prove: () => titled('Environment.GatheringTabs.TasksTitle', 'the Tasks tab never came up'),
  },
  'Gathering > Events, the encounters tab, whose create action is a different one': {
    view: 'environments',
    open: async () => {
      mountManager([], { gatheringLibraryEvents: [...GATHERING_EVENTS] });
      await openGatheringTab('encounters');
    },
    prove: () => titled('Environment.GatheringTabs.EncountersTitle', 'the Events tab never opened'),
  },
  'the environment editor with a dirty draft, which is where the status pills render': {
    view: 'environment-edit',
    open: async () => {
      mountManager([], { environmentDraftDirty: true });
      railItem('manager-nav-gathering').click();
      await settleHeader();
      editPen('[data-environment-id="env-cavern"]', 'EditNamed', 'Quiet Cavern').click();
      await settleHeader();
    },
    prove: () => hook('[data-environment-status-chips]', 'the editor drew no status chips'),
  },
  'the gathering task editor, dirty and valid, whose Save carries an empty title': {
    view: 'gathering-task-edit',
    open: async () => {
      mountManager();
      await openGatheringTaskEditor();
    },
    prove: () => saveTitled('', 'the draft never validated, so Save carries its error join'),
  },
  'the gathering task editor whose Save titles itself with the joined validation errors': {
    view: 'gathering-task-edit',
    open: async () => {
      mountManager([], { gatheringTaskValidation: TASK_INVALID });
      await openGatheringTaskEditor();
    },
    prove: () =>
      saveTitled(
        TASK_INVALID().errors.join('\n'),
        'the refused draft left Save untitled'
      ),
  },
  'the gathering event editor, dirty': {
    view: 'gathering-event-edit',
    open: async () => {
      mountManager([], { gatheringLibraryEvents: [...GATHERING_EVENTS] });
      await openGatheringTab('encounters');
      const row = '[data-gathering-event-id="event-thorns"]';
      editPen(row, 'Events.EditNamed', 'Thorn Snare').click();
      await settleHeader();
      setInputValue(target.querySelector('[data-gathering-event-field="name"]'), 'Bramble Snare');
      await settleHeader();
    },
    prove: () => hook('.manager-header-actions .manager-chip', 'the draft never went dirty'),
  },
  'the Tool Studio, which is the other header element': {
    view: 'tools',
    open: async () => {
      mountManager();
      railItem('manager-nav-gathering').click();
      await settleHeader();
      railItem('manager-nav-tool-rules').click();
      await settleHeader();
    },
    prove: () => hook('[data-tool-library-context]', 'the Tool Studio drew the ordinary header'),
  },
  'the System Overview route, whose trail ends on its own crumb': {
    view: 'system-edit',
    open: async () => {
      mountManager();
      railItem('manager-nav-system-overview').click();
      await settleHeader();
    },
    prove: () => hook('[data-system-edit-back]', 'the route drew no Back to library'),
  },
  'the World hub, whose trail is the bare world crumb': {
    view: 'world',
    open: async () => {
      mountManager([], { travelParties: WORLD_HUB_PARTIES });
      worldNavItem('parties').click();
      await settleHeader();
    },
    prove: () =>
      titled('World.PartiesTitle', 'the rail did not land on the hub the subtitle counts for'),
  },
  'World > Travel on its realms tab': {
    view: 'world-travel',
    open: async () => {
      mountManager([], { gatheringRealmsEnabled: true });
      worldTravelItem('travel').click();
      await settleHeader();
    },
    prove: () => titled('Travel.RealmsTitle', 'the realms tab never came up'),
  },
  'World > Travel on its map tab, whose action group renders empty': {
    view: 'world-travel',
    open: async () => {
      mountManager([], { gatheringRealmsEnabled: true });
      worldTravelItem('travel').click();
      await settleHeader();
      worldTravelItem('map').click();
      await settleHeader();
    },
    prove: () => titled('Travel.MapLinksTitle', 'the map tab never came up'),
  },
  'World > Rules & Resources on its currency page, which is outside the actions gate': {
    view: 'world-currency',
    open: async () => {
      mountManager();
      worldNavItem('rules').click();
      await settleHeader();
    },
  },
  'World > Rules & Resources on its character prerequisites page': {
    view: 'world-prerequisites',
    open: async () => {
      mountManager([], { characterPrerequisites: WORLD_PREREQUISITES });
      await openWorldRulesPage('prerequisites');
    },
    prove: () => titled('CharacterPrerequisites.Title', 'the rules rail missed prerequisites'),
  },
  'World > Rules & Resources on its modifiers page': {
    view: 'world-modifiers',
    open: async () => {
      mountManager([], { modifiers: WORLD_MODIFIERS });
      await openWorldRulesPage('modifiers');
    },
    prove: () => titled('Modifiers.Title', 'the rules rail never reached modifiers'),
  },
  'the world essence catalogue, the one world scoped route back inside the actions gate': {
    view: 'world-essences',
    open: async () => {
      mountManager();
      await seedWorldScope({ essence: worldScopeLeg(WORLD_ESSENCES) });
      worldNavItem('essence-catalogue').click();
      await settleHeader();
    },
  },
  'the world essence entry editor, clean': {
    view: 'world-essence-entry',
    open: async () => {
      mountManager();
      await seedWorldScope({ essence: worldScopeLeg(WORLD_ESSENCES) });
      await openScopedEntry('essence-catalogue', 'water');
    },
    prove: () => hook('[data-world-essence-entry-heading]', 'the entry heading did not render'),
  },
  'the world tool entry editor': {
    view: 'world-tool-entry',
    open: async () => {
      mountManager();
      await seedWorldScope({ tool: worldScopeLeg(WORLD_TOOLS) });
      await openScopedEntry('tool-catalogue', 'pick');
    },
    prove: () => hook('[data-world-tool-entry-heading]', 'the entry heading did not render'),
  },
  'the world component entry editor, unsaved, which draws the dot marker': {
    view: 'world-component-entry',
    open: async () => {
      mountManager();
      await seedWorldScope({ component: worldScopeLeg(WORLD_COMPONENTS) });
      await openScopedEntry('component-catalogue', 'vial');
      setInputValue(target.querySelector('[data-scoped-entry-name]'), 'Cracked Vial');
      await settleHeader();
    },
    prove: () => hook('[data-world-component-entry-unsaved]', 'the entry never went dirty'),
  },
  'World > Downtime on the core fallback, whose action is the premium link': {
    view: 'world-downtime',
    open: async () => {
      mountDowntimeManager();
      worldNavItem('downtime').click();
      await settleHeader();
    },
    prove: () => hook('[data-downtime-unlock]', 'the core fallback drew no premium link'),
  },
  'World > Downtime dressed by a companion drill-down: status chip, link and button': {
    view: 'world-downtime',
    open: async () => {
      const mounts = await mountCompanionDowntime();
      mounts[0].setRouteChrome(COMPANION_CHROME);
      await settleHeader();
    },
    prove: () => hook('[data-downtime-chrome-status]', 'the companion chrome never landed'),
  },
  'Component Rules with the Premium crafting-icons advert leading its group': {
    view: 'components',
    open: async () => {
      mountManager([], ADVERT_SETTING_OFF);
      railItem('manager-nav-component-rules').click();
      await settleHeader();
    },
    prove: () => hook('[data-premium-icons-ad]', 'the advert did not render'),
  },
  'the world Component catalogue, whose group opens for the advert alone': {
    view: 'world-components',
    open: async () => {
      mountManager([], ADVERT_SETTING_OFF);
      await openWorldComponentCatalogue();
    },
    prove: () => hook('[data-premium-icons-ad]', 'the advert did not render'),
  },
  'the world Component catalogue with the gate on and the advert dismissed: no group': {
    view: 'world-components',
    open: async () => {
      mountManager([], ADVERT_SETTING_OFF, DISMISSED_WORLD);
      await openWorldComponentCatalogue();
    },
    prove: () =>
      assert.ok(!target.querySelector('.manager-header-actions'), 'the dismissed group rendered'),
  },
  'Crafting > Counters, an iterative system whose header creates a counter': {
    view: 'iterative-counters',
    open: async () => {
      await openIterativeRoute('counters');
    },
    prove: () => hook('[data-iterative-new-counter]', 'the New counter action did not render'),
  },
  'Crafting > Actions, an iterative system whose header creates an action': {
    view: 'iterative-actions',
    open: async () => {
      await openIterativeRoute('actions');
    },
    prove: () => hook('[data-iterative-new-action]', 'the New action action did not render'),
  },
  'the Crafting Action editor, a new draft with the unsaved chip and a ready pill': {
    view: 'iterative-action-edit',
    open: async () => {
      await openIterativeRoute('actions');
      target.querySelector('[data-iterative-new-action]').click();
      await settleHeader();
    },
    prove: () => hook('[data-iterative-action-pill="ready"]', 'the readiness pill did not render'),
  },
  'Crafting > Sessions, an iterative system whose header has no buttons': {
    view: 'iterative-sessions',
    open: async () => {
      await openIterativeRoute('sessions');
    },
    prove: () => {
      hook('[data-iterative-sessions]', 'the Sessions screen did not render');
      assert.ok(
        !target.querySelector('.manager-header-actions')?.querySelector('button'),
        'the header drew a button'
      );
    },
  },
  'Crafting > Validation, an iterative system whose header has no buttons': {
    view: 'iterative-validation',
    open: async () => {
      await openIterativeRoute('validation');
    },
    prove: () => {
      hook('[data-system-overview]', 'the Validation report did not render');
      assert.ok(
        !target.querySelector('.manager-header-actions')?.querySelector('button'),
        'the header drew a button'
      );
    },
  },
};

const HEADER_CENSUS = Object.freeze({
  /* header-census:start */
  base: [
    "0 header class=\"fabricate-page-header manager-header\"",
    "1 nav aria-label=\"⟦FABRICATE.Admin.Manager.Breadcrumbs⟧\" class=\"manager-breadcrumbs\"",
    "2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
    "1 div class=\"manager-heading\"",
    "2 div class=\"manager-page-kicker\"",
    "3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
    "2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
    "2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
    "1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
    "2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
    "3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
    "3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
    "2 div class=\"fabricate-action-menu\"",
    "3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
    "4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
    "4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
    "4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
    "2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
    "3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
    "3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
  ],
  deltas: {
    "Crafting > Recipes, the browse route with its create action": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Crafting⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | ⟦FABRICATE.Admin.Manager.Nav.Recipes⟧",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "+ 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Recipe.Title⟧",
      "+ 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.Recipe.Subtitle⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.Recipe.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Recipe.Create⟧",
    ],
    "the recipe editor, clean, whose heading names the record rather than the route": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Crafting⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Recipes⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | Healing Draught",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "+ 2 div class=\"manager-recipe-edit-heading\" data-recipe-edit-heading=\"\"",
      "+ 3 span class=\"fab-medallion svelte-1jh7cl8\" data-medallion=\"image\" style=\"width: 38px; height: 38px;\"",
      "+ 4 img alt=\"\" class=\"fab-medallion-img svelte-1jh7cl8\" src=\"icons/consumables/potions/potion-bottle-corked-red.webp\"",
      "+ 3 div class=\"manager-recipe-edit-heading-copy\"",
      "+ 4 h1 class=\"manager-title\" title=\"Healing Draught\" | Healing Draught",
      "+ 4 p class=\"manager-subtitle\" data-recipe-edit-subline=\"\" | potions · ⟦FABRICATE.Admin.SystemSettings.ResolutionAlchemy⟧",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Recipe.BackToBrowse⟧",
      "+ 2 button class=\"fabricate-button is-danger is-size-38\" data-keyboard-focus=\"true\" title=\"⟦FABRICATE.Admin.Manager.Recipe.Delete⟧\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-trash\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Recipe.Delete⟧",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" disabled=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Recipe.Save⟧",
    ],
    "the recipe editor with a dirty draft, which adds the unsaved chip": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Crafting⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Recipes⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | Elixir",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "+ 2 div class=\"manager-recipe-edit-heading\" data-recipe-edit-heading=\"\"",
      "+ 3 span class=\"fab-medallion svelte-1jh7cl8\" data-medallion=\"image\" style=\"width: 38px; height: 38px;\"",
      "+ 4 img alt=\"\" class=\"fab-medallion-img svelte-1jh7cl8\" src=\"icons/consumables/potions/potion-bottle-corked-red.webp\"",
      "+ 3 div class=\"manager-recipe-edit-heading-copy\"",
      "+ 4 h1 class=\"manager-title\" title=\"Elixir\" | Elixir",
      "+ 4 p class=\"manager-subtitle\" data-recipe-edit-subline=\"\" | potions · ⟦FABRICATE.Admin.SystemSettings.ResolutionAlchemy⟧",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "+ 2 span class=\"manager-chip is-warning is-truncated is-header svelte-13kzmru\" title=\"⟦FABRICATE.Admin.Manager.Recipe.Dirty⟧\"",
      "+ 3 span class=\"manager-chip-label svelte-1vupdsz\" | ⟦FABRICATE.Admin.Manager.Recipe.Dirty⟧",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Recipe.BackToBrowse⟧",
      "+ 2 button class=\"fabricate-button is-danger is-size-38\" data-keyboard-focus=\"true\" title=\"⟦FABRICATE.Admin.Manager.Recipe.Delete⟧\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-trash\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Recipe.Delete⟧",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Recipe.Save⟧",
    ],
    "the recipe editor mid-save, which spins its Save glyph": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Crafting⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Recipes⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | Elixir",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "+ 2 div class=\"manager-recipe-edit-heading\" data-recipe-edit-heading=\"\"",
      "+ 3 span class=\"fab-medallion svelte-1jh7cl8\" data-medallion=\"image\" style=\"width: 38px; height: 38px;\"",
      "+ 4 img alt=\"\" class=\"fab-medallion-img svelte-1jh7cl8\" src=\"icons/consumables/potions/potion-bottle-corked-red.webp\"",
      "+ 3 div class=\"manager-recipe-edit-heading-copy\"",
      "+ 4 h1 class=\"manager-title\" title=\"Elixir\" | Elixir",
      "+ 4 p class=\"manager-subtitle\" data-recipe-edit-subline=\"\" | potions · ⟦FABRICATE.Admin.SystemSettings.ResolutionAlchemy⟧",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 span class=\"manager-chip is-warning is-truncated is-header svelte-13kzmru\" title=\"⟦FABRICATE.Admin.Manager.Recipe.Dirty⟧\"",
      "+ 3 span class=\"manager-chip-label svelte-1vupdsz\" | ⟦FABRICATE.Admin.Manager.Recipe.Dirty⟧",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-keyboard-focus=\"true\" disabled=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Recipe.BackToBrowse⟧",
      "+ 2 button class=\"fabricate-button is-danger is-size-38\" data-keyboard-focus=\"true\" disabled=\"\" title=\"⟦FABRICATE.Admin.Manager.Recipe.Delete⟧\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-trash\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Recipe.Delete⟧",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" disabled=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-spinner fa-spin\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Recipe.Saving⟧",
    ],
    "the recipe item editor, dirty, after a save the store refused": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Crafting⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.BooksScrolls⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" title=\"Alchemist Cook Book\" | Alchemist Cook Book",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "+ 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.RecipeItem.EditTitle⟧",
      "+ 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.RecipeItem.EditSubtitle⟧",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 span class=\"manager-chip is-warning is-truncated is-header svelte-13kzmru\" data-recipe-item-dirty=\"true\" title=\"⟦FABRICATE.Admin.Manager.RecipeItem.Dirty⟧\"",
      "+ 3 span class=\"manager-chip-label svelte-1vupdsz\" | ⟦FABRICATE.Admin.Manager.RecipeItem.Dirty⟧",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-keyboard-focus=\"true\" data-recipe-item-back=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.RecipeItem.BackToBrowse⟧",
      "+ 2 button class=\"fabricate-button is-danger is-size-38\" data-keyboard-focus=\"true\" data-recipe-item-delete=\"true\" title=\"⟦FABRICATE.Admin.Manager.RecipeItem.Delete⟧\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-trash\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.RecipeItem.Delete⟧",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" data-recipe-item-save=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.RecipeItem.Save⟧",
    ],
    "Component Rules, whose catalogue action is the 38px icon button": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | ⟦FABRICATE.Admin.Manager.Nav.ComponentRules⟧",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Nav.ComponentRules⟧",
      "+ 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.Component.ListSubtitle {\"mode\":\"⟦FABRICATE.Admin.SystemSettings.SalvageResolutionSimple⟧\",\"system\":\"Alchemy\"}⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.Component.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 div aria-label=\"⟦FABRICATE.Admin.Manager.PremiumIconsAd.Title⟧\" class=\"manager-premium-icons-ad svelte-1h1bhxu\" data-premium-icons-ad=\"\" role=\"group\"",
      "+ 3 div aria-hidden=\"true\" class=\"manager-premium-icons-ad-icons svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-stone svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-blood svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-entropy svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-verdant svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-catalyst svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-formula svelte-1h1bhxu\"",
      "+ 3 div class=\"manager-premium-icons-ad-copy svelte-1h1bhxu\"",
      "+ 4 div class=\"manager-premium-icons-ad-heading svelte-1h1bhxu\"",
      "+ 5 span class=\"manager-premium-icons-ad-title svelte-1h1bhxu\" | ⟦FABRICATE.Admin.Manager.PremiumIconsAd.Title⟧",
      "+ 5 span class=\"manager-premium-icons-ad-badge svelte-1h1bhxu\" | ⟦FABRICATE.Admin.Manager.PremiumIconsAd.Badge⟧",
      "+ 4 span class=\"manager-premium-icons-ad-subline svelte-1h1bhxu\" | ⟦FABRICATE.Admin.Manager.PremiumIconsAd.Subline⟧",
      "+ 3 a class=\"fabricate-button\" data-keyboard-focus=\"true\" data-premium-icons-ad-link=\"true\" href=\"https://www.patreon.com/c/mistersilver\" rel=\"noopener noreferrer\" target=\"_blank\" title=\"⟦FABRICATE.Admin.Manager.PremiumIconsAd.GetPremiumHint⟧\"",
      "+ 4 span | ⟦FABRICATE.Admin.Manager.PremiumIconsAd.GetPremium⟧",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-arrow-up-right-from-square\"",
      "+ 3 button aria-label=\"⟦FABRICATE.Admin.Manager.PremiumIconsAd.Hide⟧\" class=\"fabricate-icon-button is-size-24 is-ghost\" data-keyboard-focus=\"true\" data-premium-icons-ad-dismiss=\"\" data-tooltip-text=\"⟦FABRICATE.Admin.Manager.PremiumIconsAd.Hide⟧\" type=\"button\"",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-xmark\"",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-component-add-from-catalogue=\"true\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Component.AddFromCatalogue⟧",
    ],
    "the component editor, which draws the shared editor header actions": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.ComponentRules⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | Iron Ore",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 div class=\"manager-recipe-edit-heading\" data-component-edit-heading=\"\"",
      "+ 3 span class=\"fab-medallion svelte-1jh7cl8\" data-medallion=\"image\" style=\"width: 38px; height: 38px;\"",
      "+ 4 img alt=\"\" class=\"fab-medallion-img svelte-1jh7cl8\" src=\"icons/commodities/metal/ore-chunk-grey.webp\"",
      "+ 3 div class=\"manager-recipe-edit-heading-copy\"",
      "+ 4 h1 class=\"manager-title\" title=\"Iron Ore\" | Iron Ore",
      "+ 4 p class=\"manager-subtitle\" data-component-edit-subline=\"\" | ⟦FABRICATE.Admin.Manager.Component.RulesSubtitle {\"category\":\"Reagent\",\"mode\":\"⟦FABRICATE.Admin.SystemSettings.SalvageResolutionSimple⟧\",\"system\":\"Alchemy\"}⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.Component.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-component-edit-back=\"\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Component.Back⟧",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-component-edit-save=\"\" data-keyboard-focus=\"true\" disabled=\"\" form=\"manager-component-edit-form\" type=\"submit\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Component.SaveRules⟧",
    ],
    "the component editor with a dirty draft, which adds the unsaved chip and enables Save": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.ComponentRules⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | Iron Ore",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 div class=\"manager-recipe-edit-heading\" data-component-edit-heading=\"\"",
      "+ 3 span class=\"fab-medallion svelte-1jh7cl8\" data-medallion=\"image\" style=\"width: 38px; height: 38px;\"",
      "+ 4 img alt=\"\" class=\"fab-medallion-img svelte-1jh7cl8\" src=\"icons/commodities/metal/ore-chunk-grey.webp\"",
      "+ 3 div class=\"manager-recipe-edit-heading-copy\"",
      "+ 4 h1 class=\"manager-title\" title=\"Iron Ore\" | Iron Ore",
      "+ 4 p class=\"manager-subtitle\" data-component-edit-subline=\"\" | ⟦FABRICATE.Admin.Manager.Component.RulesSubtitle {\"category\":\"Reagent\",\"mode\":\"⟦FABRICATE.Admin.SystemSettings.SalvageResolutionSimple⟧\",\"system\":\"Alchemy\"}⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.Component.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 span class=\"manager-chip is-warning is-header svelte-13kzmru\" data-component-edit-dirty=\"\" | ⟦FABRICATE.Admin.Manager.Component.Dirty⟧",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-component-edit-back=\"\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Component.Back⟧",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-component-edit-save=\"\" data-keyboard-focus=\"true\" form=\"manager-component-edit-form\" type=\"submit\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Component.SaveRules⟧",
    ],
    "Knowledge, the first of the routes whose action group renders empty": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Crafting⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | ⟦FABRICATE.Admin.Manager.Nav.Knowledge⟧",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Knowledge.Title⟧",
      "+ 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.Knowledge.Subtitle⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.Knowledge.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
    ],
    "Tags & Categories, the second empty action group": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | ⟦FABRICATE.Admin.Manager.Nav.TagsCategories⟧",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.TagsCategories.Title⟧",
      "+ 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.TagsCategories.Subtitle⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.TagsCategories.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
    ],
    "Essence Rules, the third empty action group": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | ⟦FABRICATE.Admin.Manager.Nav.EssenceRules⟧",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Nav.EssenceRules⟧",
      "+ 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.Essence.Subtitle {\"system\":\"Alchemy\"}⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.Essence.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
    ],
    "the essence editor on the system rules route, with no world record behind it": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.EssenceRules⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" title=\"Water\" | Water",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Essence.EditTitle⟧",
      "+ 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.Essence.EditSubtitle⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.Essence.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-essence-edit-back=\"\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Essence.Back⟧",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-essence-edit-save=\"\" data-keyboard-focus=\"true\" disabled=\"\" form=\"manager-essence-edit-form\" type=\"submit\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Essence.Save⟧",
    ],
    "the essence editor with a dirty draft, which adds the unsaved chip and enables Save": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.EssenceRules⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" title=\"Rain\" | Rain",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Essence.EditTitle⟧",
      "+ 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.Essence.EditSubtitle⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.Essence.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 span class=\"manager-chip is-warning is-header svelte-13kzmru\" data-essence-edit-dirty=\"\" | ⟦FABRICATE.Admin.Manager.Essence.Dirty⟧",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-essence-edit-back=\"\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Essence.Back⟧",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-essence-edit-save=\"\" data-keyboard-focus=\"true\" form=\"manager-essence-edit-form\" type=\"submit\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Essence.Save⟧",
    ],
    "the essence editor in world rules mode, which heads the screen with the world record": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.EssenceRules⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" title=\"Water\" | Water",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 div class=\"manager-recipe-edit-heading\" data-essence-edit-heading=\"\"",
      "+ 3 span class=\"fab-medallion svelte-1jh7cl8\" data-medallion=\"glyph\" style=\"width: 38px; height: 38px; --fab-medallion-glyph: 15px;\"",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-droplet svelte-1jh7cl8\"",
      "+ 3 div class=\"manager-recipe-edit-heading-copy\"",
      "+ 4 h1 class=\"manager-title\" title=\"Water\" | Water",
      "+ 4 p class=\"manager-subtitle\" data-essence-edit-subline=\"\" | ⟦FABRICATE.Admin.Manager.Essence.RulesSubtitle {\"state\":\"⟦FABRICATE.Admin.Manager.Essence.RulesDisabled⟧\",\"system\":\"Alchemy\"}⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.Essence.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-essence-edit-back=\"\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Essence.Back⟧",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-essence-edit-save=\"\" data-keyboard-focus=\"true\" disabled=\"\" form=\"manager-essence-edit-form\" type=\"submit\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Essence.SaveRules⟧",
    ],
    "Checks, whose Save is disabled until the draft is dirty": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | ⟦FABRICATE.Admin.Manager.Nav.Checks⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | ⟦FABRICATE.Admin.Manager.Checks.Tabs.Crafting⟧",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Checks.Crafting.PageTitle⟧",
      "+ 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.Checks.Subtitle⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.Checks.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-checks-save=\"true\" data-keyboard-focus=\"true\" disabled=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Checks.Save⟧",
    ],
    "Checks with a staged edit, which adds the unsaved chip and enables Save": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | ⟦FABRICATE.Admin.Manager.Nav.Systems⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | ⟦FABRICATE.Admin.Manager.Nav.Checks⟧",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | ⟦FABRICATE.Admin.Manager.Checks.Tabs.Crafting⟧",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | ⟦FABRICATE.Admin.Manager.Browse⟧",
      "- 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Title⟧",
      "- 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.SystemLibraryHint⟧",
      "- 1 div aria-label=\"⟦FABRICATE.Admin.Manager.SystemActions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Import⟧",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | ⟦FABRICATE.Admin.Manager.Export⟧",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | ⟦FABRICATE.Admin.Manager.Create⟧",
      "+ 2 h1 class=\"manager-title\" | ⟦FABRICATE.Admin.Manager.Checks.Crafting.PageTitle⟧",
      "+ 2 p class=\"manager-subtitle\" | ⟦FABRICATE.Admin.Manager.Checks.Subtitle⟧",
      "+ 1 div aria-label=\"⟦FABRICATE.Admin.Manager.Checks.Actions⟧\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 span class=\"manager-chip is-warning is-header svelte-13kzmru\" | ⟦FABRICATE.Admin.Manager.Checks.Dirty⟧",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-checks-save=\"true\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | ⟦FABRICATE.Admin.Manager.Checks.Save⟧",
    ],
  },
  /* header-census:end */
});

const SHIPPED_HEADER_CENSUS = Object.freeze({
  /* header-shipped-census:start */
  base: [
    "0 header class=\"fabricate-page-header manager-header\"",
    "1 nav aria-label=\"Breadcrumbs\" class=\"manager-breadcrumbs\"",
    "2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
    "1 div class=\"manager-heading\"",
    "2 div class=\"manager-page-kicker\"",
    "3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
    "2 h1 class=\"manager-title\" | Crafting systems",
    "2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
    "1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
    "2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
    "3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
    "3 span | Import",
    "2 div class=\"fabricate-action-menu\"",
    "3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
    "4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
    "4 span | Export",
    "4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
    "2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
    "3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
    "3 span | Create",
  ],
  deltas: {
    "Gathering > Environments, the tab the page titles itself after": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | Gathering",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-gathering-tab=\"environments\" | Environments",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "+ 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Alchemy",
      "+ 2 h1 class=\"manager-title\" | Gathering environments",
      "+ 2 p class=\"manager-subtitle\" | Browse scene-linked gathering environments and open the existing editor for task authoring.",
      "+ 1 div aria-label=\"Environment actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 3 span | Create",
      "+ 3 span | Create environment",
    ],
    "Gathering > Tasks, the same route under the tab with its own create action": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | Gathering",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-gathering-tab=\"tasks\" | Tasks",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "+ 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Alchemy",
      "+ 2 h1 class=\"manager-title\" | Gathering Tasks",
      "+ 2 p class=\"manager-subtitle\" | Browse gathering tasks before attaching them to environments.",
      "+ 1 div aria-label=\"Gathering task actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 3 span | Create",
      "+ 3 span | Create gathering task",
    ],
    "Gathering > Events, the encounters tab, whose create action is a different one": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | Gathering",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-gathering-tab=\"encounters\" | Events",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "+ 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Alchemy",
      "+ 2 h1 class=\"manager-title\" | Gathering events",
      "+ 2 p class=\"manager-subtitle\" | Browse reusable events before attaching them to environments.",
      "+ 1 div aria-label=\"Environment actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 3 span | Create",
      "+ 3 span | Create gathering event",
    ],
    "the environment editor with a dirty draft, which is where the status pills render": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Gathering",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Environments",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" title=\"Quiet Cavern\" | Quiet Cavern",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Edit environment",
      "+ 2 p class=\"manager-subtitle\" | Edit scene linkage, identity, tasks, events, tools, and validation for the selected environment.",
      "+ 2 div class=\"manager-environment-header-pills\" data-environment-status-chips=\"\"",
      "+ 3 span class=\"manager-chip is-neutral svelte-13kzmru\" data-environment-status=\"active\" | Off",
      "+ 3 span class=\"manager-chip is-info svelte-13kzmru\" data-environment-status=\"selection\" | Blind",
      "+ 3 span class=\"manager-chip is-info svelte-13kzmru\" data-environment-status=\"composition\" | Automatic",
      "+ 1 div aria-label=\"Environment actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-environment-edit-back=\"true\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | Back to environments",
      "+ 2 button class=\"fabricate-button is-danger is-size-38\" data-action=\"delete-environment\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-trash\"",
      "+ 3 span | Delete environment",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" disabled=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | Save",
    ],
    "the gathering task editor, dirty and valid, whose Save carries an empty title": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Gathering",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Tasks",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" title=\"Gather Sun Herbs\" | Gather Sun Herbs",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Edit gathering task",
      "+ 2 p class=\"manager-subtitle\" | Edit identity, availability, resolution, and results for the selected gathering task.",
      "+ 1 div aria-label=\"Environment actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 span class=\"manager-chip is-warning is-header svelte-13kzmru\" | Unsaved",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-gathering-task-back=\"true\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | Back to task library",
      "+ 2 button class=\"fabricate-button is-danger is-size-38\" data-gathering-task-delete=\"true\" data-keyboard-focus=\"true\" title=\"Delete gathering task\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-trash\"",
      "+ 3 span | Delete gathering task",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" title=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | Save task",
    ],
    "the gathering task editor whose Save titles itself with the joined validation errors": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Gathering",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Tasks",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" title=\"Gather Sun Herbs\" | Gather Sun Herbs",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Edit gathering task",
      "+ 2 p class=\"manager-subtitle\" | Edit identity, availability, resolution, and results for the selected gathering task.",
      "+ 1 div aria-label=\"Environment actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 span class=\"manager-chip is-warning is-header svelte-13kzmru\" | Unsaved",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-gathering-task-back=\"true\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | Back to task library",
      "+ 2 button class=\"fabricate-button is-danger is-size-38\" data-gathering-task-delete=\"true\" data-keyboard-focus=\"true\" title=\"Delete gathering task\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-trash\"",
      "+ 3 span | Delete gathering task",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" disabled=\"\" title=\"Name a gathering task\\nGive the task at least one drop\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | Save task",
    ],
    "the gathering event editor, dirty": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Gathering",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Events",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" title=\"Bramble Snare\" | Bramble Snare",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Edit gathering event",
      "+ 2 p class=\"manager-subtitle\" | Edit identity, availability, danger, and modifiers for the selected event.",
      "+ 1 div aria-label=\"Environment actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 span class=\"manager-chip is-warning is-header svelte-13kzmru\" | Unsaved",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-gathering-event-back=\"true\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | Back to event library",
      "+ 2 button class=\"fabricate-button is-danger is-size-38\" data-keyboard-focus=\"true\" title=\"Delete event\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-trash\"",
      "+ 3 span | Delete event",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" title=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
      "+ 3 span | Save event",
    ],
    "the Tool Studio, which is the other header element": [
      "- 0 header class=\"fabricate-page-header manager-header\"",
      "+ 0 header class=\"fabricate-page-header manager-header manager-tools-context-header\" data-tool-library-context=\"\"",
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | Tool Rules",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Tool Rules",
      "+ 2 p class=\"manager-subtitle\" | Which Tools this system uses, and where it departs from the world defaults. Identity, art and description stay in the world catalogue.",
    ],
    "the System Overview route, whose trail ends on its own crumb": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | System Overview",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Alchemy",
      "+ 2 p class=\"manager-subtitle\" | Edit base settings and review validation issues for the selected crafting system.",
      "+ 1 div aria-label=\"System edit actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-keyboard-focus=\"true\" data-system-edit-back=\"true\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | Back to systems",
    ],
    "the World hub, whose trail is the bare world crumb": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world=\"\" | World",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "+ 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | WORLD / every system",
      "+ 2 h1 class=\"manager-title\" | World Parties",
      "+ 2 p class=\"manager-subtitle\" | 4 parties · 3 enabled · 1 of 2 characters assigned",
      "+ 1 div aria-label=\"World party actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 3 span | Create",
      "+ 3 span | New party",
    ],
    "World > Travel on its realms tab": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | Realms & travel",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world-travel-tab=\"realms\" | Realms",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "+ 2 h1 class=\"manager-title\" | Realms",
      "+ 2 p class=\"manager-subtitle\" | Author the world’s realms · shared by every crafting system that enables Travel & Realms.",
      "+ 1 div aria-label=\"Realm actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 3 span | Create",
      "+ 3 span | Create realm",
    ],
    "World > Travel on its map tab, whose action group renders empty": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | Realms & travel",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world-travel-tab=\"map\" | Map Region Links",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Map Region Links",
      "+ 2 p class=\"manager-subtitle\" | Link the active scene’s Foundry Scene Regions to the world’s realms.",
      "+ 1 div aria-label=\"Map region link actions\" class=\"manager-header-actions\" role=\"group\"",
    ],
    "World > Rules & Resources on its currency page, which is outside the actions gate": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | Rules & Resources",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world-rules-tab=\"currency\" | World Currency",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | World Currency",
      "+ 2 p class=\"manager-subtitle\" | No coins yet · world-level, shared by every crafting system that enables currency",
    ],
    "World > Rules & Resources on its character prerequisites page": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | Rules & Resources",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world-rules-tab=\"prerequisites\" | Character prerequisites",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Character prerequisites",
      "+ 2 p class=\"manager-subtitle\" | 2 prerequisites · shared by every crafting system",
    ],
    "World > Rules & Resources on its modifiers page": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | Rules & Resources",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world-rules-tab=\"modifiers\" | Modifiers",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Modifiers",
      "+ 2 p class=\"manager-subtitle\" | 3 modifiers · shared by every crafting system",
    ],
    "the world essence catalogue, the one world scoped route back inside the actions gate": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world-scoped=\"world-essences\" | Essence Catalogue",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "+ 2 h1 class=\"manager-title\" | Essence Catalogue",
      "+ 2 p class=\"manager-subtitle\" | One definition per quality — name, icon, colour. What an essence does on craft is set by rules in each system that uses it.",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" data-world-essence-create=\"true\" type=\"button\"",
      "- 3 span | Create",
      "+ 3 span | New essence",
    ],
    "the world essence entry editor, clean": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-breadcrumb-world-scoped-catalogue=\"world-essences\" data-keyboard-focus=\"true\" type=\"button\" | Essence Catalogue",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world-scoped=\"world-essence-entry\" title=\"Water\" | Water",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "+ 2 div class=\"manager-recipe-edit-heading\" data-world-essence-entry-heading=\"\"",
      "+ 3 span class=\"fab-medallion svelte-1jh7cl8\" data-medallion=\"glyph\" data-medallion-tint=\"azure\" style=\"width: 38px; height: 38px; --fab-medallion-glyph: 15px; --fab-medallion-tint: var(--fab-tag-azure);\"",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-droplet svelte-1jh7cl8\"",
      "+ 3 div class=\"manager-recipe-edit-heading-copy\"",
      "+ 4 h1 class=\"manager-title\" title=\"Water\" | Water",
      "+ 4 p class=\"manager-subtitle\" data-world-essence-entry-subline=\"\" | World definition · used by 1 of 1 systems",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-world-essence-back=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | Back",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" data-world-essence-save=\"\" disabled=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-floppy-disk\"",
      "+ 3 span | Save essence",
    ],
    "the world tool entry editor": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-breadcrumb-world-scoped-catalogue=\"world-tools\" data-keyboard-focus=\"true\" type=\"button\" | Tools Catalogue",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world-scoped=\"world-tool-entry\" title=\"Mining Pick\" | Mining Pick",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "+ 2 div class=\"manager-recipe-edit-heading\" data-world-tool-entry-heading=\"\"",
      "+ 3 span class=\"fab-medallion svelte-1jh7cl8\" data-medallion=\"glyph\" style=\"width: 38px; height: 38px; --fab-medallion-glyph: 15px;\"",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-screwdriver-wrench svelte-1jh7cl8\"",
      "+ 3 div class=\"manager-recipe-edit-heading-copy\"",
      "+ 4 h1 class=\"manager-title\" title=\"Mining Pick\" | Mining Pick",
      "+ 4 p class=\"manager-subtitle\" data-world-tool-entry-subline=\"\" | No Item linked",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-world-tool-back=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | Back to tools",
      "+ 2 button aria-label=\"Delete Mining Pick from the world catalogue — Removes it from the world catalogue and from the 1 crafting system that has it.\" class=\"fabricate-button is-danger is-size-38\" data-arm-token=\"world-tool-delete:pick\" data-armed=\"false\" data-busy=\"false\" data-keyboard-focus=\"true\" title=\"Delete Mining Pick from the world catalogue — Removes it from the world catalogue and from the 1 crafting system that has it.\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-trash\"",
      "+ 3 span | Delete",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" data-world-tool-save=\"\" disabled=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-floppy-disk\"",
      "+ 3 span | Save tool",
    ],
    "the world component entry editor, unsaved, which draws the dot marker": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-breadcrumb-world-scoped-catalogue=\"world-components\" data-keyboard-focus=\"true\" type=\"button\" | Component catalogue",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world-scoped=\"world-component-entry\" title=\"Cracked Vial\" | Cracked Vial",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "+ 2 div class=\"manager-recipe-edit-heading\" data-world-component-entry-heading=\"\"",
      "+ 3 span class=\"fab-medallion svelte-1jh7cl8 is-glyph-chip\" data-medallion=\"glyph\" style=\"width: 38px; height: 38px; --fab-medallion-glyph: 15px;\"",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-cube svelte-1jh7cl8\"",
      "+ 3 div class=\"manager-recipe-edit-heading-copy\"",
      "+ 4 h1 class=\"manager-title\" title=\"Cracked Vial\" | Cracked Vial",
      "+ 4 p class=\"manager-subtitle\" data-world-component-entry-subline=\"\" | No source item · rules in 1 of 1 systems",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 span class=\"manager-header-unsaved\" data-world-component-entry-unsaved=\"\" | Unsaved changes",
      "+ 3 span aria-hidden=\"true\" class=\"manager-header-unsaved-dot\"",
      "+ 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-world-component-back=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | Back",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" data-world-component-save=\"\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-floppy-disk\"",
      "+ 3 span | Save entry",
    ],
    "World > Downtime on the core fallback, whose action is the premium link": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | Downtime",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-downtime-tab=\"tracking\" | Tracking",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Downtime tracking",
      "+ 2 p class=\"manager-subtitle\" | Fabricate Premium · Your party-wide command board for every activity and shared project.",
      "+ 1 div aria-label=\"Downtime actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 a class=\"fabricate-button is-size-38 manager-downtime-unlock\" data-downtime-unlock=\"true\" data-keyboard-focus=\"true\" href=\"https://www.patreon.com/c/mistersilver\" rel=\"noopener noreferrer\" target=\"_blank\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-crown\"",
      "+ 3 span | Unlock with Premium",
    ],
    "World > Downtime dressed by a companion drill-down: status chip, link and button": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span | Downtime",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span data-breadcrumb-downtime-tab=\"ledger\" | ledger crumb",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-downtime-leaf=\"\" | Marn",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 div class=\"manager-recipe-edit-heading\" data-downtime-chrome-heading=\"\"",
      "+ 3 span class=\"fab-medallion svelte-1jh7cl8\" data-medallion=\"image\" style=\"width: 38px; height: 38px;\"",
      "+ 4 img alt=\"\" class=\"fab-medallion-img svelte-1jh7cl8\" src=\"icons/commodities/treasure/token-gold-gem.webp\"",
      "+ 3 div class=\"manager-recipe-edit-heading-copy\"",
      "+ 4 h1 class=\"manager-title\" title=\"Marn the Quartermaster\" | Marn the Quartermaster",
      "+ 4 p class=\"manager-subtitle\" data-downtime-chrome-subline=\"\" | Crew member · two projects in flight",
      "+ 1 div aria-label=\"Crew member actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 span class=\"manager-chip is-warning is-truncated is-header svelte-13kzmru\" data-downtime-chrome-status=\"true\" title=\"Unsaved\"",
      "+ 3 span class=\"manager-chip-label svelte-1vupdsz\" | Unsaved",
      "+ 2 button class=\"fabricate-button is-size-38 is-ghost\" data-manager-header-action=\"back\" type=\"button\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 3 span | Back to crew",
      "+ 2 a class=\"fabricate-button is-size-38\" data-manager-header-action=\"guide\" href=\"https://example.invalid/guide\" rel=\"noopener noreferrer\" target=\"_blank\"",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-book\"",
      "+ 3 span | Guide",
      "+ 2 button class=\"fabricate-button is-size-38 is-primary\" data-manager-header-action=\"save\" disabled=\"\" type=\"button\"",
      "+ 3 span | Save",
    ],
    "Component Rules with the Premium crafting-icons advert leading its group": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | Component Rules",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 2 h1 class=\"manager-title\" | Component Rules",
      "+ 2 p class=\"manager-subtitle\" | Component rules in Alchemy · Simple salvage · the world category resolves in; tags, essences, salvage and overrides are this system’s own.",
      "+ 1 div aria-label=\"Component actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 div aria-label=\"Crafting icons\" class=\"manager-premium-icons-ad svelte-1h1bhxu\" data-premium-icons-ad=\"\" role=\"group\"",
      "+ 3 div aria-hidden=\"true\" class=\"manager-premium-icons-ad-icons svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-stone svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-blood svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-entropy svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-verdant svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-catalyst svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-formula svelte-1h1bhxu\"",
      "+ 3 div class=\"manager-premium-icons-ad-copy svelte-1h1bhxu\"",
      "+ 4 div class=\"manager-premium-icons-ad-heading svelte-1h1bhxu\"",
      "+ 5 span class=\"manager-premium-icons-ad-title svelte-1h1bhxu\" | Crafting icons",
      "+ 5 span class=\"manager-premium-icons-ad-badge svelte-1h1bhxu\" | PREMIUM",
      "+ 4 span class=\"manager-premium-icons-ad-subline svelte-1h1bhxu\" | For components and essences, with Downtime",
      "+ 3 a class=\"fabricate-button\" data-keyboard-focus=\"true\" data-premium-icons-ad-link=\"true\" href=\"https://www.patreon.com/c/mistersilver\" rel=\"noopener noreferrer\" target=\"_blank\" title=\"Opens Fabricate Premium on Patreon in a new tab\"",
      "+ 4 span | Get Premium",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-arrow-up-right-from-square\"",
      "+ 3 button aria-label=\"Hide Premium suggestion\" class=\"fabricate-icon-button is-size-24 is-ghost\" data-keyboard-focus=\"true\" data-premium-icons-ad-dismiss=\"\" data-tooltip-text=\"Hide Premium suggestion\" type=\"button\"",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-xmark\"",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-component-add-from-catalogue=\"true\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 span | Create",
      "+ 3 span | Add from catalogue",
    ],
    "the world Component catalogue, whose group opens for the advert alone": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world-scoped=\"world-components\" | Component catalogue",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Component catalogue",
      "+ 2 p class=\"manager-subtitle\" | One component per source item — identity only. Crafting behaviour lives in each system's own component rules.",
      "+ 1 div aria-label=\"Component catalogue actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 div aria-label=\"Crafting icons\" class=\"manager-premium-icons-ad svelte-1h1bhxu\" data-premium-icons-ad=\"\" role=\"group\"",
      "+ 3 div aria-hidden=\"true\" class=\"manager-premium-icons-ad-icons svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-stone svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-blood svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-entropy svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-verdant svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-catalyst svelte-1h1bhxu\"",
      "+ 4 span class=\"manager-premium-icons-ad-icon is-relic-formula svelte-1h1bhxu\"",
      "+ 3 div class=\"manager-premium-icons-ad-copy svelte-1h1bhxu\"",
      "+ 4 div class=\"manager-premium-icons-ad-heading svelte-1h1bhxu\"",
      "+ 5 span class=\"manager-premium-icons-ad-title svelte-1h1bhxu\" | Crafting icons",
      "+ 5 span class=\"manager-premium-icons-ad-badge svelte-1h1bhxu\" | PREMIUM",
      "+ 4 span class=\"manager-premium-icons-ad-subline svelte-1h1bhxu\" | For components and essences, with Downtime",
      "+ 3 a class=\"fabricate-button\" data-keyboard-focus=\"true\" data-premium-icons-ad-link=\"true\" href=\"https://www.patreon.com/c/mistersilver\" rel=\"noopener noreferrer\" target=\"_blank\" title=\"Opens Fabricate Premium on Patreon in a new tab\"",
      "+ 4 span | Get Premium",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-arrow-up-right-from-square\"",
      "+ 3 button aria-label=\"Hide Premium suggestion\" class=\"fabricate-icon-button is-size-24 is-ghost\" data-keyboard-focus=\"true\" data-premium-icons-ad-dismiss=\"\" data-tooltip-text=\"Hide Premium suggestion\" type=\"button\"",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-xmark\"",
    ],
    "the world Component catalogue with the gate on and the advert dismissed: no group": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-breadcrumb-world=\"\" data-keyboard-focus=\"true\" type=\"button\" | World",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" data-breadcrumb-world-scoped=\"world-components\" | Component catalogue",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 h1 class=\"manager-title\" | Component catalogue",
      "+ 2 p class=\"manager-subtitle\" | One component per source item — identity only. Crafting behaviour lives in each system's own component rules.",
    ],
    "Crafting > Counters, an iterative system whose header creates a counter": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | Counters",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 2 h1 class=\"manager-title\" | Counters",
      "+ 2 p class=\"manager-subtitle\" | The numbers every Alchemy workpiece can track. Recipes choose which ones they use.",
      "+ 1 div aria-label=\"Counter and action actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-iterative-new-counter=\"true\" data-keyboard-focus=\"true\" type=\"button\" | New counter",
      "- 3 span | Create",
    ],
    "Crafting > Actions, an iterative system whose header creates an action": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | Actions",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "+ 2 h1 class=\"manager-title\" | Actions",
      "+ 2 p class=\"manager-subtitle\" | The choices players make at the workbench. Every action is offered in every Alchemy session, subject to its prerequisites.",
      "+ 1 div aria-label=\"Counter and action actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-iterative-new-action=\"true\" data-keyboard-focus=\"true\" type=\"button\" | New action",
      "- 3 span | Create",
    ],
    "the Crafting Action editor, a new draft with the unsaved chip and a ready pill": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Actions",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" title=\"New action\" | New action",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "- 1 div aria-label=\"System actions\" class=\"manager-header-actions\" role=\"group\"",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
      "+ 2 div class=\"manager-recipe-edit-heading\" data-iterative-action-heading=\"\"",
      "+ 3 span class=\"fab-medallion svelte-1jh7cl8\" data-medallion=\"glyph\" style=\"width: 38px; height: 38px; --fab-medallion-glyph: 15px;\"",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-hand-back-fist svelte-1jh7cl8\"",
      "+ 3 div class=\"manager-recipe-edit-heading-copy\"",
      "+ 4 h1 class=\"manager-title\" title=\"\" | New action",
      "+ 4 p class=\"manager-subtitle\" data-iterative-action-subline=\"\" | Action in Alchemy · no check · 0 effects",
      "+ 3 span class=\"manager-chip is-positive is-header svelte-13kzmru\" data-iterative-action-pill=\"ready\" | Ready",
      "+ 4 i aria-hidden=\"true\" class=\"fas fa-circle-check svelte-1vupdsz\"",
      "+ 1 div aria-label=\"Counter and action actions\" class=\"manager-header-actions\" role=\"group\"",
      "+ 2 span class=\"manager-chip is-warning is-truncated is-header svelte-13kzmru\" data-iterative-action-dirty=\"true\"",
      "+ 3 span class=\"manager-chip-label svelte-1vupdsz\" | Unsaved",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-iterative-action-back=\"true\" data-keyboard-focus=\"true\" type=\"button\" | Back to actions",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-arrow-left\"",
      "+ 2 button class=\"fabricate-button is-ghost is-size-38\" data-iterative-action-duplicate=\"true\" data-keyboard-focus=\"true\" disabled=\"\" type=\"button\" | Duplicate",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-copy\"",
      "+ 2 button class=\"fabricate-button is-primary is-size-38\" data-iterative-action-save=\"true\" data-keyboard-focus=\"true\" type=\"button\" | Save action",
      "+ 3 i aria-hidden=\"true\" class=\"fas fa-save\"",
    ],
    "Crafting > Sessions, an iterative system whose header has no buttons": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | Sessions",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "+ 2 h1 class=\"manager-title\" | Sessions",
      "+ 2 p class=\"manager-subtitle\" | What changes between sessions in Alchemy: where sessions come from, the circumstance each is worked in, effects after every session, and statuses and adjustments that actions share.",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
    ],
    "Crafting > Validation, an iterative system whose header has no buttons": [
      "- 2 button aria-current=\"page\" data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting Systems",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Alchemy",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 button data-keyboard-focus=\"true\" type=\"button\" | Crafting",
      "+ 2 i aria-hidden=\"true\" class=\"fas fa-chevron-right\"",
      "+ 2 span aria-current=\"page\" | Validation",
      "- 2 div class=\"manager-page-kicker\"",
      "- 3 p class=\"fab-kicker svelte-q4je4u\" data-page-kicker=\"\" | Browse",
      "- 2 h1 class=\"manager-title\" | Crafting systems",
      "- 2 p class=\"manager-subtitle\" | Select a row to view counts and enabled features.",
      "+ 2 h1 class=\"manager-title\" | Validation",
      "- 2 button class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-import-system=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-file-import\"",
      "- 3 span | Import",
      "- 2 div class=\"fabricate-action-menu\"",
      "- 3 button aria-expanded=\"false\" aria-haspopup=\"menu\" class=\"fabricate-button is-size-38\" data-keyboard-focus=\"true\" data-manager-export=\"true\" type=\"button\"",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-file-export\"",
      "- 4 span | Export",
      "- 4 i aria-hidden=\"true\" class=\"fas fa-chevron-down\"",
      "- 2 button class=\"fabricate-button is-primary is-size-38\" data-keyboard-focus=\"true\" type=\"button\"",
      "- 3 i aria-hidden=\"true\" class=\"fas fa-plus\"",
      "- 3 span | Create",
    ],
  },
  /* header-shipped-census:end */
});

/** Each census, the states it pins and the copy they mount under. */
const CENSUSES = () => [
  {
    name: CENSUS_NAME,
    states: CENSUS_STATES,
    pinned: HEADER_CENSUS,
    localize: () => useKeyedLocalization(createKeyedI18n({ fillSlots: true })),
  },
  {
    name: 'header-shipped',
    states: SHIPPED_CENSUS_STATES,
    pinned: SHIPPED_HEADER_CENSUS,
    localize: useShippedLocalization,
  },
];

/** Mount each state in turn and take its census, counting the controls on the 38 rung. */
async function takeCensus({ states, localize }, onRung) {
  const censuses = {};
  for (const [state, { view, open, prove }] of Object.entries(states)) {
    localize();
    await open();
    assert.equal(managerView(), view, `"${state}" landed on the wrong route`);
    prove?.();
    const frame = assertHeaderFrame(target, state);
    onRung.buttons += frame.buttons;
    onRung.chips += frame.chips;
    censuses[state] = headerCensus(target);
    unmount(mounted);
    mounted = null;
    target.remove();
    target = null;
    store = null;
  }
  const base = censuses[CENSUS_BASE_STATE];
  return {
    base,
    deltas: Object.fromEntries(
      Object.entries(censuses)
        .filter(([state]) => state !== CENSUS_BASE_STATE)
        .map(([state, census]) => [state, censusDelta(base, census)])
    ),
  };
}

/** Register this route’s cases in `manager-mounted.test.js`’s one describe. */
export function registerHeaderCases() {
  before(async () => {
    ({ Component } = await managerComponents());
  });

  afterEach(async () => {
    const titled = titledIconButtons();
    if (mounted) {
      unmount(mounted);
      mounted = null;
    }
    target?.remove();
    target = null;
    store = null;
    await settleBetweenTests();
    assertNoTitledIconButton(titled);
  });

  it('emits the same page-header DOM, attribute for attribute, in each of its states', async () => {
    const onRung = { buttons: 0, chips: 0 };
    for (const census of CENSUSES()) {
      const observed = await takeCensus(census, onRung);
      if (process.env.UPDATE_HEADER_CENSUS) writeCensus(CENSUS_FILE, census.name, observed);
      else
        assert.deepEqual(
          observed,
          census.pinned,
          'the page header’s emitted DOM moved. The expected answer is that nothing did. If it ' +
            'moved deliberately, re-derive the literal with ' +
            `${CENSUS_REGENERATE} and say in the commit what moved and why.`
        );
    }
    assert.ok(onRung.buttons > 0, 'no state put a header action on the 38 rung');
    assert.ok(onRung.chips > 0, 'no state put a state chip beside the header actions');
  });

  registerPremiumIconsAdCases();
}

/** A few animation frames, so a modal's deferred focus return has run. */
const frames = () => new Promise((done) => setTimeout(done, 60));

const advert = () => target.querySelector('[data-premium-icons-ad]');
const headerActions = () => target.querySelector('.manager-header-actions');

/** Mount with the advert's gates open over `services`, on Component Rules. */
async function mountComponentRulesAdvert(services = {}, rootProps = {}) {
  useShippedLocalization();
  mountManager([], ADVERT_SETTING_OFF, services, rootProps);
  navButton('Component Rules').click();
  await settleHeader();
}

/** A settings seam that records each write and answers it with `answer()`. */
function recordingSettings(answer = async () => {}) {
  const writes = [];
  return {
    writes,
    services: {
      getSetting: () => undefined,
      setSetting: (...args) => {
        writes.push(args);
        return answer();
      },
    },
  };
}

/** The Premium crafting-icons advert, on the two routes that carry it. */
function registerPremiumIconsAdCases() {
  it('offers Export JSON and Publish as module from one Export menu, and Export JSON runs only its own action', async () => {
    const calls = [];
    mountManager(calls);
    await settleHeader();
    const trigger = headerActions().querySelector('[data-manager-export]');
    assert.equal(trigger.getAttribute('aria-haspopup'), 'menu');
    assert.equal(
      headerActions().querySelectorAll('[data-manager-publish-module]').length,
      0,
      'neither action is a header button of its own'
    );

    trigger.click();
    await settleHeader();
    const items = [...document.querySelectorAll('[role="menuitem"]')];
    assert.deepEqual(
      items.map((item) => [item.hasAttribute('data-manager-export-json'), item.disabled]),
      [
        [true, false],
        [false, false],
      ]
    );
    assert.ok(items[1].hasAttribute('data-manager-publish-module'));

    items[0].click();
    await settleHeader();
    assert.equal(calls.filter(([name]) => name === 'exportSystem').length, 1);
    await frames();
    assert.ok(!document.querySelector('[data-publish-module]'), 'no modal opened');
    assert.equal(document.querySelectorAll('[role="menuitem"]').length, 0, 'a choice closes it');
  });

  it('leaves Export JSON off and Publish as module on when no system is selected', async () => {
    mountManager([], { selected: false });
    await settleHeader();
    const trigger = headerActions().querySelector('[data-manager-export]');
    assert.notEqual(trigger.getAttribute('aria-disabled'), 'true');
    trigger.click();
    await settleHeader();
    const [json, publish] = [...document.querySelectorAll('[role="menuitem"]')];
    assert.equal(json.disabled, true);
    assert.equal(publish.disabled, false);
  });

  it('marks the Export trigger unavailable, with the stated reason, when the world has no system', async () => {
    useKeyedLocalization();
    mountManager([], { noSystems: true });
    await settleHeader();
    const trigger = headerActions().querySelector('[data-manager-export]');
    assert.equal(trigger.getAttribute('aria-disabled'), 'true');
    const reason = document.querySelector(`[id="${trigger.getAttribute('aria-describedby')}"]`);
    assert.equal(
      reason.textContent.trim(),
      localized('FABRICATE.Admin.Manager.PublishModule.ActionUnavailable')
    );
    trigger.click();
    await settleHeader();
    assert.equal(document.querySelectorAll('[role="menuitem"]').length, 0, 'the menu stays shut');
  });

  it('opens the Publish modal from its menu item, hands it focus and gets focus back on close', async () => {
    const calls = [];
    mountManager(calls);
    Object.assign(store, {
      publishEnvironment: () => ({ gameSystem: { id: 'x', title: 'X' }, worldTitle: 'W' }),
      readPublications: () => ({}),
      planPublication: () => new Promise(() => {}),
    });
    await settleHeader();
    const trigger = headerActions().querySelector('[data-manager-export]');
    trigger.click();
    await settleHeader();
    document.querySelector('[role="menuitem"][data-manager-publish-module]').click();
    await settleHeader();
    await frames();
    const modal = document.querySelector('[data-publish-module]');
    assert.ok(modal, 'the modal opened');
    assert.ok(modal.contains(document.activeElement), 'focus is inside the modal');

    document.activeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    await settleHeader();
    await frames();
    assert.ok(!document.querySelector('[data-publish-module]'), 'the modal closed');
    assert.ok(document.activeElement === trigger, 'focus returns to Export');
    assert.equal(calls.filter(([name]) => name === 'exportSystem').length, 0, 'nothing exported');
  });

  it('leads the Component Rules group, before Add from catalogue, as a labelled group', async () => {
    await mountComponentRulesAdvert();
    const strip = advert();
    assert.ok(Boolean(strip), 'the advert did not render');
    assert.equal(headerActions().firstElementChild, strip, 'the advert does not lead the group');
    assert.ok(
      strip.nextElementSibling.matches('[data-component-add-from-catalogue]'),
      'Add from catalogue does not follow the advert'
    );
    assert.equal(strip.getAttribute('role'), 'group');
    assert.equal(strip.getAttribute('aria-label'), 'Crafting icons');
    assert.equal(
      strip.querySelector('.manager-premium-icons-ad-icons').getAttribute('aria-hidden'),
      'true'
    );
    assert.equal(strip.querySelectorAll('.manager-premium-icons-ad-icon').length, 6);
    assert.equal(
      strip.querySelector('.manager-premium-icons-ad-subline').textContent.trim(),
      'For components and essences, with Downtime'
    );
  });

  it('links Get Premium to the Patreon page in a new tab', async () => {
    await mountComponentRulesAdvert();
    const link = advert().querySelector('[data-premium-icons-ad-link]');
    assert.equal(link.tagName, 'A');
    assert.equal(link.getAttribute('href'), 'https://www.patreon.com/c/mistersilver');
    assert.equal(link.getAttribute('target'), '_blank');
    assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
    assert.equal(link.getAttribute('title'), 'Opens Fabricate Premium on Patreon in a new tab');
    assert.equal(link.textContent.trim(), 'Get Premium');
    assert.equal(link.querySelector('i').getAttribute('aria-hidden'), 'true');
    assert.ok(!link.hasAttribute('data-action'), 'Get Premium is a link, not an action');
  });

  it('holds the world Component catalogue group alone, without the systems actions', async () => {
    useShippedLocalization();
    mountManager([], ADVERT_SETTING_OFF);
    await openWorldComponentCatalogue();
    assert.equal(managerView(), 'world-components');
    const group = headerActions();
    assert.ok(Boolean(group), 'the advert did not open the group');
    assert.equal(group.getAttribute('aria-label'), 'Component catalogue actions');
    assert.equal(group.children.length, 1, 'the group holds more than the advert');
    assert.ok(Boolean(advert()), 'the advert did not render');
    assert.ok(!target.querySelector('[data-manager-import-system]'), 'Import fell through');
  });

  it('dismisses with one world write, hides at once and keeps focus off the body', async () => {
    const { writes, services } = recordingSettings();
    await mountComponentRulesAdvert(services);
    advert().querySelector('[data-premium-icons-ad-dismiss]').click();
    await settleHeader();

    assert.deepEqual(writes, [['premiumIconsAdDismissed', true]]);
    assert.ok(!advert(), 'the advert outlived its dismissal');
    assert.ok(
      document.activeElement?.matches?.('[data-component-add-from-catalogue]'),
      'focus did not move to Add from catalogue'
    );
  });

  it('moves focus into the catalogue when the advert was alone in its group', async () => {
    const { services } = recordingSettings();
    useShippedLocalization();
    mountManager([], ADVERT_SETTING_OFF, services);
    await openWorldComponentCatalogue();
    advert().querySelector('[data-premium-icons-ad-dismiss]').click();
    await settleHeader();

    assert.ok(!advert(), 'the advert outlived its dismissal');
    assert.ok(document.activeElement !== document.body, 'focus fell to the body');
    assert.ok(
      document.activeElement?.closest?.('.manager-main'),
      'focus did not land in the catalogue'
    );
  });

  it('stays dismissed on the other route while the world write never settles', async () => {
    const { services } = recordingSettings(NEVER_SETTLES);
    await mountComponentRulesAdvert(services);
    advert().querySelector('[data-premium-icons-ad-dismiss]').click();
    await settleHeader();
    await openWorldComponentCatalogue();

    assert.equal(managerView(), 'world-components');
    assert.ok(!advert(), 'the advert came back before the write settled');
    assert.ok(!headerActions(), 'the catalogue group stayed open for nothing');
  });

  it('keeps the advert hidden, with a warning and no unhandled rejection, when the write is refused', async () => {
    const seam = makeSettingsSeam({ isGM: false, userName: 'Assistant' });
    const rejections = [];
    const onRejection = (reason) => {
      rejections.push(reason);
    };
    const warnings = [];
    const warn = console.warn;
    process.on('unhandledRejection', onRejection);
    console.warn = (...args) => {
      warnings.push(args);
    };
    try {
      await mountComponentRulesAdvert(seam);
      advert().querySelector('[data-premium-icons-ad-dismiss]').click();
      await settleHeader();
      await new Promise((resolve) => setImmediate(resolve));

      assert.deepEqual(seam.refused, ['premiumIconsAdDismissed'], 'the write was not attempted');
      assert.ok(!advert(), 'the refused write brought the advert back');
      assert.equal(rejections.length, 0, 'the refusal escaped as an unhandled rejection');
      assert.ok(
        warnings.some(([message]) => String(message).startsWith('Fabricate |')),
        'the refusal was swallowed silently'
      );
    } finally {
      console.warn = warn;
      process.off('unhandledRejection', onRejection);
    }
  });

  it('shows the advert on both routes with the experimental setting off', async () => {
    useShippedLocalization();
    mountManager([], { experimentalFeaturesEnabled: false });
    navButton('Component Rules').click();
    await settleHeader();
    assert.equal(managerView(), 'components');
    assert.ok(Boolean(advert()), 'Component Rules hid the advert with the setting off');
    await openWorldComponentCatalogue();
    assert.equal(managerView(), 'world-components');
    assert.ok(Boolean(advert()), 'the catalogue hid the advert with the setting off');
  });

  it('withholds the advert once a Premium surface is registered, before or after mount', async () => {
    const early = createManagerExtensionsRegistry();
    early.publicApi.registerWorldNavProvider(downtimeProvider({ id: 'crew-quarters' }));
    await mountComponentRulesAdvert({}, { managerExtensions: early });
    assert.ok(!advert(), 'the advert showed beside an installed Premium surface');
    unmount(mounted);
    mounted = null;
    target.remove();

    const later = createManagerExtensionsRegistry();
    await mountComponentRulesAdvert({}, { managerExtensions: later });
    assert.ok(Boolean(advert()), 'the advert never rendered, so its removal proves nothing');
    later.publicApi.registerWorldNavProvider(downtimeProvider({ id: 'crew-quarters' }));
    await settleHeader();
    assert.ok(!advert(), 'a companion registered after mount left the advert up');
    await openWorldComponentCatalogue();
    assert.ok(!advert(), 'the catalogue showed the advert beside an installed Premium surface');
  });
}
