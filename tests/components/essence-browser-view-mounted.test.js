/**
 * `EssenceBrowserView` mounted, in isolation.
 * Two things are proved here that the manager-root suite cannot: the browser's own
 * multi-select contract — instantiated as the THIRD studio through the shared
 * `browserBulkSelectionCases.js` rather than copied a third time — and the row/card state
 * vocabulary, which the delta requires to be IDENTICAL across the list and grid
 * presentations because a presentation toggle must not silently remove state.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import { chipToneOf } from '../helpers/chipTone.js';
import { describeBrowserBulkSelection } from '../helpers/browserBulkSelectionCases.js';
import { describeBrowserListState } from '../helpers/browserListStateCases.js';
import { createEssenceBrowserState } from '../../src/ui/model/essenceBrowserModel.js';
import { makeEssenceRow } from '../helpers/makeEssenceRow.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import {
  assertSelectHasResolvedName,
  chooseSelectOption,
  openSelectPanel,
  selectOptionValues,
} from '../helpers/select-control.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-essence-browser-',
  // The selection wiring is a runes composable, so it is COMPILED rather than copied;
  // copied verbatim it throws `ReferenceError: $state is not defined`.
  // ... and the browse-list wiring is a second one, reached through the view.
  runeModules: [
    'src/ui/svelte/apps/manager/bulkSelection.svelte.js',
    'src/ui/svelte/apps/manager/browserListState.svelte.js',
  ],
  rawModules: [
    // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/managerColorTokens.js',
    // The lifted browse state's default page size, which the browse-list composable reads.
    'src/ui/model/managerBrowserViewState.js',
    'src/ui/model/essenceBrowserModel.js',
    // ... which runs on the shared adapter-driven pipeline.
    'src/ui/model/entityBrowserModel.js',
    'src/utils/categoryIcons.js',
    'src/systems/categoryTree.js',
    'src/ui/model/categoryTreeOptions.js',
    'src/ui/model/essenceBulkEditModel.js',
    'src/utils/bulkSelectionModel.js',
    'src/ui/model/browserGroupCounts.js',
    'src/ui/model/browserPagination.js',
    'src/ui/model/essenceValidation.js',
    'src/ui/svelte/apps/manager/essences/essenceStudio.js',
    // The essence world-scope presentation leaf. `EssenceBrowserView` reads the
    // three-state membership answer and the inherit suffix from it; it imports nothing, so this
    // one entry closes the graph. An omission does not fail this suite, it CANCELS it.
    'src/ui/svelte/apps/manager/scoped/essenceScoped.js',
    // The scope-to-section mapping. `EssenceBrowserView` reads ONE function from it,
    // `scopedSectionLabel`, and unlike `essenceScoped.js` this one is not a leaf: it reaches the
    // world-scope projection, which reaches the scope vocabularies and the grouping migration.
    'src/ui/svelte/apps/manager/scoped/scopedStudio.js',
    'src/systems/toolScope.js',
    'src/ui/svelte/stores/worldScopeProjection.js',
    // `worldScopeProjection.js` counts the World Vocabulary's per-entry references, so its own
    // static closure reaches the vocabulary core and the shipped counter. The harness validates
    // this closure and names the miss, unlike the hand-rolled trees elsewhere.
    'src/systems/worldVocabulary.js',
    'src/ui/model/vocabularyUsage.js',
    'src/utils/ingredientOptionLeaves.js',
    'src/utils/componentCategories.js',
    // The ONE implementation behind both category shims; imports nothing.
    'src/utils/categoryNormalization.js',
    'src/utils/recipeCategories.js',
    'src/systems/worldScopeEntityGrouping.js',
    'src/systems/componentScope.js',
    'src/systems/essenceScope.js',
    'src/systems/SettingsBackedStore.js',
    'src/systems/scopedDefinitionStore.js',
    'src/utils/scalars.js',
    'src/systems/scopedDefinitions.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/ViewToggle.svelte',
    'src/ui/svelte/apps/manager/BulkSelectionToolbar.svelte',
    ...PAGINATION_COMPILED_MODULES,
    // The shared `<Select>`'s whole compiled closure.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/SelectionCheckbox.svelte',
    'src/ui/svelte/apps/manager/library/LibraryCard.svelte',
    'src/ui/svelte/apps/manager/library/LibraryShelf.svelte',
    'src/ui/svelte/apps/manager/essences/EssenceRow.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    'src/ui/svelte/components/FilterBar.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/apps/manager/EssenceBrowserView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/EssenceBrowserView.svelte',
});

/** The two states every vocabulary assertion below is a comparison between. */
const CONFIGURED_DISABLED = makeEssenceRow({
  id: 'aether',
  name: 'Aether',
  colorToken: 'lavender',
  enabled: false,
  // A WORKING source, stated: the pill tones itself on a non-`linked` state.
  sourceState: 'linked',
  sourceName: 'Flawless Ruby',
  hasEffectTransfer: true,
  hasPropertyMacro: true,
  componentUsageCount: 2,
  recipeUsageCount: 1,
  recipeUsageIds: ['r1'],
  deleteRewritesRecipes: true,
});
const PLAIN_ENABLED = makeEssenceRow({ id: 'water', name: 'Water' });
const ESSENCE = 'FABRICATE.Admin.Manager.Essence';
let restoreI18n;

// A world catalogue this system has adopted none of, which is what renders the membership segment.
const WORLD_ONLY_SCOPE = {
  available: true,
  entityType: 'essence',
  enableable: true,
  entries: [
    { id: 'aether', entity: { name: 'Aether' }, systems: [] },
    { id: 'water', entity: { name: 'Water' }, systems: [] },
  ],
};


function props(essences, extra = {}) {
  return {
    essenceCards: essences,
    showSourceUi: true,
    showPropertyMacroUi: true,
    selectedEssenceId: '',
    selectedSystemId: 'sys-1',
    ...extra,
  };
}

/** Every state marker one row renders, as data, so a list/grid comparison is exact. */
function vocabularyOf(root, id) {
  const row = root.querySelector(`.manager-essence-row[data-essence-id="${id}"]`);
  return {
    enabled: row.dataset.essenceEnabled,
    capabilities: [...row.querySelectorAll('[data-essence-capability]')].map(
      (pill) => pill.dataset.essenceCapability
    ),
    // The pill's HEALTH, not only its presence.
    capabilityStates: [...row.querySelectorAll('[data-essence-capability]')].map(
      (pill) => pill.dataset.essenceCapabilityState
    ),
    // The essence's COLOUR, read off the tinted medallion.
    // The tile carries the colour, with no chip naming the colour token — "Lavender", "Sage" —
    // because a display name per theme colour is upkeep with no reader. So the colour is read
    // where it lives, and the grid must still carry it.
    colour: row.querySelector('[data-medallion-tint]')?.dataset.medallionTint || '',
    // And no chip names the colour.
    colourChip: Boolean(row.querySelector('[data-essence-colour]')),
    disabledWord: mentions(row.textContent, `${ESSENCE}.Status.Disabled`),
    // The component count renders PLAINLY.
    components: row.querySelector('[data-essence-usage-components]').textContent.trim(),
    recipes: row.querySelector('[data-essence-usage-recipes]').textContent.trim(),
  };
}

// TOP-LEVEL, not inside a describe.
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});

after(() => {
  restoreI18n();
  harness.teardown();
});

describe('EssenceBrowserView — rows, cards and presentation', () => {
  it('carries the SAME state vocabulary in the grid as in the list', async () => {
    const root = await harness.mount(props([CONFIGURED_DISABLED, PLAIN_ENABLED]));
    const asList = vocabularyOf(root, 'aether');

    assert.equal(asList.enabled, 'false');
    assert.equal(asList.disabledWord, true, 'icon + word, always — never dimming alone');
    assert.deepEqual(asList.capabilities, ['effects', 'macro']);
    assert.deepEqual(asList.capabilityStates, ['ok', 'ok'], 'a resolving source is not warned about');
    assert.equal(asList.colour, 'lavender', 'the tinted tile carries the colour');
    assert.equal(asList.colourChip, false, 'and no chip restates it as a word');
    assert.equal(
      asList.components,
      rendered(`${ESSENCE}.ComponentUsageCount`, { count: CONFIGURED_DISABLED.componentUsageCount }),
      'the component count renders plainly, no padlock'
    );
    assert.equal(
      asList.recipes,
      localized(`${ESSENCE}.RecipeUsageCountOne`),
      'a single recipe takes the singular sentence'
    );

    root.querySelector('[data-essence-view-option="grid"] input').click();
    flushSync();
    assert.equal(root.querySelector('.manager-essences-table').dataset.essenceView, 'grid');
    const gridOption = root.querySelector('[data-essence-view-option="grid"]');
    assert.ok(gridOption.classList.contains('is-active'), 'the switch shows grid as chosen');
    assert.equal(gridOption.querySelector('input').checked, true);
    for (const [view, key] of [
      ['list', 'ViewList'],
      ['grid', 'ViewGrid'],
    ]) {
      const option = root.querySelector(`[data-essence-view-option="${view}"]`);
      const word = localized(`${ESSENCE}.${key}`);
      assert.equal(option.getAttribute('title'), word, `the ${view} option's title`);
      assert.equal(option.querySelector('.manager-segment-label').textContent, word);
    }
    assert.deepEqual(
      vocabularyOf(root, 'aether'),
      asList,
      'the grid card removes no state; that is what makes the toggle a PRESENTATION toggle'
    );

    // The card ACTIONS live in a divided footer.
    assert.ok(
      root.querySelector('[data-essence-edit="aether"]'),
      'the grid card footer carries the edit pencil'
    );
    assert.ok(
      root.querySelector('[data-essence-toggle="aether"]'),
      'and the enable switch'
    );
    assert.ok(
      root.querySelector('[data-essence-select="aether"]'),
      'and it keeps the selection box, because bulk selection is how a card is acted on'
    );
    harness.remount();
  });

  it('never hides a capability pill for a disabled essence, and gates both on the feature', async () => {
    const root = await harness.mount(props([CONFIGURED_DISABLED]));
    assert.deepEqual(vocabularyOf(root, 'aether').capabilities, ['effects', 'macro']);

    // Negative control on the GATES, not on the row: the row's own fields are unchanged.
    await harness.setProps({ showSourceUi: false, showPropertyMacroUi: false });
    assert.deepEqual(
      vocabularyOf(root, 'aether').capabilities,
      [],
      'a gated-off capability shows no pill even though the essence still carries it'
    );
    harness.remount();
  });

  it('marks a BROKEN source on the row in BOTH presentations, and NEVER a delete padlock', async () => {
    // The broken-source pill is a state the shipped surfaces reported and the redesign must
    // not lose; the delete padlock is one the maintainer removed, because deletion is warned
    // rather than blocked. Both facts must hold on the grid card too, since it is the same
    // component and the inspector shows one essence at a time.
    const brokenSource = makeEssenceRow({ id: 'ember', name: 'Ember', sourceState: 'stale' });
    const root = await harness.mount(props([CONFIGURED_DISABLED, PLAIN_ENABLED, brokenSource]));

    const padlocks = () => root.querySelectorAll('[data-essence-usage-components] .fa-lock');
    assert.equal(padlocks().length, 0, 'a carried essence renders no delete padlock any more');
    assert.ok(Boolean(root.querySelector(':scope [data-essence-usage-recipes] .fab-kicker')), 'unit');
    assert.deepEqual(
      vocabularyOf(root, 'ember').capabilityStates,
      ['broken'],
      'a stale source is reported by the PILL — a filter is a search, not a signal'
    );
    assert.deepEqual(
      vocabularyOf(root, 'aether').capabilityStates,
      ['ok', 'ok'],
      'negative control: a resolving source is not warned about'
    );

    root.querySelector('[data-essence-view-option="grid"] input').click();
    flushSync();
    assert.equal(padlocks().length, 0, 'and the card carries no padlock either');
    assert.deepEqual(vocabularyOf(root, 'ember').capabilityStates, ['broken']);
    harness.remount();
  });

  it('carries ONE filter control on the bar, and it is the membership pair', async () => {
    // ── THE TOOLBAR'S WEIGHT IS THE ASSERTION ───────────────────────────────────────────────
    // The reference's bar carries a search field and exactly one filter — `In this system (n) |
    // All world essences (n)` (`tmp/proto/essence-rules.png`), and no further controls.
    const scope = {
      available: true,
      entityType: 'essence',
      enableable: true,
      entries: [
        { id: 'aether', entity: { name: 'Aether' }, systems: [{ systemId: 'sys-1', member: true }] },
        { id: 'water', entity: { name: 'Water' }, systems: [{ systemId: 'sys-1', member: true }] },
      ],
    };
    const root = await harness.mount(props([CONFIGURED_DISABLED, PLAIN_ENABLED], { scope }));

    assert.ok(
      !root.querySelector('[data-essence-status-filter]'),
      'the status filter is a control the reference bar does not draw, not a hidden one'
    );
    assert.ok(!root.querySelector('[data-essence-source-filter]'), 'and so is the source select');

    assert.ok(
      Boolean(root.querySelector('[data-essence-membership-filter]')),
      'the membership pair is the one filter the reference draws, so its absence would be the ' +
        'opposite defect and this measurement would be vacuous without it'
    );
    assert.ok(
      Boolean(root.querySelector('[data-essence-view-mode]')),
      'and the presentation toggle survives: it is not a filter, and it is the only route to ' +
        'the grid the essence-library capability list requires'
    );

    // EVERY ROW IS STILL ON SCREEN. Removing a filter must not narrow the list it filtered.
    assert.deepEqual(
      [...root.querySelectorAll('.manager-essence-row')].map((row) => row.dataset.essenceId),
      ['aether', 'water']
    );
    harness.remount();
  });

  it('widens to the world essences when this system has adopted NONE of them', async () => {
    // ── THE COHORT'S ZERO POINT, HELD RATHER THAN ASSUMED ────────────────────────────────────
    // A zero-state branch gated on the raw per-system array, while the counts, rows and pager
    // are computed over the widened cohort, would leave a system that had adopted nothing unable
    // to reach the world records by the membership segment OR by the zero state's own button —
    // the one route in the product to adopting one. This studio avoids that, because
    // `isEmpty` is fed `listCards`, which is `essenceCards` PLUS `absentCards`.
    const root = await harness.mount(props([], { scope: WORLD_ONLY_SCOPE }));

    assert.equal(
      root.querySelectorAll('.manager-essence-row').length,
      0,
      '`In this system` on a system holding none is a real zero state'
    );

    root.querySelector('[data-essence-membership-option="all"] input').click();
    flushSync();

    assert.deepEqual(
      [...root.querySelectorAll('.manager-essence-row')].map((row) => row.dataset.essenceId),
      ['aether', 'water'],
      'widening past a membership of none must draw the world essences, not the zero state'
    );
    harness.remount();
  });

  it('states an enabled row and a disabled row through the same pill treatment', async () => {
    // ── ONE STATE, ONE SHAPE ─────────────────────────────────────────────────────────────────
    // The row's Disabled badge resolves to a tone the chip family paints. An unpainted tone
    // renders with the base `border: 1px solid transparent` and no fill: a bare dot and some
    // small text beside a bordered, filled pill on the world catalogue one click away.
    const root = await harness.mount(props([CONFIGURED_DISABLED, PLAIN_ENABLED]));
    const pill = root.querySelector(
      '.manager-essence-row[data-essence-id="aether"] .manager-chip'
    );
    assert.ok(Boolean(pill), 'the disabled row states its state as a pill');
    assert.equal(
      chipToneOf(pill),
      'subtle',
      'and the tone it resolves to is one the chip actually paints'
    );
    harness.remount();
  });

  it('carries exactly one edit control, the one the capture navigates by', async () => {
    // The View Lab case `manager-essence-edit-first-state` and the smoke navigate by
    // `.manager-essence-row[data-essence-id="…"] [data-essence-edit]`, a hook both the labelled
    // `Button` and the grid card's pencil carry.
    const root = await harness.mount(props([CONFIGURED_DISABLED]));
    const row = root.querySelector('.manager-essence-row[data-essence-id="aether"]');
    assert.equal(
      row.querySelector('[data-essence-edit]').dataset.essenceEdit,
      'aether',
      'the hook names the essence the capture opens'
    );
    assert.equal(
      row.querySelectorAll('[data-essence-edit]').length,
      1,
      'and the row has exactly one, so "first" is unambiguous'
    );
    harness.remount();
  });

  it('labels that control `Edit rules` and marks it as leaving the screen', async () => {
    // The reference's system essence-rules row ends in a LABELLED pill carrying
    // the external-link glyph, because the words are what say which layer the control opens:
    const root = await harness.mount(props([CONFIGURED_DISABLED]));
    const row = root.querySelector('.manager-essence-row[data-essence-id="aether"]');
    const edit = row.querySelector('[data-essence-edit="aether"]');
    assert.ok(
      edit.textContent.includes(localized(`${ESSENCE}.EditRules`)),
      'the row action states the layer it opens rather than showing a bare pencil'
    );
    assert.ok(
      edit.querySelector('i.fa-arrow-up-right-from-square'),
      'and carries the prototype trailing glyph that marks a control leaving this screen'
    );
    // THE ACCESSIBLE NAME, ASSERTED BY VALUE: a name dropped on the way renders
    // IDENTICALLY, every `data-*` selector above still resolves, and the frame is unchanged — so
    // nothing else in this file, and no screenshot, can tell a named control from an unnamed one.
    assert.equal(
      edit.getAttribute('aria-label'),
      rendered(`${ESSENCE}.EditRulesNamed`, { name: CONFIGURED_DISABLED.name }),
      'the labelled variant names the essence AND the layer it opens'
    );
    // A LABELLED CONTROL IS A `Button`: its words are
    // its label, so it is no icon-only control and shows no tooltip repeating them.
    assert.ok(
      edit.classList.contains('fabricate-button') &&
        !edit.classList.contains('fabricate-icon-button'),
      'the labelled edit is drawn by `Button`, not `IconButton`'
    );
    assert.ok(
      !edit.hasAttribute('title') && !edit.hasAttribute('data-tooltip-text'),
      'the labelled control repeats its visible text in no tooltip'
    );
    // The GRID card keeps the pencil.
    root.querySelector('[data-essence-view-option="grid"] input').click();
    flushSync();
    const card = root.querySelector('.manager-essence-row[data-essence-id="aether"]');
    assert.ok(
      card.querySelector('[data-essence-edit="aether"] i.fa-pen'),
      'the grid card keeps the icon-only pencil'
    );
    assert.ok(
      !mentions(card.textContent, `${ESSENCE}.EditRules`),
      'and does not carry the phrase, so the two presentations differ deliberately'
    );
    // The card's pencil has NO visible text at all.
    assert.equal(
      card.querySelector('[data-essence-edit="aether"]').getAttribute('aria-label'),
      rendered(`${ESSENCE}.EditNamed`, { name: CONFIGURED_DISABLED.name }),
      'the icon-only presentation is still named, and names the essence'
    );
    assert.equal(
      card.querySelector('[data-essence-edit="aether"]').getAttribute('data-tooltip-text'),
      rendered(`${ESSENCE}.EditNamed`, { name: CONFIGURED_DISABLED.name }),
      'and shows that name as its tooltip'
    );
    harness.remount();
  });

  it('states MEMBERSHIP in the bar count, and falls back to the range without a corpus', async () => {
    // The reference's `N shown · M of K in this system` stands in for a range that `Pagination`
    // already renders verbatim at the foot of the same list.
    const scope = {
      available: true,
      sections: [],
      entries: [
        { id: 'aether', entity: { name: 'Aether' }, systems: [] },
        { id: 'water', entity: { name: 'Water' }, systems: [] },
        { id: 'ember', entity: { name: 'Ember' }, systems: [] },
      ],
    };
    const root = await harness.mount(
      props([CONFIGURED_DISABLED, PLAIN_ENABLED], {
        scope,
        systemId: 'sys-1',
        browserState: { ...createEssenceBrowserState(), searchTerm: CONFIGURED_DISABLED.name },
      })
    );
    assert.equal(
      root.querySelector('[data-essence-count]').textContent.replaceAll(/\s+/g, ' ').trim(),
      rendered(`${ESSENCE}.CountInSystem`, { shown: 1, members: 2, total: 3 }),
      'the bar answers how many the filters left, and how much of the world this system holds'
    );

    // THE NEGATIVE HALF. An unreadable corpus cannot answer `M of K`.
    const five = ['a', 'b', 'c', 'd', 'e'].map((id) => makeEssenceRow({ id, name: `Essence ${id}` }));
    const noCorpus = await harness.mount(
      props(five, {
        browserState: { ...createEssenceBrowserState(), pageIndex: 1, pageSize: 2 },
      })
    );
    assert.equal(
      noCorpus.querySelector('[data-essence-count]').textContent.replaceAll(/\s+/g, ' ').trim(),
      rendered(`${ESSENCE}.CountRange`, { start: 3, end: 4, total: 5 }),
      'with no world corpus the count states the page range and claims nothing about membership'
    );
    harness.remount();
  });

  it('reports the enable toggle without writing anything itself', async () => {
    const toggles = [];
    const root = await harness.mount(
      props([CONFIGURED_DISABLED], { onToggleEssenceEnabled: (id, next) => toggles.push([id, next]) })
    );

    root.querySelector('[data-essence-toggle="aether"]').click();
    flushSync();
    assert.deepEqual(
      toggles,
      [['aether', true]],
      'a disabled row asks to be ENABLED; the browser has no write path of its own'
    );
    harness.remount();
  });
});

// The THIRD studio on the shared multi-select contract. It declares no `grouped` fixture:
describeBrowserBulkSelection({
  label: 'EssenceBrowserView',
  prefix: 'essence',
  rowClass: 'manager-essence-row',
  rowIdKey: 'essenceId',
  selectionKey: 'bulkSelectedEssenceIds',
  rowsProp: 'essenceCards',
  harness,
  selectedLabel: (count) => rendered('FABRICATE.Admin.Manager.BulkEdit.SelectedCount', { count }),
  createBrowserState: createEssenceBrowserState,
  makeFlatRows: (count) =>
    Array.from({ length: count }, (_, index) =>
      makeEssenceRow({
        id: `f${index + 1}`,
        // Zero-padded so name-ascending order is also numeric order.
        name: `Flux ${String(index + 1).padStart(2, '0')}`,
      })
    ),
  flatId: (index) => `f${index}`,
  props: (rows, extra = {}) => props(rows, extra),
  rowControls: {
    scope: '.manager-essence-cluster',
    count: 2,
    why: 'the cluster holds the enable toggle and the Edit rules button — and the selection control must NOT join them, because the Foundry smoke walk reaches the row actions through button selectors',
  },
});

describeBrowserListState({
  label: 'EssenceBrowserView',
  harness,
  props: ({ rowCount, selectedSystemId, browserState }) =>
    props(
      Array.from({ length: rowCount }, (_, index) =>
        makeEssenceRow({ id: `f${index + 1}`, name: `Flux ${index + 1}` })
      ),
      { selectedSystemId, browserState }
    ),
  // The search term and the source cohort both name this system's records.
  resetAxes: { searchTerm: ['flux', ''], sourceFilter: ['world', 'all'], pageIndex: [1, 0] },
  // Status, sort, view mode and page size are preferences the switch leaves alone.
  preservedAxes: { statusFilter: 'disabled', sortKey: 'source', viewMode: 'grid', pageSize: 5 },
});

describe('EssenceBrowserView membership axis', () => {
  it('returns the membership axis to this system on a genuine switch', async () => {
    // The axis is component-local, so no lifted state carries it and only the callback can
    // return it; it names this system's records, for the source filter's own reason.
    const root = await harness.mount(
      props([], { scope: WORLD_ONLY_SCOPE, selectedSystemId: 'sys-first' })
    );

    root.querySelector('[data-essence-membership-option="all"] input').click();
    flushSync();
    assert.ok(
      root.querySelector('[data-essence-membership-option="all"] input').checked,
      'the control: the GM widened the axis past this system'
    );

    await harness.setProps({ selectedSystemId: 'sys-switched' });

    assert.ok(
      root.querySelector('[data-essence-membership-option="in"] input').checked,
      'a switch narrows the axis back, or it keeps naming a system the rows no longer come from'
    );
    harness.remount();
  });
});

describe('EssenceBrowserView initial member selection', () => {
  const AUTHORED_ROWS = [
    makeEssenceRow({ id: 'zinc', name: 'Zinc' }),
    makeEssenceRow({ id: 'aether', name: 'Aether' }),
    makeEssenceRow({ id: 'mist', name: 'Mist' }),
  ];

  async function mountSelection(extra = {}, rows = AUTHORED_ROWS) {
    const selected = [];
    const root = await harness.mount(
      props(rows, { onSelectEssence: (id) => selected.push(id), ...extra })
    );
    await harness.setProps({});
    return { root, selected };
  }

  it('selects the first rendered member once for empty and stale ids', async () => {
    const empty = await mountSelection();
    assert.equal(
      empty.root.querySelector('.manager-essence-row')?.dataset.essenceId,
      'aether',
      'name sorting puts Aether ahead of the first authored record'
    );
    assert.deepEqual(empty.selected, ['aether']);

    const stale = await mountSelection({ selectedEssenceId: 'deleted' });
    assert.deepEqual(stale.selected, ['aether'], 'a stale non-empty id is replaced once');
    await harness.setProps({});
    assert.deepEqual(stale.selected, ['aether'], 'an owner that has not answered is not notified again');
  });

  it('selects the first member on the current rendered page', async () => {
    const browserState = {
      ...createEssenceBrowserState(),
      pageSize: 1,
      pageIndex: 1,
    };
    const { root, selected } = await mountSelection({ browserState });
    assert.equal(root.querySelector('.manager-essence-row')?.dataset.essenceId, 'mist');
    assert.deepEqual(selected, ['mist']);
  });

  it('preserves a valid member selection while filtering hides it', async () => {
    const browserState = { ...createEssenceBrowserState(), searchTerm: 'Aether' };
    const { root, selected } = await mountSelection({
      browserState,
      selectedEssenceId: 'zinc',
    });
    assert.deepEqual(
      [...root.querySelectorAll('.manager-essence-row')].map((row) => row.dataset.essenceId),
      ['aether'],
      'the chosen member is absent from the rendered rows'
    );
    assert.deepEqual(selected, [], 'a valid hidden choice is not replaced');
  });

  it('waits for an adopted member and never selects an all-world-only row', async () => {
    const selected = [];
    const root = await harness.mount(
      props([], { scope: WORLD_ONLY_SCOPE, onSelectEssence: (id) => selected.push(id) })
    );
    root.querySelector('[data-essence-membership-option="all"] input').click();
    flushSync();
    assert.equal(root.querySelectorAll('.manager-essence-row').length, 2);
    assert.deepEqual(selected, [], 'unadopted world rows do not populate the rules inspector');

    await harness.setProps({ essenceCards: [PLAIN_ENABLED] });
    assert.deepEqual(selected, ['water'], 'late member data selects once when it becomes eligible');
  });
});

describe('EssenceBrowserView sort', () => {
  it('names the converted sort trigger and orders the rows by the key it chooses', async () => {
    // Aether is used by two components and Water by none, so the usage order inverts the name order.
    const root = await harness.mount(props([CONFIGURED_DISABLED, PLAIN_ENABLED]));
    const SORT = '[data-essence-sort]';
    const rows = () =>
      [...root.querySelectorAll(':scope .manager-essence-row')].map((row) => row.dataset.essenceId);

    assert.equal(assertSelectHasResolvedName(root, SORT), localized(`${ESSENCE}.SortLabel`));
    assert.equal(root.querySelector(SORT).getAttribute('data-select-size'), 'toolbar');
    assert.ok(
      openSelectPanel(root, SORT).classList.contains('fabricate-select-popover-ticked'),
      'the sort keys are cousins, so the list keeps its tick column'
    );
    assert.deepEqual(selectOptionValues(root, SORT), ['name', 'status', 'components', 'recipes']);

    assert.deepEqual(rows(), ['aether', 'water'], 'by name');
    chooseSelectOption(root, SORT, 'components');
    assert.deepEqual(rows(), ['water', 'aether'], 'by component usage, none before two');
    chooseSelectOption(root, SORT, 'name');
    assert.deepEqual(rows(), ['aether', 'water'], 'and back by name');
  });
});
