/** Every client writer of the `gatheringConfig` setting joins one queue and edits a fresh read. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { NO_CHANGE, updateGatheringConfig } from '../../src/systems/gatheringConfigWriteQueue.js';
import { createGatheringConfigEdit } from '../../src/ui/svelte/stores/adminGatheringConfigEdit.js';
import {
  GATHERING_CONFIG_WRITERS as WRITERS,
  openGatheringWorld,
} from '../helpers/gatheringConfigWriters.js';

// A digest of the JSON each writer stores alone, key order included: joining the queue must not
// change a single byte of what an existing world stores, beyond the task and economy modes that a
// slice storing a system mode no longer writes back.
const LONE_WRITE_DIGESTS = Object.freeze({
  updateGatheringConditions: 'c95ce8c95257c8d4',
  updateGatheringVocabulary: '79f6fefa2fc8902b',
  toggleGatheringConditionEnabled: '19b6e74cee711b12',
  addGatheringConditionValue: '41d7071db34325ed',
  updateGatheringConditionValue: '348fa5c80c14c07a',
  deleteGatheringConditionValue: 'f182d6f5ed9fef0a',
  addGatheringVocabularyValue: '33e126b5587b829c',
  updateGatheringVocabularyValue: '025392c83af9879b',
  deleteGatheringVocabularyValue: '109101217ffb450f',
  updateGatheringRules: 'a2b557881e408280',
  addGatheringLibraryTask: '9dbe634d2e97fd09',
  updateGatheringLibraryTask: 'd07e3543ac1d6b27',
  deleteGatheringLibraryTask: 'db1189dbe04b6a88',
  duplicateGatheringLibraryTask: 'f860f51ca31031d3',
  addGatheringLibraryEvent: '65c5dbd972d7756e',
  updateGatheringLibraryEvent: 'a8a24bbeeee818e5',
  deleteGatheringLibraryEvent: '6751ba52b929008b',
  duplicateGatheringLibraryEvent: '14a5877b8891063f',
  addGatheringDropRowCharacterModifier: '2c8f7d5ab3b2eb97',
  updateGatheringDropRowCharacterModifier: '571536536441f400',
  deleteGatheringDropRowCharacterModifier: '81808d1f1140f53f',
  addGatheringEventCharacterModifier: '8557a9052fc430b2',
  updateGatheringEventCharacterModifier: 'ea75299d0e1af197',
  deleteGatheringEventCharacterModifier: '7afc18cf315cd392',
  setConditions: '1fec4b9ebdea5387',
  setSystemEconomy: '439ed24d0e3fca99',
  removeSystem: 'a00424573c6a1f27',
  importGatheringConfig: '03c7010ba0ce2527',
});

const digest = (stored) => createHash('sha256').update(stored.join('\n')).digest('hex');
const saveMode = ({ store }) => store.setGatheringSystemMode({ systemId: 'sys1', mode: 'routed' });
const tick = () => new Promise((done) => setTimeout(done, 1));

describe('the gatheringConfig write queue', () => {
  it('stores what each writer stored before it joined the queue', async () => {
    assert.deepEqual(new Set(Object.keys(LONE_WRITE_DIGESTS)), new Set(Object.keys(WRITERS)));
    for (const [name, write] of Object.entries(WRITERS)) {
      const world = openGatheringWorld();
      await write(world);
      assert.equal(world.stored.length, 1, name);
      assert.equal(digest(world.stored).slice(0, 16), LONE_WRITE_DIGESTS[name], name);
    }
  });

  it('loses no write of a mode save, an economy edit and a task edit run with any writer', async () => {
    const others = [saveMode, WRITERS.setSystemEconomy, WRITERS.updateGatheringLibraryTask];
    for (const [name, write] of Object.entries(WRITERS)) {
      for (const order of [
        [write, ...others],
        [...others, write],
      ]) {
        // The same writes awaited one by one are what the concurrent run must store.
        const alone = openGatheringWorld({ latency: 1 });
        for (const each of order) await each(alone);
        const together = openGatheringWorld({ latency: 1 });
        await Promise.all(order.map((each) => each(together)));
        assert.deepEqual(together.settings.gatheringConfig, alone.settings.gatheringConfig, name);
        assert.equal(together.sys1().resolutionMode, 'routed', name);
        assert.equal(together.sys1().economy.stamina.enabled, true, name);
      }
    }
  });

  it('asks before a delete outside the turn and keeps an edit made while it asked', async () => {
    let answer;
    const asked = new Promise((resolve) => (answer = resolve));
    const world = openGatheringWorld({ confirm: () => asked });
    const deleting = world.store.deleteGatheringLibraryTask('sys1', 't2');
    await tick();
    await WRITERS.updateGatheringLibraryTask(world);
    await saveMode(world);
    answer(true);
    assert.equal(await deleting, true);
    assert.deepEqual(
      world.sys1().tasks.map((task) => [task.id, task.img]),
      [['t1', 'icons/fell.webp']]
    );
    assert.equal(world.sys1().resolutionMode, 'routed');
  });

  it('deletes nothing it was refused, and lets a record gone during the ask stay gone', async () => {
    const refused = openGatheringWorld({ confirm: async () => false });
    assert.equal(await refused.store.deleteGatheringLibraryEvent('sys1', 'e1'), false);
    assert.equal(refused.stored.length, 0);
    let answer;
    let asks = 0;
    const asked = new Promise((resolve) => (answer = resolve));
    const world = openGatheringWorld({ confirm: async () => asks++ > 0 || asked });
    const deleting = world.store.deleteGatheringLibraryEvent('sys1', 'e1');
    await tick();
    await WRITERS.addGatheringLibraryEvent(world);
    await WRITERS.deleteGatheringLibraryEvent(world);
    answer(true);
    assert.equal(await deleting, true);
    assert.deepEqual(
      world.sys1().events.map((event) => event.id),
      ['id1']
    );
  });

  it('reports a failed write as before and runs the writes queued behind it', async () => {
    let writes = 0;
    const world = openGatheringWorld({ latency: 1, failWrite: () => ++writes === 1 });
    const failed = WRITERS.updateGatheringRules(world);
    const next = WRITERS.addGatheringLibraryEvent(world);
    await assert.rejects(failed, /write refused/);
    assert.equal((await next).name, 'FABRICATE.Admin.Manager.Environment.NewLibraryEvent');
    assert.equal(world.sys1().events.length, 2);
    assert.equal(world.stored.length, 1, 'only the write behind the failed one stored');
  });

  it('never deadlocks a write asked for inside a turn, and refuses a change that awaits', async () => {
    const world = openGatheringWorld({ latency: 1 });
    const io = {
      read: () => world.settings.gatheringConfig,
      write: (next) => world.rich.setSetting('gatheringConfig', next),
    };
    let inner;
    const outer = updateGatheringConfig(io, (config) => {
      inner = WRITERS.updateGatheringLibraryTask(world);
      return { ...config, conditions: { ...config.conditions, weather: 'rain' } };
    });
    await outer;
    await inner;
    assert.equal(world.settings.gatheringConfig.conditions.weather, 'rain');
    assert.equal(world.sys1().tasks[0].img, 'icons/fell.webp');
    const awaiting = updateGatheringConfig(io, async (config) => config);
    await assert.rejects(awaiting, TypeError);
    assert.equal(await updateGatheringConfig(io, () => NO_CHANGE), NO_CHANGE);
    assert.equal(await WRITERS.removeSystem(world), true);
  });
});

describe('deleting a biome prunes environments first, outside the turn', () => {
  const WOODS = Object.freeze({
    id: 'env1',
    name: 'Woods',
    craftingSystemId: 'sys1',
    biomes: ['forest', 'swamp'],
    selectionMode: 'targeted',
    risk: 'safe',
  });
  const open = (options = {}) => openGatheringWorld({ environments: [WOODS], ...options });
  const remove = ({ store }) => store.deleteGatheringVocabularyValue('biomes', 'forest', 'sys1');
  const biomes = (world) => world.settings.gatheringEnvironments[0].biomes;
  const vocabulary = (world) => world.sys1().vocabularies.biomes.values.map((value) => value.id);

  it('removes the value from the environments and then from the library', async () => {
    const world = open();
    assert.equal(await remove(world), true);
    assert.deepEqual(biomes(world), ['swamp']);
    assert.ok(!vocabulary(world).includes('forest'));
    assert.deepEqual(world.sys1().tasks[0].biomes, []);
  });

  it('is refused, writing no config, when the pruned environment would compose no task', async () => {
    const world = open();
    world.sys1().tasks = world.sys1().tasks.filter((task) => task.id === 't1');
    const before = structuredClone(world.settings.gatheringConfig);
    await assert.rejects(remove(world), /must have at least one task/);
    assert.deepEqual(world.settings.gatheringConfig, before);
    assert.deepEqual(biomes(world), ['forest', 'swamp']);
  });

  it('keeps the value after a failed prune, so a retry still prunes it', async () => {
    let failing = true;
    const world = open({ failWrite: (key) => failing && key === 'gatheringEnvironments' });
    await assert.rejects(remove(world), /write refused/);
    assert.ok(vocabulary(world).includes('forest'));
    failing = false;
    assert.equal(await remove(world), true);
    assert.deepEqual(biomes(world), ['swamp']);
    assert.ok(!vocabulary(world).includes('forest'));
  });

  it('keeps a library edit made while the environments were pruned', async () => {
    const world = open({ latency: 5 });
    const removing = remove(world);
    await tick();
    await WRITERS.updateGatheringLibraryTask(world);
    assert.equal(await removing, true);
    assert.equal(world.sys1().tasks[0].img, 'icons/fell.webp');
    assert.ok(!vocabulary(world).includes('forest'));
  });

  it('answers true and writes nothing when the value is already gone', async () => {
    const world = open();
    assert.equal(
      await world.store.deleteGatheringVocabularyValue('biomes', 'tundra', 'sys1'),
      true
    );
    assert.equal(world.stored.length, 0);
    assert.deepEqual(biomes(world), ['forest', 'swamp']);
  });
});

it('refuses an admin store edit whose answer is a promise, writing nothing', async () => {
  const writes = [];
  const log = (entry) => {
    writes.push(entry);
  };
  const { edit } = createGatheringConfigEdit({
    services: { setSetting: async (key, value) => log(value) },
    viewState: { update: () => log('view') },
    read: () => ({}),
    normalize: (config) => config,
    refresh: async () => log('refresh'),
  });
  await assert.rejects(
    edit(async () => true),
    TypeError
  );
  assert.deepEqual(writes, []);
  assert.equal(await edit(() => true), true);
  assert.deepEqual(writes, [{}, 'view', 'refresh']);
});
