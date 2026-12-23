/**
 * The published `PickerRow` and `KindAdder` on Fabricate's real Svelte runtime, through a fresh
 * seam registered with the adapter's own table, with no localizer: the value shape `onChange`
 * forwards, held until the companion updates it, the name `onCreate` hands over, the `trailing`
 * and `detail` slots, the `labels` copy a published mount draws in place of its English fallback, the kind menu
 * `onAdd` and `kindLabels` word, and the Fabricate window root each requires. Asserted by hook and key, never by English the row supplies.
 * Limit: happy-dom lays out nothing, so a row's look is the View Lab's published specimens'.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { recorder } from '../helpers/publishedComponentFakes.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  companionTarget,
  fabricateTarget,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const REFUSAL = 'Fabricate | published components: ';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-picker-row-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let escaped;
let targets;
let stopRecording;

const ui = () =>
  shippedSeam({
    ...seamParts,
    report: (...args) => {
      reports.push(args);
    },
  });

before(async () => {
  await harness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components };
  stopRecording = recordEscapes((error) => {
    escaped.push(error);
  });
});

after(() => {
  stopRecording();
  return harness.teardown();
});

beforeEach(() => {
  reports = [];
  escaped = [];
  targets = [];
});

afterEach(() => {
  for (const shell of targets) shell.remove();
  assert.deepEqual(reports, [], 'the seam reported nothing');
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
});

const CATALOGUE = Object.freeze({
  component: [
    { id: 'c-iron', label: 'Iron ingot', icon: 'fas fa-cube' },
    { id: 'c-coal', label: 'Coal', icon: 'fas fa-cube' },
  ],
  tags: [
    { id: 'herb', label: 'herb', icon: 'fas fa-tag' },
    { id: 'rare', label: 'rare', icon: 'fas fa-tag' },
  ],
  standing: [{ id: 'f-guild', label: 'Guild', levels: [{ id: 'r-1', label: 'Initiate' }] }],
});

/** The published value of an unnamed row of `kind`: the row's own shape, stated whole. */
const unnamed = (kind) => ({ kind, id: '', tags: [], tagMatch: 'any', quantity: 1 });

/** A row mounted with `props` over a component row's, its callbacks recorded. */
function mountRow(props = {}, target = fabricateTarget(targets)) {
  const change = recorder();
  const create = recorder();
  const all = {
    value: unnamed('component'),
    kinds: ['component', 'tags'],
    catalogue: CATALOGUE,
    onChange: change.record,
    ...props,
  };
  if (props.onCreate === true) all.onCreate = create.record;
  const handle = ui().mount('PickerRow', { target, props: all });
  return { target, handle, props: all, changes: change.calls, creates: create.calls };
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

/** `name` refused in a companion's shell, with no Fabricate window ancestor. */
function refusedOutside(name, props) {
  const target = companionTarget(targets);
  const mount = () => ui().mount(name, { target, props: { ...props, onChange() {}, onAdd() {} } });
  assert.throws(mount, {
    name: 'TypeError',
    message: `${REFUSAL}${name} needs a Fabricate window ancestor`,
  });
  assert.equal(target.childNodes.length, 0);
}

const searchIn = (target) => target.querySelector('[data-recipe-option-search]');
const tagsOf = (target) =>
  [...target.querySelectorAll('[data-recipe-tag]')].map((chip) => chip.dataset.recipeTag);

describe('the published PickerRow value', () => {
  it('forwards the row’s own shape whole on a choice, one argument, with no amount/anyOf form', async () => {
    const { target, changes } = mountRow();
    await type(searchIn(target), 'iron');
    await click(document.querySelector('[data-recipe-option-suggestion="c-iron"]'));
    assert.deepEqual(changes, [[{ ...unnamed('component'), id: 'c-iron' }]]);
    const [[next]] = changes;
    assert.ok(!Object.hasOwn(next, 'amount') && !Object.hasOwn(next, 'anyOf'));
  });

  it('carries the tag policy as tagMatch, all-of told apart from any-of', async () => {
    const start = { ...unnamed('tags'), tags: ['herb'] };
    const { target, changes } = mountRow({ value: start });
    await click(target.querySelector('[data-recipe-tag-match="all"]').querySelector('input'));
    assert.deepEqual(changes, [[{ ...start, tagMatch: 'all' }]]);
  });

  it('holds the value it was given until the companion updates it, so a refusal rolls back', async () => {
    const start = { ...unnamed('tags'), tags: ['herb', 'rare'] };
    const { target, handle, props, changes } = mountRow({ value: start });
    const chip = target.querySelector('[data-recipe-tag="herb"]');
    await click(chip.querySelector('[data-recipe-remove="tag"]'));
    assert.deepEqual(changes, [[{ ...start, tags: ['rare'] }]]);
    assert.equal(handle.update({ ...props }), true, 'the companion refuses: the same value');
    await settle();
    assert.deepEqual(tagsOf(target), ['herb', 'rare'], 'the refused removal is drawn back');
    assert.equal(handle.update({ ...props, value: changes[0][0] }), true);
    await settle();
    assert.deepEqual(tagsOf(target), ['rare'], 'the accepted removal is drawn');
  });
});

describe('the published PickerRow callbacks and slot', () => {
  it('hands onCreate the kind and the trimmed name, and writes nothing', async () => {
    const { target, changes, creates } = mountRow({
      value: unnamed('standing'),
      kinds: ['standing'],
      createTemplates: { standing: 'New faction “{name}”' },
      onCreate: true,
    });
    await type(searchIn(target), '  Thieves  ');
    await click(document.querySelector('[data-recipe-option-create]'));
    assert.deepEqual(creates, [['standing', 'Thieves']]);
    assert.deepEqual(changes, []);
  });

  it('adds a typed tag to the value it forwards and hands onCreate the name, drawn once updated', async () => {
    const start = { ...unnamed('tags'), tags: ['herb'] };
    const { target, handle, props, changes, creates } = mountRow({ value: start, onCreate: true });
    await click(target.querySelector('[data-recipe-add-tag]'));
    await type(document.querySelector('.fabricate-picker-popover input'), 'Moss');
    await click(document.querySelector('[data-popover-offer="tags"]'));
    assert.deepEqual(changes, [[{ ...start, tags: ['herb', 'moss'] }]]);
    assert.deepEqual(creates, [['tags', 'moss']]);
    assert.deepEqual(tagsOf(target), ['herb'], 'held until the companion updates');
    assert.equal(handle.update({ ...props, value: changes[0][0] }), true);
    await settle();
    assert.deepEqual(tagsOf(target), ['herb', 'moss']);
  });

  it('draws the trailing slot element inside the row', () => {
    const { target, handle } = mountRow({ trailing: true });
    const slot = handle.slot('trailing');
    assert.equal(slot?.tagName, 'SPAN');
    assert.ok(target.querySelector('.fabricate-picker-row').contains(slot));
  });

  it('draws the leading slot span first in the row’s controls, and none unless asked', async () => {
    const { target, handle, props } = mountRow({ leading: true, trailing: true });
    const slot = handle.slot('leading');
    const controls = target
      .querySelector('.fabricate-picker-row')
      .querySelector(':scope > .manager-recipe-option-controls');
    assert.equal(slot?.tagName, 'SPAN');
    assert.equal(controls.firstElementChild.contains(slot), true, 'first, before the amount');
    assert.equal(controls.firstElementChild.contains(handle.slot('trailing')), false);
    handle.update({ ...props, leading: false });
    await settle();
    assert.equal(target.contains(slot), false);
  });

  it('draws the detail slot element last inside the row, and none unless asked', async () => {
    const { target, handle, props } = mountRow({ detail: true });
    const slot = handle.slot('detail');
    assert.equal(slot?.tagName, 'DIV');
    assert.ok(target.querySelector('.fabricate-picker-row').lastElementChild.contains(slot));
    handle.update({ ...props, detail: false });
    await settle();
    assert.equal(target.contains(slot), false);
  });
});

describe('the published PickerRow copy, with no localizer', () => {
  it('draws the labels members, filling {name}, where the row has no words of its own', async () => {
    const labels = { search: 'Find a part', clear: 'Drop {name}' };
    const bare = mountRow({ labels });
    assert.equal(searchIn(bare.target).getAttribute('placeholder'), labels.search);
    const named = mountRow({ labels, value: { ...unnamed('component'), id: 'c-iron' } });
    const clear = named.target.querySelector('[data-recipe-option-clear]');
    assert.equal(clear.getAttribute('aria-label'), 'Drop Iron ingot');
    const fallback = mountRow();
    assert.notEqual(searchIn(fallback.target).getAttribute('placeholder'), labels.search);
    assert.doesNotMatch(searchIn(fallback.target).getAttribute('placeholder'), /FABRICATE\./);
  });
});

describe('the published PickerRow names', () => {
  const nameOf = (target, selector) => target.querySelector(selector)?.getAttribute('aria-label');
  const NAMED = Object.freeze({
    remove: '[data-recipe-remove="alternative"]',
    kind: '.fabricate-select-trigger[data-recipe-option-kind]',
    amount: '[data-recipe-option-quantity]',
    decrement: '[data-stepper-decrement]',
    increment: '[data-stepper-increment]',
    menu: '.manager-recipe-or-trigger',
  });
  const iron = { ...unnamed('component'), id: 'c-iron' };

  it('names each control by the companion’s copy, filling {name} with the subject', () => {
    const { target } = mountRow({
      value: iron,
      allowAny: true,
      onSelect() {},
      removeLabel: 'Drop {name}',
      menuHeading: 'Or accept',
      labels: { kind: 'Kind of {name}' },
      amountLabels: {
        ariaLabel: 'How many {name}',
        decrementLabel: 'Fewer',
        incrementLabel: 'More',
      },
    });
    assert.deepEqual(
      Object.fromEntries(Object.entries(NAMED).map(([key, value]) => [key, nameOf(target, value)])),
      {
        remove: 'Drop Iron ingot',
        kind: 'Kind of Iron ingot',
        amount: 'How many Iron ingot',
        decrement: 'Fewer',
        increment: 'More',
        menu: 'or… Or accept',
      }
    );
  });

  it('names each control by Fabricate’s own words where the companion passes none', () => {
    const { target } = mountRow({ value: iron, allowAny: true, onSelect() {} });
    for (const [key, selector] of Object.entries(NAMED)) {
      const name = nameOf(target, selector);
      assert.ok(name && !name.startsWith('FABRICATE.'), `${key} is named`);
    }
  });

  it('names the tag policy radios and a tag chip’s remove by labels', () => {
    const { target } = mountRow({
      value: { ...unnamed('tags'), tags: ['herb'] },
      labels: { tagMatchAny: 'Any', tagMatchAll: 'Every', removeTag: 'Untag' },
    });
    assert.equal(nameOf(target, '[data-recipe-tag="herb"] [data-recipe-remove="tag"]'), 'Untag');
    const radios = ['any', 'all'].map((mode) =>
      target.querySelector(`[data-recipe-tag-match="${mode}"]`).textContent.trim()
    );
    assert.deepEqual(radios, ['Any', 'Every']);
  });
});

describe('the published PickerRow root', () => {
  it('draws under a Fabricate window root with no root of its own', () => {
    const { target } = mountRow();
    assert.ok(target.firstElementChild.classList.contains('fabricate-picker-row'));
  });

  it('refuses a target with no Fabricate window ancestor, and renders nothing', () => {
    refusedOutside('PickerRow', { value: unnamed('component'), kinds: ['component'] });
  });

  it('does not forward allowAllOf, which the editor alone passes', () => {
    const target = fabricateTarget(targets);
    const props = { value: unnamed('component'), kinds: ['component'], allowAllOf: true };
    assert.throws(() => ui().mount('PickerRow', { target, props: { ...props, onChange() {} } }), {
      name: 'TypeError',
    });
    assert.ok(!target.querySelector('[data-recipe-option]'), 'nothing is drawn');
  });
});

/** An adder mounted with `props` over a two-kind adder's, its `onAdd` recorded. */
function mountAdder(props = {}, target = fabricateTarget(targets)) {
  const add = recorder();
  const handle = ui().mount('KindAdder', {
    target,
    props: { kinds: ['component', 'tags'], label: 'Add', onAdd: add.record, ...props },
  });
  return { target, handle, adds: add.calls, trigger: () => target.querySelector('button') };
}

describe('the published KindAdder names', () => {
  it('names the trigger by label and each menu item by kindLabels, or else by its kind', async () => {
    const { trigger } = mountAdder({ label: 'Add part', kindLabels: { component: 'Part' } });
    assert.equal(trigger().textContent.trim(), 'Add part');
    await click(trigger());
    const items = [...document.querySelectorAll('[role="menu"] [data-menu-item]')];
    assert.deepEqual(
      items.map((item) => item.textContent.trim().length > 0),
      [true, true]
    );
    assert.equal(items[0].textContent.trim(), 'Part');
  });

  it('names the headed menu by the heading the companion passes', async () => {
    const headed = mountAdder({ heading: 'Add a requirement' });
    await click(headed.trigger());
    const list = document.querySelector('[data-action-menu-list]');
    assert.equal(list.getAttribute('role'), 'menu');
    const heading = document.querySelector(`[id="${list.getAttribute('aria-labelledby')}"]`);
    assert.equal(heading.textContent.trim(), 'Add a requirement');
  });
});

describe('the published KindAdder', () => {
  it('lists the offered kinds as hooked menu items in kindLabels’ words, and adds the chosen one', async () => {
    const { trigger, adds } = mountAdder({ kindLabels: { component: 'Part', tags: 'Label' } });
    assert.equal(trigger().getAttribute('aria-haspopup'), 'menu');
    await click(trigger());
    assert.equal(trigger().getAttribute('aria-expanded'), 'true');
    const items = [...document.querySelectorAll('[role="menu"] [data-menu-item]')];
    assert.deepEqual(
      items.map((item) => [item.dataset.menuItem, item.textContent.trim()]),
      [
        ['component', 'Part'],
        ['tag', 'Label'],
      ]
    );
    await click(items[1]);
    assert.deepEqual(adds, [['tags']]);
  });

  it('adds the one offered kind directly, with no menu', async () => {
    const { trigger, adds } = mountAdder({ kinds: ['standing'] });
    assert.ok(!trigger().hasAttribute('aria-haspopup'));
    await click(trigger());
    assert.deepEqual(adds, [['standing']]);
    assert.ok(document.querySelector('[role="menu"]') === null, 'no menu opens');
  });

  it('refuses a target with no Fabricate window ancestor, and renders nothing', () => {
    refusedOutside('KindAdder', { kinds: ['component'], label: 'Add' });
  });
});
