// ratchet-exempt(file-size): the matrix keeps the shared surfaces, so the Tools tab's `tool` kind needs one filter line here
/**
 * `PickerRow` over the matrix of authoring surfaces and kinds. The matrix is derived
 * from `SURFACES`, the offered-kind table; a reachable cell acts on the row and reads both the
 * forwarded `onChange` arguments and the DOM, and an unreachable one is asserted absent.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createRawSnippet } from 'svelte';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import {
  INGREDIENT_KINDS,
  KIND_ORDER,
  fromValue,
  kindMeta,
  toValue,
} from '../../src/ui/svelte/components/pickerRowKinds.js';
import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import {
  chooseSelectOption,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';
import {
  createMountedComponentHarness,
  KIND_MENU_COMPILED_MODULES,
  KIND_MENU_RAW_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  TYPEAHEAD_RUNE_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-row-',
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

/**
 * What each authoring surface passes the row. Recipe ingredients and tool repair offer every match
 * type and the `or…` kind menu (`allowAny`); a recipe result offers the three result kinds, and a
 * gathering or salvage result `component` alone, each with a rolled amount; a progressive stage
 * draws neither an amount nor a remove, and puts its own controls in `trailing`.
 */
/** The Tools tab's `tool` kind has one surface of its own, so the matrix of shared surfaces leaves it out. */
const MATRIX_KINDS = KIND_ORDER.filter((kind) => kind !== 'tool');

const SURFACES = Object.freeze({
  'recipe ingredient': { kinds: [...INGREDIENT_KINDS], allowAny: true },
  'tool repair': { kinds: [...INGREDIENT_KINDS], allowAny: true },
  'recipe result': { kinds: ['component', 'currency', 'knowledge'], rollable: true, reward: true },
  'gathering task result': { kinds: ['component'], rollable: true },
  'salvage result': { kinds: ['component'], rollable: true },
  'progressive stage': { kinds: ['component'], amount: false, removable: false, trailing: true },
});

/** Every surface against every kind, split by whether the surface offers the kind. */
const CELLS = Object.entries(SURFACES).flatMap(([surface, config]) =>
  MATRIX_KINDS.map((kind) => ({ surface, kind, config, reachable: config.kinds.includes(kind) }))
);
const REACHABLE = CELLS.filter((cell) => cell.reachable);
const UNREACHABLE = CELLS.filter((cell) => !cell.reachable);

const CATALOGUE = Object.freeze({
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
const EMPTY_CATALOGUE = Object.freeze({
  component: [],
  tags: [],
  essence: [],
  currency: [],
  knowledge: [],
});

/** The suggestion each kind's cell chooses, and the search that finds it. */
const PICK = Object.freeze({
  component: { id: 'c-coal', label: 'Coal', query: 'coa' },
  essence: { id: 'e-fire', label: 'Fire', query: 'fir' },
  currency: { id: 'gp', label: 'Gold', query: 'gol' },
  knowledge: { id: 'r-sword', label: 'Forge Sword', query: 'swo' },
});

/** The kinds whose result amount may be rolled, and the one that draws no amount at all. */
const ROLLED_KINDS = new Set(['component', 'currency']);
const hasAmount = (config, kind) => config.amount !== false && kind !== 'knowledge';
const AMOUNT_HOOK = Object.freeze({
  component: 'data-recipe-option-quantity',
  tags: 'data-recipe-option-quantity',
  essence: 'data-recipe-essence-amount',
  currency: 'data-recipe-currency-amount',
});

const TOGGLE = '[data-recipe-option-amount-mode]';
const FORMULA = '[data-recipe-option-formula]';
const KIND_TRIGGER = '.fabricate-select-trigger[data-recipe-option-kind]';

const unnamed = (kind) => ({ kind, id: '', tags: [], tagMatch: 'any', quantity: 1 });
const snippet = (html) => createRawSnippet(() => ({ render: () => html }));
const CONVERT = '.manager-recipe-or-trigger';
const TRAILING = snippet('<span data-test-trailing>DC 12</span>');

const settle = () => new Promise((done) => setTimeout(done, 0));

/** Mount the row as `surface` would, controlled: every `onChange` is recorded and applied. */
async function mountRow(config, value, extra = {}) {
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
}

async function type(field, text) {
  field.focus();
  field.value = text;
  field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
  await settle();
}

async function click(node) {
  node.click();
  await settle();
}

const radio = (target, mode) =>
  target.querySelector(`[data-recipe-option-amount-mode="${mode}"] input`);
const tagMatchRadio = (target, mode) =>
  target.querySelector(`[data-recipe-tag-match="${mode}"]`).querySelector('input');

/** Open a tag row's `+ Tag` adder and return its portaled panel. */
async function openTagAdder(target) {
  await click(target.querySelector('[data-recipe-add-tag]'));
  return target.ownerDocument.querySelector('.fabricate-picker-popover');
}
const tagOptions = (panel) => [...panel.querySelectorAll('[role="option"]')];
const tagOption = (panel, tag) => tagOptions(panel).find((node) => node.title === `#${tag}`);
const optionText = (node) => node.textContent.replaceAll(/\s+/gu, ' ').trim();
/** An option's announced selection, and whether it draws the held check. */
const heldState = (node) => [
  node.getAttribute('aria-selected'),
  Boolean(node.querySelector('.manager-travel-option-marker.fa-check')),
];

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('PickerRow: the matrix is the offered-kind table', () => {
  it('derives a cell for every surface and kind, and both populations are non-empty', () => {
    assert.equal(CELLS.length, Object.keys(SURFACES).length * MATRIX_KINDS.length);
    assert.equal(REACHABLE.length, 14, 'two surfaces of four kinds, one of three and three of one');
    assert.equal(UNREACHABLE.length, 16, 'knowledge twice, two kinds once and four kinds thrice');
    assert.ok(
      UNREACHABLE.every((cell) => cell.kind !== 'component'),
      'component is offered on every surface'
    );
  });
});

describe('PickerRow: unreachable cells are absent', () => {
  for (const { surface, kind, config } of UNREACHABLE) {
    it(`${surface} × ${kind}: a stored row of that kind rolls only where its kind has a formula`, async () => {
      // The row lists its own kind always, so a stored row is the only way into this cell.
      const { target } = await mountRow(config, unnamed(kind), { rollable: true });
      const rolls = ROLLED_KINDS.has(kind) && hasAmount(config, kind);
      assert.equal(Boolean(target.querySelector(TOGGLE)), rolls, 'a component or currency rolls');
      assert.ok(!target.querySelector(FORMULA), 'and it opens on Fixed, with no expression field');
    });
  }

  for (const [surface, config] of Object.entries(SURFACES)) {
    it(`${surface}: the kind select offers the surface’s kinds and no other`, async () => {
      const { target } = await mountRow(config, unnamed('component'));
      assert.deepEqual(selectOptionValues(target, KIND_TRIGGER), config.kinds);
    });

    it(`${surface}: toggle, convert, amount and remove are drawn only where the table says`, async () => {
      for (const kind of config.kinds) {
        const { target } = await mountRow(config, unnamed(kind));
        const rollable = config.rollable === true && ROLLED_KINDS.has(kind);
        assert.equal(Boolean(target.querySelector(TOGGLE)), rollable, `${kind}: toggle`);
        assert.equal(
          Boolean(target.querySelector(CONVERT)),
          config.allowAny === true,
          `${kind}: convert`
        );
        assert.ok(
          !target.querySelector('.manager-recipe-option-divider'),
          `${kind}: no divider stands before the convert control`
        );
        assert.equal(
          Boolean(target.querySelector('[data-stepper-input]')),
          hasAmount(config, kind),
          `${kind}: amount`
        );
        assert.equal(
          Boolean(target.querySelector('[data-recipe-remove="alternative"]')),
          config.removable !== false,
          `${kind}: remove`
        );
        assert.equal(
          Boolean(target.querySelector('[data-test-trailing]')),
          config.trailing === true,
          `${kind}: trailing`
        );
        harness.remount();
      }
    });
  }
});

describe('PickerRow: every reachable cell acts', () => {
  for (const { surface, kind, config } of REACHABLE) {
    it(`${surface} × ${kind}: unnamed over an empty catalogue is the zero point`, async () => {
      const { target, changes } = await mountRow(config, unnamed(kind), {
        catalogue: EMPTY_CATALOGUE,
      });
      assert.ok(!target.querySelector('[data-recipe-option-chosen]'), 'nothing is named');
      if (kind === 'tags') {
        assert.equal(target.querySelectorAll('[data-recipe-tag]').length, 0, 'no chips');
        assert.ok(Boolean(target.querySelector('[data-recipe-add-tag]')), 'the adder still draws');
      } else {
        const search = target.querySelector('.manager-recipe-option-search');
        assert.ok(search.hasAttribute('data-recipe-option-empty-catalogue'), 'the degraded face');
        const field = target.querySelector('[data-recipe-option-search]');
        await type(field, 'anything');
        assert.ok(!target.ownerDocument.querySelector('[data-recipe-option-suggestion]'));
      }
      assert.equal(changes.length, 0, 'and looking at it forwards nothing');
    });

    if (kind === 'component' || kind === 'currency') {
      it(`${surface} × ${kind}: a named id over an empty catalogue keeps the degraded field`, async () => {
        const { target } = await mountRow(
          config,
          { ...unnamed(kind), id: 'gone' },
          {
            catalogue: EMPTY_CATALOGUE,
          }
        );
        assert.ok(!target.querySelector('[data-recipe-option-missing]'), 'not the missing face');
        const search = target.querySelector('.manager-recipe-option-search');
        assert.ok(search?.hasAttribute('data-recipe-option-empty-catalogue'), 'the degraded face');
      });
    }

    it(`${surface} × ${kind}: choosing forwards the subject and names the row`, async () => {
      const start = unnamed(kind);
      const { target, applied } = await mountRow(config, start);
      if (kind === 'tags') {
        await click(target.querySelector('[data-recipe-add-tag]'));
        const option = [...target.ownerDocument.querySelectorAll('[role="option"]')].find(
          (node) => node.textContent.trim() === '#rare'
        );
        await click(option);
        assert.deepEqual(await applied('add tag'), { ...start, tags: ['rare'] });
        assert.ok(Boolean(target.querySelector('[data-recipe-tag="rare"]')), 'the chip is drawn');
        return;
      }
      const { id, label, query } = PICK[kind];
      await type(target.querySelector('[data-recipe-option-search]'), query);
      await click(target.ownerDocument.querySelector(`[data-recipe-option-suggestion="${id}"]`));
      assert.deepEqual(await applied('choose'), { ...start, id });
      const pill = target.querySelector('[data-recipe-option-chosen]');
      assert.equal(pill.querySelector('.manager-recipe-option-chosen-name').textContent, label);
      assert.ok(!target.querySelector('[data-recipe-option-search]'), 'the search is the pill now');
    });

    if (kind === 'tags') {
      it(`${surface} × ${kind}: a chip’s remove forwards the remaining tags and drops the chip`, async () => {
        const start = { ...unnamed(kind), tags: ['herb', 'rare'] };
        const { target, applied } = await mountRow(config, start);
        const chip = target.querySelector('[data-recipe-tag="herb"]');
        await click(chip.querySelector('[data-recipe-remove="tag"]'));
        assert.deepEqual(await applied('remove tag'), { ...start, tags: ['rare'] });
        assert.deepEqual(
          [...target.querySelectorAll('[data-recipe-tag]')].map((chip) =>
            chip.getAttribute('data-recipe-tag')
          ),
          ['rare']
        );
      });

      it(`${surface} × ${kind}: Any of / All of forwards the policy; no word leads the arm`, async () => {
        const start = { ...unnamed(kind), tags: ['herb'] };
        const { target, applied } = await mountRow(config, start);
        const arm = () => target.querySelector('[data-recipe-option-tags]');
        assert.doesNotMatch(arm().textContent, /Any of|All of/);
        await click(tagMatchRadio(target, 'all'));
        assert.deepEqual(await applied('all'), { ...start, tagMatch: 'all' });
        assert.doesNotMatch(arm().textContent, /Any of|All of/);
        assert.ok(tagMatchRadio(target, 'all').checked);
        await click(tagMatchRadio(target, 'any'));
        assert.deepEqual(await applied('any'), start);
        assert.doesNotMatch(arm().textContent, /Any of|All of/);
      });

      it(`${surface} × ${kind}: a chip reads its stored tag after a \`#\`, lit at the tag-run scale`, async () => {
        const { target } = await mountRow(config, { ...unnamed(kind), tags: ['herb'] });
        const chip = target.querySelector(':scope [data-recipe-option-tags] .manager-chip');
        assert.equal(chip.getAttribute('data-recipe-tag'), 'herb', 'the hook holds the stored tag');
        assert.equal(chip.querySelector(':scope > span').textContent, '#herb');
        for (const name of ['is-tag', 'is-lit', 'is-tag-run']) {
          assert.ok(chip.classList.contains(name), `the chip carries ${name}`);
        }
      });
    } else {
      it(`${surface} × ${kind}: clear forwards an empty subject and returns the search`, async () => {
        const start = { ...unnamed(kind), id: PICK[kind].id };
        const { target, applied } = await mountRow(config, start);
        assert.ok(
          !target.querySelector('[data-recipe-option-search]'),
          'a named row has no search'
        );
        await click(target.querySelector('[data-recipe-option-clear]'));
        assert.deepEqual(await applied('clear'), { ...start, id: '' });
        assert.ok(!target.querySelector('[data-recipe-option-chosen]'), 'the pill is gone');
        assert.equal(target.querySelector('[data-recipe-option-search]').value, '');
      });
    }

    if (hasAmount(config, kind)) {
      it(`${surface} × ${kind}: stepping forwards the amount and redraws it`, async () => {
        const start = unnamed(kind);
        const { target, applied } = await mountRow(config, start);
        const input = () => target.querySelector(`[${AMOUNT_HOOK[kind]}]`);
        assert.equal(input().value, '1');
        await click(target.querySelector('[data-stepper-increment]'));
        assert.deepEqual(await applied('step'), { ...start, quantity: 2 });
        assert.equal(input().value, '2');
      });
    }

    it(`${surface} × ${kind}: remove forwards onRemove exactly where it is drawn`, async () => {
      const { target, removes, changes } = await mountRow(config, unnamed(kind));
      const button = target.querySelector('[data-recipe-remove="alternative"]');
      if (config.removable === false) {
        assert.ok(!button, 'no remove on this surface');
        return;
      }
      await click(button);
      assert.deepEqual(removes, [[]], 'onRemove fired once with no arguments');
      assert.equal(changes.length, 0);
    });
  }

  for (const [surface, config] of Object.entries(SURFACES)) {
    if (config.rollable !== true) continue;

    it(`${surface}: Fixed → Rolled writes the formula alone, and Fixed removes the key`, async () => {
      const stored = { id: 'res-1', componentId: 'c-iron', quantity: 3 };
      const start = toValue(stored);
      const { target, changes, applied } = await mountRow(config, start);
      assert.ok(radio(target, 'fixed').checked, 'a row with no formula starts Fixed');
      assert.ok(Boolean(target.querySelector('[data-stepper-input]')));

      // Opening Rolled swaps the control in place and persists nothing.
      radio(target, 'rolled').checked = true;
      radio(target, 'rolled').dispatchEvent(
        new globalThis.window.Event('change', { bubbles: true })
      );
      await settle();
      assert.equal(changes.length, 0, 'an opened-but-empty Rolled field forwards nothing');
      assert.ok(!target.querySelector('[data-stepper-input]'), 'the stepper left the slot');
      assert.equal(target.querySelector(FORMULA).value, '');
      assert.equal(target.querySelector(FORMULA).placeholder, '1d4+1');

      await type(target.querySelector(FORMULA), '1d4+1');
      const rolled = await applied('type');
      assert.deepEqual(rolled, { ...start, quantityFormula: '1d4+1' });
      assert.equal(rolled.quantity, 3, 'quantity is untouched');
      const written = fromValue(stored, rolled);
      assert.deepEqual(written, { ...stored, quantityFormula: '1d4+1' });
      assert.equal(target.querySelector(FORMULA).value, '1d4+1');
      assert.ok(radio(target, 'rolled').checked);

      radio(target, 'fixed').dispatchEvent(
        new globalThis.window.Event('change', { bubbles: true })
      );
      await settle();
      const fixed = await applied('fixed');
      assert.equal(
        fixed.quantityFormula,
        undefined,
        'Fixed never forwards null or an empty string'
      );
      assert.equal(fixed.quantity, 3);
      const unrolled = fromValue(written, fixed);
      assert.equal(Object.hasOwn(unrolled, 'quantityFormula'), false, 'the stored key is gone');
      assert.deepEqual(unrolled, stored);
      assert.ok(!target.querySelector(FORMULA), 'the expression field left the slot');
      assert.equal(target.querySelector('[data-stepper-input]').value, '3');

      // The typed expression stayed in the row, so switching back restores it.
      radio(target, 'rolled').dispatchEvent(
        new globalThis.window.Event('change', { bubbles: true })
      );
      await settle();
      assert.deepEqual(await applied('restore'), { ...fixed, quantityFormula: '1d4+1' });
      assert.equal(target.querySelector(FORMULA).value, '1d4+1');
    });

    it(`${surface}: a stored formula mounts Rolled and shows no resolved amount`, async () => {
      const start = { ...unnamed('component'), id: 'c-iron', quantity: 3, quantityFormula: '2d6' };
      const { target, applied } = await mountRow(config, start);
      assert.ok(radio(target, 'rolled').checked);
      assert.equal(target.querySelector(FORMULA).value, '2d6');
      assert.ok(!target.querySelector('[data-stepper-input]'));

      // Emptying the field keeps the row on Rolled; the adapter turns the blank into no key.
      await type(target.querySelector(FORMULA), '');
      assert.deepEqual(await applied('clear'), { ...start, quantityFormula: '' });
      assert.ok(Boolean(target.querySelector(FORMULA)), 'still the expression field');
    });
  }
});

describe('PickerRow: the amount toggle is one named radio group', () => {
  const config = SURFACES['recipe result'];

  it('names every control for the subject, or the kind while unnamed', async () => {
    const names = (target) => ({
      kind: target.querySelector('[data-recipe-option-kind]').getAttribute('aria-label'),
      toggle: target.querySelector('[role="radiogroup"]').getAttribute('aria-label'),
      words: [...target.querySelectorAll(`${TOGGLE} .manager-segment-label`)].map(
        (node) => node.textContent
      ),
      formula: target.querySelector(FORMULA).getAttribute('aria-label'),
      remove: target.querySelector('[data-recipe-remove]').getAttribute('aria-label'),
    });
    const stored = { ...unnamed('component'), id: 'c-iron', quantityFormula: '1d4' };
    const { target } = await mountRow(config, stored);
    assert.deepEqual(names(target), {
      kind: 'Kind of Iron ingot',
      toggle: 'Amount for Iron ingot',
      words: ['Fixed', 'Rolled'],
      formula: 'Rolled amount for Iron ingot',
      remove: 'Remove Iron ingot',
    });
    const clear = target.querySelector('[data-recipe-option-clear]');
    assert.equal(clear.getAttribute('aria-label'), 'Clear Iron ingot');
    assert.equal(clear.getAttribute('title'), 'Clear and search again');
    // The hint names no roll-data path, and says what an absent one is worth.
    const hint = target.querySelector(FORMULA).getAttribute('title');
    assert.match(hint, /missing character value counts as 0/);
    assert.doesNotMatch(`${hint} ${target.querySelector(FORMULA).placeholder}`, /@|abilities/);
    harness.remount();

    const open = await mountRow(config, { ...unnamed('component'), quantityFormula: '1d4' });
    assert.deepEqual(names(open.target), {
      kind: 'Kind of Component',
      toggle: 'Amount for Component',
      words: ['Fixed', 'Rolled'],
      formula: 'Rolled amount for Component',
      remove: 'Remove Component',
    });
    harness.remount();

    // Caller copy overrides each name.
    const overridden = await mountRow(config, stored, {
      amount: {
        fixedLabel: 'Set',
        rolledLabel: 'Dice',
        modeAriaLabel: 'How many',
        formulaAriaLabel: 'Dice for Iron',
      },
    });
    assert.deepEqual(names(overridden.target), {
      kind: 'Kind of Iron ingot',
      toggle: 'How many',
      words: ['Set', 'Dice'],
      formula: 'Dice for Iron',
      remove: 'Remove Iron ingot',
    });
    harness.remount();

    // On Fixed the stepper is named for the subject too.
    const fixed = await mountRow(config, { ...unnamed('component'), id: 'c-iron' });
    assert.equal(
      fixed.target.querySelector('[data-stepper-input]').getAttribute('aria-label'),
      'Quantity for Iron ingot'
    );
  });

  it('draws the toggle on the 30px inline rung', async () => {
    const { target } = await mountRow(config, unnamed('component'));
    const track = target.querySelector('[role="radiogroup"]');
    assert.ok(track.classList.contains('is-inline'), 'the rung no taller than the row’s controls');
    assert.ok(!track.classList.contains('is-compact'));
  });

  it('gives each row its own group, whose keyboard entry point is the checked radio', async () => {
    const first = await mountRow(config, unnamed('component'));
    const radios = [...first.target.querySelectorAll(`${TOGGLE} input`)];
    const names = new Set(radios.map((node) => node.name));
    assert.equal(radios.length, 2);
    assert.equal(names.size, 1, 'one name, so the browser treats the pair as one tab stop');
    assert.equal(radios.filter((node) => node.checked).length, 1);
    const checked = radios.find((node) => node.checked);
    assert.equal(checked.value, 'fixed');
    assert.ok(radios.every((node) => !node.disabled && node.tabIndex !== -1));

    // A checked radio is where Tab lands in its group; happy-dom has no sequential navigation, so
    // only that it takes focus is read here.
    checked.focus();
    assert.ok(
      first.target.ownerDocument.activeElement === checked,
      'focus is on the checked option'
    );
    assert.ok(
      Boolean(checked.closest('.manager-segment')),
      'inside the segment whose `:has(:focus-visible)` rule draws the ring'
    );
    const [groupName] = names;
    harness.remount();

    const second = await mountRow(config, unnamed('component'));
    const other = second.target.querySelector(`${TOGGLE} input`).name;
    assert.notEqual(other, groupName, 'a second row mints a second group');
  });

  it('moves no focus when the mode changes, and the swapped control follows the toggle', async () => {
    const { target, changes } = await mountRow(config, unnamed('component'));
    const rolled = radio(target, 'rolled');
    rolled.focus();
    rolled.checked = true;
    rolled.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await settle();
    assert.equal(changes.length, 0);
    assert.ok(target.ownerDocument.activeElement === rolled, 'focus stayed on the radio');
    const slot = (node) => {
      if (node.matches('[role="radiogroup"]')) return 'toggle';
      return node.matches(FORMULA) ? 'formula' : 'remove';
    };
    assert.deepEqual(
      [...target.querySelector('.manager-recipe-option-controls').children].map(slot),
      ['toggle', 'formula', 'remove'],
      'tab order is visual order: the swapped control is the next stop after the toggle'
    );
  });
});

describe('PickerRow: the remaining branches', () => {
  const ingredient = SURFACES['recipe ingredient'];

  it('lists the caller’s kinds in table order, plus the row’s own kind', async () => {
    const { target } = await mountRow({ kinds: ['tags', 'component'] }, unnamed('essence'));
    assert.deepEqual(selectOptionValues(target, KIND_TRIGGER), ['component', 'tags', 'essence']);
  });

  it('retyping forwards the new kind with the subject and tags cleared', async () => {
    const starts = [
      { ...unnamed('component'), id: 'c-iron' },
      { kind: 'tags', id: '', tags: ['herb'], tagMatch: 'all', quantity: 2 },
    ];
    for (const start of starts) {
      const { target, applied } = await mountRow(ingredient, start);
      chooseSelectOption(target, KIND_TRIGGER, 'essence');
      await settle();
      assert.deepEqual(await applied(`retype ${start.kind}`), {
        ...start,
        kind: 'essence',
        id: '',
        tags: [],
        tagMatch: 'any',
      });
      const field = target.querySelector('.manager-recipe-option-name-field');
      assert.ok(field.hasAttribute('data-recipe-option-essence'));
      assert.ok(
        !field.querySelector('[data-recipe-option-chosen]'),
        'the old subject is not named'
      );
      harness.remount();
    }
  });

  it('gives each tag row its own tag-match radio group', async () => {
    const names = [];
    for (let row = 0; row < 2; row += 1) {
      const { target } = await mountRow(ingredient, unnamed('tags'));
      const radios = ['any', 'all'].map((mode) => tagMatchRadio(target, mode));
      assert.equal(radios.length, 2);
      assert.equal(new Set(radios.map((node) => node.name)).size, 1, 'one group per row');
      names.push(radios[0].name);
      harness.remount();
    }
    assert.notEqual(names[0], names[1], 'two rows sharing a name would be one radio group');
  });

  it('words the tag-match segments in English when the active language has no translation', async () => {
    const { target } = await mountRow(ingredient, unnamed('tags'));
    const words = ['any', 'all'].map(
      (mode) =>
        target.querySelector(`[data-recipe-tag-match="${mode}"] .manager-segment-label`).textContent
    );
    assert.deepEqual(words, ['Any of', 'All of']);
  });

  it('the tag picker lists every vocabulary tag and marks the held ones selected', async () => {
    const { target } = await mountRow(ingredient, { ...unnamed('tags'), tags: ['herb'] });
    const panel = await openTagAdder(target);
    assert.deepEqual(tagOptions(panel).map(optionText), ['#herb', '#rare'], 'vocabulary order');
    assert.deepEqual(tagOptions(panel).map(heldState), [
      ['true', true],
      ['false', false],
    ]);
    assert.equal(
      panel.querySelector('[role="listbox"]').getAttribute('aria-multiselectable'),
      'true'
    );
  });

  it('suggests only offered entries and still names a withheld one', async () => {
    const { target } = await mountRow(ingredient, unnamed('essence'));
    await type(target.querySelector('[data-recipe-option-search]'), 'i');
    const offered = [...target.ownerDocument.querySelectorAll('[data-recipe-option-suggestion]')];
    assert.deepEqual(
      offered.map((node) => node.getAttribute('data-recipe-option-suggestion')),
      ['e-fire'],
      'Life matches the query and is withheld'
    );
    harness.remount();

    const stored = await mountRow(ingredient, { ...unnamed('essence'), id: 'e-life' });
    assert.equal(
      stored.target.querySelector('.manager-recipe-option-chosen-name').textContent,
      'Life',
      'an authored requirement on a withheld essence still reads back by name'
    );
  });

  it('Enter commits the top suggestion, never the typed string', async () => {
    const start = unnamed('component');
    const { target, applied } = await mountRow(ingredient, start);
    const field = target.querySelector('[data-recipe-option-search]');
    await type(field, 'o');
    field.dispatchEvent(
      new globalThis.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    await settle();
    assert.deepEqual(await applied('enter'), { ...start, id: 'c-iron' });
  });

  it('words the name field for its kind, and for an empty catalogue', async () => {
    const copy = {
      component: ['Search components...', 'No components defined'],
      essence: ['Search essences...', 'No essences defined'],
      currency: ['Pick currency', 'No currencies defined'],
    };
    for (const [kind, [search, empty]] of Object.entries(copy)) {
      const field = (await mountRow(ingredient, unnamed(kind))).target.querySelector(
        '[data-recipe-option-search]'
      );
      assert.deepEqual([field.placeholder, field.getAttribute('aria-label')], [search, search]);
      harness.remount();
      const bare = await mountRow(ingredient, unnamed(kind), { catalogue: {} });
      assert.equal(bare.target.querySelector('[data-recipe-option-search]').placeholder, empty);
      harness.remount();
    }
  });

  it('readonlyKinds draws the currency read-only face: a static unit, a tag and a static amount', async () => {
    const stored = { ...unnamed('currency'), id: 'gp', quantity: 25 };
    const { target } = await mountRow(ingredient, stored, { readonlyKinds: ['currency'] });
    assert.equal(target.querySelector('[data-recipe-currency-readonly]').textContent, 'Gold');
    assert.ok(Boolean(target.querySelector('[data-recipe-currency-disabled]')));
    assert.equal(target.querySelector('[data-recipe-currency-readonly-amount]').textContent, '25');
    assert.ok(!target.querySelector('[data-stepper-input]'), 'no stepper');
    assert.ok(!target.querySelector('[data-recipe-option-search]'), 'and no search field');
    harness.remount();

    // The same stored row is editable while the kind is not read-only.
    const live = await mountRow(ingredient, stored);
    assert.ok(!live.target.querySelector('[data-recipe-currency-readonly]'));
    assert.equal(live.target.querySelector('[data-recipe-currency-amount]').value, '25');
    harness.remount();

    // Only currency has a read-only face.
    const component = await mountRow(ingredient, unnamed('component'), {
      readonlyKinds: ['component'],
    });
    assert.ok(Boolean(component.target.querySelector('[data-recipe-option-search]')));
  });

  it('disabled reaches every control the row draws', async () => {
    const rows = [
      [SURFACES['recipe ingredient'], { ...unnamed('component'), id: 'c-iron' }],
      [SURFACES['recipe ingredient'], unnamed('component')],
      [SURFACES['recipe ingredient'], { ...unnamed('tags'), tags: ['herb'] }],
      [SURFACES['recipe result'], { ...unnamed('component'), id: 'c-iron' }],
      [SURFACES['recipe result'], { ...unnamed('component'), quantityFormula: '1d4' }],
    ];
    for (const [config, value] of rows) {
      const { target } = await mountRow(config, value, { disabled: true });
      const own = [...target.querySelectorAll('button, input')];
      assert.ok(own.length >= 4, `the scan found ${own.length} controls`);
      for (const control of own) {
        assert.ok(
          control.disabled,
          `${value.kind}: ${control.outerHTML.slice(0, 90)} is still live on a disabled row`
        );
      }
      harness.remount();
    }
    const live = await mountRow(SURFACES['recipe result'], unnamed('component'));
    assert.ok(
      [...live.target.querySelectorAll('button:not([data-stepper-decrement]), input')].every(
        (node) => !node.disabled
      ),
      'and none is disabled by default'
    );
  });

  it('invalid.amount marks the amount control and describes it with the message', async () => {
    const message = 'This formula can never roll a positive amount.';
    for (const value of [{ ...unnamed('component'), quantityFormula: '0' }, unnamed('component')]) {
      const { target } = await mountRow(SURFACES['recipe result'], value, {
        invalid: { amount: message },
      });
      const control = target.querySelector(`${FORMULA}, [data-stepper-input]`);
      assert.equal(control.getAttribute('aria-invalid'), 'true');
      const described = target.querySelector(`[id="${control.getAttribute('aria-describedby')}"]`);
      assert.equal(described.textContent.trim(), message);
      harness.remount();
    }
    const clean = await mountRow(SURFACES['recipe result'], unnamed('component'));
    assert.ok(!clean.target.querySelector('[aria-invalid]'));
    assert.ok(!clean.target.querySelector('[data-recipe-option-invalid]'));
  });

  it('amount carries the caller’s bounds, hook, name and unit', async () => {
    const start = { ...unnamed('component'), quantity: 4 };
    const { target, changes } = await mountRow(SURFACES['recipe result'], start, {
      amount: {
        min: 2,
        max: 4,
        unit: 'gp',
        ariaLabel: 'Quantity for Iron ingot',
        inputProps: { 'data-salvage-result-quantity': '' },
      },
    });
    const input = target.querySelector('[data-salvage-result-quantity]');
    assert.equal(input.getAttribute('aria-label'), 'Quantity for Iron ingot');
    assert.ok(input.hasAttribute('data-recipe-option-quantity'), 'the row’s own hook is kept');
    assert.equal(input.min, '2');
    assert.ok(target.querySelector('[data-stepper-increment]').disabled, 'at the caller’s max');
    assert.equal(target.querySelector('[data-recipe-option-unit]').textContent, 'gp');
    assert.equal(changes.length, 0);
  });

  it('clearable=false drops the named pill’s clear, and removeHook re-marks the remove', async () => {
    const stored = { ...unnamed('component'), id: 'c-iron' };
    const { target } = await mountRow(SURFACES['recipe result'], stored, {
      clearable: false,
      removeHook: 'result-item',
    });
    assert.ok(Boolean(target.querySelector('[data-recipe-option-chosen]')), 'still named');
    assert.ok(!target.querySelector('[data-recipe-option-clear]'), 'with no clear');
    const remove = target.querySelector('[data-recipe-remove]');
    assert.equal(remove.getAttribute('data-recipe-remove'), 'result-item');
    assert.equal(remove.getAttribute('data-keyboard-focus'), 'true', 'declared focused to Foundry');
  });

  it('an unrecognised kind is drawn as a misconfiguration, never as a component', async () => {
    const { target, removes, changes } = await mountRow(SURFACES['recipe result'], {
      ...unnamed('activity'),
      id: 'c-iron',
    });
    assert.equal(
      target
        .querySelector('[data-recipe-option-misconfigured]')
        .getAttribute('data-recipe-option-misconfigured'),
      'activity'
    );
    assert.ok(!target.querySelector('[data-recipe-option-chosen]'), 'it names no component');
    assert.ok(!target.querySelector('[data-recipe-option-search]'));
    assert.ok(!target.querySelector('[data-stepper-input]'), 'and counts nothing');

    // The plate wears no kind's tint.
    assert.equal(
      target.querySelector('[data-recipe-option]').className,
      'manager-recipe-ingredient-option-row is-unknown'
    );
    assert.equal(
      target.querySelector('.manager-recipe-option-lead').className,
      'manager-recipe-option-lead is-unknown'
    );

    // The field says so in words, and the kind select is described by why.
    const tag = target.querySelector(
      ':scope [data-recipe-option-misconfigured] .manager-recipe-req-tag'
    );
    assert.equal(tag.textContent.trim(), 'Unknown kind');
    const hint =
      'Fabricate does not recognise the kind "activity". Remove this row or correct the data.';
    assert.equal(tag.getAttribute('title'), hint);
    const describedBy = target.querySelector(KIND_TRIGGER).getAttribute('aria-describedby');
    assert.equal(target.querySelector(`[id="${describedBy}"]`).textContent, hint);

    // The kind select states the raw kind, takes focus and refuses to open.
    const trigger = target.querySelector(KIND_TRIGGER);
    assert.equal(selectTriggerText(target, KIND_TRIGGER), 'activity');
    assert.equal(trigger.getAttribute('aria-disabled'), 'true');
    assert.ok(!trigger.disabled, 'read-only, so it still takes focus');
    trigger.focus();
    assert.ok(target.ownerDocument.activeElement === trigger, 'focus is on the trigger');
    await click(trigger);
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    assert.ok(!target.ownerDocument.querySelector('[role="option"]'), 'no kind is offered');
    assert.equal(changes.length, 0, 'so nothing can retype it');

    await click(target.querySelector('[data-recipe-remove="alternative"]'));
    assert.equal(removes.length, 1, 'it can still be removed');
  });

  it('class and rest land on the root beside the row’s own classes', async () => {
    const { target } = await mountRow(ingredient, unnamed('tags'), {
      class: 'is-stage',
      'data-recipe-result-item': '',
    });
    const root = target.querySelector('[data-recipe-option]');
    assert.equal(root.className, 'manager-recipe-ingredient-option-row is-tag is-stage');
    assert.ok(root.hasAttribute('data-recipe-result-item'));
    harness.remount();

    const plain = await mountRow(ingredient, unnamed('tags'));
    assert.equal(
      plain.target.querySelector('[data-recipe-option]').className,
      'manager-recipe-ingredient-option-row is-tag'
    );
    assert.equal(
      plain.target.querySelector('[data-recipe-option]').getAttribute('data-recipe-option'),
      ''
    );
  });

  it('removable=false draws no remove, with a trailing snippet or without one', async () => {
    for (const trailing of [true, false]) {
      const { target } = await mountRow(
        { ...ingredient, trailing, removable: false },
        unnamed('tags')
      );
      assert.ok(
        !target.querySelector('[data-recipe-remove="alternative"]'),
        `trailing ${trailing}`
      );
      assert.equal(Boolean(target.querySelector('[data-test-trailing]')), trailing);
      harness.remount();
    }
  });

  it('trailing renders after convert and before remove', async () => {
    const { target } = await mountRow({ ...ingredient, trailing: true }, unnamed('component'));
    const order = [...target.querySelector('.manager-recipe-option-controls').children].map(
      (node) => {
        if (node.matches('.fabricate-action-menu:has(.manager-recipe-or-trigger)'))
          return 'convert';
        if (node.matches('[data-test-trailing]')) return 'trailing';
        if (node.matches('[data-recipe-remove]')) return 'remove';
        return node.classList[0];
      }
    );
    assert.deepEqual(order, ['fab-stepper', 'convert', 'trailing', 'remove']);
  });
});

describe('PickerRow: the lead plate is untinted until a value resolves', () => {
  const lead = (target) => target.querySelector('.manager-recipe-option-lead').className;
  const LEAD_CELLS = [
    ...INGREDIENT_KINDS.map((kind) => [SURFACES['recipe ingredient'], kind]),
    [SURFACES['recipe result'], 'knowledge'],
  ];

  for (const [config, kind] of LEAD_CELLS) {
    it(`${kind}: an empty row's lead plate is is-empty, and takes the kind tone once named`, async () => {
      const { target, applied } = await mountRow(config, unnamed(kind));
      assert.equal(lead(target), 'manager-recipe-option-lead is-empty', 'no kind tint');
      if (kind === 'tags') {
        await click(tagOption(await openTagAdder(target), 'herb'));
        await applied('first tag');
      } else {
        const { id, query } = PICK[kind];
        await type(target.querySelector('[data-recipe-option-search]'), query);
        await click(target.ownerDocument.querySelector(`[data-recipe-option-suggestion="${id}"]`));
        await applied('name');
      }
      assert.equal(lead(target), `manager-recipe-option-lead is-${kindMeta(kind).tone}`);
      assert.ok(
        target
          .querySelector('[data-recipe-option]')
          .classList.contains(`is-${kindMeta(kind).tone}`),
        'the row keeps its own tone throughout'
      );
    });
  }

  it('a missing recipe, a read-only face and a misconfigured row are not is-empty', async () => {
    const result = SURFACES['recipe result'];
    const missing = await mountRow(result, { ...unnamed('knowledge'), id: 'r-gone' });
    assert.ok(Boolean(missing.target.querySelector('[data-recipe-option-missing]')));
    assert.equal(lead(missing.target), 'manager-recipe-option-lead is-knowledge');
    harness.remount();
    const face = await mountRow(result, unnamed('currency'), { readonlyKinds: ['currency'] });
    assert.equal(lead(face.target), 'manager-recipe-option-lead is-currency');
    harness.remount();
    const unknown = await mountRow(result, unnamed('activity'));
    assert.equal(lead(unknown.target), 'manager-recipe-option-lead is-unknown');
  });

  it('the subject cell holds the subject plate, carrying the image or the glyph', async () => {
    for (const [id, inside] of [
      ['c-iron', 'img'],
      ['c-coal', 'i.manager-recipe-option-mark'],
    ]) {
      const { target } = await mountRow(SURFACES['recipe ingredient'], {
        ...unnamed('component'),
        id,
      });
      const plate = target.querySelector(
        ':scope [data-recipe-option-chosen] > .manager-recipe-option-plate'
      );
      assert.ok(Boolean(plate), `${id}: the plate sits in the subject cell`);
      assert.equal(plate.children.length, 1, `${id}: one mark`);
      assert.ok(plate.firstElementChild.matches(inside), `${id}: ${inside}`);
      harness.remount();
    }
  });
});

describe('PickerRow: a currency entry draws its unit right of the amount', () => {
  const units = (unit) => ({
    ...CATALOGUE,
    currency: [{ id: 'gp', label: 'Gold', icon: 'fa-solid fa-coins', ...(unit && { unit }) }],
  });
  const named = { ...unnamed('currency'), id: 'gp' };

  for (const [surface, config] of [
    ['recipe ingredient', SURFACES['recipe ingredient']],
    ['recipe result', SURFACES['recipe result']],
  ]) {
    it(`${surface}: the entry's unit is the stepper's next sibling`, async () => {
      const { target } = await mountRow(config, named, { catalogue: units('gp') });
      const unit = target.querySelector('[data-recipe-option-unit]');
      assert.equal(unit.textContent, 'gp');
      assert.ok(unit.previousElementSibling.matches('.fab-stepper'), 'right of the stepper');
    });
  }

  it('a unit with no abbreviation, and an unnamed row, draw none', async () => {
    const bare = await mountRow(SURFACES['recipe ingredient'], named, { catalogue: units('') });
    assert.ok(!bare.target.querySelector('[data-recipe-option-unit]'), 'no abbreviation');
    harness.remount();
    const empty = await mountRow(SURFACES['recipe ingredient'], unnamed('currency'), {
      catalogue: units('gp'),
    });
    assert.ok(!empty.target.querySelector('[data-recipe-option-unit]'), 'nothing named yet');
  });

  it("the caller's amount.unit wins over the entry's", async () => {
    const { target } = await mountRow(SURFACES['recipe ingredient'], named, {
      catalogue: units('gp'),
      amount: { unit: 'coins' },
    });
    assert.equal(target.querySelector('[data-recipe-option-unit]').textContent, 'coins');
  });
});

describe('PickerRow: the tag catalogue offers a new tag from its footer', () => {
  const ingredient = SURFACES['recipe ingredient'];
  const tagRow = (tags) => ({ ...unnamed('tags'), tags });
  const FOOTER = '[data-recipe-tag-create]';
  const footer = (target) => target.ownerDocument.querySelector(FOOTER);
  const searchOf = (panel) => panel.querySelector(':scope .manager-travel-popover-search input');

  /** Mount a tag row whose `onCreateTag` records and returns `result`, or calls it, then type `query`. */
  async function typedRow(query, { tags = [], extra = {}, result } = {}) {
    const calls = [];
    const row = await mountRow(ingredient, tagRow(tags), {
      onCreateTag: (tag) => {
        calls.push(tag);
        return typeof result === 'function' ? result() : result;
      },
      ...extra,
    });
    const panel = await openTagAdder(row.target);
    await type(searchOf(panel), query);
    return { ...row, calls, panel };
  }

  it('offers an absent name, against a vocabulary and against none at all', async () => {
    const { target } = await typedRow('brine');
    assert.equal(optionText(footer(target)), 'New tag “brine”');
    harness.remount();
    const zero = await typedRow('brine', { extra: { catalogue: EMPTY_CATALOGUE } });
    assert.equal(optionText(footer(zero.target)), 'New tag “brine”', "a system's first tag");
  });

  it('offers nothing for an empty query, a listed tag in any case, a held tag, or no handler', async () => {
    for (const [query, options, why] of [
      [' '.repeat(3), {}, 'an empty query'],
      ['HERB', {}, 'a vocabulary tag, cased otherwise'],
      [
        'herb',
        { extra: { catalogue: { ...CATALOGUE, tags: [{ id: 'Herb', label: 'Herb' }] } } },
        'a vocabulary tag stored cased',
      ],
      ['ghost', { tags: ['ghost'] }, 'a tag the row holds outside the vocabulary'],
      ['brine', { extra: { onCreateTag: null } }, 'no onCreateTag'],
    ]) {
      const { target } = await typedRow(query, options);
      assert.ok(!footer(target), `${why}: no footer`);
      harness.remount();
    }
  });

  it('a press adds the normalized tag once, keeps the panel and its query, and focuses the search', async () => {
    const { target, calls, panel, changes, applied } = await typedRow('  Brine ');
    const button = footer(target);
    assert.equal(optionText(button), 'New tag “brine”', 'named as it will be stored');
    assert.equal(button.getAttribute('title'), 'New tag “brine”');
    button.focus();
    await click(button);
    await click(button);
    assert.deepEqual(calls, ['brine'], 'a double activation writes once');
    assert.equal(changes.length, 1, 'and adds to the row once');
    assert.deepEqual((await applied('create')).tags, ['brine']);
    assert.ok(!footer(target), 'the held tag takes the footer away');
    assert.ok(target.ownerDocument.querySelector('.fabricate-picker-popover'), 'the panel stays');
    assert.equal(searchOf(panel).value, '  Brine ', 'with its query');
    await harness.setProps({
      catalogue: { ...CATALOGUE, tags: [...CATALOGUE.tags, { id: 'brine', label: 'brine' }] },
    });
    await settle();
    assert.ok(!footer(target), 'the refreshed vocabulary lists it');
    assert.ok(target.ownerDocument.activeElement === searchOf(panel), 'focus is in the search');
  });

  it('strips one typed `#`: `#rare` is listed, and `#brine` creates `brine`', async () => {
    const listed = await typedRow('#rare');
    assert.ok(!footer(listed.target), 'a listed tag typed as its row reads offers no footer');
    harness.remount();
    const { target, calls, applied } = await typedRow('#brine');
    assert.equal(optionText(footer(target)), 'New tag “brine”', 'named as it will be stored');
    await click(footer(target));
    assert.deepEqual(calls, ['brine']);
    assert.deepEqual((await applied('create')).tags, ['brine']);
    const chip = target.querySelector('[data-recipe-tag="brine"]');
    assert.equal(chip.querySelector(':scope > span').textContent, '#brine');
  });

  it('a press from the focused footer leaves focus in the search once it unmounts', async () => {
    const { target, calls, panel, applied } = await typedRow('salt');
    const button = footer(target);
    button.focus();
    const { KeyboardEvent } = target.ownerDocument.defaultView;
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    assert.equal(button.dispatchEvent(enter), true, "nothing cancels Enter's native activation");
    // A browser activates a focused button on Enter with a click; happy-dom raises none.
    await click(button);
    assert.deepEqual(calls, ['salt']);
    assert.deepEqual((await applied('create')).tags, ['salt']);
    assert.ok(!footer(target), 'the footer unmounted');
    assert.ok(target.ownerDocument.activeElement === searchOf(panel), 'focus is in the search');
  });

  it('a refused write takes the tag back off the row and says so', async () => {
    const notices = [];
    const { ui } = globalThis;
    Reflect.set(globalThis, 'ui', {
      notifications: {
        error: (message) => {
          notices.push(message);
        },
      },
    });
    try {
      const { target, changes } = await typedRow('brine', {
        result: () => Promise.reject(new Error('refused')),
      });
      await click(footer(target));
      await settle();
      const staged = changes.map(([value]) => value.tags);
      assert.deepEqual(staged, [['brine'], []], 'staged on the press, then taken back off');
      assert.deepEqual(notices, ['Tag could not be added.']);
      assert.equal(optionText(footer(target)), 'New tag “brine”', 'the footer offers it again');
    } finally {
      Reflect.set(globalThis, 'ui', ui);
    }
  });

  it('does nothing on a press while the write is pending', async () => {
    let finish;
    const pending = new Promise((done) => (finish = done));
    const { target, calls, panel, changes, applied } = await typedRow('brine', { result: pending });
    await click(footer(target));
    await applied('create');
    await type(searchOf(panel), 'salt');
    await click(footer(target));
    assert.deepEqual(calls, ['brine'], 'the second name waits on the first write');
    assert.equal(changes.length, 0, 'and adds nothing to the row');
    finish();
    await settle();
    await click(footer(target));
    assert.deepEqual(calls, ['brine', 'salt'], 'the write settled, a press creates again');
  });
});

const KIND_MENU_SURFACES = Object.entries(SURFACES).filter(([, config]) => config.allowAny);

describe('PickerRow: allowAny opens the kind menu', () => {
  const menuItems = () => [
    ...globalThis.document.querySelectorAll('.manager-recipe-or-menu [role="menuitem"]'),
  ];

  for (const [surface, config] of KIND_MENU_SURFACES) {
    it(`${surface}: the menu lists the surface's kinds in table order, under its heading`, async () => {
      const chosen = [];
      const { target } = await mountRow(config, unnamed('component'), {
        onSelect: (...args) => {
          chosen.push(args);
        },
      });
      await click(target.querySelector(CONVERT));
      assert.deepEqual(
        menuItems().map((item) => item.getAttribute('data-recipe-add')),
        config.kinds.map((kind) => `alternative-${kind === 'tags' ? 'tag' : kind}`)
      );
      const list = globalThis.document.querySelector('.manager-recipe-or-menu [role="menu"]');
      const heading = globalThis.document.querySelector(
        `[id="${list.getAttribute('aria-labelledby')}"]`
      );
      assert.equal(heading?.textContent.trim(), 'Accept instead');

      await click(menuItems()[1]);
      assert.deepEqual(chosen, [[config.kinds[1]]], 'onSelect receives the kind and nothing else');
    });
  }

  it('offers only the kinds the caller passes', async () => {
    const { target } = await mountRow(
      { ...SURFACES['recipe ingredient'], kinds: ['component', 'tags'] },
      unnamed('component')
    );
    await click(target.querySelector(CONVERT));
    assert.deepEqual(
      menuItems().map((item) => item.getAttribute('data-recipe-add')),
      ['alternative-component', 'alternative-tag']
    );
  });

  it('a disabled row does not open the menu', async () => {
    const { target } = await mountRow(SURFACES['recipe ingredient'], unnamed('component'), {
      disabled: true,
    });
    const trigger = target.querySelector(CONVERT);
    assert.ok(trigger.disabled);
    trigger.dispatchEvent(new globalThis.window.MouseEvent('click', { bubbles: true }));
    await settle();
    assert.equal(menuItems().length, 0);
  });
});

describe('PickerRow: the tag adder is the row’s multi-select catalogue', () => {
  const ingredient = SURFACES['recipe ingredient'];
  const tagRow = (tags) => ({ ...unnamed('tags'), tags });

  it('lists the vocabulary when the row holds only a tag outside it, and adds beside it', async () => {
    const { target, applied } = await mountRow(ingredient, tagRow(['ghost']));
    const panel = await openTagAdder(target);
    assert.deepEqual(tagOptions(panel).map(optionText), ['#herb', '#rare']);
    assert.deepEqual(tagOptions(panel).map(heldState), [
      ['false', false],
      ['false', false],
    ]);
    assert.equal(
      panel.querySelector('[role="listbox"]').getAttribute('aria-multiselectable'),
      'true'
    );
    await click(tagOption(panel, 'herb'));
    assert.deepEqual((await applied('add herb')).tags, ['ghost', 'herb']);
    harness.remount();

    const ghost = await mountRow(ingredient, tagRow(['ghost']));
    await click(
      ghost.target.querySelector(':scope [data-recipe-tag="ghost"] [data-recipe-remove="tag"]')
    );
    assert.deepEqual((await ghost.applied('remove ghost')).tags, []);
  });

  it('opens to the empty note over an empty vocabulary, and a chip still removes', async () => {
    const { target, applied } = await mountRow(ingredient, tagRow(['herb']), {
      catalogue: EMPTY_CATALOGUE,
    });
    const panel = await openTagAdder(target);
    assert.equal(panel.getAttribute('aria-label'), 'Tags', 'the panel is named for its list');
    assert.ok(!panel.querySelector('[role="listbox"]'), 'no listbox');
    assert.ok(!panel.querySelector('[data-popover-header]'), 'no "0 of 0" over an empty list');
    assert.equal(
      optionText(panel.querySelector('.manager-travel-popover-empty')),
      'No tags defined'
    );
    await click(target.querySelector(':scope [data-recipe-tag="herb"] [data-recipe-remove="tag"]'));
    assert.deepEqual((await applied('remove herb')).tags, []);
  });

  it('takes a held tag off the row when it is chosen again', async () => {
    const { target, applied } = await mountRow(ingredient, tagRow(['herb', 'rare']));
    const panel = await openTagAdder(target);
    await click(tagOption(panel, 'herb'));
    assert.deepEqual((await applied('remove herb')).tags, ['rare']);
  });

  it('adds an unheld tag and stays open with it now selected', async () => {
    const { target, applied } = await mountRow(ingredient, tagRow([]));
    const panel = await openTagAdder(target);
    await click(tagOption(panel, 'rare'));
    assert.deepEqual((await applied('add rare')).tags, ['rare']);
    await settle();
    const open = target.ownerDocument.querySelector('.fabricate-picker-popover');
    assert.ok(Boolean(open), 'the panel stays open across a choice');
    assert.deepEqual(heldState(tagOption(open, 'rare')), ['true', true]);
    assert.deepEqual(heldState(tagOption(open, 'herb')), ['false', false]);
  });

  it('toggles the active option with Enter, keeps the cursor on it, and Escape closes', async () => {
    const { target, applied } = await mountRow(ingredient, tagRow(['herb']));
    const panel = await openTagAdder(target);
    const field = panel.querySelector(':scope .manager-travel-popover-search input');
    const press = async (key) => {
      field.dispatchEvent(
        new globalThis.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      );
      await settle();
    };
    const active = () =>
      target.ownerDocument
        .querySelector('.fabricate-picker-popover')
        ?.querySelector('[data-active-option="true"]');
    await press('ArrowDown');
    assert.equal(active()?.title, '#herb', 'the cursor is on the held tag');
    await press('Enter');
    assert.deepEqual((await applied('enter removes')).tags, []);
    assert.equal(active()?.title, '#herb', 'the cursor survives the removal');
    await press('Enter');
    assert.deepEqual((await applied('enter re-adds')).tags, ['herb']);
    assert.equal(active()?.title, '#herb', 'and the re-add');
    await press('Escape');
    assert.ok(!target.ownerDocument.querySelector('.fabricate-picker-popover'), 'Escape closes');
    assert.ok(
      target.ownerDocument.activeElement === target.querySelector('[data-recipe-add-tag]'),
      'and focus returns to the adder'
    );
  });

  it('draws each supplied count as a worded chip, and none where no count is supplied', async () => {
    const catalogue = {
      ...CATALOGUE,
      tags: [
        { id: 'herb', label: 'herb', icon: 'fas fa-tag', count: 24 },
        { id: 'rare', label: 'rare', icon: 'fas fa-tag', count: 1 },
        { id: 'typo', label: 'typo', icon: 'fas fa-tag', count: 0 },
        { id: 'bare', label: 'bare', icon: 'fas fa-tag' },
      ],
    };
    const { target } = await mountRow(ingredient, tagRow(['herb']), { catalogue });
    const panel = await openTagAdder(target);
    assert.deepEqual(tagOptions(panel).map(optionText), [
      '#herb 24 components',
      '#rare 1 component',
      '#typo 0 components',
      '#bare',
    ]);
    const chipClasses = (tag) => [
      ...tagOption(panel, tag).querySelector('.manager-chip').classList,
    ];
    assert.ok(
      chipClasses('herb').includes('is-secondary') && chipClasses('herb').includes('is-mono')
    );
    assert.ok(chipClasses('typo').includes('is-warning'), 'a zero is a warning');
    assert.ok(!tagOption(panel, 'bare').querySelector('.manager-chip'), 'no count, no chip');
  });

  it('names the panel “Tags” and heads it with the filtered count', async () => {
    const { target } = await mountRow(ingredient, tagRow([]));
    const panel = await openTagAdder(target);
    assert.equal(panel.getAttribute('aria-label'), 'Tags');
    assert.equal(panel.querySelector('[role="listbox"]').getAttribute('aria-label'), 'Tags');
    const count = () => panel.querySelector('[data-popover-filtered-count]')?.textContent;
    assert.equal(count(), '2 of 2');
    await type(panel.querySelector(':scope .manager-travel-popover-search input'), 'ra');
    assert.equal(count(), '1 of 2');
    assert.equal(
      target.querySelector('[data-recipe-add-tag]').getAttribute('aria-label'),
      'Add tag',
      'the trigger keeps its own name'
    );
  });
});

describe('PickerRow: every match of a search is reachable', () => {
  const GEMS = Array.from({ length: 24 }, (_, i) => ({
    id: `c-gem-${String(i + 1).padStart(2, '0')}`,
    label: `Powdered gem ${String(i + 1).padStart(2, '0')}`,
    icon: 'fas fa-gem',
  }));
  const LONG_CATALOGUE = Object.freeze({
    ...CATALOGUE,
    component: [...CATALOGUE.component, ...GEMS],
  });
  const LAST = GEMS.at(-1);
  const suggestionIds = (target) =>
    [...target.ownerDocument.querySelectorAll('[data-recipe-option-suggestion]')].map((node) =>
      node.getAttribute('data-recipe-option-suggestion')
    );
  const key = (field, name) =>
    field.dispatchEvent(
      new globalThis.window.KeyboardEvent('keydown', { key: name, bubbles: true })
    );

  for (const surface of ['recipe ingredient', 'recipe result']) {
    const config = SURFACES[surface];

    it(`${surface}: lists all matches in catalogue order, past the seventh`, async () => {
      const { target } = await mountRow(config, unnamed('component'), {
        catalogue: LONG_CATALOGUE,
      });
      await type(target.querySelector('[data-recipe-option-search]'), 'powdered');
      assert.deepEqual(
        suggestionIds(target),
        GEMS.map((gem) => gem.id),
        'every match is in the DOM, the last included'
      );
      const listbox = target.ownerDocument.querySelector('[role="listbox"]');
      assert.equal(listbox.querySelectorAll('[role="option"]').length, GEMS.length);
    });

    it(`${surface}: a pointer press on a match after the seventh writes that component`, async () => {
      const start = unnamed('component');
      const { target, applied } = await mountRow(config, start, { catalogue: LONG_CATALOGUE });
      await type(target.querySelector('[data-recipe-option-search]'), 'POWDERED');
      await click(
        target.ownerDocument.querySelector(`[data-recipe-option-suggestion="${LAST.id}"]`)
      );
      assert.deepEqual(await applied('pointer'), { ...start, id: LAST.id });
    });

    it(`${surface}: the keyboard walks to the last match, announces it, and Enter writes it`, async () => {
      const start = unnamed('component');
      const { target, applied } = await mountRow(config, start, { catalogue: LONG_CATALOGUE });
      const field = target.querySelector('[data-recipe-option-search]');
      await type(field, 'powdered');
      for (let step = 0; step < GEMS.length; step += 1) {
        key(field, 'ArrowDown');
        await settle();
      }
      const options = [...target.ownerDocument.querySelectorAll('[role="option"]')];
      const selected = options.filter((node) => node.getAttribute('aria-selected') === 'true');
      assert.deepEqual(selected, [options.at(-1)], 'only the last match is active');
      assert.equal(field.getAttribute('aria-activedescendant'), options.at(-1).id);
      assert.equal(field.getAttribute('aria-expanded'), 'true');
      key(field, 'Enter');
      await settle();
      assert.deepEqual(await applied('keyboard'), { ...start, id: LAST.id });
    });

    it(`${surface}: a refined search still filters, and no match still says so`, async () => {
      const { target } = await mountRow(config, unnamed('component'), {
        catalogue: LONG_CATALOGUE,
      });
      const field = target.querySelector('[data-recipe-option-search]');
      await type(field, 'powdered gem 2');
      assert.deepEqual(
        suggestionIds(target),
        GEMS.filter((gem) => gem.label.startsWith('Powdered gem 2')).map((gem) => gem.id),
        'only the twenties remain'
      );
      await type(field, 'zzz');
      assert.deepEqual(suggestionIds(target), []);
      assert.ok(
        Boolean(target.ownerDocument.querySelector('[data-recipe-option-no-matches]')),
        'the empty state is reported'
      );
    });
  }

  it('the suggestion panel stays bounded and scrolls rather than growing', () => {
    const css = readStylesheet();
    const rule = css.match(
      /\.fabricate-manager \.manager-recipe-option-suggestions \{([^}]*)\}/u
    )?.[1];
    assert.ok(rule, 'the panel rule exists');
    assert.match(rule, /max-height:\s*232px/u);
    assert.match(rule, /overflow:\s*auto/u);
    assert.match(
      css.match(/\.manager-recipe-option-suggestion \{([^}]*)\}/u)?.[1] ?? '',
      /flex:\s*0 0 auto/u,
      'rows keep their height instead of shrinking into the bound'
    );
  });

  for (const kind of ['essence', 'currency', 'knowledge']) {
    it(`${kind}: the other pickers still suggest their one match`, async () => {
      const { target } = await mountRow(SURFACES['recipe ingredient'], unnamed(kind));
      await type(target.querySelector('[data-recipe-option-search]'), PICK[kind].query);
      assert.deepEqual(suggestionIds(target), [PICK[kind].id]);
    });
  }
});
