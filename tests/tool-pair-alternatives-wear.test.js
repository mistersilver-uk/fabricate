/**
 * What a chosen all-of Tool alternative wears and adds: every Tool of it once, a Tool also required
 * alone once, its check bonus read from the Tool that carries it, an item two Tools share never worn
 * after one of them took it away, and the browse probe never answering one recipe's group for another.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { held, usesOf } from './helpers/gatheringToolAlternativesWorld.js';

installFoundryUtilsEnv();
Reflect.set(globalThis, 'game', { user: { isGM: true, name: 'GM' } });

const { RecipeManager } = await import('../src/systems/RecipeManager.js');
const { CraftingEngine } = await import('../src/systems/CraftingEngine.js');
const { applyCraftToolBreakage } = await import('../src/systems/craftToolBreakage.js');
const { createToolBreakageRuntime } = await import('../src/toolBreakageRuntime.js');
const { heldToolBonus } = await import('../src/ui/presenters/heldToolBonus.js');
const { createToolReadySetsProbe } = await import('../src/ui/presenters/summaryToolPresence.js');

const bonus = (expression) => ({ bonus: { enabled: true, expression } });
const LIBRARY = [
  { id: 'forge', name: 'Forge' },
  { id: 'anvil', name: 'Field Anvil' },
  { id: 'bellows', name: 'Hand Bellows', ...bonus('2') },
  { id: 'tongs', name: 'Tongs' },
];
const PAIR = { id: 'field', toolIds: ['anvil', 'bellows'] };
const manager = new RecipeManager({ getCraftingSystem: () => ({ id: 's1', tools: LIBRARY }) });
const station = (...toolIds) => ({ systemId: 's1', toolIds, componentIds: [] });
const actor = { getRollData: () => ({}) };

/** The recipe's Tool states and validated Tools with `present` supplied by a station. */
async function craftTools(recipe, present) {
  const tools = manager.getToolsForSet(recipe, null);
  const options = { presentTools: station(...present), primaryActor: actor };
  const states = manager.resolveToolStates(recipe, tools, [{ items: [] }], options);
  const validation = await CraftingEngine.prototype._validateTools.call(
    { recipeManager: manager },
    [{ items: [] }],
    recipe,
    tools,
    options.presentTools,
    actor
  );
  return { states, ids: validation.tools.map((entry) => entry.tool.id) };
}

describe('a chosen pair in a craft', () => {
  it('states the bonus of the pair’s second Tool on the check card', async () => {
    const recipe = {
      craftingSystemId: 's1',
      toolAlternatives: [{ id: 'g', toolIds: ['forge'], allOf: [PAIR] }],
    };
    const { states } = await craftTools(recipe, ['anvil', 'bellows']);
    assert.deepEqual(heldToolBonus([states]), { flat: 2, pending: [] });
  });

  it('uses and counts a Tool required alone and again in the pair once', async () => {
    const recipe = {
      craftingSystemId: 's1',
      toolIds: ['bellows'],
      toolAlternatives: [{ id: 'g', toolIds: ['forge'], allOf: [PAIR] }],
    };
    const { states, ids } = await craftTools(recipe, ['anvil', 'bellows']);
    assert.deepEqual(ids, ['bellows', 'anvil']);
    assert.deepEqual(heldToolBonus([states]), { flat: 2, pending: [] });
  });

  it('uses a Tool required alone and again as a plain alternative once', async () => {
    const recipe = {
      craftingSystemId: 's1',
      toolIds: ['tongs'],
      toolAlternatives: [{ id: 'g', toolIds: ['tongs', 'forge'] }],
    };
    assert.deepEqual((await craftTools(recipe, ['tongs'])).ids, ['tongs']);
  });
});

/** An owned item two Tools share, whose flags stop answering once it is deleted. */
function sharedItem() {
  const item = { ...held('comp-kit'), uuid: 'Actor.a.Item.kit', parent: { uuid: 'Actor.a' } };
  const setFlag = item.setFlag;
  item.deleted = 0;
  item.setFlag = async (...args) => {
    if (item.deleted > 0) throw new Error('setFlag on a deleted item');
    return setFlag(...args);
  };
  item.delete = async () => {
    if (item.deleted > 0) throw new Error('delete on a deleted item');
    item.deleted += 1;
  };
  return item;
}
const wearing = (id, maxUses, onBreak = 'destroy') => ({
  id,
  componentId: 'comp-kit',
  breakage: { mode: 'limitedUses', maxUses },
  onBreak: { mode: onBreak },
});

describe('an item two Tools share', () => {
  it('is not worn or deleted again in a craft once one Tool destroyed it', async () => {
    const item = sharedItem();
    const toolItems = [wearing('saw', 1), wearing('file', 1)].map((tool) => ({ tool, item }));
    const evidence = await applyCraftToolBreakage(toolItems, { forceBreak: true });
    assert.equal(item.deleted, 1);
    assert.deepEqual(
      evidence.map((entry) => [entry.toolId, entry.broken, entry.spared === true]),
      [
        ['saw', true, false],
        ['file', false, true],
      ]
    );
  });

  it('takes each Tool’s use in a craft while it survives', async () => {
    const item = sharedItem();
    const toolItems = [wearing('saw', 5), wearing('file', 5)].map((tool) => ({ tool, item }));
    await applyCraftToolBreakage(toolItems);
    assert.deepEqual([usesOf(item), item.deleted], [2, 0]);
  });

  /** A gathering runtime over `tools`, each matching `item`, and its attempt context. */
  const gathering = (tools, item) => ({
    runtime: createToolBreakageRuntime({
      matchTools: () => ({ items: tools.map((tool) => ({ tool, item, breakable: true })) }),
      buildItemRef: (_actor, owned) => ({ itemUuid: owned.uuid }),
    }),
    context: { actor: { id: 'a' }, system: { id: 's1' }, task: { id: 't' }, tools },
  });

  it('keeps each Tool’s own gathering plan under the one item', async () => {
    const item = sharedItem();
    const { runtime, context } = gathering([wearing('file', 5), wearing('saw', 1)], item);
    const planned = await runtime.plan(context);
    assert.deepEqual(
      planned.map((entry) => [entry.toolId, entry.broken]),
      [
        ['file', false],
        ['saw', true],
      ]
    );
    const evidence = await runtime.apply(context);
    assert.deepEqual([item.deleted, usesOf(item)], [1, 2], 'the file is used, the saw breaks it');
    assert.deepEqual(
      evidence.map((entry) => [entry.toolId, entry.broken]),
      [
        ['file', false],
        ['saw', true],
      ]
    );
  });

  it('skips the item in a gather once one Tool destroyed it', async () => {
    const item = sharedItem();
    const { runtime, context } = gathering([wearing('saw', 1), wearing('file', 5)], item);
    await runtime.plan(context);
    const evidence = await runtime.apply(context);
    assert.equal(item.deleted, 1);
    assert.deepEqual(
      evidence.map((entry) => [entry.toolId, entry.spared === true]),
      [
        ['saw', false],
        ['file', true],
      ]
    );
  });
});

describe('the browse Tool probe', () => {
  it('never answers one recipe’s group for another naming the same group id', () => {
    const standIn = (...ids) => ({
      id: 'alternatives:tool-group-1',
      alternatives: ids.map((id) => ({ id })),
    });
    const owned = new Set(['forge']);
    const recipeManager = {
      getToolsForSet: (recipe) => [recipe.group],
      resolveToolStates: (_recipe, [tool]) => [
        { available: tool.alternatives.some((alternative) => owned.has(alternative.id)) },
      ],
    };
    const probe = createToolReadySetsProbe({ recipeManager, craftSources: [actor] });
    const recipe = (group) => ({ craftingSystemId: 's1', group, ingredientSets: [] });
    assert.equal(probe(recipe(standIn('forge', 'tongs'))), null, 'the Forge serves');
    assert.deepEqual(probe(recipe(standIn('anvil', 'tongs'))), [], 'neither is held');
  });
});
