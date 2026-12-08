/**
 * The library-name field in each of its four hosts: a refused name keeps its typed
 * text and writes nothing, a valid one commits and shows the persisted label, an unchanged one
 * writes nothing, and the fault line is the input's accessible description.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import { NAME_GOLDEN } from '../helpers/faultCopyGolden.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const DIR = 'src/ui/svelte/apps/manager/iterative';
const text = (key) => game.i18n.localize(key);
const SYSTEM = 'Ironworks';
const ITERATIVE = 'FABRICATE.Admin.Manager.Iterative';

const entry = (id, label) => ({ id, label });
const ENTRIES = [entry('a', 'Heat'), entry('b', 'Ember')];

/** Each host: its component, its name input, how it is mounted over a live `entries` store, and what it draws. */
const HOSTS = [
  {
    kind: 'counter',
    path: `${DIR}/CounterRowBody.svelte`,
    input: (id) => `[data-iterative-counter-name="${id}"]`,
    props: (store, write) => ({
      get counter() {
        return store.get('entries')[0];
      },
      get counters() {
        return store.get('entries');
      },
      systemName: SYSTEM,
      onUpdate: write,
    }),
    caption: `${ITERATIVE}.NameField`,
    ariaLabel: null,
    wrapper: true,
    slots: true,
  },
  {
    kind: 'status',
    path: `${DIR}/WorkpieceStatusRowBody.svelte`,
    input: (id) => `[data-iterative-status-name="${id}"]`,
    props: (store, write) => ({
      get status() {
        return store.get('entries')[0];
      },
      get statuses() {
        return store.get('entries');
      },
      systemName: SYSTEM,
      onUpdate: write,
    }),
    caption: `${ITERATIVE}.Statuses.NameField`,
    ariaLabel: null,
    wrapper: true,
    slots: true,
  },
  {
    kind: 'circumstance',
    path: `${DIR}/CircumstanceRowLine.svelte`,
    input: (id) => `[data-iterative-circumstance-name="${id}"]`,
    props: (store, write) => ({
      get circumstance() {
        return store.get('entries')[0];
      },
      get list() {
        return store.get('entries');
      },
      onUpdate: write,
    }),
    caption: `${ITERATIVE}.Circumstances.NameField`,
    ariaLabel: [`${ITERATIVE}.Circumstances.NameLabel`, { label: ENTRIES[0].label }],
    wrapper: true,
  },
  {
    kind: 'recipeValue',
    path: `${DIR}/sessions/RecipeValueRowBody.svelte`,
    input: (id) => `[data-iterative-recipe-value-name="${id}"]`,
    props: (store, write) => ({
      get value() {
        return { ...store.get('entries')[0], defaultValue: 1 };
      },
      get values() {
        return store.get('entries');
      },
      onUpdate: write,
    }),
    caption: `${ITERATIVE}.RecipeValues.Name`,
    ariaLabel: [`${ITERATIVE}.RecipeValues.NameLabel`, { label: ENTRIES[0].label }],
    wrapper: false,
  },
];

const components = {};
let mounted = null;
let target = null;

const settle = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

async function open(host) {
  const store = new SvelteMap([['entries', structuredClone(ENTRIES)]]);
  const writes = [];
  const write = (patch) => {
    writes.push(patch);
    store.set(
      'entries',
      store.get('entries').map((held, index) => (index === 0 ? { ...held, ...patch } : held))
    );
  };
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(components[host.kind], {
    target,
    props: Object.defineProperty(host.props(store, write), 'text', { value: text }),
  });
  await settle();
  return { store, writes, input: () => target.querySelector(host.input('a')) };
}

async function type(input, value) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
}

describe('the library-name field in its four hosts', () => {
  let restoreI18n;
  before(async () => {
    for (const host of HOSTS) components[host.kind] = await managerComponent(host.path);
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  afterEach(async () => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    target = null;
    await settle();
  });

  after(() => {
    restoreI18n();
    disposeManagerSuite();
  });

  for (const host of HOSTS) {
    describe(host.kind, () => {
      for (const [fault, value] of [
        ['empty', ' '.repeat(3)],
        ['duplicate', 'ember'],
      ]) {
        it(`refuses ${fault} name, keeps the typed text and writes nothing`, async () => {
          const { writes, input } = await open(host);
          await type(input(), value);
          assert.deepEqual(writes, []);
          assert.equal(input().value, value, 'the typed text stays');
          assert.equal(input().getAttribute('aria-invalid'), 'true');
          const note = target.querySelector(`#${input().getAttribute('aria-describedby')}`);
          assert.ok(Boolean(note), 'aria-describedby resolves to the fault line');
          assert.ok(note.classList.contains('manager-iterative-fault'));
          const { key } = NAME_GOLDEN.find((row) => row.kind === host.kind && row.fault === fault);
          const data =
            host.slots && fault === 'duplicate' ? { system: SYSTEM, label: value } : undefined;
          assert.equal(note.textContent.trim(), rendered(key, data));
          const wrapper = target.querySelector('[data-iterative-name-error]');
          assert.equal(Boolean(wrapper), host.wrapper, 'the name-error wrapper');
          if (wrapper) assert.equal(wrapper.getAttribute('data-iterative-name-error'), fault);
        });
      }

      it('commits a valid name and shows the persisted label', async () => {
        const { writes, store, input } = await open(host);
        await type(input(), ' Forge ');
        assert.deepEqual(writes, [{ label: ' Forge ' }]);
        assert.equal(input().value, store.get('entries')[0].label);
        assert.ok(!input().hasAttribute('aria-describedby'));
        store.set(
          'entries',
          store
            .get('entries')
            .map((held, index) => (index === 0 ? { ...held, label: 'Anvil' } : held))
        );
        await settle();
        assert.equal(input().value, 'Anvil', 'the typed text is cleared, so the label shows');
        assert.ok(!input().hasAttribute('aria-invalid'));
        assert.ok(!input().hasAttribute('aria-describedby'));
        assert.ok(!target.querySelector('[data-iterative-name-error]'));
      });

      it('clears the fault once a refused name is fixed, and writes once', async () => {
        const { writes, input } = await open(host);
        await type(input(), 'ember');
        assert.ok(input().hasAttribute('aria-invalid'), 'the duplicate is refused first');
        await type(input(), 'Forge');
        assert.deepEqual(writes, [{ label: 'Forge' }], 'exactly one write');
        assert.ok(!input().hasAttribute('aria-invalid'));
        assert.ok(!input().hasAttribute('aria-describedby'));
        assert.ok(!target.querySelector('[data-iterative-name-error]'), 'no name-error wrapper');
        assert.ok(!target.querySelector('.manager-iterative-fault'), 'no fault line names it');
      });

      it('keeps refused typed text, and its fault, through an external rename', async () => {
        const { store, input } = await open(host);
        await type(input(), 'ember');
        store.set(
          'entries',
          store
            .get('entries')
            .map((held, index) => (index === 0 ? { ...held, label: 'Anvil' } : held))
        );
        await settle();
        assert.equal(input().value, 'ember', 'the typed text survives');
        assert.equal(input().getAttribute('aria-invalid'), 'true');
        assert.ok(Boolean(input().getAttribute('aria-describedby')), 'the duplicate fault stays');
      });

      it('writes nothing for a name whose trimmed value is unchanged', async () => {
        const { writes, input } = await open(host);
        await type(input(), ' Heat ');
        assert.deepEqual(writes, []);
      });

      it('names the input by its caption or its aria-label', async () => {
        const { input } = await open(host);
        const caption = input().closest('label')?.querySelector('span')?.textContent.trim() ?? null;
        assert.equal(caption, rendered(host.caption));
        assert.equal(
          input().getAttribute('aria-label'),
          host.ariaLabel && rendered(...host.ariaLabel)
        );
      });
    });
  }
});
