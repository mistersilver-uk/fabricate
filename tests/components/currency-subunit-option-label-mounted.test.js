import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import {
  APP_LOCALIZER_RAW_MODULES,
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { assertSelectHasResolvedName, openSelectPanel } from '../helpers/select-control.js';
import {
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

// The sub-unit builder <select> renders each eligible unit as its label plus a
// parenthetical abbreviation. Regression guard: a unit whose abbreviation is
// unauthored (normalized to '' by the normalizer) must render its LABEL ONLY —
// never the raw generated unit id, and never an empty " ()" parenthetical. The
// label-building lives inline in the SystemEditView template, so this is asserted
// through a real mount.
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-currency-subunit-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/labelInName.js',
    'src/ui/model/macroReference.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
    'src/ui/svelte/util/foundryIconCatalogue.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    ...APP_LOCALIZER_RAW_MODULES,
    'src/ui/svelte/util/overlayHost.js'
  ],
  compiledModules: [
    // THE APP'S ONE SELECT AND ITS WHOLE COMPILED CLOSURE, spread rather than copied.
    ...SELECT_COMPILED_MODULES,
    // The manager's ONE chip. A `.svelte` the tree renders but the
    // harness omits HANGS the suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/Chip.svelte',
    // The shared no-state primitive. Same rule, same consequence.
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/IconPicker.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    'src/ui/svelte/components/Field.svelte',
    // THE manager's labelled push-button. The currency card header and each expanded unit render it.
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/apps/manager/world/WorldCurrencyMacros.svelte',
    'src/ui/svelte/apps/manager/world/WorldCurrencyTab.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/manager/world/WorldCurrencyTab.svelte'
});

// Let Svelte's scheduler flush DOM updates triggered by an event handler.
function flushRender() {
  return new Promise((resolveTick) => setTimeout(resolveTick, 0));
}

const GOLD_ID = 'gold-unit-id';
const COPPER_ID = 'K9grZcOMgO9Xbm41';

// Two contains-less units: gold carries an authored abbreviation.
const CURRENCY_UNITS = Object.freeze([
  { id: GOLD_ID, label: 'Gold', abbreviation: 'gp', actorPath: '', contains: [] },
  { id: COPPER_ID, label: 'Copper', abbreviation: '', actorPath: '', contains: [] }
]);

function expandUnit(root, unitId) {
  const row = root.querySelector(`[data-world-currency-unit="${unitId}"]`);
  assert.ok(row, `currency row for ${unitId} exists`);
  // Target the Edit control by its accessible name.
  const editButton = row.querySelector(
    `.manager-character-modifier-summary [aria-label="${rendered('FABRICATE.Admin.Manager.CurrencyUnits.Edit')}"]`
  );
  assert.ok(editButton, `edit button for ${unitId} exists`);
  editButton.dispatchEvent(new globalThis.window.Event('click', { bubbles: true }));
}

/**
 * The rows the expanded unit's sub-unit builder OFFERS, read from its open panel.
 *
 * @param {HTMLElement} root The harness mount target, which is the portal host.
 * @param {string} unitId The expanded currency unit.
 * @returns {Array<{value: string, text: string}>} The offered rows, in rendered order.
 */
function subUnitOptionTexts(root, unitId) {
  const trigger = `[data-world-currency-unit="${unitId}"] .manager-currency-subunit-builder .fabricate-select-trigger`;
  assert.ok(root.querySelector(trigger), `sub-unit builder control for ${unitId} exists`);
  // THE NAME, pinned against its pre-conversion value. The wrapper this control sat in was a
  // `<Field as="label">` whose containment named it "Add sub-unit"; the primitive's own labelled
  // form now renders that caption and points the trigger at it, so the announced name is the
  // same string reached a different way.
  assert.equal(
    assertSelectHasResolvedName(root, trigger),
    rendered('FABRICATE.Admin.Manager.CurrencyUnits.AddSubUnit')
  );
  const panel = openSelectPanel(root, trigger);
  return [...panel.querySelectorAll('[role="option"]')].map((row) => ({
    value: row.getAttribute('data-popover-option') ?? '',
    text: row.textContent.replaceAll(/\s+/gu, ' ').trim()
  }));
}

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  return harness.teardown();
});
afterEach(() => harness.remount());

describe('currency sub-unit option label (mounted)', () => {
  it('renders an unauthored-abbreviation unit as its label only — no parenthetical, no id', async () => {
    const root = await harness.mount({ currencyUnits: CURRENCY_UNITS });

    // Expand gold; its sub-unit builder offers copper, whose abbreviation is empty.
    expandUnit(root, GOLD_ID);
    await flushRender();

    const options = subUnitOptionTexts(root, GOLD_ID);
    const copper = options.find((option) => option.value === COPPER_ID);
    assert.ok(copper, 'copper is an eligible sub-unit of gold');
    assert.equal(copper.text, CURRENCY_UNITS[1].label, 'label only, no empty parenthetical');
    assert.ok(!copper.text.includes('('), 'no opening parenthesis');
    assert.ok(!copper.text.includes(')'), 'no closing parenthesis');
    assert.ok(!copper.text.includes(COPPER_ID), 'the raw generated unit id never leaks');
  });

  it('still renders an authored abbreviation as "Label (abbr)"', async () => {
    const root = await harness.mount({ currencyUnits: CURRENCY_UNITS });

    // Expand copper; its sub-unit builder offers gold, whose abbreviation is authored.
    expandUnit(root, COPPER_ID);
    await flushRender();

    const options = subUnitOptionTexts(root, COPPER_ID);
    const gold = options.find((option) => option.value === GOLD_ID);
    assert.ok(gold, 'gold is an eligible sub-unit of copper');
    assert.equal(gold.text, `${CURRENCY_UNITS[0].label} (${CURRENCY_UNITS[0].abbreviation})`, 'authored abbreviation renders unchanged');
  });
});
