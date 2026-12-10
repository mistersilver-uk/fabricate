/** The library's `<DropTarget>`: its idle, over, rejected and disabled faces, and its drop. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createRawSnippet, flushSync } from '../../node_modules/svelte/src/index-client.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const DROP_TARGET_PATH = 'src/ui/svelte/components/DropTarget.svelte';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-drop-target-',
  rawModules: [...FOUNDRY_BRIDGE_RAW_MODULES, 'src/ui/svelte/actions/dragDrop.js'],
  compiledModules: ['src/ui/svelte/components/Medallion.svelte', DROP_TARGET_PATH],
  componentPath: DROP_TARGET_PATH,
});

const picker = createRawSnippet(() => ({
  render: () => '<button type="button" data-probe-picker="">Search</button>',
}));

function fire(node, type, data = null) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  if (data !== null) event.dataTransfer = { getData: () => JSON.stringify(data) };
  node.dispatchEvent(event);
  flushSync();
}

const surfaceOf = (root) => root.querySelector('.fab-drop-target');
const glyphOf = (surface) =>
  surface.querySelector(':scope .fab-medallion i, :scope > .fab-drop-target-glyph');

describe('DropTarget', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('renders its idle banner with the caller class, name, hint hooks and rest attributes', async () => {
    const root = await harness.mount({
      title: 'Title',
      hint: 'Hint',
      icon: 'fas fa-hand-pointer',
      ariaLabel: 'Zone',
      class: 'is-caller',
      hintProps: { 'data-probe-hint': '' },
      'data-probe': '',
    });
    const surface = surfaceOf(root);
    assert.equal(surface.tagName, 'SECTION');
    assert.ok(surface.classList.contains('is-caller'), 'the caller class is appended');
    assert.ok(!surface.classList.contains('is-stack'), 'banner is the default layout');
    assert.equal(surface.dataset.dropTarget, 'idle');
    assert.equal(surface.getAttribute('aria-label'), 'Zone');
    assert.ok(surface.hasAttribute('data-probe'));
    assert.ok(Boolean(surface.querySelector('.fab-drop-target-hint[data-probe-hint]')));
    assert.ok(glyphOf(surface).classList.contains('fa-hand-pointer'), 'the caller glyph at rest');
  });

  it('holds the over face across repeated dragovers and a move inside, then clears', async () => {
    const changes = [];
    const root = await harness.mount({
      title: 'Title',
      onActiveChange: (a) => {
        changes.push(a);
      },
    });
    const surface = surfaceOf(root);
    for (let index = 0; index < 3; index += 1) fire(surface, 'dragover');
    const inner = new Event('dragleave', { bubbles: true });
    inner.relatedTarget = surface.querySelector('.fab-drop-target-copy');
    surface.dispatchEvent(inner);
    flushSync();
    assert.equal(surface.dataset.dropTarget, 'over', 'a move onto a child keeps the over face');
    assert.ok(surface.classList.contains('is-drop-active'), 'the solid, ringed over edge');
    assert.ok(surface.querySelector('.fab-medallion').classList.contains('is-ink-accent'));
    fire(surface, 'dragleave');
    assert.equal(surface.dataset.dropTarget, 'idle');
    assert.ok(!surface.classList.contains('is-drop-active'));
    assert.deepEqual(changes, [true, false]);
  });

  it('hands the raw payload to onDrop and clears the over face', async () => {
    const dropped = [];
    const root = await harness.mount({
      title: 'Title',
      onDrop: (data) => {
        dropped.push(data);
      },
    });
    const surface = surfaceOf(root);
    const payload = { type: 'Item', uuid: 'Item.one' };
    fire(surface, 'dragover');
    fire(surface, 'drop', payload);
    assert.deepEqual(dropped, [payload]);
    assert.equal(surface.dataset.dropTarget, 'idle');
  });

  it('draws a rejected verdict with the alert glyph, and the over face over it', async () => {
    const root = await harness.mount({ title: 'Title', hint: 'Why', rejected: true });
    const surface = surfaceOf(root);
    assert.equal(surface.dataset.dropTarget, 'rejected');
    assert.ok(surface.classList.contains('is-rejected'));
    assert.ok(glyphOf(surface).classList.contains('fa-triangle-exclamation'));
    assert.ok(surface.querySelector('.fab-medallion').classList.contains('is-ink-warning'));
    fire(surface, 'dragover');
    assert.equal(surface.dataset.dropTarget, 'over');
    assert.ok(!surface.classList.contains('is-rejected'));
    assert.ok(glyphOf(surface).classList.contains('fa-download'), 'the caller glyph returns');
  });

  it('refuses a drop while disabled and draws no over face', async () => {
    const dropped = [];
    const root = await harness.mount({
      title: 'Title',
      disabled: true,
      onDrop: (data) => {
        dropped.push(data);
      },
    });
    const surface = surfaceOf(root);
    assert.ok(surface.classList.contains('is-disabled'));
    fire(surface, 'dragover');
    assert.equal(surface.dataset.dropTarget, 'idle');
    fire(surface, 'drop', { type: 'Item', uuid: 'Item.one' });
    assert.deepEqual(dropped, []);
  });

  it('stacks a bare glyph over the copy over the caller controls, which keep tab order', async () => {
    const root = await harness.mount({ title: 'Title', layout: 'stack', children: picker });
    const surface = surfaceOf(root);
    assert.ok(surface.classList.contains('is-stack'));
    assert.ok(!surface.querySelector('.fab-medallion'), 'no glyph chip in a stack');
    const order = [...surface.children].map(
      (child) => child.className.split(' ', 1)[0] || child.tagName
    );
    assert.deepEqual(order, ['fab-drop-target-glyph', 'fab-drop-target-copy', 'BUTTON']);
    assert.ok(!surface.hasAttribute('tabindex'), 'the surface is not a tab stop');
    assert.ok(!surface.hasAttribute('aria-label'), 'unnamed without an ariaLabel');
  });
});
