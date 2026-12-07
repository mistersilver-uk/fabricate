/** Shared fixtures for the `PickerRow` matrix suite: module closure, surfaces, catalogue and drivers. */
import assert from 'node:assert/strict';

import { createRawSnippet } from 'svelte';

import { INGREDIENT_KINDS } from '../../src/ui/svelte/components/pickerRowKinds.js';

import { LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import {
  KIND_MENU_COMPILED_MODULES,
  KIND_MENU_RAW_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  TYPEAHEAD_RUNE_MODULES,
} from './svelte-component-harness.js';

/** The module closure `createMountedComponentHarness` needs to mount the row. */
export const PICKER_ROW_MODULES = Object.freeze({
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...KIND_MENU_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/components/pickerRowKinds.js',
    'src/ui/svelte/util/announceAfterFocus.js',
    // Surplus: nothing this tree renders imports the copy module.
    'src/systems/characterModifierPrerequisiteCopy.js',
    'src/systems/characterPrerequisites.js',
    'src/utils/scalars.js',
  ],
  runeModules: TYPEAHEAD_RUNE_MODULES,
  compiledModules: [
    ...SELECT_COMPILED_MODULES,
    ...KIND_MENU_COMPILED_MODULES,
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/components/RollDataExpressionInput.svelte',
    'src/ui/svelte/components/PickerRowAmount.svelte',
    'src/ui/svelte/components/PickerRowNameField.svelte',
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/PickerRowRewardBody.svelte',
    'src/ui/svelte/components/PickerRow.svelte',
  ],
  componentPath: 'src/ui/svelte/components/PickerRow.svelte',
});

/** The recipe editor's copy namespace, and each kind's one-word name under it. */
export const R = 'FABRICATE.Admin.Manager.Recipe';
export const KIND_WORD = Object.freeze({
  component: `${R}.ComponentTypeLabel`,
  tags: `${R}.TagTypeLabel`,
  essence: `${R}.EssenceTypeLabel`,
  currency: `${R}.CurrencyTypeLabel`,
  knowledge: `${R}.KnowledgeTypeLabel`,
});

/**
 * What each authoring surface passes the row. Recipe ingredients and tool repair offer every match
 * type and the `or…` kind menu (`allowAny`); a recipe result offers the three result kinds, and a
 * gathering or salvage result `component` alone, each with a rolled amount; a progressive stage
 * draws neither an amount nor a remove, and puts its own controls in `trailing`.
 */
export const SURFACES = Object.freeze({
  'recipe ingredient': { kinds: [...INGREDIENT_KINDS], allowAny: true },
  'tool repair': { kinds: [...INGREDIENT_KINDS], allowAny: true },
  'recipe result': { kinds: ['component', 'currency', 'knowledge'], rollable: true, reward: true },
  'gathering task result': { kinds: ['component'], rollable: true },
  'salvage result': { kinds: ['component'], rollable: true },
  'progressive stage': { kinds: ['component'], amount: false, removable: false, trailing: true },
});

export const CATALOGUE = Object.freeze({
  component: [
    { id: 'c-iron', label: 'Iron ingot', icon: 'fas fa-cube', img: 'icons/iron.webp' },
    { id: 'c-coal', label: 'Coal', icon: 'fas fa-cube' },
  ],
  tags: [
    { id: 'herb', label: 'herb', icon: 'fas fa-tag' },
    { id: 'rare', label: 'rare', icon: 'fas fa-tag' },
  ],
  essence: [
    { id: 'e-fire', label: 'Fire', icon: 'fas fa-fire', offered: true },
    { id: 'e-life', label: 'Life', icon: 'fas fa-flask-vial', offered: false },
  ],
  currency: [{ id: 'gp', label: 'Gold', icon: 'fa-solid fa-coins' }],
  knowledge: [{ id: 'r-sword', label: 'Forge Sword', icon: 'fa-solid fa-book-open' }],
});
export const EMPTY_CATALOGUE = Object.freeze({
  component: [],
  tags: [],
  essence: [],
  currency: [],
  knowledge: [],
});

/** A catalogue entry's label, looked up by kind and id. */
export const labelOf = (kind, id) => CATALOGUE[kind].find((entry) => entry.id === id).label;

/** The suggestion each kind's cell chooses, and the search that finds it. */
const pick = (kind, id, query) => ({ id, label: labelOf(kind, id), query });
export const PICK = Object.freeze({
  component: pick('component', 'c-coal', 'coa'),
  essence: pick('essence', 'e-fire', 'fir'),
  currency: pick('currency', 'gp', 'gol'),
  knowledge: pick('knowledge', 'r-sword', 'swo'),
});

/** The kinds whose result amount may be rolled, and the one that draws no amount at all. */
export const ROLLED_KINDS = new Set(['component', 'currency']);
export const hasAmount = (config, kind) => config.amount !== false && kind !== 'knowledge';
export const AMOUNT_HOOK = Object.freeze({
  component: 'data-recipe-option-quantity',
  tags: 'data-recipe-option-quantity',
  essence: 'data-recipe-essence-amount',
  currency: 'data-recipe-currency-amount',
});

export const TOGGLE = '[data-recipe-option-amount-mode]';
export const FORMULA = '[data-recipe-option-formula]';
export const KIND_TRIGGER = '.fabricate-select-trigger[data-recipe-option-kind]';
export const CONVERT = '.manager-recipe-or-trigger';

export const unnamed = (kind) => ({ kind, id: '', tags: [], tagMatch: 'any', quantity: 1 });
const snippet = (html) => createRawSnippet(() => ({ render: () => html }));
const TRAILING = snippet('<span data-test-trailing>DC 12</span>');

export const settle = () => new Promise((done) => setTimeout(done, 0));

/** `mountRow(config, value, extra)` over `harness`: the row as a surface mounts it, controlled. */
export function rowMounter(harness) {
  return async function mountRow(config, value, extra = {}) {
    const changes = [];
    const removes = [];
    const target = await harness.mount({
      value,
      kinds: config.kinds,
      catalogue: CATALOGUE,
      rollable: config.rollable === true,
      amount: config.amount === false ? false : {},
      removable: config.removable !== false,
      allowAny: config.allowAny === true,
      reward: config.reward === true,
      trailing: config.trailing ? TRAILING : null,
      onChange: (...args) => {
        changes.push(args);
      },
      onRemove: (...args) => {
        removes.push(args);
      },
      ...extra,
    });
    /** The one value the row forwarded since the last call, applied back as its `value` prop. */
    async function applied(label) {
      assert.equal(
        changes.length,
        1,
        `${label}: expected exactly one onChange, saw ${changes.length}`
      );
      const [args] = changes;
      changes.length = 0;
      assert.equal(args.length, 1, `${label}: onChange takes the next value and nothing else`);
      await harness.setProps({ value: args[0] });
      return args[0];
    }
    return { target, changes, removes, applied };
  };
}

export async function type(field, text) {
  field.focus();
  field.value = text;
  field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
  await settle();
}

export async function click(node) {
  node.click();
  await settle();
}

export const radio = (target, mode) =>
  target.querySelector(`[data-recipe-option-amount-mode="${mode}"] input`);
export const tagMatchRadio = (target, mode) =>
  target.querySelector(`[data-recipe-tag-match="${mode}"]`).querySelector('input');

/** Open a tag row's `+ Tag` adder and return its portaled panel. */
export async function openTagAdder(target) {
  await click(target.querySelector('[data-recipe-add-tag]'));
  return target.ownerDocument.querySelector('.fabricate-picker-popover');
}
export const tagOptions = (panel) => [...panel.querySelectorAll('[role="option"]')];
export const tagOption = (panel, tag) => tagOptions(panel).find((node) => node.title === `#${tag}`);
export const optionText = (node) => node.textContent.replaceAll(/\s+/gu, ' ').trim();
/** An option's announced selection, and whether it draws the held check. */
export const heldState = (node) => [
  node.getAttribute('aria-selected'),
  Boolean(node.querySelector('.manager-travel-option-marker.fa-check')),
];
