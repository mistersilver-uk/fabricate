/**
 * The library-name fault sentences the four name fields draw, pinned per kind and fault: the
 * `text` call each makes and the sentence read, so a shared resolver cannot reword one.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { NAME_GOLDEN } from '../helpers/faultCopyGolden.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const DIR = 'src/ui/svelte/apps/manager/iterative';
const HOSTS = {
  counter: { path: `${DIR}/CounterRowBody.svelte`, entry: 'counter', list: 'counters' },
  status: { path: `${DIR}/WorkpieceStatusRowBody.svelte`, entry: 'status', list: 'statuses' },
  circumstance: {
    path: `${DIR}/CircumstanceRowLine.svelte`,
    entry: 'circumstance',
    list: 'list',
  },
};
const ENTRIES = {
  empty: [{ id: 'a', label: '' }],
  duplicate: [
    { id: 'a', label: 'Heat' },
    { id: 'b', label: 'Heat' },
  ],
};

const components = {};
let mounted = null;
let target = null;

const settle = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

function mountWith(View, props) {
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  const calls = [];
  const text = (key, fallback) => {
    calls.push({ key, fallback });
    return fallback;
  };
  mounted = mount(View, { target, props: { ...props, text } });
  return calls;
}

/** The name-fault sentence as the host reads it: the `text` call and the line drawn. */
function nameSentence(calls) {
  const call = calls.find(({ key }) => /Name(Empty|Duplicate)$/.test(key));
  const line = target.querySelector('[data-issue-code], .manager-iterative-fault');
  return { call, line: line?.textContent.trim() };
}

async function readHost(kind, fault) {
  const host = HOSTS[kind];
  const entries = ENTRIES[fault];
  const calls = mountWith(components[kind], {
    [host.entry]: entries[0],
    [host.list]: entries,
    systemName: 'Ironworks',
  });
  await settle();
  return nameSentence(calls);
}

function recipeRoute(entries) {
  return {
    recipeValues: entries.map((entry) => ({ ...entry, defaultValue: 1 })),
    system: {},
    componentOptions: [],
    addRecipeValue: async () => '',
    updateRecipeValue: async () => {},
    reorderRecipeValues: () => {},
    deleteRecipeValue: async () => false,
  };
}

describe('the library-name fault sentences', () => {
  before(async () => {
    for (const [kind, host] of Object.entries(HOSTS)) {
      components[kind] = await managerComponent(host.path);
    }
    components.recipeValue = await managerComponent(`${DIR}/sessions/RecipeValuesSection.svelte`);
  });

  afterEach(async () => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    target = null;
    await settle();
  });

  after(disposeManagerSuite);

  for (const { kind, fault, key, fallback, output } of NAME_GOLDEN) {
    it(`words a ${fault} ${kind} name as captured`, async () => {
      let read;
      if (kind === 'recipeValue') {
        const calls = mountWith(components.recipeValue, { route: recipeRoute(ENTRIES[fault]) });
        await settle();
        read = nameSentence(calls);
      } else {
        read = await readHost(kind, fault);
      }
      assert.deepEqual(read.call, { key, fallback });
      assert.equal(read.line, output);
    });
  }
});
