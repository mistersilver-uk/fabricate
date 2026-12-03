/** The Preview's macro lines (issue 3020): no line until the name resolves, a miss reads missing. */
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-preview-macro-lines-',
  rawModules: ['src/ui/model/macroReference.js'],
  compiledModules: [
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewMacroLines.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewMacroLines.svelte',
});

const RAW_UUID = 'Macro.raw-uuid-1';
const line = (uuid = RAW_UUID) => ({
  uuid,
  ran: (name) => `${name} runs on Iron bar with Heat 9.`,
  missing: 'The macro for Iron bar no longer resolves.',
});
const settle = () => new Promise((done) => setTimeout(done, 0));
const lineNodes = (target) => [...target.querySelectorAll('[data-iterative-preview-macro-line]')];

describe('PreviewMacroLines', () => {
  const realFromUuid = globalThis.fromUuid;
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => {
    Reflect.set(globalThis, 'fromUuid', realFromUuid);
  });

  it('draws no line until the name resolves, and never the raw uuid', async () => {
    let release;
    Reflect.set(globalThis, 'fromUuid', () => new Promise((done) => (release = done)));
    const target = await harness.mount({ lines: [line()] });
    assert.equal(lineNodes(target).length, 0);
    release({ name: 'Quality from counters' });
    await settle();
    const [node] = lineNodes(target);
    assert.match(node.textContent, /Quality from counters runs on Iron bar with Heat 9\./);
    assert.equal(node.hasAttribute('data-iterative-preview-macro-missing'), false);
    assert.equal(target.textContent.includes(RAW_UUID), false);
    harness.remount();
  });

  it('a miss draws the missing form, with no raw uuid', async () => {
    Reflect.set(globalThis, 'fromUuid', async () => null);
    const target = await harness.mount({ lines: [line()] });
    await settle();
    const [node] = lineNodes(target);
    assert.ok(node.hasAttribute('data-iterative-preview-macro-missing'));
    assert.match(node.textContent, /no longer resolves/);
    assert.equal(target.textContent.includes(RAW_UUID), false);
    harness.remount();
  });

  it('a synchronous resolver settles without looping', async () => {
    Reflect.set(globalThis, 'fromUuid', undefined);
    const target = await harness.mount({ lines: [line()] });
    await settle();
    assert.equal(lineNodes(target).length, 1);
    harness.remount();
  });

  it('a rejected lookup draws the missing form', async () => {
    Reflect.set(globalThis, 'fromUuid', async () => {
      throw new Error('pack offline');
    });
    const target = await harness.mount({ lines: [line()] });
    await settle();
    assert.ok(lineNodes(target)[0].hasAttribute('data-iterative-preview-macro-missing'));
    harness.remount();
  });

  it('unmounting before the lookup resolves cancels it, drawing nothing and throwing nothing', async () => {
    let release;
    Reflect.set(globalThis, 'fromUuid', () => new Promise((done) => (release = done)));
    const target = await harness.mount({ lines: [line()] });
    harness.remount();
    release({ name: 'Late' });
    await settle();
    assert.equal(target.querySelectorAll('[data-iterative-preview-macro-line]').length, 0);
  });

  it('refetches a name only when the set of macros changes or a linked Macro is renamed', async () => {
    const asked = [];
    Reflect.set(globalThis, 'fromUuid', async (uuid) => {
      asked.push(uuid);
      return { name: uuid };
    });
    await harness.mount({ lines: [line('Macro.a')] });
    await settle();
    await harness.setProps({ lines: [line('Macro.a')] });
    await settle();
    assert.deepEqual(asked, ['Macro.a'], 'a recompute with the same links asks nothing');
    const target = await harness.setProps({ lines: [line('Macro.b')] });
    await settle();
    assert.deepEqual(asked, ['Macro.a', 'Macro.b']);
    assert.match(lineNodes(target)[0].textContent, /^\s*Macro\.b runs/);
    harness.remount();
  });

  describe('a renamed macro', () => {
    const realHooks = globalThis.Hooks;
    let listeners;
    beforeEach(() => {
      listeners = new Map();
      let next = 1;
      Reflect.set(globalThis, 'Hooks', {
        on: (event, fn) => (listeners.set(next, { event, fn }), next++),
        off: (_event, id) => listeners.delete(id),
        callAll: (event, ...args) => {
          for (const row of listeners.values()) if (row.event === event) row.fn(...args);
        },
      });
    });
    afterEach(() => Reflect.set(globalThis, 'Hooks', realHooks));

    it('shows the current name after the Macro is renamed', async () => {
      const doc = { uuid: 'Macro.a', name: 'Before' };
      Reflect.set(globalThis, 'fromUuid', async () => doc);
      const target = await harness.mount({ lines: [line('Macro.a')] });
      await settle();
      assert.match(lineNodes(target)[0].textContent, /^\s*Before runs/);
      doc.name = 'After';
      globalThis.Hooks.callAll('updateMacro', doc, { name: 'After' });
      await settle();
      assert.match(lineNodes(target)[0].textContent, /^\s*After runs/);
      harness.remount();
    });

    it('keeps the missing form when a deleted macro is then renamed', async () => {
      let doc = { uuid: 'Macro.a', name: 'Before' };
      Reflect.set(globalThis, 'fromUuid', async () => doc);
      const target = await harness.mount({ lines: [line('Macro.a')] });
      await settle();
      const gone = doc;
      doc = null;
      globalThis.Hooks.callAll('deleteMacro', gone);
      await settle();
      assert.ok(lineNodes(target)[0].hasAttribute('data-iterative-preview-macro-missing'));
      globalThis.Hooks.callAll('updateMacro', gone, { name: 'Late' });
      await settle();
      assert.ok(lineNodes(target)[0].hasAttribute('data-iterative-preview-macro-missing'));
      harness.remount();
    });

    it('removes its subscriptions on unmount, so a later rename draws nothing', async () => {
      const doc = { uuid: 'Macro.a', name: 'Before' };
      Reflect.set(globalThis, 'fromUuid', async () => doc);
      const target = await harness.mount({ lines: [line('Macro.a')] });
      await settle();
      assert.ok(listeners.size > 0);
      harness.remount();
      assert.equal(listeners.size, 0);
      globalThis.Hooks.callAll('updateMacro', doc, { name: 'After' });
      await settle();
      assert.equal(target.querySelectorAll('[data-iterative-preview-macro-line]').length, 0);
    });
  });

  it('a uuid change mid-resolve drops the old answer', async () => {
    const pending = new Map();
    Reflect.set(globalThis, 'fromUuid', (uuid) => new Promise((done) => pending.set(uuid, done)));
    await harness.mount({ lines: [line('Macro.a')] });
    const target = await harness.setProps({ lines: [line('Macro.b')] });
    pending.get('Macro.a')({ name: 'Old' });
    pending.get('Macro.b')({ name: 'New' });
    await settle();
    assert.deepEqual(
      lineNodes(target).map((node) => node.textContent.trim().split(' ', 1)[0]),
      ['New']
    );
    harness.remount();
  });

  it('draws the missing form as a warning and the linked form as neutral', async () => {
    Reflect.set(globalThis, 'fromUuid', async (uuid) =>
      uuid === 'Macro.gone' ? null : { name: 'Ok' }
    );
    const target = await harness.mount({ lines: [line('Macro.a'), line('Macro.gone')] });
    await settle();
    const tones = lineNodes(target).map((node) => node.getAttribute('data-callout-tone'));
    assert.deepEqual(tones, ['neutral', 'warning']);
    harness.remount();
  });
});
