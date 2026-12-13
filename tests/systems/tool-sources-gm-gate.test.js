/**
 * The tool-source transaction in `manager/toolSources.js`: each writer's GM gate and
 * refusals, and the manager members it reaches through `io`; a later call must see replaced
 * members, so the bag is never cached.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getProperty, makeWorldItem } from '../helpers/writeCapableItemFake.js';

const registry = new Map();
globalThis.foundry = { utils: { randomID: () => 'tool-rid', getProperty } };
globalThis.fromUuid = async (uuid) => registry.get(uuid) ?? null;
globalThis.game = { user: { isGM: false }, system: { id: 'dnd5e' }, actors: [], fabricate: null };
globalThis.ui = { notifications: { info: () => {}, warn: () => {}, error: () => {} } };

const { CraftingSystemManager } = await import('../../src/systems/CraftingSystemManager.js');
const { gmRefusalMessages } = await import('../helpers/gmGateRefusals.js');

function toolManager() {
  const manager = new CraftingSystemManager({ getRecipes: () => [] });
  manager.save = async () => {};
  manager.systems.set('sysT', manager._normalizeSystem({ id: 'sysT', name: 'Sys T' }));
  return manager;
}

function hammer(uuid) {
  const source = makeWorldItem({ uuid, name: 'Hammer' });
  source.documentName = 'Item';
  source.system = { description: { value: '' } };
  registry.set(uuid, source);
  return source;
}

/** A plain `Error`, which carries no stable code yet, whose message names every one of `ids`. */
const refusal =
  (...ids) =>
  (error) =>
    error.constructor === Error && ids.every((id) => error.message.includes(id));

test('non-GM: each tool writer rejects at the GM gate naming its own action', async () => {
  globalThis.game.user.isGM = false;
  const manager = toolManager();

  const [upsert, fromUuid, remove] = await gmRefusalMessages([
    () => manager.upsertTool('sysT', { label: 'Saw' }),
    () => manager.addToolFromUuid('sysT', 'Item.saw'),
    () => manager.deleteTool('sysT', 'tool-1'),
  ]);
  assert.equal(upsert, fromUuid, 'an upsert refuses as the add it routes through');
  assert.notEqual(remove, fromUuid, 'a delete names its own action');
});

test('GM: each refusal names what it refused, and a failed rollback keeps every cause', async () => {
  globalThis.game.user.isGM = true;
  registry.set('Actor.a', { uuid: 'Actor.a', documentName: 'Actor' });
  const manager = toolManager();

  await assert.rejects(manager.upsertTool('nope', {}), refusal('nope'));
  await assert.rejects(manager.deleteTool('nope', 'tool-1'), refusal('nope'));
  await assert.rejects(manager.addToolFromUuid('sysT', 'Actor.a'), refusal('Actor.a'));
  // An unlinked tool fails validation, which names no id: the refusal saves nothing.
  await assert.rejects(manager.upsertTool('sysT', { label: 'Unlinked' }), refusal());
  assert.deepEqual(manager.getSystem('sysT').tools, []);

  const source = hammer('Item.rollback');
  const update = source.update.bind(source);
  const stampFailure = new Error('stamp failed');
  const compensationFailure = new Error('compensation failed');
  source.update = async (patch) => {
    await update(patch);
    throw stampFailure;
  };
  manager.save = async ({ put }) => {
    if (put.tools.length === 0) throw compensationFailure;
  };
  await assert.rejects(
    manager.addToolFromUuid('sysT', source.uuid),
    (error) =>
      error instanceof AggregateError &&
      error.errors[0] === stampFailure &&
      error.errors.includes(compensationFailure)
  );

  // The control: the same upsert with a source of its own is valid and saves.
  manager.save = async () => {};
  await manager.upsertTool('sysT', { label: 'Linked' }, { itemUuid: hammer('Item.linked').uuid });
  assert.deepEqual(
    manager.getSystem('sysT').tools.map((tool) => tool.label),
    ['Linked']
  );
});

test('upsertTool reaches each collaborator through the manager, and a later deleteTool sees replaced members', async () => {
  globalThis.game.user.isGM = true;
  const manager = toolManager();
  const source = hammer('Item.reach');
  const calls = [];
  for (const name of [
    '_toolRoleFlagKey',
    '_characterLibraryBasis',
    '_normalizeTool',
    '_buildToolSourceSnapshot',
    '_stampSourceIdentity',
  ]) {
    const original = manager[name].bind(manager);
    manager[name] = (...args) => {
      calls.push(name);
      return original(...args);
    };
  }
  manager.save = async () => void calls.push('save');

  const { item } = await manager.addToolFromUuid('sysT', source.uuid);
  assert.deepEqual(calls, [
    '_toolRoleFlagKey',
    '_buildToolSourceSnapshot',
    '_characterLibraryBasis',
    '_normalizeTool',
    'save',
    '_stampSourceIdentity',
  ]);

  const later = [];
  manager.save = async () => void later.push('save');
  manager._toolRoleFlagKey = (systemId) => {
    later.push('_toolRoleFlagKey');
    return `roles.${systemId}.toolId`;
  };
  manager.systems = new Map([['sysT', manager.getSystem('sysT')]]);
  assert.deepEqual(await manager.deleteTool('sysT', item.id), { deleted: true });
  assert.deepEqual(later, ['save', '_toolRoleFlagKey']);
  assert.equal(source.getFlag('fabricate', 'fabricate.roles.sysT.toolId'), undefined);
});
