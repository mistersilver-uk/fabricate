/**
 * The craft card an Iterative step end posts (`recipes-and-steps` § Action Materials on Iterative
 * Attempts): one that ends the run lists every stage's start inputs, summed by Item, and every Tool
 * any stage used, once; one that does not lists only its own stage's.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import {
  cardInputs,
  runCardReceipt,
  stageToolsUsed,
} from '../src/systems/iterative/iterativeRunCard.js';
import { terminalAwardEffects } from '../src/systems/iterative/iterativeTerminalOperation.js';

import {
  COOLING,
  COOLING_READY_AT,
  forgeRecipe,
  iterativeCommandWorld,
} from './helpers/iterativeCommandWorld.js';

const ingredientSet = (id, componentIds) => ({
  id,
  name: id,
  ingredientGroups: componentIds.map((componentId, index) => ({
    id: `${id}-${index}`,
    options: [{ quantity: 1, match: { type: 'component', componentId } }],
  })),
});

/**
 * A three-step forge: ore with the tongs, then coal with the tongs and the pliers, then ore and
 * flux with the file. `unreachable` steps cannot meet their goal, so they end only in failure.
 */
function threeStepWorld({ unreachable = [] } = {}) {
  const json = forgeRecipe({ steps: 3 }).toJSON();
  const plan = [
    [['ore'], ['tool-tongs']],
    [['coal'], ['tool-tongs', 'tool-pliers']],
    [['ore', 'flux'], ['tool-file']],
  ];
  json.steps = json.steps.map((step, index) => ({
    ...step,
    ingredientSets: [ingredientSet(`set-${index}`, plan[index][0])],
    toolIds: plan[index][1],
    iterative: unreachable.includes(index)
      ? {
          ...step.iterative,
          success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 99 }],
        }
      : step.iterative,
  }));
  return iterativeCommandWorld({
    recipe: new Recipe(json),
    tools: ['tongs', 'pliers', 'file'],
    stocks: { coal: 1, flux: 1 },
  });
}

const cards = (world) =>
  world.messages
    .map((message) => String(message.content ?? ''))
    .filter((content) => content.includes('fabricate-craft-chat'));

/** The labels of one card section, as `buildResultCard` renders them. */
function section(content, modifier) {
  const body = new RegExp(`section--${modifier}">(.*?)</section>`).exec(content)?.[1] ?? '';
  return [...body.matchAll(/__label">(.*?)<\/span>/g)].map((match) => match[1]);
}

/** Takes `actionId` until the step ends, answering the ending reply. */
async function endStep(world, actionId = 'blast') {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const reply = await world.take(actionId);
    assert.equal(reply.success, true, JSON.stringify(reply));
    if (reply.iterative.stepEnd) return reply;
  }
  assert.fail('the step never ended');
}

async function begin(world) {
  const reply = await world.begin();
  assert.equal(reply.success, true, JSON.stringify(reply));
}

const historyRun = (world) => {
  world.manager.invalidateCache(world.actor.id);
  return world.manager.getRunHistory(world.actor)[0];
};

describe('the card that ends an Iterative run', () => {
  it('lists every stage’s inputs summed by Item and each Tool once, and stage cards their own', async () => {
    const world = threeStepWorld();
    assert.equal((await world.start()).success, true);
    await endStep(world);
    await begin(world);
    await endStep(world);
    await begin(world);
    const last = await endStep(world);
    assert.equal(last.iterative.stepEnd.kind, 'success');
    const [first, second, final] = cards(world);
    assert.equal(cards(world).length, 3);

    assert.deepEqual(section(first, 'consumed'), ['ore']);
    assert.deepEqual(section(first, 'tools'), ['tongs']);
    assert.deepEqual(section(second, 'consumed'), ['coal']);
    assert.deepEqual(section(second, 'tools'), ['tongs', 'pliers']);
    assert.deepEqual(section(final, 'consumed'), ['2× ore', 'coal', 'flux']);
    assert.deepEqual(section(final, 'tools'), ['tongs', 'pliers', 'file']);

    const run = historyRun(world);
    assert.deepEqual(
      run.steps.map((step) => step.toolsUsed.map((tool) => tool.componentId)),
      [['tongs'], ['tongs', 'pliers'], ['file']]
    );
    assert.deepEqual(Object.keys(run.steps[0].toolsUsed[0]), [
      'componentId',
      'itemUuid',
      'name',
      'img',
    ]);
    const finalize = run.executionJournal.effects.find(
      (effect) => effect.effectId === 'finalize-iterative-step'
    );
    assert.deepEqual(
      finalize.receipt.runCard.consumed.map(({ name, quantity }) => [name, quantity]),
      [
        ['ore', 2],
        ['coal', 1],
        ['flux', 1],
      ]
    );

    const replay = await world.take('blast', {
      attemptId: `attempt-${world.attempts}`,
      expectedRevision: run.runRevision,
    });
    assert.equal(replay.replayed, true, JSON.stringify(replay));
    assert.equal(cards(world).length, 3, 'a replayed end posts no second card');
  });

  it('lists the stages through a failure, merged into the one forfeited section', async () => {
    const world = threeStepWorld({ unreachable: [1] });
    assert.equal((await world.start()).success, true);
    await endStep(world);
    await begin(world);
    const failed = await endStep(world, 'stoke');
    assert.equal(failed.iterative.stepEnd.kind, 'failure');
    assert.equal(historyRun(world).status, 'failed');
    const final = cards(world).at(-1);
    assert.deepEqual(section(final, 'consumed'), ['ore', 'coal', 'tongs', 'pliers']);
    assert.deepEqual(section(final, 'tools'), []);
  });

  it('reads a stored stage with no toolsUsed as none', async () => {
    const world = iterativeCommandWorld({ tools: ['tongs'] });
    assert.equal((await world.start()).success, true);
    await endStep(world);
    const container = world.actor._flags.fabricate['fabricate.craftingRuns'];
    delete container.active[world.runId].steps[0].toolsUsed;
    world.manager.invalidateCache(world.actor.id);
    await begin(world);
    await endStep(world);
    const final = cards(world).at(-1);
    assert.deepEqual(section(final, 'consumed'), ['2× ore']);
    assert.deepEqual(section(final, 'tools'), ['tongs'], 'the last stage’s own Tool');
    assert.equal(historyRun(world).steps[0].toolsUsed, undefined);
  });

  it('lists the whole run when a rest completes the last stage', async () => {
    const world = iterativeCommandWorld({ rest: COOLING, tools: ['tongs'] });
    assert.equal((await world.start()).success, true);
    await endStep(world);
    world.setWorldTime(COOLING_READY_AT);
    assert.equal((await world.settle()).success, true);
    await begin(world);
    await endStep(world);
    world.setWorldTime(COOLING_READY_AT * 2);
    assert.equal((await world.settle()).success, true);
    assert.equal(historyRun(world).status, 'succeeded');
    const [first, final] = cards(world);
    assert.equal(cards(world).length, 2);
    assert.deepEqual(section(first, 'consumed'), ['ore']);
    assert.deepEqual(section(final, 'consumed'), ['2× ore']);
    assert.deepEqual(section(final, 'tools'), ['tongs']);
  });
});

describe('stageToolsUsed', () => {
  const system = {
    id: 'forge',
    components: [
      { id: 'tongs', name: 'Tongs', img: 'tongs.webp' },
      { id: 'pliers', name: 'Pliers', img: 'pliers.webp' },
    ],
    tools: [],
  };
  const item = (id) => ({ uuid: `Actor.a.Item.${id}`, name: id, img: `${id}-item.webp` });
  const pair = (componentId, itemId = componentId) => ({
    tool: { id: `tool-${componentId}`, componentId },
    item: item(itemId),
  });

  it('records each Tool a stage used once, as its card names it, skipping one with no Item', () => {
    const used = stageToolsUsed(
      [pair('tongs'), pair('tongs', 'tongs-2'), { tool: { componentId: 'pliers' }, item: null }],
      system
    );
    assert.deepEqual(used, [
      { componentId: 'tongs', itemUuid: 'Actor.a.Item.tongs', name: 'Tongs', img: 'tongs.webp' },
    ]);
  });

  it('lists each alternative of an any-one-of group once across the stages that used it', () => {
    // The group resolves per stage to the alternative the sources hold.
    const steps = [
      [pair('tongs')],
      [pair('pliers'), pair('tongs')],
      [pair('tongs', 'tongs-2')],
    ].map((pairs) => ({
      consumedIngredients: [],
      toolsUsed: stageToolsUsed(pairs, system),
    }));
    const { runCard } = runCardReceipt({ status: 'succeeded', steps }, 2);
    assert.deepEqual(
      runCard.tools.map((tool) => tool.name),
      ['Tongs', 'Pliers']
    );
  });
});

describe('cardInputs', () => {
  const state = { consumedItems: [{ item: { name: 'own' }, quantity: 1 }], toolPairs: ['own'] };

  it('is the stage’s own without a run card in the finalize receipt', () => {
    assert.deepEqual(cardInputs(state, {}), {
      consumedIngredients: state.consumedItems,
      tools: state.toolPairs,
    });
    assert.deepEqual(cardInputs(state, undefined).tools, ['own']);
  });

  it('sums by Item, else by name and image, in order of first appearance', () => {
    const ref = (itemUuid, name, quantity) => ({ itemUuid, name, img: `${name}.webp`, quantity });
    const steps = [
      { consumedIngredients: [ref('u1', 'ore', 1), ref('u2', 'coal', 2)] },
      { consumedIngredients: [ref('u3', 'ore', 1), ref('u1', 'renamed ore', 1)] },
      { consumedIngredients: [ref(null, 'coal', null)] },
    ];
    const { runCard } = runCardReceipt({ status: 'failed', steps }, 2);
    assert.deepEqual(runCard.consumed, [
      { name: 'ore', img: 'ore.webp', quantity: 3 },
      { name: 'coal', img: 'coal.webp', quantity: 3 },
    ]);
    assert.deepEqual(runCardReceipt({ status: 'inProgress', steps }, 0), {});
  });
});

describe('a re-applied post-chat', () => {
  it('posts the same card from the persisted finalize receipt', async () => {
    const posted = [];
    const stored = {
      status: 'inProgress',
      runRevision: 4,
      steps: [
        {
          consumedIngredients: [{ itemUuid: 'u1', name: 'ore', img: 'ore.webp', quantity: 1 }],
          toolsUsed: [{ componentId: 'tongs', itemUuid: 'i1', name: 'Tongs', img: 't.webp' }],
        },
        {},
      ],
    };
    const port = {
      awards: { effectSeams: () => ({}), createResultItems: () => ({}) },
      recipes: { system: () => ({ id: 'forge', components: [], tools: [] }) },
      runs: {
        fresh: () => structuredClone(stored),
        completeStepSuccess: async (_actor, run, stepIndex, payload) => {
          Object.assign(run.steps[stepIndex], payload);
          return { ...run, status: 'succeeded' };
        },
      },
      chat: {
        postCraftCard: async (args) => {
          posted.push(structuredClone(args));
        },
      },
    };
    const state = () => ({
      consumedItems: [{ item: { uuid: 'u2', name: 'ore', img: 'ore.webp' }, quantity: 1 }],
      toolPairs: [{ tool: { componentId: 'file', name: 'File' }, item: { uuid: 'i2' } }],
      usedTools: [],
      resultItems: [],
      resultRecords: [],
    });
    const facts = {
      actor: { id: 'actor' },
      runId: 'run-1',
      stepIndex: 1,
      recipe: { id: 'recipe' },
      prepared: { executionRecipe: { id: 'view' } },
      step: { resultGroups: [] },
      selectedSet: { id: 'set' },
      terminal: { kind: 'success', resultGroupId: null },
      success: true,
      checkResult: null,
      macroIterative: null,
      recipeVisibility: null,
    };
    const effects = terminalAwardEffects(port, state(), facts);
    const finalize = effects.find((effect) => effect.effectId === 'finalize-iterative-step');
    const receipt = await finalize.apply({ trusted: { operationId: 'op' } });
    const receipts = { 'finalize-iterative-step': JSON.parse(JSON.stringify(receipt)) };
    await effects.at(-1).apply({ receipts });
    const resumed = terminalAwardEffects(port, state(), facts);
    await resumed.at(-1).apply({ receipts: structuredClone(receipts) });
    assert.equal(posted.length, 2);
    assert.deepEqual(posted[1], posted[0]);
    assert.deepEqual(
      posted[0].consumedIngredients.map(({ item, quantity }) => [item.name, quantity]),
      [['ore', 2]]
    );
    assert.deepEqual(
      posted[0].tools.map(({ tool }) => tool.name),
      ['Tongs', 'File']
    );
  });
});
