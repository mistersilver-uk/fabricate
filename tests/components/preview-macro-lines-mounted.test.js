/** The Preview's macro lines (issue 3020): no line until the name resolves, a miss reads missing. */
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';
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
});
