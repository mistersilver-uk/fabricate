/** The GM interactable browser, mounted: its `EditorTabs` strip and its `EmptyState` notes. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-interactable-browser-',
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/actions/dragSource.js',
    'src/canvas/interactableDragPayload.js',
    'src/models/toolDisplay.js',
    'src/ui/gatheringTaskDefaults.js',
    'src/gatheringImageDefaults.js',
    'src/ui/svelte/util/systemDisambiguation.js',
  ],
  compiledModules: [
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/EditorTabs.svelte',
    'src/ui/svelte/components/FilterBar.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/ListRow.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/apps/interactables/InteractableKindSections.svelte',
    'src/ui/svelte/apps/InteractableBrowserRoot.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/InteractableBrowserRoot.svelte',
  rootClass: 'fabricate-interactable-browser-app',
});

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

const browserCopy = (key) => rendered(`FABRICATE.Canvas.Browser.${key}`);

function services({
  systems = [{ id: 'smithing', name: 'Smithing' }],
  tools = [],
  tasks = [],
  kinds = undefined,
  placed = [],
} = {}) {
  const bag = {
    listSystems: () => systems,
    listToolsForSystem: () => tools,
    listTasksForSystem: () => tasks,
    getComponentForSystem: () => null,
    placeOnScene: (request) => {
      placed.push(JSON.stringify(request));
    },
  };
  if (kinds === undefined) return bag;
  const listeners = new Set();
  return Object.assign(bag, {
    kinds,
    listExtensionKinds: () => bag.kinds,
    subscribeExtensionKinds: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    publish: (next) => {
      bag.kinds = next;
      for (const listener of listeners) listener([]);
    },
    placeExtensionOnScene: (request) => {
      placed.push(JSON.stringify(request));
    },
  });
}

const BOARD = Object.freeze({
  entryId: 'guild',
  name: 'Guildhall board',
  img: '',
  icon: '',
  tint: '',
});
const PATRON = Object.freeze({ entryId: 'mira', name: 'Mira', img: '', icon: '', tint: '' });
const DOWNTIME_KIND = Object.freeze({
  key: 'fixture:board',
  providerId: 'fixture',
  kind: 'board',
  label: 'Downtime boards',
  groups: [
    { name: 'Noticeboards', entries: [BOARD] },
    { name: 'People', entries: [PATRON] },
  ],
});

const POPULATED = Object.freeze({
  tools: [
    { id: 'forge', label: 'Forge' },
    { id: 'anvil', label: 'Anvil' },
  ],
  tasks: [{ id: 'mine', name: 'Mine ore' }],
});

async function settle() {
  flushSync();
  await tick();
  flushSync();
}

const tab = (root, id) => root.querySelector(`#fab-ib-tab-${id}`);
const empty = (root, value) =>
  root.querySelector(`.manager-empty.is-note[data-interactable-browser-empty="${value}"]`);

function assertNote(root, value, sentence) {
  const note = empty(root, value);
  assert.ok(Boolean(note), `the ${value} note renders`);
  assert.equal(note.textContent.trim(), sentence, `the ${value} note states its sentence`);
  assert.ok(!note.querySelector('h3'), 'a note is one line, not a titled panel');
}

async function press(root, button, key) {
  button.focus();
  const event = new globalThis.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  button.dispatchEvent(event);
  await settle();
  return event;
}

async function search(root, value) {
  const input = root.querySelector('[data-interactable-browser-search]');
  input.value = value;
  input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
  await settle();
}

describe('the browser tabs are the shared strip', () => {
  it('moves selection and focus with the arrows, Home and End, preventing each default', async () => {
    const root = await harness.mount({ services: services(POPULATED) });
    const steps = [
      ['ArrowRight', 'tools', 'tasks'],
      ['ArrowLeft', 'tasks', 'tools'],
      ['End', 'tools', 'tasks'],
      ['Home', 'tasks', 'tools'],
    ];
    for (const [key, from, to] of steps) {
      const event = await press(root, tab(root, from), key);
      assert.ok(event.defaultPrevented, `${key} on ${from} is prevented`);
      assert.equal(document.activeElement?.id, `fab-ib-tab-${to}`, `${key} focuses ${to}`);
      assert.equal(tab(root, to).getAttribute('aria-selected'), 'true', `${key} selects ${to}`);
      assert.equal(
        tab(root, from).getAttribute('aria-selected'),
        'false',
        `${key} deselects ${from}`
      );
      assert.ok(
        Boolean(root.querySelector(`#fab-ib-panel-${to}`)),
        `${key} swaps in the ${to} panel`
      );
    }
  });

  it('names the strip', async () => {
    const root = await harness.mount({ services: services(POPULATED) });
    assert.equal(
      root.querySelector('[role="tablist"]').getAttribute('aria-label'),
      browserCopy('Title')
    );
  });

  it('points only the selected tab at its panel', async () => {
    const root = await harness.mount({ services: services(POPULATED) });
    assert.equal(tab(root, 'tools').getAttribute('aria-controls'), 'fab-ib-panel-tools');
    assert.ok(
      !tab(root, 'tasks').hasAttribute('aria-controls'),
      'the hidden panel is not referenced'
    );
    tab(root, 'tasks').click();
    await settle();
    assert.equal(tab(root, 'tasks').getAttribute('aria-controls'), 'fab-ib-panel-tasks');
    assert.ok(
      !tab(root, 'tools').hasAttribute('aria-controls'),
      'the hidden panel is not referenced'
    );
    assert.ok(!root.querySelector('#fab-ib-panel-tools'), 'only the selected panel renders');
    assert.ok(
      Boolean(root.querySelector(':scope #fab-ib-panel-tasks .fab-ib-list .fab-ib-row')),
      'the tasks rows render'
    );
  });

  it('keeps the keyboard-focus declarations on both tabs and both panels', async () => {
    const root = await harness.mount({ services: services(POPULATED) });
    for (const id of ['tools', 'tasks']) {
      assert.equal(
        tab(root, id).getAttribute('data-keyboard-focus'),
        'true',
        `the ${id} tab declares focus`
      );
      tab(root, id).click();
      await settle();
      const panel = root.querySelector(`#fab-ib-panel-${id}`);
      assert.equal(panel.getAttribute('tabindex'), '0', `the ${id} panel is a tab stop`);
      assert.equal(
        panel.getAttribute('data-keyboard-focus'),
        'true',
        `the ${id} panel declares focus`
      );
      assert.equal(panel.getAttribute('aria-labelledby'), `fab-ib-tab-${id}`);
    }
  });
});

describe('the browser empties are EmptyState notes', () => {
  it('states that there is no crafting system', async () => {
    const root = await harness.mount({ services: services({ systems: [] }) });
    assertNote(root, 'no-systems', browserCopy('NoSystems'));
    assert.ok(!root.querySelector('[role="tablist"]'), 'no strip renders without a system');
  });

  it('states that the system has no tools, and no tasks', async () => {
    const root = await harness.mount({ services: services() });
    assert.ok(Boolean(root.querySelector('#fab-ib-panel-tools')), 'the tools panel renders');
    assertNote(root, 'no-tools', browserCopy('NoTools'));
    tab(root, 'tasks').click();
    await settle();
    assert.ok(Boolean(root.querySelector('#fab-ib-panel-tasks')), 'the tasks panel renders');
    assertNote(root, 'no-tasks', browserCopy('NoTasks'));
  });

  it('states a search that matches nothing on either tab, and clearing it restores the rows', async () => {
    const root = await harness.mount({ services: services(POPULATED) });
    await search(root, 'zzzz');
    assert.ok(Boolean(root.querySelector('#fab-ib-panel-tools')), 'the tools panel renders');
    assertNote(root, 'no-matches', browserCopy('NoMatchingTools'));
    assert.ok(!empty(root, 'no-tools'), 'a filtered-out list is not an empty system');
    tab(root, 'tasks').click();
    await settle();
    assert.ok(Boolean(root.querySelector('#fab-ib-panel-tasks')), 'the tasks panel renders');
    assertNote(root, 'no-matches', browserCopy('NoMatchingTasks'));
    assert.ok(!empty(root, 'no-tasks'), 'a filtered-out list is not an empty system');
    await search(root, '');
    assert.ok(!root.querySelector('.manager-empty'), 'no note survives the cleared search');
    assert.equal(
      root.querySelectorAll(':scope #fab-ib-panel-tasks .fab-ib-row').length,
      1,
      'the task row returns'
    );
  });
});

describe("a companion's Interactable Kinds follow the system's own sources", () => {
  const sections = (root) => root.querySelectorAll('[data-interactable-browser-kind]');

  it('draws nothing more when no kind is registered', async () => {
    const root = await harness.mount({ services: services({ ...POPULATED, kinds: [] }) });
    assert.equal(sections(root).length, 0);
    await harness.remount();
    const bare = await harness.mount({ services: services(POPULATED) });
    assert.equal(sections(bare).length, 0);
  });

  it('draws a section titled with the kind label, its rows grouped, after the tabs', async () => {
    const root = await harness.mount({
      services: services({ ...POPULATED, kinds: [DOWNTIME_KIND] }),
    });
    const [section] = sections(root);
    assert.equal(section.querySelector('h3').textContent.trim(), 'Downtime boards');
    const groups = [...section.querySelectorAll('[data-interactable-browser-kind-group]')];
    assert.deepEqual(
      groups.map((group) => group.querySelector('.fabricate-kicker, p, span')?.textContent.trim()),
      ['Noticeboards', 'People']
    );
    const names = [...section.querySelectorAll('[data-interactable-browser-entry]')].map((row) =>
      row.getAttribute('data-interactable-browser-entry')
    );
    assert.deepEqual(names, ['guild', 'mira']);
    const after = root.querySelector('#fab-ib-panel-tools').compareDocumentPosition(section);
    assert.equal(Boolean(after & globalThis.Node.DOCUMENT_POSITION_FOLLOWING), true);
  });

  it('places an entry with or without its marker', async () => {
    const placed = [];
    const root = await harness.mount({ services: services({ kinds: [DOWNTIME_KIND], placed }) });
    const row = root.querySelector('[data-interactable-browser-entry="guild"]');
    row.querySelector('[data-interactable-browser-place]').click();
    row.querySelector('[data-interactable-browser-place-region]').click();
    await settle();
    assert.deepEqual(placed, [
      JSON.stringify({
        providerId: 'fixture',
        kind: 'board',
        entryId: 'guild',
        visualMode: 'marker',
      }),
      JSON.stringify({
        providerId: 'fixture',
        kind: 'board',
        entryId: 'guild',
        visualMode: 'none',
      }),
    ]);
  });

  it('says when a kind has nothing to place yet', async () => {
    const empty = { ...DOWNTIME_KIND, groups: [] };
    const root = await harness.mount({ services: services({ kinds: [empty] }) });
    assertNote(
      root,
      'no-kind-entries',
      rendered('FABRICATE.Canvas.Browser.KindEmpty', { label: 'Downtime boards' })
    );
  });

  it('filters its rows by the search', async () => {
    const root = await harness.mount({
      services: services({ ...POPULATED, kinds: [DOWNTIME_KIND] }),
    });
    await search(root, 'mira');
    const names = [...root.querySelectorAll('[data-interactable-browser-entry]')].map((row) =>
      row.getAttribute('data-interactable-browser-entry')
    );
    assert.deepEqual(names, ['mira']);
    await search(root, 'zzzz');
    assert.equal(sections(root).length, 0);
  });

  it('redraws when a kind registers', async () => {
    const bag = services({ ...POPULATED, kinds: [] });
    const root = await harness.mount({ services: bag });
    assert.equal(sections(root).length, 0);
    bag.publish([DOWNTIME_KIND]);
    await settle();
    assert.equal(sections(root).length, 1);
  });
});

describe('every placement row is one ListRow row with named place buttons', () => {
  const placeNames = (row) =>
    ['place', 'place-region'].map((hook) =>
      row.querySelector(`[data-interactable-browser-${hook}]`).getAttribute('aria-label')
    );
  const named = (name) => [
    rendered('FABRICATE.Canvas.Browser.PlaceEntryOnScene', { name }),
    rendered('FABRICATE.Canvas.Browser.PlaceEntryRegionOnly', { name }),
  ];

  it('draws a Tool, a Gathering task and an entry on the same anatomy', async () => {
    const root = await harness.mount({
      services: services({ ...POPULATED, kinds: [DOWNTIME_KIND] }),
    });
    const tool = root.querySelector(':scope #fab-ib-panel-tools .fab-ib-row');
    const entry = root.querySelector(':scope [data-interactable-browser-entry="guild"]');
    tab(root, 'tasks').click();
    await settle();
    const task = root.querySelector(':scope #fab-ib-panel-tasks .fab-ib-row');
    const anatomy = (row) =>
      [
        row.classList.contains('fab-ib-row'),
        row.getAttribute('draggable'),
        Boolean(row.querySelector(':scope > .fabricate-list-row .fab-medallion')),
      ].join(',');
    assert.deepEqual([tool, task, entry].map(anatomy), [
      'true,true,true',
      'true,true,true',
      'true,true,true',
    ]);
  });

  it("names each place button with its row's name", async () => {
    const root = await harness.mount({
      services: services({ ...POPULATED, kinds: [DOWNTIME_KIND] }),
    });
    assert.deepEqual(
      placeNames(root.querySelector(':scope #fab-ib-panel-tools .fab-ib-row')),
      named('Forge')
    );
    assert.deepEqual(
      placeNames(root.querySelector(':scope [data-interactable-browser-entry="guild"]')),
      named('Guildhall board')
    );
    tab(root, 'tasks').click();
    await settle();
    assert.deepEqual(
      placeNames(root.querySelector(':scope #fab-ib-panel-tasks .fab-ib-row')),
      named('Mine ore')
    );
  });

  it("draws a Tool's own picture and a task's leaf", async () => {
    const root = await harness.mount({
      services: services({
        tools: [{ id: 'forge', label: 'Forge', img: 'icons/forge.webp' }],
        tasks: POPULATED.tasks,
      }),
    });
    const picture = root.querySelector(':scope #fab-ib-panel-tools .fab-ib-row .fab-medallion-img');
    assert.equal(picture?.getAttribute('src'), 'icons/forge.webp');
    tab(root, 'tasks').click();
    await settle();
    const leaf = root.querySelector(':scope #fab-ib-panel-tasks .fab-ib-row .fab-medallion i');
    assert.equal(leaf?.classList.contains('fa-leaf'), true);
  });

  it('places a Tool with or without its marker', async () => {
    const placed = [];
    const root = await harness.mount({ services: services({ ...POPULATED, placed }) });
    const row = root.querySelector(':scope #fab-ib-panel-tools .fab-ib-row');
    row.querySelector('[data-interactable-browser-place]').click();
    row.querySelector('[data-interactable-browser-place-region]').click();
    await settle();
    assert.deepEqual(
      placed.map((request) => JSON.parse(request).visualMode),
      ['marker', 'none']
    );
  });
});
