/**
 * The published `LinkField` on Fabricate's real Svelte runtime, through a fresh seam registered
 * with the adapter's own table: a drop of its `documentType`, or of any type its array lists,
 * reaches `onDrop` read from the drag's `text/plain` JSON with no Foundry global, its legacy
 * `{ pack, id }` payload with its `uuid` filled, and stops there, while a refused drop reaches
 * the host's own handler; copy, unlink and Relink each call the caller, a caller's label replaces
 * the default word, and, in a Fabricate tree with a localizer, each default word is drawn through
 * its key.
 * Limit: happy-dom lays out nothing, so geometry is the rendered suites'.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { createLangBackedI18n } from '../helpers/langBackedI18n.js';
import { installKeyedI18n, mentions } from '../helpers/localizedCopy.js';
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
const WORDS = Object.freeze({
  copy: 'FABRICATE.Admin.Manager.RecipeItem.Overview.CopyUuid',
  unlink: 'FABRICATE.Admin.Manager.Scoped.Component.UnlinkItem',
  relink: 'FABRICATE.Admin.Manager.Component.Complications.Macro.Relink',
});
const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-published-link-field-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

/** The field in a Fabricate tree, which hands it the root's localizer as every app root does. */
const treeHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-published-link-field-tree-',
  componentPath: 'src/ui/svelte/components/ItemDropZone.svelte',
  rawModules: ['src/ui/svelte/util/dropUtils.js', 'src/ui/svelte/util/appLocalizer.js'],
  compiledModules: [
    'src/ui/svelte/components/ItemDropZone.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
  ],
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
  await treeHarness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components };
  stopRecording = recordEscapes((error) => {
    escaped.push(error);
  });
});

after(async () => {
  stopRecording();
  await treeHarness.teardown();
  return harness.teardown();
});

beforeEach(() => {
  reports = [];
  escaped = [];
  targets = [];
});

afterEach(() => {
  for (const shell of targets) shell.remove();
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
  assert.deepEqual(reports, [], 'no callback or render fault was reported');
});

/** A drop event carrying `raw` as the drag's `text/plain` text. */
function dropEvent(raw) {
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', {
    value: { getData: (type) => (type === 'text/plain' ? raw : '') },
  });
  return event;
}

/** A drop of `payload` as the `text/plain` JSON a Foundry drag writes. */
function drop(element, payload) {
  const event = dropEvent(JSON.stringify(payload));
  element.dispatchEvent(event);
  return event;
}

const LINKED = Object.freeze({ uuid: 'Actor.patron', name: 'Patron' });

function mountLink(props = {}) {
  const calls = { drop: recorder(), copy: recorder(), unlink: recorder(), relink: recorder() };
  const target = fabricateTarget(targets);
  const given = {
    title: 'Drop a patron',
    documentType: 'Actor',
    onDrop: calls.drop.record,
    ...props,
  };
  const handle = ui().mount('LinkField', { target, props: given });
  const zone = () => target.querySelector('[data-manager-item-drop-zone]');
  return { target, handle, calls, zone, given };
}

describe('the published LinkField', () => {
  it('calls onDrop with the parsed payload for a drop of its documentType, reading no Foundry global', async () => {
    assert.equal(globalThis.foundry, undefined, 'the harness defines no Foundry global');
    const { calls, zone } = mountLink();
    await settle();
    const payload = { type: 'Actor', uuid: 'Actor.abc' };
    drop(zone(), payload);
    assert.deepEqual(calls.drop.calls, [[payload]]);
  });

  it('fills the uuid of a legacy { pack, id } payload before onDrop', async () => {
    const { calls, zone } = mountLink();
    await settle();
    const legacy = { type: 'Actor', pack: 'world.patrons', id: 'abc' };
    drop(zone(), legacy);
    assert.deepEqual(calls.drop.calls, [
      [{ ...legacy, uuid: `Compendium.${legacy.pack}.${legacy.id}` }],
    ]);
  });

  it('ignores a drop of another type, one with no uuid and text that is not JSON', async () => {
    const { calls, zone } = mountLink();
    await settle();
    drop(zone(), { type: 'Item', uuid: 'Item.abc' });
    drop(zone(), { type: 'Actor' });
    zone().dispatchEvent(dropEvent('not json'));
    assert.deepEqual(calls.drop.calls, []);
  });

  it('takes a drop of each type a documentType array lists, its payload naming the type that arrived', async () => {
    const documentType = ['Macro', 'Item', 'Actor'];
    const { calls, zone } = mountLink({ documentType });
    await settle();
    const payloads = documentType.map((type) => ({ type, uuid: `${type}.abc` }));
    for (const payload of payloads) drop(zone(), payload);
    assert.deepEqual(
      calls.drop.calls,
      payloads.map((payload) => [payload])
    );
  });

  it('lets a type the array does not list reach the host, and an empty array refuses every drop', async () => {
    const listed = mountLink({ documentType: ['Macro', 'Actor'] });
    const none = mountLink({ documentType: [] });
    await settle();
    const host = recorder();
    listed.target.parentElement.addEventListener('drop', host.record);
    const refused = drop(listed.zone(), { type: 'Item', uuid: 'Item.abc' });
    drop(none.zone(), { type: 'Actor', uuid: 'Actor.abc' });
    assert.deepEqual(listed.calls.drop.calls, []);
    assert.deepEqual(none.calls.drop.calls, []);
    assert.deepEqual(host.calls, [[refused]], 'the unlisted type goes on to the host');
    listed.target.parentElement.removeEventListener('drop', host.record);
  });

  it('keeps a drop it consumed from the host’s own handler, and lets a refused one reach it', async () => {
    const { calls, zone, target } = mountLink();
    await settle();
    const host = recorder();
    target.parentElement.addEventListener('drop', host.record);
    drop(zone(), { type: 'Actor', uuid: 'Actor.abc' });
    assert.equal(calls.drop.calls.length, 1);
    assert.equal(host.calls.length, 0, 'the consumed drop stops at the field');
    const refused = drop(zone(), { type: 'Item', uuid: 'Item.abc' });
    assert.deepEqual(host.calls, [[refused]], 'the refused drop reaches the host');
    target.parentElement.removeEventListener('drop', host.record);
  });

  it('calls onCopy with the linked value and onUnlink with no argument', async () => {
    const { calls, target, given } = mountLink({ value: LINKED });
    const linked = mountLink({
      value: LINKED,
      onCopy: calls.copy.record,
      onUnlink: calls.unlink.record,
    });
    await settle();
    assert.ok(!target.querySelector('button'), 'no action is drawn without its handler');
    const [copy, unlink] = linked.target.querySelectorAll('button');
    copy.click();
    unlink.click();
    assert.deepEqual(calls.copy.calls, [[linked.given.value]]);
    assert.deepEqual(calls.unlink.calls, [[]]);
    assert.equal(given.value, LINKED, 'the caller’s value is the one handed back');
  });

  it('draws Relink in the missing face with the caller’s label, calling onRelink with no argument', async () => {
    const relink = recorder();
    const relinkLabel = 'Bind the patron again';
    const { target } = mountLink({
      value: { uuid: 'Actor.gone', name: 'Old patron' },
      state: 'missing',
      onRelink: relink.record,
      relinkLabel,
    });
    await settle();
    const button = target.querySelector('[data-item-drop-zone-relink]');
    assert.equal(button.textContent.trim(), relinkLabel);
    button.click();
    assert.deepEqual(relink.calls, [[]]);
    const linked = mountLink({ value: LINKED, onRelink: relink.record });
    await settle();
    assert.ok(
      !linked.target.querySelector('[data-item-drop-zone-relink]'),
      'no Relink while linked'
    );
  });

  describe('extra actions', () => {
    const ACTIONS = Object.freeze([
      { id: 'sheet', label: 'Open sheet', icon: 'fas fa-up-right-from-square' },
      { id: 'notes', label: 'Notes', ariaLabel: 'Open the patron notes' },
      { id: 'pin', label: 'Pin', icon: 'fas fa-thumbtack', ariaLabel: 'Pin the patron' },
    ]);
    const drawn = (target) =>
      [...target.querySelectorAll('[data-item-drop-zone-action]')].map(
        (button) => button.dataset.itemDropZoneAction
      );

    it('draws them in the linked face before copy and unlink, each press calling onAction with its id and the value', async () => {
      const action = recorder();
      const noop = () => {};
      const { target } = mountLink({
        value: LINKED,
        actions: ACTIONS,
        onAction: action.record,
        onCopy: noop,
        onUnlink: noop,
      });
      await settle();
      const buttons = [
        ...target.querySelector('.manager-item-drop-zone-actions').querySelectorAll('button'),
      ];
      assert.equal(buttons.length, ACTIONS.length + 2);
      assert.deepEqual(drawn(target), ['sheet', 'notes', 'pin'], 'in the order given');
      assert.ok(
        buttons.slice(0, ACTIONS.length).every((button) => 'itemDropZoneAction' in button.dataset),
        'ahead of the field’s own copy and unlink'
      );
      buttons[0].click();
      buttons[1].click();
      assert.deepEqual(action.calls, [
        ['sheet', LINKED],
        ['notes', LINKED],
      ]);
    });

    it('names an icon button by ariaLabel, else label, and shows a text button’s label', async () => {
      const { target } = mountLink({ value: LINKED, actions: ACTIONS, onAction: () => {} });
      await settle();
      const button = (id) => target.querySelector(`[data-item-drop-zone-action="${id}"]`);
      assert.equal(button('sheet').getAttribute('aria-label'), ACTIONS[0].label);
      assert.equal(button('pin').getAttribute('aria-label'), ACTIONS[2].ariaLabel);
      assert.ok(Boolean(button('sheet').querySelector('i')), 'an icon entry draws its glyph');
      assert.equal(button('notes').textContent.trim(), ACTIONS[1].label);
      assert.equal(button('notes').getAttribute('aria-label'), ACTIONS[1].ariaLabel);
      assert.ok(!button('notes').querySelector('i'), 'an entry with no icon is a text button');
    });

    it('draws none without a handler, nor in the missing, empty or compact faces', async () => {
      const noHandler = mountLink({ value: LINKED, actions: ACTIONS });
      const missing = mountLink({
        value: LINKED,
        state: 'missing',
        actions: ACTIONS,
        onAction: () => {},
      });
      const empty = mountLink({ actions: ACTIONS, onAction: () => {} });
      const compact = mountLink({
        value: LINKED,
        compact: true,
        actions: ACTIONS,
        onAction: () => {},
      });
      await settle();
      for (const field of [noHandler, missing, empty, compact]) {
        assert.deepEqual(drawn(field.target), []);
      }
    });

    it('skips an entry without a non-blank id and label and draws the rest', async () => {
      const { target } = mountLink({
        value: LINKED,
        actions: [
          null,
          'x',
          { label: 'No id' },
          { id: 'a' },
          { id: ' ', label: 'Blank' },
          ACTIONS[0],
        ],
        onAction: () => {},
      });
      await settle();
      assert.deepEqual(drawn(target), ['sheet']);
      const none = mountLink({ value: LINKED, actions: 'sheet', onAction: () => {} });
      await settle();
      assert.deepEqual(drawn(none.target), []);
    });

    it('disables each with the field and redraws on update', async () => {
      const { target, handle, given } = mountLink({
        value: LINKED,
        actions: ACTIONS,
        onAction: () => {},
        disabled: true,
      });
      await settle();
      assert.ok(
        [...target.querySelectorAll('[data-item-drop-zone-action]')].every(
          (button) => button.disabled
        )
      );
      handle.update({ ...given, disabled: false, actions: [ACTIONS[0]] });
      await settle();
      assert.deepEqual(drawn(target), ['sheet']);
    });
  });

  it('draws each blank label as its key’s English, having no localizer to read', async () => {
    const { localize } = createLangBackedI18n(repoRoot);
    const noop = () => {};
    const { target } = mountLink({
      value: { uuid: 'Actor.gone', name: 'Old patron' },
      state: 'missing',
      onCopy: noop,
      onUnlink: noop,
      onRelink: noop,
      copyLabel: '',
      unlinkLabel: '',
      relinkLabel: '',
    });
    await settle();
    const relink = target.querySelector('[data-item-drop-zone-relink]');
    const named = [...target.querySelectorAll('button')]
      .filter((button) => button !== relink)
      .map((button) => button.getAttribute('aria-label'));
    assert.deepEqual(named, [localize(WORDS.copy), localize(WORDS.unlink)]);
    assert.equal(relink.textContent.trim(), localize(WORDS.relink));
  });

  it('refuses the withheld kind, hookAttrs and unlinkDataAttr, and a companion shell', () => {
    for (const key of ['kind', 'hookAttrs', 'unlinkDataAttr']) {
      const target = fabricateTarget(targets);
      assert.throws(() => ui().mount('LinkField', { target, props: { [key]: 'x' } }), {
        name: 'TypeError',
        message: `${REFUSAL}"${key}" is not a prop of LinkField`,
      });
    }
    assert.throws(() => ui().mount('LinkField', { target: companionTarget(targets), props: {} }), {
      name: 'TypeError',
      message: `${REFUSAL}LinkField needs a Fabricate window ancestor`,
    });
  });
});

describe('the LinkField default words in a Fabricate tree', () => {
  let restoreI18n;
  before(() => {
    restoreI18n = installKeyedI18n();
  });
  after(() => restoreI18n());

  it('draws Copy UUID, Unlink and Relink through their keys when the caller’s labels are blank', async () => {
    const noop = () => {};
    const root = await treeHarness.mount({
      value: { uuid: 'Actor.gone', name: 'Old patron' },
      state: 'missing',
      onCopy: noop,
      onUnlink: noop,
      onRelink: noop,
      copyLabel: '',
      unlinkLabel: '',
      relinkLabel: '',
    });
    await settle();
    const relink = root.querySelector('[data-item-drop-zone-relink]');
    const named = [...root.querySelectorAll('button')]
      .filter((button) => button !== relink)
      .map((button) => button.getAttribute('aria-label'));
    assert.ok(mentions(named[0], WORDS.copy));
    assert.ok(mentions(named[1], WORDS.unlink));
    assert.ok(mentions(relink.textContent, WORDS.relink));
  });

  it('reads a drop through the root’s drag reader, not the drag’s text/plain JSON', async () => {
    const { APP_DRAG_READER } = await treeHarness.loadRawModule(
      'src/ui/svelte/util/appLocalizer.js'
    );
    const bridged = { type: 'Actor', uuid: 'Actor.bridged' };
    const dropped = recorder();
    const root = await treeHarness.mount(
      { title: 'Drop a patron', documentType: 'Actor', onDrop: dropped.record },
      { context: [[APP_DRAG_READER, () => bridged]] }
    );
    await settle();
    drop(root.querySelector('[data-manager-item-drop-zone]'), { type: 'Actor', uuid: 'Actor.raw' });
    assert.deepEqual(dropped.calls, [[bridged]]);
  });
});
