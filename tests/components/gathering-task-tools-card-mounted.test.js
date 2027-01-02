/**
 * The gathering task editor's Required tools card, mounted in the editor: picker rows over the
 * task's single Tools and any-one-of groups, each edit one `{ toolIds, toolAlternatives }` patch,
 * a stale reference and a Tool asked for twice warned in the card and on Validation, and an empty
 * library's state with its clear control.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const TASKS = 'FABRICATE.Admin.Manager.Environment.Tasks';
const CARD = '[data-gathering-task-required-tools]';
const LIBRARY = [
  { id: 'pick', label: 'Pickaxe', componentName: '', componentImg: '' },
  { id: 'shovel', label: 'Shovel', componentName: '', componentImg: '' },
  { id: 'lamp', label: 'Lamp', componentName: '', componentImg: '' },
];

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-tools-card-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

/** Mount one task, its patches written back as the host does; `library` is the system's Tools. */
async function mountTask(tools, { library = LIBRARY, tab = 'overview' } = {}) {
  const updates = [];
  let current = { id: 'task-1', name: 'Mine', dropRows: [], ...tools };
  const root = await harness.mount({
    task: current,
    activeTab: tab,
    studio: taskStudioOf({ mode: 'd100', tools: library, toolsLibrary: library }),
    onTabChange: (next) => void harness.setProps({ activeTab: next }),
    onUpdateTask: (patch) => {
      updates.push(patch);
      current = { ...current, ...patch };
      void harness.setProps({ task: current });
    },
  });
  const settle = async () => {
    await tick();
    flushSync();
  };
  return {
    root,
    updates,
    settle,
    card: () => root.querySelector(CARD),
    group: (id) => root.querySelector(`${CARD} [data-recipe-group-id="${id}"]`),
    /** Open the Validation tab and press the View of the row `id`. */
    viewRow: async (id) => {
      await harness.setProps({ activeTab: 'validation' });
      const row = root.querySelector(`[data-gathering-task-validation-check="${id}"]`);
      assert.ok(Boolean(row), `the ${id} row is drawn`);
      assert.match(row.className, /\bis-warn\b/);
      row.querySelector('[data-gathering-task-validation-view]').click();
      await settle();
      await settle();
    },
  };
}

describe('the Required tools card', () => {
  it('draws a group as an Any one of box in gathering’s words, and a single as a bare row', async () => {
    const view = await mountTask({
      toolIds: ['lamp'],
      toolAlternatives: [{ id: 'g1', toolIds: ['pick', 'shovel'] }],
    });
    const group = view.group('g1');
    assert.ok(Boolean(group.querySelector('[data-recipe-any-one-of]')));
    assert.ok(group.textContent.includes(localized(`${TASKS}.AnyOneOfToolsHint`)));
    assert.equal(group.querySelectorAll('[data-recipe-option]').length, 2);
    assert.ok(!view.group('single:lamp').querySelector('[data-recipe-any-one-of]'));
    const adder = view.card().querySelector('[data-recipe-add="tool"]');
    assert.equal(adder.getAttribute('aria-label'), localized(`${TASKS}.AddRequiredTool`));
  });

  it('writes “or…” beside a single Tool as one any-one-of group', async () => {
    const view = await mountTask({ toolIds: ['pick'] });
    view.group('single:pick').querySelector('.manager-recipe-or-trigger').click();
    await view.settle();
    const search = [...view.card().querySelectorAll('[data-recipe-option-search]')].at(-1);
    search.focus();
    search.value = 'Shovel';
    search.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await view.settle();
    document.querySelector('[data-recipe-option-suggestion="shovel"]').click();
    await view.settle();
    const { toolIds, toolAlternatives } = view.updates.at(-1);
    assert.deepEqual(toolIds, []);
    assert.deepEqual(
      toolAlternatives.map((group) => group.toolIds),
      [['pick', 'shovel']]
    );
  });

  it('draws a stale member’s missing face, and its Validation View lands on its group', async () => {
    const view = await mountTask({ toolAlternatives: [{ id: 'g1', toolIds: ['gone', 'pick'] }] });
    const missing = view.group('g1').querySelector('[data-recipe-option-missing="gone"]');
    assert.ok(Boolean(missing), 'the row names the lost Tool as missing');
    await view.viewRow('toolStale-1');
    const box = view.root.querySelector('[data-validation-target="ingredient-group-g1"]');
    assert.ok(box.contains(document.activeElement), 'the group holding it takes focus');
    assert.ok(Boolean(box.querySelector('[data-recipe-option-missing="gone"]')), 'its missing row');
  });

  it('warns about a Tool two requirements name, in the card and on Validation', async () => {
    const view = await mountTask({
      toolIds: ['pick'],
      toolAlternatives: [{ id: 'g1', toolIds: ['pick', 'shovel'] }],
    });
    assert.ok(Boolean(view.card().querySelector('[data-gathering-task-required-tools-repeated]')));
    await view.viewRow('toolRepeated-pick');
    const box = view.root.querySelector('[data-validation-target="ingredient-group-g1"]');
    assert.ok(box.contains(document.activeElement), 'the group that names it takes focus');
  });

  it('gives an empty library its own state, and clears references it cannot draw', async () => {
    const view = await mountTask({ toolIds: ['gone'] }, { library: [] });
    const card = view.card();
    assert.ok(Boolean(card.querySelector('[data-gathering-task-required-tools-library-empty]')));
    assert.ok(card.querySelector('[data-recipe-option]') === null, 'no row to draw blank');
    await view.viewRow('toolStale-1');
    const clear = view.root.querySelector('[data-gathering-task-required-tools-clear]');
    assert.ok(document.activeElement === clear, 'the clear control takes focus');
    clear.click();
    await view.settle();
    assert.deepEqual(view.updates.at(-1), { toolIds: [], toolAlternatives: [] });
  });

  it('draws no warning for a task whose Tools are all in the library once', async () => {
    const view = await mountTask({
      toolIds: ['lamp'],
      toolAlternatives: [{ id: 'g1', toolIds: ['pick', 'shovel'] }],
    });
    const repeated = view.card().querySelector('[data-gathering-task-required-tools-repeated]');
    assert.ok(repeated === null, 'no Tool is asked for twice');
    await harness.setProps({ activeTab: 'validation' });
    const row = view.root.querySelector('[data-gathering-task-validation-check="tools"]');
    assert.match(row.className, /\bis-pass\b/);
  });

  it('removes a lost single Tool from a library that still holds others', async () => {
    const view = await mountTask({ toolIds: ['gone', 'pick'] });
    view.group('single:gone').querySelector('[data-recipe-remove]').click();
    await view.settle();
    assert.deepEqual(view.updates.at(-1), { toolIds: ['pick'], toolAlternatives: [] });
  });

  it('warns about a switched-off Tool instead of passing, and its View lands on it', async () => {
    const library = [...LIBRARY, { id: 'saw', label: 'Saw', enabled: false }];
    const view = await mountTask({ toolIds: ['saw'] }, { library });
    await view.viewRow('toolOff-1');
    const pass = view.root.querySelector('[data-gathering-task-validation-check="tools"]');
    assert.ok(pass === null, 'no passing row for a task the engine refuses');
    assert.ok(view.group('single:saw').contains(document.activeElement), 'its requirement');
  });

  it('moves focus to the next requirement when one is removed, else to the adder', async () => {
    const view = await mountTask({ toolIds: ['lamp', 'pick'] });
    view.group('single:lamp').querySelector('[data-recipe-remove]').click();
    await view.settle();
    await view.settle();
    assert.deepEqual(view.updates.at(-1).toolIds, ['pick']);
    assert.ok(document.activeElement === view.group('single:pick'), 'the next requirement');
    view.group('single:pick').querySelector('[data-recipe-remove]').click();
    await view.settle();
    await view.settle();
    const adder = view.card().querySelector('[data-recipe-add="tool"]');
    assert.ok(document.activeElement === adder, 'the adder, once none is left');
  });

  it('moves focus to the single a group becomes when one alternative is removed', async () => {
    const view = await mountTask({
      toolIds: ['lamp'],
      toolAlternatives: [{ id: 'g1', toolIds: ['pick', 'shovel'] }],
    });
    const rows = view.group('g1').querySelectorAll('[data-recipe-option]');
    rows[1].querySelector('[data-recipe-remove]').click();
    await view.settle();
    await view.settle();
    assert.deepEqual(view.updates.at(-1), { toolIds: ['lamp', 'pick'], toolAlternatives: [] });
    const single = view.group('single:pick');
    assert.ok(single !== null, 'the alternative left is a single');
    assert.ok(single.contains(document.activeElement), 'focus follows it');
  });

  it('removes a group whole when its last option, a pair, is removed', async () => {
    const view = await mountTask({
      toolIds: [],
      toolAlternatives: [
        { id: 'g1', toolIds: [], allOf: [{ id: 'p', toolIds: ['pick', 'shovel'] }] },
      ],
    });
    view.group('g1').querySelector('[data-recipe-remove="all-of"]').click();
    await view.settle();
    await view.settle();
    assert.deepEqual(view.updates.at(-1), { toolIds: [], toolAlternatives: [] });
  });

  it('drops a row still choosing its Tool when another task opens', async () => {
    const view = await mountTask({ toolIds: [] });
    view.card().querySelector('[data-recipe-add="tool"]').click();
    await view.settle();
    const rows = () => view.card().querySelectorAll('[data-recipe-option]').length;
    assert.equal(rows(), 1, 'the new row waits for its Tool');
    await harness.setProps({ task: { id: 'task-2', name: 'Dig', dropRows: [], toolIds: [] } });
    await view.settle();
    assert.equal(rows(), 0, 'the next task opens without it');
  });
});
