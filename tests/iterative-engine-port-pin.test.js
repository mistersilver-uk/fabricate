/**
 * Pins what the iterative runtime does through the Journal command service, so the engine port
 * (`iterative-engine-port`) changes nothing a player, the run flag or the chat can see. Every
 * scenario drives `iterativeCommandWorld` commands only; its observation is compared with the
 * hand-committed `fixtures/iterative-engine-port-pin.json`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { makeEssence } from './helpers/essenceFixtures.js';
import {
  COOLING,
  COOLING_READY_AT as READY_AT,
  forgeLibrary,
  forgeRecipe,
  iterativeCommandWorld,
  RELATIVE_ROUTED_CHECK,
  ROUTED_CHECK,
} from './helpers/iterativeCommandWorld.js';
import { armGate } from './helpers/iterativeGate.js';
import { CAPTURE, chooseAward, macroWorld } from './helpers/iterativeMacroWorld.js';

const FIXTURE = JSON.parse(
  readFileSync(new URL('fixtures/iterative-engine-port-pin.json', import.meta.url), 'utf8')
);

/** The wall-clock `updatedAt` and a reply's prose `message` are masked; codes carry the refusal. */
function scrub(value) {
  if (Array.isArray(value)) return value.map(scrub);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, masked(key, entry) ?? scrub(entry)])
  );
}

function masked(key, entry) {
  if (key === 'updatedAt') return '<wall-clock>';
  return key === 'message' && typeof entry === 'string' ? '<sentence>' : null;
}

/** Start-time subtrees every run records alike; the first scenario alone keeps them in full. */
const STATIC_SNAPSHOTS = new Set([
  'selectedRequirementSnapshot',
  'presentationSnapshot',
  'resolutionSnapshot',
]);
const FULL_FLAG_SCENARIO = 'a material-free non-terminal attempt';

function withoutStaticSnapshots(value) {
  if (Array.isArray(value)) return value.map(withoutStaticSnapshots);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !STATIC_SNAPSHOTS.has(key))
      .map(([key, entry]) => [key, withoutStaticSnapshots(entry)])
  );
}

const macroCall = ({ uuid, context, iterative }) => ({
  uuid,
  iterative,
  essence: context.essence?.id ?? null,
  essenceQuantity: context.essenceQuantity ?? null,
  contextKeys: Object.keys(context).sort((a, b) => a.localeCompare(b)),
});

const message = ({ content, speaker, flags, rolls }) => ({ content, speaker, flags, rolls });

function journalEffects(world) {
  world.manager.invalidateCache(world.actor.id);
  const run = world.run() ?? world.historyRun();
  return (run?.executionJournal?.effects ?? []).map(({ effectId, kind }) => ({ effectId, kind }));
}

/** One scenario's observation: the replies, the run flag and everything the world recorded. */
function observe(name, world, replies) {
  return scrub(
    JSON.parse(
      JSON.stringify({
        replies,
        flag: name === FULL_FLAG_SCENARIO ? world.flag() : withoutStaticSnapshots(world.flag()),
        updates: world.actor.updates,
        created: world.actor.created,
        holdings: world.holdings(),
        messages: world.messages.map(message),
        recipeUses: world.recipeUses,
        journal: journalEffects(world),
        described: world.described,
        macros: world.seen?.map(macroCall) ?? null,
      })
    )
  );
}

async function started(world, payload = {}) {
  const reply = await world.start(payload);
  assert.equal(reply.success, true, JSON.stringify(reply));
  return world;
}

async function takeAll(world, actionIds) {
  const replies = [];
  for (const actionId of actionIds)
    replies.push(await world.take(actionId, { attemptId: `a${replies.length}` }));
  return replies;
}

const stepEnd = (replies, kind) => {
  assert.equal(replies.at(-1).iterative?.stepEnd?.kind, kind, JSON.stringify(replies.at(-1)));
  return replies;
};

const coal = { id: 'coal', quantity: 1, match: { type: 'component', componentId: 'coal' } };
const silver = { id: 'silver', quantity: 1, match: { type: 'currency', unit: 'sp', amount: 2 } };

function materialLibrary(materials, actionId = 'idle') {
  const library = forgeLibrary();
  library.actions.find((action) => action.id === actionId).materials = structuredClone(materials);
  return library;
}

const SHATTER = {
  id: 'shatter',
  breakTools: true,
  condition: { type: 'rollTotal', operator: '>=', value: 18 },
};
const BREAKING_CHECK = { ...ROUTED_CHECK, checkBreakage: { triggers: [SHATTER] } };

const circumstanceLibrary = () => ({
  ...forgeLibrary(),
  circumstances: {
    enabled: true,
    startId: 'lucky',
    roll: '1d100',
    list: [
      {
        id: 'lucky',
        label: 'Lucky',
        tint: null,
        range: { min: 1, max: 100 },
        next: null,
        checkBonus: 2,
      },
      { id: 'plain', label: 'Plain', tint: null, range: null, next: null, checkBonus: 0 },
    ],
  },
});

/**
 * Seats Tool states on the world's recipe manager, which has none: an owned item satisfies a Tool,
 * and so does the station's `presentTools`, as a virtual one.
 */
function seatToolStates(world) {
  world.recipeManager.resolveToolStates = (recipe, tools, actors, options) =>
    tools.map((tool) => {
      const matchedItem =
        actors
          .flatMap((actor) => [...(actor.items ?? [])])
          .find(
            (item) => item.componentId === tool.componentId && !options?.excludedItems?.has(item)
          ) ?? null;
      const station = options?.presentTools?.toolIds?.includes(tool.id) === true;
      return {
        available: matchedItem !== null || station,
        virtual: matchedItem === null && station,
        contributionInput: { tool, matchedItem, primaryActor: options?.primaryActor ?? null },
      };
    });
}

const dropTongs = (world) => {
  world.actor.items = world.actor.items.filter((item) => item.componentId !== 'tongs');
};

/** The wrap that moves the run on once the describe's own grant is consumed. */
function bumpOnDescribe(world) {
  const authority = world.engine.versionedRunAuthority;
  const consume = authority.consumeExecutionGrant.bind(authority);
  authority.consumeExecutionGrant = async (grant, binding) => {
    const trusted = await consume(grant, binding);
    if (binding.operation === 'describeCheck') await world.bumpRevision();
    return trusted;
  };
}

/** The purse takes the first credit and refuses the second, as a module veto would. */
function vetoSecondCredit(actor) {
  const update = actor.update.bind(actor);
  let credits = 0;
  actor.update = async (changes) => {
    if (Object.keys(changes).some((path) => path.startsWith('system.currency'))) {
      credits += 1;
      if (credits > 1) throw new Error('vetoed');
    }
    return update(changes);
  };
}

const SCENARIOS = {
  async 'a material-free non-terminal attempt'() {
    const world = await started(iterativeCommandWorld());
    return { world, replies: await takeAll(world, ['stoke', 'idle']) };
  },

  async 'a material attempt with item consumption and a currency spend'() {
    const library = materialLibrary([
      { id: 'fuel', options: [coal] },
      { id: 'fee', options: [silver] },
    ]);
    const world = await started(
      iterativeCommandWorld({ library, stocks: { coal: 3 }, currency: true })
    );
    return { world, replies: await takeAll(world, ['idle']) };
  },

  async 'a latched tool break then a terminal success that breaks the Tools'() {
    const world = await started(
      iterativeCommandWorld({
        steps: 1,
        tools: ['tongs'],
        toolBreakage: { authority: 'checkDriven' },
        routed: BREAKING_CHECK,
      })
    );
    const replies = [];
    world.nextTotal = 12;
    replies.push(await world.take('hammer', { attemptId: 'h1' }));
    world.nextTotal = 19;
    replies.push(await world.take('hammer', { attemptId: 'h2' }));
    assert.deepEqual(world.stepState().toolBreakOwed, { attempt: 2 });
    replies.push(await world.take('blast', { attemptId: 'b1' }));
    return { world, replies: stepEnd(replies, 'success') };
  },

  async 'a terminal success under toolSpecific and no latched break'() {
    const world = await started(iterativeCommandWorld({ steps: 1, tools: ['tongs'] }));
    return { world, replies: stepEnd(await takeAll(world, ['blast', 'stoke']), 'success') };
  },

  async 'a terminal failure'() {
    const world = await started(iterativeCommandWorld({ steps: 1, fuel: 1 }));
    return { world, replies: stepEnd(await takeAll(world, ['stoke']), 'failure') };
  },

  async 'a resting goal, rest-not-due, then a settled rest'() {
    const world = await started(iterativeCommandWorld({ steps: 1, rest: COOLING }));
    const replies = stepEnd(await takeAll(world, ['blast', 'stoke']), 'success');
    world.setWorldTime(READY_AT - 1);
    replies.push(await world.settle());
    world.setWorldTime(READY_AT);
    replies.push(await world.settle());
    assert.equal(replies.at(-1).success, true, JSON.stringify(replies.at(-1)));
    return { world, replies };
  },

  async 'a latched tool break that settles at rest'() {
    const world = await started(
      iterativeCommandWorld({
        steps: 1,
        rest: COOLING,
        tools: ['tongs'],
        toolBreakage: { authority: 'checkDriven' },
        routed: BREAKING_CHECK,
      })
    );
    world.nextTotal = 19;
    const latched = await world.take('hammer', { attemptId: 'h1' });
    const ended = stepEnd(await takeAll(world, ['blast']), 'success');
    world.setWorldTime(READY_AT);
    const replies = [latched, ...ended, await world.settle()];
    assert.equal(replies.at(-1).success, true, JSON.stringify(replies.at(-1)));
    return { world, replies };
  },

  async 'a material the sources cannot cover refuses material-short'() {
    const library = materialLibrary([{ id: 'fuel', options: [coal] }]);
    const world = await started(iterativeCommandWorld({ library, stocks: { coal: 0 } }));
    const replies = [await world.take('idle', { attemptId: 'short' })];
    assert.equal(replies[0].reason, 'material-short', JSON.stringify(replies[0]));
    return { world, replies };
  },

  async 'a material write the module vetoes is a definite material-short'() {
    const library = materialLibrary([{ id: 'fuel', options: [coal] }]);
    const world = await started(iterativeCommandWorld({ library, stocks: { coal: 3 } }));
    const vetoed = world.actor.items.find((item) => item.componentId === 'coal');
    world.vetoWrites(vetoed);
    const replies = [await world.take('idle', { attemptId: 'vetoed' })];
    assert.equal(replies[0].reason, 'material-short', JSON.stringify(replies[0]));
    assert.ok(replies[0].detail.message.includes(vetoed.name), 'the refusal names the item');
    return { world, replies };
  },

  async 'a stale-run describe refusal'() {
    const world = await started(iterativeCommandWorld({ steps: 1 }));
    bumpOnDescribe(world);
    const replies = [await world.take('hammer', { attemptId: 'stale' })];
    assert.equal(replies[0].reason, 'stale-run', JSON.stringify(replies[0]));
    return { world, replies };
  },

  async 'a roll action describes its routed check'() {
    const world = await started(iterativeCommandWorld({ steps: 1 }));
    const replies = [await world.take('hammer', { attemptId: 'roll' })];
    assert.equal(world.described.length, 1);
    return { world, replies };
  },

  async 'a station Tool satisfies the check and the describe'() {
    const world = iterativeCommandWorld({ steps: 1, tools: ['tongs'] });
    seatToolStates(world);
    const presentTools = { systemId: 'forge', componentIds: [], toolIds: ['tool-tongs'] };
    await started(world, { presentTools });
    dropTongs(world);
    const replies = [
      await world.take('hammer', { attemptId: 'bare' }),
      await world.take('hammer', { attemptId: 'station', payload: { presentTools } }),
    ];
    assert.equal(replies[0].success, false, 'no station, no Tool');
    assert.equal(replies[1].success, true, JSON.stringify(replies[1]));
    return { world, replies };
  },

  async 'a currency reward is credited through the effect seams'() {
    const fee = { id: 'fee', kind: 'currency', unit: 'gp', quantity: 2, label: 'Fee' };
    const world = await started(
      iterativeCommandWorld({ recipe: forgeRecipe({ steps: 1, rewards: [fee] }), currency: true })
    );
    return { world, replies: stepEnd(await takeAll(world, ['blast', 'stoke']), 'success') };
  },

  async 'a result stacks onto a held stack and a resolvable one'() {
    const world = await started(iterativeCommandWorld({ steps: 1, stocks: { blade: 1 } }));
    const held = world.actor.items.find((item) => item.componentId === 'blade');
    world.resolvable.set(held.uuid, held);
    return { world, replies: stepEnd(await takeAll(world, ['blast', 'stoke']), 'success') };
  },

  async 'a component result carries the essence the step spent'() {
    const world = macroWorld({ steps: 1 });
    world.system.features.essences = true;
    world.system.essenceDefinitions = [makeEssence({ id: 'fire', propertyMacroUuid: CAPTURE })];
    world.system.components.find((component) => component.id === 'ore').essences = { fire: 2 };
    await started(world);
    return { world, replies: stepEnd(await takeAll(world, ['blast', 'stoke']), 'success') };
  },

  async 'a failed second credit retains the first as an effect-prefix receipt'() {
    const gold = { id: 'fee', kind: 'currency', unit: 'gp', quantity: 2, label: 'Fee' };
    const second = { id: 'tip', kind: 'currency', unit: 'sp', quantity: 1, label: 'Tip' };
    const recipe = forgeRecipe({ steps: 1, rewards: [gold, second] });
    const world = await started(iterativeCommandWorld({ recipe, currency: true }));
    vetoSecondCredit(world.actor);
    const replies = await takeAll(world, ['blast', 'stoke']);
    return { world, replies };
  },

  async 'a failed second credit at a settled rest retains the first receipt'() {
    const gold = { id: 'fee', kind: 'currency', unit: 'gp', quantity: 2, label: 'Fee' };
    const second = { id: 'tip', kind: 'currency', unit: 'sp', quantity: 1, label: 'Tip' };
    const recipe = forgeRecipe({ steps: 1, rewards: [gold, second], rest: COOLING });
    const world = await started(iterativeCommandWorld({ recipe, currency: true }));
    vetoSecondCredit(world.actor);
    const replies = await takeAll(world, ['blast', 'stoke']);
    world.setWorldTime(READY_AT);
    replies.push(await world.settle());
    return { world, replies };
  },

  async 'a precomputed essence and its snapshot outrank a recompute at the award'() {
    const world = macroWorld({ steps: 1 });
    world.system.features.essences = true;
    world.system.essenceDefinitions = [makeEssence({ id: 'fire', propertyMacroUuid: CAPTURE })];
    const ore = world.system.components.find((component) => component.id === 'ore');
    ore.essences = { fire: 2 };
    await started(world);
    ore.essences = { fire: 7 };
    world.system.essenceDefinitions[0].enabled = false;
    const replies = stepEnd(await takeAll(world, ['blast', 'stoke']), 'success');
    const seen = world.seen.filter((call) => call.context.essence);
    assert.deepStrictEqual(
      seen.map((call) => call.context.essenceQuantity),
      [2]
    );
    return { world, replies };
  },

  async 'a terminal success through a roll action posts a card with its roll and tier'() {
    const world = await started(iterativeCommandWorld({ steps: 1, routed: RELATIVE_ROUTED_CHECK }));
    world.nextTotal = 15;
    const replies = [await world.take('blast', { attemptId: 'blast' })];
    const described = await world.sendAs('gm', 'takeAction', {
      actionId: 'hammer',
      attemptId: 'final',
    });
    assert.equal(described.checkRequired, true, JSON.stringify(described));
    replies.push(
      described,
      await world.sendAs('gm', 'takeAction', {
        actionId: 'hammer',
        attemptId: 'final',
        prepareToken: described.prepareToken,
        rollDecision: {},
      })
    );
    assert.equal(
      replies.at(-1).iterative?.stepEnd?.kind,
      'success',
      JSON.stringify(replies.at(-1))
    );
    return { world, replies };
  },

  async 'a recipe with a macro runs it at the award'() {
    const world = await started(macroWorld({ steps: 1 }));
    return { world, replies: stepEnd(await takeAll(world, ['blast', 'stoke']), 'success') };
  },

  async 'a choice result is chosen after the terminal'() {
    const world = await started(macroWorld({ steps: 1, choice: true }));
    const replies = stepEnd(await takeAll(world, ['blast', 'stoke']), 'success');
    replies.push(await chooseAward(world, ['gem']));
    return { world, replies };
  },

  async 'a session supply and a gate armed before the rule change record their time cost'() {
    const library = forgeLibrary();
    library.sessionSupply = { mode: 'time', every: 1, unit: 'hours', bankLimited: false };
    const world = iterativeCommandWorld({ library });
    await started(world);
    await armGate(world);
    world.setSupply({ available: 2, accruedThrough: 1000 });
    const replies = [await world.take('stoke', { attemptId: 'pending' })];
    world.setWorldTime(1000 + 3600);
    replies.push(...(await takeAll(world, ['stoke'])));
    return { world, replies };
  },

  async 'a Tool check bonus reaches the described check'() {
    const world = iterativeCommandWorld({ steps: 1, tools: ['tongs'] });
    world.system.tools[0].bonus = { enabled: true, expression: '2' };
    seatToolStates(world);
    await started(world);
    return { world, replies: [await world.take('hammer', { attemptId: 'bonus' })] };
  },

  async 'a relative check describes its simple DC'() {
    const world = await started(iterativeCommandWorld({ steps: 1, routed: RELATIVE_ROUTED_CHECK }));
    return { world, replies: [await world.take('hammer', { attemptId: 'dc' })] };
  },

  async 'an interactive describe asks for the roll'() {
    const world = await started(iterativeCommandWorld({ steps: 1 }));
    return {
      world,
      replies: [await world.take('hammer', { attemptId: 'ask', interactive: true })],
    };
  },

  async 'a circumstance bonus grant reaches the described check'() {
    const world = await started(
      iterativeCommandWorld({ steps: 1, library: circumstanceLibrary() })
    );
    return { world, replies: [await world.take('hammer', { attemptId: 'lucky' })] };
  },

  async 'a gate that is not ready refuses'() {
    const world = await started(iterativeCommandWorld());
    await armGate(world);
    const replies = [await world.take('idle', { attemptId: 'early' })];
    assert.equal(replies[0].reason, 'step-time-pending', JSON.stringify(replies[0]));
    return { world, replies };
  },

  async 'a replayed attempt id answers without a second write'() {
    const world = await started(iterativeCommandWorld({ steps: 1 }));
    const first = await world.take('stoke', { attemptId: 'same' });
    const replay = await world.take('stoke', { attemptId: 'same', expectedRevision: 0 });
    assert.equal(replay.replayed, true, JSON.stringify(replay));
    return { world, replies: [first, replay] };
  },

  async 'an attempt that rolls a die with no roller refuses roll-unavailable'() {
    const base = forgeLibrary();
    const dicey = {
      ...base.actions.find((action) => action.id === 'idle'),
      id: 'dicey',
      effects: [
        {
          id: 'burst',
          when: { combine: 'all' },
          target: { kind: 'counter', counterId: 'heat' },
          op: 'add',
          amount: '1d6',
        },
      ],
    };
    const library = { ...base, actions: [...base.actions, dicey] };
    const world = await started(iterativeCommandWorld({ steps: 1, library }));
    world.engine.rollDie = null;
    const replies = [await world.take('dicey', { attemptId: 'dead' })];
    assert.equal(replies[0].reason, 'roll-unavailable', JSON.stringify(replies[0]));
    return { world, replies };
  },

  async 'a source actor that cannot be found refuses'() {
    const world = await started(iterativeCommandWorld({ steps: 1 }));
    const fromUuid = globalThis.fromUuid;
    let resolved = 0;
    Object.assign(globalThis, {
      fromUuid: async (uuid) => {
        if (uuid !== 'Actor.gone') return fromUuid(uuid);
        resolved += 1;
        if (resolved > 1) throw new Error('unreachable');
        return world.actor;
      },
    });
    const stored = world.actor._flags.fabricate['fabricate.craftingRuns'].active[world.runId];
    stored.componentSourceActorUuids = ['Actor.gone'];
    world.manager.invalidateCache(world.actor.id);
    const replies = [await world.take('stoke', { attemptId: 'lost' })];
    assert.equal(replies[0].reason, 'source-actor-not-found', JSON.stringify(replies[0]));
    return { world, replies };
  },

  async 'a take with no crafting engine refuses unsupported-operation'() {
    const world = await started(iterativeCommandWorld({ steps: 1 }));
    world.fabricate.craftingEngine = null;
    const replies = [await world.take('stoke', { attemptId: 'none' })];
    assert.equal(replies[0].reason, 'unsupported-operation', JSON.stringify(replies[0]));
    return { world, replies };
  },
};

describe('the iterative runtime, observed through the command service', () => {
  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    it(name, async () => {
      const { world, replies } = await scenario();
      assert.deepStrictEqual(observe(name, world, replies), FIXTURE[name]);
    });
  }

  it('pins every scenario and no other', () => {
    assert.deepStrictEqual(
      Object.keys(FIXTURE).sort((a, b) => a.localeCompare(b)),
      Object.keys(SCENARIOS).sort((a, b) => a.localeCompare(b))
    );
  });
});
