/**
 * The gathering view shares crafting's Component Sources: it points the one selection at the
 * gatherer, lists and starts with the chosen sources, reloads when a source's items change, and
 * tells the top bar whether its listing names a task that consumes items, which is when the bar
 * shows the sources.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { FABRICATE_APP_ROOT_HARNESS } from '../helpers/fabricateAppRootModules.js';
import { installFoundryBridgeEnv } from '../helpers/foundryBridgeEnv.js';
import { createKeyedI18n } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...FABRICATE_APP_ROOT_HARNESS,
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-view-sources-',
  // The real sources store, so a change to the selection after mount is seen.
  runeModules: [
    ...FABRICATE_APP_ROOT_HARNESS.runeModules,
    'src/ui/svelte/stores/craftingSourcesStore.svelte.js',
  ],
  componentPath: 'src/ui/svelte/apps/gathering/GatheringView.svelte',
});

const TASK = { id: 't1', name: 't1', attemptable: true, blockedReasons: [], successChance: 0.5 };
const ENVIRONMENT = {
  id: 'env-1',
  name: 'env-1',
  img: '',
  description: '',
  locked: false,
  selectionMode: 'targeted',
  revealPolicy: 'never',
  risk: 'safe',
  attemptable: true,
  discoveredTaskCount: 0,
  composedTaskCount: 1,
  biomeTags: [],
  tasks: [TASK],
  discoveredTasks: [],
  events: [],
};

const settle = async (ms = 0) => {
  for (let turn = 0; turn < 6; turn += 1) await new Promise((done) => setTimeout(done, 0));
  if (ms > 0) await new Promise((done) => setTimeout(done, ms));
};

describe('GatheringView with Component Sources', () => {
  let env;
  let world;

  before(() => harness.setup());
  after(() => harness.teardown());
  beforeEach(() => {
    env = installFoundryBridgeEnv({ labels: createKeyedI18n() });
    globalThis.game.user = { isGM: false };
    world = { lists: [], starts: [], told: [], loads: 0, gatherers: [], consumesItems: true };
  });
  afterEach(() => {
    harness.remount();
    env.restore();
  });

  const services = () => ({
    actorBar: {
      selectedActorId: 'gatherer',
      setStaminaPool: () => {},
      setConditionVisibility: () => {},
      setRealmContext: () => {},
      setGatheringConsumes: (next) => {
        world.told.push(next);
      },
    },
    craftingSources: {
      selectedSourceIds: ['gatherer', 'pet'],
      load: () => (world.loads += 1),
      setCraftingActor: (id) => {
        world.gatherers.push(id);
      },
    },
    listGatheringForActor: (opts) => {
      world.lists.push(opts);
      return Promise.resolve({
        visible: true,
        selectedActorId: 'gatherer',
        environments: [ENVIRONMENT],
        consumesItems: world.consumesItems,
      });
    },
    startGatheringAttempt: (opts) => {
      world.starts.push(opts);
      return Promise.resolve({ accepted: true });
    },
    getGatheringDropBreakdown: () =>
      Promise.resolve({ drops: [], awardMode: null, awardLimit: 1, eventPolicy: null }),
  });

  async function mountView() {
    const root = await harness.mount({ services: services() });
    await settle();
    return root;
  }

  it('points the shared selection at the gatherer and lists with its sources', async () => {
    await mountView();
    assert.ok(world.loads > 0, 'the sources are loaded');
    assert.equal(world.gatherers.at(-1), 'gatherer');
    assert.deepEqual(world.lists[0].componentSourceActorIds, ['gatherer', 'pet']);
  });

  it('starts with the same sources', async () => {
    const root = await mountView();
    root.querySelector(':scope [data-gathering-task-detail] [data-gathering-attempt]').click();
    await settle();
    assert.deepEqual(world.starts[0].componentSourceActorIds, ['gatherer', 'pet']);
  });

  it('tells the top bar whether a task consumes items', async () => {
    await mountView();
    assert.equal(world.told.at(-1), true);
    harness.remount();
    world.consumesItems = false;
    await mountView();
    assert.equal(world.told.at(-1), false);
  });

  it('reloads with the new sources when one is added after mount', async () => {
    const { createCraftingSourcesStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingSourcesStore.svelte.js'
    );
    const actor = (id) => ({ id, uuid: `Actor.${id}`, name: id, img: null });
    const sources = createCraftingSourcesStore({
      services: {
        listCraftingSourceActors: () => [actor('gatherer'), actor('pet')],
        getSelectedCraftingActorId: () => 'gatherer',
        getCraftingComponentSourceIds: () => [],
        setCraftingComponentSourceIds: () => {},
      },
    });
    await harness.mount({ services: { ...services(), craftingSources: sources } });
    await settle();
    assert.deepEqual(world.lists.at(-1).componentSourceActorIds, ['gatherer']);

    sources.add('pet');
    await settle();

    assert.deepEqual(world.lists.at(-1).componentSourceActorIds, ['gatherer', 'pet']);
  });

  it("reloads when a source's items change", async () => {
    await mountView();
    const before = world.lists.length;
    env.hooks.fire('updateItem', { actor: { id: 'pet' } });
    await settle(80);
    assert.ok(world.lists.length > before, "a companion's stock changes the listing");
  });
});
