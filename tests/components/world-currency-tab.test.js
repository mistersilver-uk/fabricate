import { describe, it, before, after, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import {
  assertSelectHasResolvedName,
  chooseSelectOption,
  closeSelectPanel,
  selectOptionLabels,
  selectOptionValues,
} from '../helpers/select-control.js';
import { assertNoElement } from '../helpers/svelte-dom.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  APP_LOCALIZER_RAW_MODULES,
  FOUNDRY_BRIDGE_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installMacroHooks } from '../helpers/macroHooksFake.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const currencyCopy = (name) => localized(`FABRICATE.Admin.Manager.CurrencyUnits.${name}`);

/** World > Currency, mounted on its own. */
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-world-currency-tab-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/labelInName.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
    'src/ui/svelte/util/foundryIconCatalogue.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    ...APP_LOCALIZER_RAW_MODULES,
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/model/macroReference.js'
  ],
  compiledModules: [
    // The app's one select and its whole compiled closure, spread rather than copied.
    ...SELECT_COMPILED_MODULES,
    // A `.svelte` the tree renders but the harness omits HANGS the suite (# cancelled) rather
    // than failing it, so every one is named.
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/IconPicker.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    'src/ui/svelte/components/Field.svelte',
    // The manager's labelled push-button, which the currency card header and each unit render.
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/apps/manager/world/WorldCurrencyTab.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/manager/world/WorldCurrencyTab.svelte'
});

function flushRender() {
  return new Promise((resolveTick) => setTimeout(resolveTick, 0));
}

function clickEvent() {
  return new globalThis.window.Event('click', { bubbles: true });
}

const UNITS = Object.freeze([
  { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [] },
  { id: 'sp', label: 'Silver', abbreviation: 'sp', actorPath: 'system.currency.sp', contains: [] }
]);

/**
 * The same ladder with gold broken down, which is what the sub-unit controls need.
 * Copper is the third rung: the Add sub-unit builder renders only while an eligible unit is left.
 */
const NESTED_UNITS = Object.freeze([
  {
    ...UNITS[0],
    denomination: 100,
    contains: [{ unitId: 'sp', amount: 10 }]
  },
  { ...UNITS[1], denomination: 10 },
  {
    id: 'cp',
    label: 'Copper',
    abbreviation: 'cp',
    actorPath: 'system.currency.cp',
    denomination: 1,
    contains: []
  }
]);

const PROVIDERS = Object.freeze([{ id: 'dnd5e-inventory', label: 'D&D 5e actor inventory' }]);

const hook = (root, selector) => root.querySelector(selector);

function assertHooks(root, selectors, present) {
  for (const selector of selectors) {
    assert.equal(Boolean(hook(root, selector)), present, `${selector} rendered=${present}`);
  }
}

/** Open one unit's editor, which is where the whole per-unit ladder lives. */
async function expandUnit(root, unitId) {
  hook(root, `[data-world-currency-unit-expand="${unitId}"]`).dispatchEvent(clickEvent());
  await flushRender();
  return root;
}

let restoreCopy;
before(async () => {
  await harness.setup();
  restoreCopy = installKeyedI18n();
});
after(() => {
  restoreCopy();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('World > Currency tab (mounted)', () => {
  it('renders the ladder with NO crafting system in hand', async () => {
    // The point of the move. The tab takes no system prop at all, and it is deliberately ungated:
    const root = await harness.mount({ currencyUnits: UNITS });

    assert.ok(root.querySelector('[data-world-currency-page]'), 'the page root renders');
    assert.ok(root.querySelector('[data-world-currency-units]'), 'the units card renders');
    assert.ok(root.querySelector('[data-world-currency-unit="gp"]'), 'gold renders');
    assert.ok(root.querySelector('[data-world-currency-unit="sp"]'), 'silver renders');
  });

  it('carries NO collapse toggle, because collapsing a whole route only blanks it', async () => {
    // On the Settings tab the chevron yielded space to the sibling cards below it. As a route
    // there is nothing to make room for, so the same control would hide the page and leave a
    // bare header row.
    const root = await harness.mount({ currencyUnits: UNITS });

    assertNoElement(
      root,
      '[data-section-collapse="currency"]',
      'the collapse chevron does not belong on a route that has no siblings'
    );
    assert.ok(
      root.querySelector('#manager-section-body-currency'),
      'and the body it used to hide renders unconditionally'
    );
  });

  it('gives the page a single section heading directly under the shell heading', async () => {
    // The shell renders <h1>World Currency</h1>.
    const root = await harness.mount({ currencyUnits: UNITS });
    const heading = root.querySelector('.manager-card-title');

    assert.equal(heading.tagName.toLowerCase(), 'h2');
  });

  it('renders an empty state instead of a bare card when no coins are authored yet', async () => {
    const root = await harness.mount({ currencyUnits: [] });

    assert.ok(root.querySelector('[data-world-currency-units]'), 'the card is still the page');
    assertNoElement(
      root,
      '[data-world-currency-unit]',
      'no unit rows should render for an empty ladder'
    );
  });

  it('disables Seed presets when the world ruleset has no preset bundle', async () => {
    const unsupported = await harness.mount({ currencyUnits: [], currencyPresetsSupported: false });
    const seedOff = unsupported.querySelector('[data-seed-currency-presets]');
    assert.equal(seedOff.textContent.trim(), currencyCopy('SeedPresets'));
    assert.equal(seedOff.disabled, true, 'Seed presets is disabled');
    assert.equal(seedOff.getAttribute('data-tooltip'), currencyCopy('SeedPresetsUnsupported'));

    harness.remount();
    const supported = await harness.mount({ currencyUnits: [], currencyPresetsSupported: true });
    const seedOn = supported.querySelector('[data-seed-currency-presets]');
    assert.equal(seedOn.disabled, false);
    assert.ok(!seedOn.hasAttribute('data-tooltip'), 'a supported world needs no explanation');
  });

  // ── The default actorProperty ladder ──
  it('offers the two header actions and writes them to the world seam', async () => {
    const calls = [];
    const root = await harness.mount({
      currencyUnits: UNITS,
      currencyPresetsSupported: true,
      onAddCurrencyUnit: async () => {
        calls.push('add');
        return null;
      },
      onSeedCurrencyPresets: async () => calls.push('seed')
    });

    assert.ok(hook(root, '.manager-currency-unit-card'), 'the ladder is one edit card');
    hook(root, '[data-add-currency-unit]').dispatchEvent(clickEvent());
    hook(root, '[data-seed-currency-presets]').dispatchEvent(clickEvent());
    await flushRender();

    assert.deepEqual(calls, ['add', 'seed']);
  });

  it('collapses a unit to a summary row and expands it into the sub-unit ladder', async () => {
    const root = await harness.mount({ currencyUnits: NESTED_UNITS });

    assert.ok(hook(root, '.manager-character-modifier-summary'), 'a closed unit is a summary row');
    assertHooks(root, ['.manager-currency-subunit-builder', '[data-world-currency-subunit]'], false);

    await expandUnit(root, 'gp');

    assertHooks(
      root,
      [
        '.manager-currency-subunit-builder',
        '.manager-currency-subunit-section',
        '[data-world-currency-subunit="sp"]',
        '.manager-currency-subunit-amount'
      ],
      true
    );
    assert.equal(
      root.querySelectorAll('[data-world-currency-subunit]').length,
      1,
      'one chip per contained unit, and none from any other branch'
    );
  });

  it('edits and removes a sub-unit through the world sub-unit actions', async () => {
    const updates = [];
    const deletes = [];
    const root = await harness.mount({
      currencyUnits: NESTED_UNITS,
      onUpdateCurrencySubUnit: async (...args) => updates.push(args),
      onDeleteCurrencySubUnit: async (...args) => deletes.push(args)
    });
    await expandUnit(root, 'gp');

    const amount = hook(root, '.manager-currency-subunit-amount');
    amount.value = '25';
    amount.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await flushRender();
    assert.deepEqual(updates, [['gp', 'sp', '25']], 'the amount edit names the pair it changes');

    hook(root, '[data-world-currency-subunit="sp"] [data-chip-remove]').dispatchEvent(
      clickEvent()
    );
    await flushRender();
    assert.deepEqual(deletes, [['gp', 'sp']], 'and removing the chip unlinks the same pair');
  });

  // ── The three peer spend strategies ──
  it('offers the three peer spend strategies and reports the chosen one', async () => {
    const chosen = [];
    const root = await harness.mount({
      currencyUnits: UNITS,
      onSetCurrencySpendStrategy: async (next) => chosen.push(next)
    });
    const strategy = '[data-world-currency-strategy-select]';

    assert.deepEqual(selectOptionValues(root, strategy), [
      'actorProperty',
      'actorInventory',
      'macro'
    ]);
    closeSelectPanel(root, strategy);
    chooseSelectOption(root, strategy, 'macro');
    await flushRender();

    assert.deepEqual(chosen, ['macro'], 'the shared Select hands the caller its own typed value');
    assertHooks(root, ['[data-world-currency-inventory-mode-select]'], false);
  });

  it('reflects the selected strategy in the one shared hint', async () => {
    const onProperty = await harness.mount({ currencyUnits: UNITS });
    const property = hook(onProperty, '[data-world-currency-strategy-hint]').textContent;

    harness.remount();
    const onMacro = await harness.mount({ currencyUnits: UNITS, currencySpendStrategy: 'macro' });

    assert.notEqual(
      hook(onMacro, '[data-world-currency-strategy-hint]').textContent.trim(),
      property.trim(),
      'the hint changes with the strategy rather than restating one fixed line'
    );
  });

  it('steers a provider-less world to macro without wiping its ladder', async () => {
    const root = await harness.mount({
      currencyUnits: UNITS,
      currencySpendStrategy: 'actorInventory',
      currencyProviderOptions: []
    });

    assertHooks(root, ['[data-world-currency-no-provider]', '[data-world-currency-unit="gp"]'], true);
    assertHooks(root, ['[data-world-currency-provider-select]'], false);
  });

  it('hands the provider the ladder, read-only, and takes the editing affordances away', async () => {
    const chosen = [];
    const root = await harness.mount({
      currencyUnits: NESTED_UNITS,
      currencySpendStrategy: 'actorInventory',
      currencyProviderId: 'dnd5e-inventory',
      currencyProviderOptions: PROVIDERS,
      onSetCurrencyProvider: async (next) => chosen.push(next)
    });

    assertHooks(
      root,
      [
        '[data-world-currency-provider-managed]',
        '.manager-currency-provider-managed-callout',
        '.manager-currency-provider-managed-summary',
        '.manager-currency-readonly-fields',
        '[data-world-currency-readonly-label]',
        '[data-world-currency-abbreviation]',
        '[data-world-currency-denomination]'
      ],
      true
    );
    assertHooks(
      root,
      [
        '[data-add-currency-unit]',
        '[data-seed-currency-presets]',
        '[data-world-currency-subunit]',
        '[data-world-currency-unit-expand="gp"]'
      ],
      false
    );

    chooseSelectOption(root, '[data-world-currency-provider-select]', 'dnd5e-inventory');
    await flushRender();
    assert.deepEqual(chosen, ['dnd5e-inventory']);
  });

  // ── Macro mode: three zones, one row, and no ladder arithmetic ──
  it('draws the three macro zones side by side, each named for its own field', async () => {
    const root = await harness.mount({ currencyUnits: UNITS, currencySpendStrategy: 'macro' });

    const zones = root.querySelector('[data-world-currency-macros]');
    assert.ok(zones, 'the macro card renders');
    assert.equal(zones.classList.contains('manager-currency-macro-zones'), true);
    assert.equal(zones.classList.contains('manager-currency-macro-row'), true, 'in a single row');

    const empty = [...root.querySelectorAll('[data-world-currency-macro-dropzone]')];
    assert.ok(empty.length >= 3, `three macro fields draw a zone each (found ${empty.length})`);
    for (const zone of empty) {
      assert.equal(zone.classList.contains('manager-component-source-drop-zone'), true);
    }
    const names = empty.map((zone) => zone.getAttribute('aria-label'));
    assert.equal(new Set(names).size, names.length, `each zone is named for its field: ${names}`);
  });

  it('unlinks a linked macro from the zone that carries it', async () => {
    const cleared = [];
    const root = await harness.mount({
      currencyUnits: UNITS,
      currencySpendStrategy: 'macro',
      currencyMacros: { canAfford: 'Macro.abc', increment: '', decrement: '', balance: '' },
      onClearCurrencyMacro: async (key) => cleared.push(key)
    });

    const linked = hook(root, '[data-world-currency-macro="canAfford"]');
    assert.ok(linked, 'a linked macro replaces its drop zone');
    linked.querySelector('button').dispatchEvent(clickEvent());
    await flushRender();

    assert.deepEqual(cleared, ['canAfford'], 'unlinking names the field it clears');
  });

  it('replaces the per-unit breakdown with a conversion note under the macro strategy', async () => {
    const root = await harness.mount({
      currencyUnits: NESTED_UNITS,
      currencySpendStrategy: 'macro'
    });
    await expandUnit(root, 'gp');

    assertHooks(root, ['[data-world-currency-unit-macro-note]'], true);
    assertHooks(
      root,
      [
        '.manager-currency-subunit-section',
        '.manager-currency-subunit-builder',
        '[data-world-currency-subunit]'
      ],
      false
    );
  });

  it('announces a reorder through its OWN polite live region', async () => {
    // The chevrons reflow the list, so to a screen-reader user the move is only observable through
    // this region. It travelled with the list rather than staying behind on the Settings tab.
    const calls = [];
    const root = await harness.mount({
      currencyUnits: UNITS,
      onReorderCurrencyUnit: async (fromIndex, toIndex) => { calls.push([fromIndex, toIndex]); }
    });

    const announcement = root.querySelector('[data-list-reorder-announcement]');
    assert.ok(announcement, 'the tab carries its own announcement region');
    assert.equal(announcement.getAttribute('aria-live'), 'polite');
    assert.equal(announcement.textContent.trim(), '', 'silent until something moves');

    root.querySelector('[data-move-currency-up="sp"]').dispatchEvent(clickEvent());
    await flushRender();

    assert.deepEqual(calls, [[1, 0]], 'the reorder op fires with (index, index-1)');
    const text = announcement.textContent;
    assert.ok(text.includes('Silver'), `the moved unit is named: ${text}`);
    assert.ok(text.includes('1'), `its new position is stated: ${text}`);
  });

  it('disables the chevron that would move a unit off either end of the ladder', async () => {
    const root = await harness.mount({ currencyUnits: UNITS });

    assert.equal(root.querySelector('[data-move-currency-up="gp"]').disabled, true);
    assert.equal(root.querySelector('[data-move-currency-down="sp"]').disabled, true);
    assert.equal(root.querySelector('[data-move-currency-down="gp"]').disabled, false);
    assert.equal(root.querySelector('[data-move-currency-up="sp"]').disabled, false);
  });

  /** The world profile's validation report. */
  it('renders the validation errors, each one, where the ladder is authored', async () => {
    const root = await harness.mount({
      currencyUnits: UNITS,
      currencyValidationErrors: [
        'Currency unit "Gold" is missing an actor data path.',
        'Currency unit "Silver" is missing an actor data path.'
      ]
    });

    const note = root.querySelector('[data-world-currency-validation-note]');
    assert.ok(note, 'the report renders');
    const errors = [...root.querySelectorAll('[data-world-currency-validation-error]')].map(
      (item) => item.textContent.trim()
    );
    assert.deepEqual(errors, [
      'Currency unit "Gold" is missing an actor data path.',
      'Currency unit "Silver" is missing an actor data path.'
    ]);
  });

  it('renders a repeated validator message rather than throwing on it', async () => {
    // The list is keyed on the INDEX.
    const repeated = 'Currency unit "Gold" is missing an actor data path.';
    const root = await harness.mount({
      currencyUnits: UNITS,
      currencyValidationErrors: [repeated, repeated]
    });

    const errors = [...root.querySelectorAll('[data-world-currency-validation-error]')].map(
      (item) => item.textContent.trim()
    );
    assert.deepEqual(errors, [repeated, repeated], 'both rows render, and neither one throws');
  });

  it('keeps the live region in the DOM while it has nothing to say', async () => {
    // The whole point of the wrapper. A live region inserted in the same tick as its content is
    // not announced, so rendering the element that carries `aria-live` conditionally would
    // announce nothing at the one moment that matters — the strategy switch that breaks the
    // currency profile. The region outlives its content; only the note inside it comes and goes.
    const healthy = await harness.mount({ currencyUnits: UNITS, currencyValidationErrors: [] });

    const region = healthy.querySelector('[data-world-currency-validation]');
    assert.ok(region, 'the region is present with no errors to report');
    assert.equal(region.getAttribute('role'), 'status');
    assert.equal(region.getAttribute('aria-live'), 'polite');
    assertNoElement(
      healthy,
      '[data-world-currency-validation-note]',
      'but it says nothing while the currency profile is sound'
    );

    harness.remount();
    const broken = await harness.mount({
      currencyUnits: UNITS,
      currencyValidationErrors: ['Currency unit "Gold" is missing an actor data path.']
    });
    const spoken = broken.querySelector('[data-world-currency-validation]');
    assert.ok(
      spoken.querySelector('[data-world-currency-validation-note]'),
      'and the note appears INSIDE the region rather than beside it'
    );
  });

  it('hides the silent region with the shipped visually-hidden utility, not a margin hack', async () => {
    // A permanently mounted live region has to be a REAL hidden element while it is silent.
    const silent = await harness.mount({ currencyUnits: UNITS, currencyValidationErrors: [] });
    const hidden = silent.querySelector('[data-world-currency-validation]');
    assert.equal(
      hidden.classList.contains('visually-hidden'),
      true,
      'the silent region is hidden, not collapsed by a negative margin'
    );

    harness.remount();
    const speaking = await harness.mount({
      currencyUnits: UNITS,
      currencyValidationErrors: ['Currency unit "Gold" is missing an actor data path.']
    });
    const shown = speaking.querySelector('[data-world-currency-validation]');
    assert.equal(
      shown.classList.contains('visually-hidden'),
      false,
      'and it becomes visible the moment it has something to report'
    );
  });

  it('says nothing at all to a GM who has authored no coins yet', async () => {
    // `validateCurrencyProfile([])` reports "No currency units are configured." — true, but not a
    // mistake. The route already greets a fresh world with a friendly empty state, and stacking an
    // error on top of it tells a new GM they are wrong for having done nothing yet.
    const root = await harness.mount({
      currencyUnits: [],
      currencyValidationErrors: ['No currency units are configured.']
    });

    assert.ok(
      root.querySelector('[data-world-currency-validation]'),
      'the region is still present, so a later report is still announceable'
    );
    assertNoElement(
      root,
      '[data-world-currency-validation-note]',
      'an empty currency profile is not an error the GM has made'
    );
  });

  it('wears the warning tone alone, never composed with the neutral callout class', async () => {
    // `manager-environment-comp-callout` is later in the sheet at equal specificity and overrides
    // the amber warning tone with a neutral accent. The sibling callouts on this page compose the
    // two deliberately; this one must not, because it is the only one that reports a fault.
    const root = await harness.mount({
      currencyUnits: UNITS,
      currencyValidationErrors: ['Currency unit "Gold" is missing an actor data path.']
    });

    const note = root.querySelector('[data-world-currency-validation-note]');
    assert.equal(note.classList.contains('manager-currency-subunit-warning'), true);
    assert.equal(
      note.classList.contains('manager-environment-comp-callout'),
      false,
      'composing the neutral callout class would repaint the warning as an accent'
    );
    assert.equal(note.getAttribute('role'), 'note');
  });
});

describe('WorldCurrencyTab validation copy', () => {
  let restoreValidationCopy;

  before(async () => {
    await harness.setup();
    restoreValidationCopy = installKeyedI18n();
  });
  after(() => {
    restoreValidationCopy();
    harness.teardown();
  });
  afterEach(harness.remount);

  const MACRO_ERRORS = [
    'A "can afford" currency macro is required for macro spending.',
    'A "decrement" currency macro is required for macro spending.'
  ];

  async function mountWithMacroErrors() {
    return harness.mount({ currencyUnits: UNITS, currencyValidationErrors: MACRO_ERRORS });
  }

  it('blames the currency, not the units, when no unit is at fault', async () => {
    const root = await mountWithMacroErrors();
    const copy = root.querySelector('.currency-validation-copy');

    assert.equal(
      copy.querySelector('strong').textContent.trim(),
      currencyCopy('ValidationTitle'),
      'the five units on this page are healthy; the missing macros are the fault'
    );
    assert.deepEqual(
      [...copy.querySelectorAll('li')].map((item) => item.textContent.trim()),
      MACRO_ERRORS
    );
  });

  it('points at the problems it actually sits below', async () => {
    const root = await mountWithMacroErrors();
    const copy = root.querySelector('.currency-validation-copy');

    assert.deepEqual(
      [...copy.children].map((child) => child.tagName),
      ['STRONG', 'UL', 'SPAN'],
      'the list is between the title and the hint, so "listed above" is literally true'
    );
    assert.equal(copy.querySelector('span').textContent.trim(), currencyCopy('ValidationHint'));
  });

  // A keyed read with a fallback of its own; the fallback's wording is the source's business.
  it('reads its validation copy through shipped keys, each with a fallback', () => {
    const source = readFileSync(
      resolve(repoRoot, 'src/ui/svelte/apps/manager/world/WorldCurrencyTab.svelte'),
      'utf8'
    );
    const lang = JSON.parse(readFileSync(resolve(repoRoot, 'lang/en.json'), 'utf8'));
    const shipped = lang.FABRICATE.Admin.Manager.CurrencyUnits;

    for (const leaf of ['ValidationTitle', 'ValidationHint']) {
      const key = `FABRICATE.Admin.Manager.CurrencyUnits.${leaf}`;
      const pattern = new RegExp(
        `text\\(\\s*'${key.replace(/\./g, '\\.')}',\\s*("(?:[^"\\\\]|\\\\.)*")\\s*\\)`
      );
      const found = source.match(pattern);
      assert.ok(found, `${leaf} must be read through its key with a string fallback`);
      assert.equal(typeof shipped[leaf], 'string', `lang/en.json ships ${leaf}`);
      assert.ok(JSON.parse(found[1]).trim() !== '', `the ${leaf} fallback is not empty`);
    }
  });

  it('names both converted currency controls by their captions, and keeps their option lists', async () => {
    // The provider control's caption and hint ride the select primitive's own `label=`/`hint=`
    // form, and the strategy control sits in `Field as="div"`.
    const root = await harness.mount({
      currencyUnits: UNITS,
      currencySpendStrategy: 'actorInventory',
      currencyProviderId: 'dnd5e-inventory',
      currencyProviderOptions: [
        { id: 'dnd5e-inventory', label: 'D&D 5e actor inventory currency' },
        { id: 'pf2e-inventory', label: 'Pathfinder 2e actor inventory currency' },
      ],
    });

    const provider = '[data-world-currency-provider-select]';
    assert.deepEqual(selectOptionValues(root, provider), ['dnd5e-inventory', 'pf2e-inventory']);
    assert.deepEqual(selectOptionLabels(root, provider), [
      'D&D 5e actor inventory currency',
      'Pathfinder 2e actor inventory currency',
    ]);
    closeSelectPanel(root, provider);

    // BOTH NAMES NARROWED, DELIBERATELY.
    assert.equal(assertSelectHasResolvedName(root, provider), currencyCopy('Provider'));
    assert.equal(
      assertSelectHasResolvedName(root, '[data-world-currency-strategy-select]'),
      currencyCopy('SpendStrategy')
    );

    // The provider's hint is the primitive's own note line.
    assert.ok(
      root.querySelector(provider).closest('.fabricate-field').querySelector('.fabricate-select-note'),
      'the provider hint renders through `hint=`, under the control'
    );
    assert.ok(
      root.querySelector('[data-world-currency-strategy-hint]'),
      'and the strategy hint stays the caller`s own hooked element'
    );
    // AND BOTH HINTS ARE ANNOUNCED, not merely drawn. Each control lost its `<label>`
    // containment, which is what used to fold the hint into the announced name — narrowing the
    // name was the right repair, but it left two hints on screen that nothing read. The provider
    // rides the primitive's own note through `hint=`; the strategy's is the caller's `<small>`,
    // drawn here because its copy changes with the chosen strategy, and reached through
    // `ariaDescribedBy`. Both are resolved to their rendered TEXT, because a pointer at a missing
    // element is exactly the failure this clause exists to catch.
    for (const [selector, expected] of [
      [provider, currencyCopy('ProviderHint')],
      ['[data-world-currency-strategy-select]', currencyCopy('SpendStrategyActorInventoryHint')],
    ]) {
      const describedBy = root.querySelector(selector).getAttribute('aria-describedby');
      assert.ok(Boolean(describedBy), `${selector} describes itself by the hint beside it`);
      assert.equal(
        root.querySelector(`#${describedBy}`)?.textContent.trim(),
        expected,
        `${selector}'s aria-describedby resolves to the hint the GM can see`
      );
    }
    assert.equal(
      root
        .querySelector('[data-world-currency-strategy-select]')
        .getAttribute('aria-describedby'),
      root.querySelector('[data-world-currency-strategy-hint]').id,
      'and the strategy points at the caller`s own hooked element, not at a note the primitive ' +
        'would have drawn instead'
    );

    // BOTH TRIGGERS, because "either" is what the message claims and one of them was never
    // asked. The strategy is the demote-and-point site — the caller's own wrapper became a
    // `Field as="div"` — and the provider is the primitive's own labelled form, whose host this
    // change swapped inside `Select.svelte`; a regression in either place is a caption that
    // forwards its click into a panel dismissed on `mousedown`.
    for (const trigger of [provider, '[data-world-currency-strategy-select]']) {
      assert.ok(
        !root.querySelector(trigger).closest('label'),
        `no \`<label>\` survives around ${trigger}`
      );
    }
  });
});

describe('World > Currency linked macro zones follow a rename (mounted)', () => {
  const FIELDS = ['canAfford', 'increment', 'decrement', 'balance'];
  const NO_LINKS = { canAfford: '', increment: '', decrement: '', balance: '' };
  let hooks;
  let docs;
  let asked;
  let previousFromUuid;

  const doc = (uuid, name, img = `${name}.png`) => ({ uuid, name, img });
  const links = (extra) => ({ ...NO_LINKS, ...extra });
  const zone = (root, key) => root.querySelector(`[data-world-currency-macro="${key}"]`);
  const nameOf = (root, key) => zone(root, key).querySelector('.manager-environment-scene-name');
  const imgOf = (root, key) => zone(root, key).querySelector('img')?.getAttribute('src') ?? '';
  const isMissing = (root, key) =>
    Boolean(zone(root, key).querySelector('[data-world-currency-macro-missing]'));

  async function settle() {
    for (let index = 0; index < 6; index += 1) await Promise.resolve();
    await flushRender();
  }

  async function mountLinked(currencyMacros, extra = {}) {
    const calls = { set: [], clear: [] };
    const root = await harness.mount({
      currencyUnits: UNITS,
      currencySpendStrategy: 'macro',
      currencyMacros,
      onSetCurrencyMacro: async (...args) => {
        calls.set.push(args);
      },
      onClearCurrencyMacro: async (key) => {
        calls.clear.push(key);
      },
      ...extra
    });
    await settle();
    return { root, calls };
  }

  async function rename(uuid, changes) {
    docs.set(uuid, { ...docs.get(uuid), ...changes });
    globalThis.Hooks.callAll('updateMacro', docs.get(uuid), changes);
    await settle();
  }

  // This describe runs after the validation one has set the harness up afresh.
  let restoreMacroCopy;
  before(() => (restoreMacroCopy = installKeyedI18n()));
  after(() => restoreMacroCopy());
  beforeEach(() => {
    hooks = installMacroHooks();
    docs = new Map([
      ['Macro.a', doc('Macro.a', 'Alpha')],
      ['Macro.b', doc('Macro.b', 'Beta')],
      ['Macro.c', doc('Macro.c', 'Gamma')]
    ]);
    asked = [];
    previousFromUuid = globalThis.fromUuid;
    Object.assign(globalThis, { fromUuid: async (uuid) => {
      asked.push(uuid);
      return docs.get(uuid) ?? null;
    } });
  });

  afterEach(() => {
    hooks.restore();
    if (previousFromUuid) Object.assign(globalThis, { fromUuid: previousFromUuid });
    else delete globalThis.fromUuid;
  });

  it('shows the renamed macro, and an img-only update changes the thumbnail', async () => {
    const { root, calls } = await mountLinked(links({ canAfford: 'Macro.a' }));
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha');
    await rename('Macro.a', { name: 'Alpha 2' });
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha 2');
    assert.equal(imgOf(root, 'canAfford'), 'Alpha.png');
    await rename('Macro.a', { img: 'new.png' });
    assert.equal(imgOf(root, 'canAfford'), 'new.png');
    assert.deepEqual(calls, { set: [], clear: [] }, 'a rename writes and unlinks nothing');
  });

  it('reads a deleted macro as missing, and a late rename does not revive it', async () => {
    const { root, calls } = await mountLinked(links({ canAfford: 'Macro.a' }));
    const gone = docs.get('Macro.a');
    docs.delete('Macro.a');
    globalThis.Hooks.callAll('deleteMacro', gone);
    await settle();
    assert.ok(isMissing(root, 'canAfford'), 'a deleted macro reads missing');
    globalThis.Hooks.callAll('updateMacro', { ...gone, name: 'Late' }, { name: 'Late' });
    await settle();
    assert.ok(isMissing(root, 'canAfford'), 'still missing after a late rename');
    assert.ok(!zone(root, 'canAfford').textContent.includes('Alpha'));
    assert.ok(!zone(root, 'canAfford').textContent.includes('Late'));
    assert.deepEqual(calls.clear, [], 'a delete never auto-unlinks');
  });

  it('removes its subscriptions on unmount, so a later rename changes nothing', async () => {
    const { root } = await mountLinked(links({ canAfford: 'Macro.a' }));
    assert.equal(hooks.live(), 2);
    harness.remount();
    assert.equal(hooks.live(), 0);
    globalThis.Hooks.callAll('updateMacro', docs.get('Macro.a'), { name: 'Gone' });
    await settle();
    assert.ok(!root.textContent.includes('Gone'));
  });

  it('re-reads nothing for an unrelated prop edit or an equal-valued links object', async () => {
    const { root } = await mountLinked(links({ canAfford: 'Macro.a' }));
    assert.deepEqual(asked, ['Macro.a']);
    await harness.setProps({ currencyValidationErrors: ['x'] });
    await settle();
    await harness.setProps({ currencyMacros: links({ canAfford: 'Macro.a' }) });
    await settle();
    assert.deepEqual(asked, ['Macro.a'], 'no second read');
    assert.equal(hooks.live(), 2);
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha');
  });

  it('keeps "Macro unresolved" with no fromUuid, holding two subscriptions per linked field', async () => {
    delete globalThis.fromUuid;
    const { root } = await mountLinked(links({ canAfford: 'Macro.a' }));
    assert.ok(isMissing(root, 'canAfford'));
    assert.equal(
      zone(root, 'canAfford').querySelector('[data-world-currency-macro-missing]').textContent,
      currencyCopy('MacroMissing')
    );
    assert.equal(hooks.live(), 2);
  });

  it('never shows the old macro name or icon under a relinked uuid', async () => {
    const { root } = await mountLinked(links({ canAfford: 'Macro.a', increment: 'Macro.b' }));
    let release;
    Object.assign(globalThis, { fromUuid: (uuid) =>
      new Promise((done) => {
        if (uuid === 'Macro.c') release = () => done(docs.get(uuid));
        else done(docs.get(uuid) ?? null);
      }) });
    await harness.setProps({ currencyMacros: links({ canAfford: 'Macro.c', increment: 'Macro.b' }) });
    await settle();
    const pending = zone(root, 'canAfford');
    assert.ok(!pending.textContent.includes('Alpha'), 'the old name is gone while the new read waits');
    assert.ok(!pending.querySelector('img'), 'and so is the old icon');
    assert.equal(nameOf(root, 'increment').textContent.trim(), 'Beta', 'the other field keeps its name');
    release();
    await settle();
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Gamma');
    assert.equal(imgOf(root, 'canAfford'), 'Gamma.png');
    for (const key of ['canAfford', 'increment']) {
      assert.notEqual(nameOf(root, key).textContent.trim(), docs.get('Macro.c').uuid);
      assert.ok(!nameOf(root, key).textContent.includes('Macro.'), 'no zone prints a uuid');
    }
  });

  it('keeps the new name through an unrelated edit and linking a second field', async () => {
    const { root } = await mountLinked(links({ canAfford: 'Macro.a' }));
    await rename('Macro.a', { name: 'Alpha 2' });
    await harness.setProps({ currencyValidationErrors: ['x'] });
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha 2');
    await settle();
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha 2');
    const held = [];
    Object.assign(globalThis, { fromUuid: (uuid) => new Promise((done) => {
      held.push(() => done(docs.get(uuid)));
    }) });
    await harness.setProps({ currencyMacros: links({ canAfford: 'Macro.a', increment: 'Macro.b' }) });
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha 2', 'kept while reads wait');
    for (const release of held) release();
    await settle();
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha 2', 'settled');
    assert.equal(nameOf(root, 'increment').textContent.trim(), 'Beta');
  });

  it('holds two subscriptions per linked field, shared uuids included, and drops all on unmount', async () => {
    await mountLinked(links({ canAfford: 'Macro.a', increment: 'Macro.b', decrement: 'Macro.c', balance: 'Macro.a' }));
    assert.equal(hooks.live(), FIELDS.length * 2);
    assert.equal(hooks.live('updateMacro'), 4);
    harness.remount();
    assert.equal(hooks.live(), 0);
  });
});
