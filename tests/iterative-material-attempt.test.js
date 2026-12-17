/**
 * An Iterative Attempt that uses up Action Materials, through the real Journal
 * command service: the plan, the shared pool, the revision layers, replay, definite and uncertain
 * effects, and materials never refunded.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { takeIterativeAttempt } from '../src/systems/iterative/IterativeAttemptExecutor.js';
import { settleJournalledAttempt } from '../src/systems/iterative/iterativeTerminalOperation.js';
import { iterativeEnginePort } from '../src/systems/iterativeEnginePort.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';
import { SAFE_EXECUTION_EFFECT_KINDS } from '../src/ui/presenters/runJournalEffectKinds.js';

import { TWO_TERMINAL_CURRENCY_UNITS } from './helpers/currency-spend-fixtures.js';
import { forgeLibrary, iterativeCommandWorld } from './helpers/iterativeCommandWorld.js';

const coal = (id = 'coal', quantity = 1, componentId = 'coal') => ({
  id,
  quantity,
  match: { type: 'component', componentId },
});
const silver = (id = 'silver', amount = 2, unit = 'sp') => ({
  id,
  quantity: 1,
  match: { type: 'currency', unit, amount },
});
const FUEL = [{ id: 'fuel', options: [coal()] }];

/** The forge library with `materials` on `actionId`. */
function materialLibrary(materials, actionId) {
  const library = forgeLibrary();
  library.actions.find((action) => action.id === actionId).materials = structuredClone(materials);
  return library;
}

async function materialWorld({
  materials = FUEL,
  actionId = 'idle',
  stocks = { coal: 3 },
  ...options
} = {}) {
  const world = iterativeCommandWorld({
    library: materialLibrary(materials, actionId),
    stocks,
    ...options,
  });
  const started = await world.start();
  assert.equal(started.success, true, JSON.stringify(started));
  return world;
}

const held = (world, componentId = 'coal') =>
  world.actor.items
    .filter((item) => item.name === componentId)
    .reduce((sum, item) => sum + item.system.quantity, 0);
const effectIds = (world) => world.run().executionJournal.effects.map((effect) => effect.effectId);
const purse = (world) => structuredClone(world.actor.system.currency);
const journalEffect = (world, effectId) =>
  world.run().executionJournal.effects.find((effect) => effect.effectId === effectId);

/** What `act` answered, asserting the run flag, every Item quantity and the purse are unchanged. */
async function unchangedBy(world, act) {
  const before = { flag: world.flag(), holdings: world.holdings() };
  const reply = await act();
  assert.deepEqual(world.holdings(), before.holdings, `the refusal ${reply?.reason} spent nothing`);
  assert.deepEqual(world.flag(), before.flag, `the refusal ${reply?.reason} wrote nothing`);
  return reply;
}

/** The step's counters, log and attempt count, which a definite refusal never changes. */
const progress = (world) => {
  const { counters, log, attemptCount, sessionCount } = world.stepState();
  return structuredClone({ counters, log, attemptCount, sessionCount });
};

describe('a covered material attempt', () => {
  it('plans consume-materials then record-attempt, uses up one Coal and writes used', async () => {
    const world = await materialWorld();
    const before = world.revision();
    const reply = await world.take('idle');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.deepEqual(effectIds(world), ['consume-materials', 'record-attempt']);
    assert.equal(held(world), 2);
    const used = [
      {
        materialId: 'fuel',
        optionId: 'coal',
        match: { type: 'component', componentId: 'coal' },
        quantity: 1,
      },
    ];
    assert.deepEqual(world.stepState().log.at(-1).used, used);
    assert.deepEqual(reply.iterative, {
      attempt: world.stepState().log.at(-1),
      stepEnd: null,
      rest: null,
      replayed: false,
    });
    assert.ok(world.revision() > before + 1, 'one revision per journal write');
    assert.equal(reply.runRevision, world.revision());
  });

  it('plans JSON Item refs, never live Items', async () => {
    const world = await materialWorld();
    await world.take('idle');
    const [consume] = world.run().executionJournal.effects;
    assert.equal(consume.kind, 'consumeIngredients');
    assert.deepEqual(Object.keys(consume.planned[0]), [
      'actorUuid',
      'itemUuid',
      'quantity',
      'ingredient',
    ]);
    assert.equal(consume.planned[0].itemUuid, 'Actor.smith.Item.coal-0');
    assert.equal(consume.planned[0].actorUuid, 'Actor.smith');
    assert.deepEqual(consume.planned, JSON.parse(JSON.stringify(consume.planned)));
  });

  it('plans spend-materials alone for a currency option', async () => {
    const world = await materialWorld({
      materials: [{ id: 'fee', options: [silver()] }],
      currency: true,
    });
    const reply = await world.take('idle');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.deepEqual(effectIds(world), ['spend-materials', 'record-attempt']);
    assert.equal(world.run().executionJournal.effects[0].kind, 'spendCurrency');
    const { gp, sp } = purse(world);
    assert.equal(gp * 10 + sp, 8, 'two silver of the starting gold piece');
    assert.equal(
      world.stepState().log.at(-1).used[0].quantity,
      2,
      'a currency row holds its amount'
    );
  });

  it('uses up Items before it spends currency', async () => {
    const world = await materialWorld({
      materials: [
        { id: 'fee', options: [silver()] },
        { id: 'fuel', options: [coal()] },
      ],
      currency: true,
    });
    const reply = await world.take('idle');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.deepEqual(effectIds(world), ['consume-materials', 'spend-materials', 'record-attempt']);
  });

  it('plans the materials before record-attempt at a terminal and awards once', async () => {
    const world = await materialWorld({ actionId: 'stoke', stocks: { coal: 4 }, steps: 1 });
    for (let n = 1; n <= 3; n += 1) assert.equal((await world.take('stoke')).success, true);
    const ended = await world.take('stoke');
    assert.equal(ended.success, true, JSON.stringify(ended));
    assert.equal(ended.iterative.stepEnd.kind, 'success');
    world.manager.invalidateCache(world.actor.id);
    const archived = world.manager.getRunHistory(world.actor)[0];
    const ids = archived.executionJournal.effects.map((effect) => effect.effectId);
    assert.deepEqual(ids.slice(0, 2), ['consume-materials', 'record-attempt']);
    assert.ok(ids.includes('finalize-iterative-step'), ids.join(', '));
    assert.equal(world.actor.created.length, 1, 'awarded once');
    assert.equal(held(world), 0);
  });

  it('keeps a material-free attempt one run write with no journal', async () => {
    const world = await materialWorld();
    const journal = world.run().executionJournal;
    const before = world.revision();
    assert.equal((await world.take('blast')).success, true);
    assert.equal(world.revision(), before + 1);
    assert.deepEqual(world.run().executionJournal, journal);
  });
});

describe('which option a material uses', () => {
  const both = [{ id: 'fuel', options: [silver(), coal()] }];

  it('defaults to the first covered option in authored order, currency before Coal', async () => {
    const world = await materialWorld({ materials: both, currency: true });
    assert.equal((await world.take('idle')).success, true);
    assert.deepEqual(effectIds(world), ['spend-materials', 'record-attempt']);
    assert.equal(held(world), 3, 'the solver default would have used Coal');
  });

  it('uses the option a choice names', async () => {
    const world = await materialWorld({ materials: both, currency: true });
    const payload = { materialChoices: [{ materialId: 'fuel', optionId: 'coal' }] };
    assert.equal((await world.take('idle', { payload })).success, true);
    assert.deepEqual(effectIds(world), ['consume-materials', 'record-attempt']);
    assert.equal(held(world), 2);
  });

  it('refuses a short pick while another option covers, never using the default', async () => {
    const world = await materialWorld({
      materials: [{ id: 'fuel', options: [coal(), coal('charcoal', 1, 'charcoal')] }],
      stocks: { coal: 3, charcoal: 0 },
    });
    const payload = { materialChoices: [{ materialId: 'fuel', optionId: 'charcoal' }] };
    const reply = await unchangedBy(world, () => world.take('idle', { payload }));
    assert.equal(reply.reason, 'material-choice-invalid', JSON.stringify(reply));
  });

  it('shares one pool between materials naming one component', async () => {
    const world = await materialWorld({
      materials: [
        { id: 'fuel', options: [coal()] },
        { id: 'spare', options: [coal()] },
      ],
      stocks: { coal: 1 },
    });
    const reply = await unchangedBy(world, () => world.take('idle'));
    assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    assert.deepEqual(reply.detail, { materialId: 'spare', held: [{ optionId: 'coal', held: 0 }] });
  });

  it('never uses up a step Tool, refusing material-short with the Tool kept', async () => {
    const world = await materialWorld({
      materials: [{ id: 'grip', options: [coal('tongs', 1, 'tongs')] }],
      stocks: {},
      tools: ['tongs'],
    });
    const reply = await unchangedBy(world, () => world.take('idle'));
    assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    assert.equal(held(world, 'tongs'), 1);
  });

  it('refuses two currency materials the purse pays singly but not together', async () => {
    const world = await materialWorld({
      materials: [
        { id: 'fee', options: [silver('silver', 6)] },
        { id: 'toll', options: [silver('silver', 6)] },
      ],
      currency: true,
    });
    const reply = await unchangedBy(world, () => world.take('idle'));
    assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    assert.deepEqual(
      reply.detail,
      { materialId: 'toll', held: [{ optionId: 'silver', held: 0 }] },
      'the purse holds nothing toward toll once fee has taken its pick'
    );
  });

  /** `toll` pays 6 sp first, so of `fee`'s options only the 1 sp one fits the 10 sp purse. */
  const tollThenFee = [
    { id: 'toll', options: [silver('six', 6)] },
    { id: 'fee', options: [silver('six', 6), silver('one', 1)] },
  ];

  it('defaults to the currency option the purse covers after the earlier picks', async () => {
    const world = await materialWorld({ materials: tollThenFee, currency: true });
    const reply = await world.take('idle');
    assert.equal(reply.success, true, JSON.stringify(reply));
    const used = world.stepState().log.at(-1).used;
    assert.deepEqual(
      used.map(({ materialId, optionId }) => [materialId, optionId]),
      [
        ['toll', 'six'],
        ['fee', 'one'],
      ]
    );
    const { gp, sp } = purse(world);
    assert.equal(gp * 10 + sp, 3, 'seven silver of the ten were spent');
  });

  it('refuses a currency choice the earlier picks leave short while another covers', async () => {
    const world = await materialWorld({ materials: tollThenFee, currency: true });
    const payload = { materialChoices: [{ materialId: 'fee', optionId: 'six' }] };
    const reply = await unchangedBy(world, () => world.take('idle', { payload }));
    assert.equal(reply.reason, 'material-choice-invalid', JSON.stringify(reply));
    assert.deepEqual(reply.detail, { materialId: 'fee', optionId: 'six' });
  });

  it('refuses when the spender check refuses, although the coins read affordable', async () => {
    const world = await materialWorld({
      materials: [{ id: 'fee', options: [silver()] }],
      currency: true,
    });
    world.engine.actorPropertyCoinSpender.check = () => ({ valid: false, message: 'Vetoed.' });
    const reply = await unchangedBy(world, () => world.take('idle'));
    assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    assert.equal(reply.detail.materialId, 'fee');
  });
});

describe('a material that names nothing in flight refuses material-unavailable', () => {
  const cases = [
    [
      'a deleted component',
      FUEL,
      {},
      (world) => {
        world.system.components = world.system.components.filter((entry) => entry.id !== 'coal');
      },
    ],
    [
      'an unconfigured unit',
      [{ id: 'fee', options: [silver()] }],
      { currency: true },
      (world) => {
        world.setCurrencyUnits(
          TWO_TERMINAL_CURRENCY_UNITS.filter((unit) => unit.id !== 'sp' && unit.id !== 'gp')
        );
      },
    ],
    [
      'currency turned off',
      [{ id: 'fee', options: [silver()] }],
      { currency: true },
      (world) => {
        world.system.requirements.currency.enabled = false;
      },
    ],
  ];
  for (const [name, materials, options, change] of cases) {
    it(name, async () => {
      const world = await materialWorld({ materials, ...options });
      change(world);
      const reply = await unchangedBy(world, () => world.take('idle'));
      assert.equal(reply.reason, 'material-unavailable', JSON.stringify(reply));
    });
  }
});

/** The first leg of a checked `hammer` attempt, which describes its check before any roll. */
let described = 0;
const describeRequest = (world, payload = {}) => ({
  requestId: `describe-${++described}`,
  sessionId: 'raw-session',
  actorUuid: world.actor.uuid,
  runType: 'crafting',
  runId: world.runId,
  expectedRevision: world.revision(),
  action: 'takeAction',
  payload: { actionId: 'hammer', attemptId: `short-${described}`, ...payload },
});

describe('a short material on a checked action', () => {
  it('refuses at describe, before any check is prepared or rolled', async () => {
    const world = await materialWorld({ actionId: 'hammer', stocks: { coal: 0 } });
    const reply = await unchangedBy(world, () =>
      world.service.handleRequest(describeRequest(world), 'gm')
    );
    assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    assert.equal(Object.hasOwn(reply, 'prepareToken'), false);
    assert.equal(Object.hasOwn(reply, 'rollHandoff'), false);
    assert.equal(world.messages.length, 0, 'no roll was posted');
  });

  it('judges the choice at describe, so a short pick prepares no check', async () => {
    const world = await materialWorld({
      materials: [{ id: 'fuel', options: [coal(), coal('charcoal', 1, 'charcoal')] }],
      actionId: 'hammer',
      stocks: { coal: 2, charcoal: 0 },
    });
    const materialChoices = [{ materialId: 'fuel', optionId: 'charcoal' }];
    const reply = await unchangedBy(world, () =>
      world.service.handleRequest(describeRequest(world, { materialChoices }), 'gm')
    );
    assert.equal(reply.reason, 'material-choice-invalid', JSON.stringify(reply));
    assert.equal(Object.hasOwn(reply, 'prepareToken'), false);
  });
});

describe('two attempts from one revision', () => {
  it('refuse the second at the command layer, the first committed', async () => {
    const world = await materialWorld();
    const revision = world.revision();
    assert.equal((await world.take('idle', { expectedRevision: revision })).success, true);
    const reply = await unchangedBy(world, () =>
      world.take('idle', { expectedRevision: revision })
    );
    assert.equal(reply.reason, 'stale-run');
    assert.equal(reply.currentRevision, world.revision(), 'the command layer answered');
    assert.equal(held(world), 2);
  });

  /** Direct `takeIterativeAttempt` calls, each under its own trusted grant. */
  function directTake(world, expectedRevision, attemptId) {
    let operations = 0;
    world.engine.versionedRunAuthority = {
      consumeExecutionGrant: async () => ({ operationId: `direct-${attemptId}-${++operations}` }),
    };
    return takeIterativeAttempt(
      world.port(world.engine),
      {
        actor: world.actor,
        componentSourceActors: [world.actor],
        runId: world.runId,
        expectedRevision,
        requestId: `request-${attemptId}`,
        executionGrant: 'grant',
        actionId: 'idle',
        attemptId,
        recipeVisibility: world.visibility,
      },
      { settleJournalled: settleJournalledAttempt }
    );
  }

  it('refuse the second under the claim, before it inspects anything', async () => {
    const world = await materialWorld();
    const revision = world.revision();
    assert.equal((await directTake(world, revision, 'first')).success, true);
    let inspected = 0;
    world.overridePort({
      runs: {
        reconstructStage: (real) => (stage) => {
          inspected += 1;
          return real(stage);
        },
      },
    });
    const reply = await unchangedBy(world, () => directTake(world, revision, 'second'));
    assert.equal(reply.reason, 'stale-run');
    assert.equal(inspected, 0, 'claimedRun refused it');
    assert.equal((await directTake(world, world.revision(), 'third')).success, true);
    assert.equal(inspected, 1, 'the spy is wired: a take under the claim inspects');
  });

  it('refuse a move between the claim and the plan at the executor', async () => {
    const world = await materialWorld();
    const revision = world.revision();
    let bumped = 0;
    world.overridePort({
      runs: {
        reconstructStage: (real) => async (stage) => {
          if (bumped === 0) await world.bumpRevision();
          bumped += 1;
          return real(stage);
        },
      },
    });
    const before = world.holdings();
    const reply = await directTake(world, revision, 'moved');
    assert.equal(bumped, 1, 'the run moved once, inside the executor');
    assert.equal(reply.reason, 'stale-run', JSON.stringify(reply));
    assert.deepEqual(world.holdings(), before);
    assert.notEqual(world.run().executionJournal?.status, 'planned');
  });

  it('refuse a move as the plan is written, by the plan revision alone', async () => {
    const world = await materialWorld();
    const journal = world.run().executionJournal;
    world.beforePlan(() => world.bumpRevision());
    const before = world.holdings();
    const reply = await world.take('idle');
    assert.equal(reply.reason, 'stale-run', JSON.stringify(reply));
    assert.deepEqual(world.holdings(), before, 'no consume-materials applied');
    assert.deepEqual(world.run().executionJournal, journal, 'the journal was not planned');
  });
});

describe('a replayed material attempt', () => {
  it('answers from the log with its used rows, using up nothing', async () => {
    const world = await materialWorld();
    const revision = world.revision();
    await world.take('idle', { attemptId: 'first' });
    await world.take('idle', { attemptId: 'second' });
    const after = world.revision();
    const replay = await unchangedBy(world, () =>
      world.take('idle', { attemptId: 'first', expectedRevision: revision })
    );
    assert.equal(replay.replayed, true);
    assert.deepEqual(replay.iterative.attempt.used, world.stepState().log[0].used);
    assert.equal(replay.iterative.attempt.used.length, 1);
    assert.equal(world.revision(), after);
    assert.equal(held(world), 1);
  });

  it('folds used into compacted so the log and compacted equal every attempt', async () => {
    const world = await materialWorld({ stocks: { coal: 30 } });
    const revisions = [];
    for (let n = 1; n <= 30; n += 1) {
      revisions.push(world.revision());
      const reply = await world.take('idle', { attemptId: `idle-${n}` });
      assert.equal(reply.success, true, JSON.stringify(reply));
    }
    const state = world.stepState();
    const logged = state.log.reduce((sum, entry) => sum + entry.used[0].quantity, 0);
    assert.equal(state.log.length, 25);
    assert.deepEqual(state.compacted.used, [
      {
        materialId: 'fuel',
        optionId: 'coal',
        match: { type: 'component', componentId: 'coal' },
        total: 5,
      },
    ]);
    assert.equal(logged + state.compacted.used[0].total, 30);
    assert.equal(held(world), 0);
    const folded = await unchangedBy(world, () =>
      world.take('idle', { attemptId: 'idle-1', expectedRevision: revisions[0] })
    );
    assert.equal(folded.reason, 'stale-run', 'a folded id is not replayed');

    const cancelled = await world.cancel();
    assert.equal(cancelled.success, true, JSON.stringify(cancelled));
    const archived = world.historyRun().steps[0].iterative;
    assert.equal(archived.log.length, 10);
    const archivedLog = archived.log.reduce((sum, entry) => sum + entry.used[0].quantity, 0);
    assert.equal(archivedLog + archived.compacted.used[0].total, 30);
  });

  it('refuses recoveryRequired while the journal is planned, using up nothing', async () => {
    const world = await materialWorld();
    await world.take('idle', { attemptId: 'first' });
    await world.manager.updateExecutionJournal(
      world.actor,
      world.runId,
      {
        type: 'plan',
        plan: {
          operationId: 'op-open',
          requestId: 'req-open',
          baseRunRevision: world.revision(),
          intent: { stepIndex: 0 },
          effects: [{ effectId: 'open', kind: 'open', planned: null }],
        },
      },
      { expectedRevision: world.revision(), journal: 'executionJournal' }
    );
    const reply = await unchangedBy(world, () => world.take('idle', { attemptId: 'first' }));
    assert.equal(reply.reason, 'recoveryRequired');
  });
});

describe('a material effect that fails', () => {
  it('answers a first-Item Definite Effect Refusal as material-short, discarding the plan', async () => {
    const world = await materialWorld();
    world.vetoWrites(world.actor.items.find((item) => item.componentId === 'coal'));
    const before = {
      progress: progress(world),
      holdings: world.holdings(),
      revision: world.revision(),
    };
    const reply = await world.take('idle');
    assert.equal(reply.success, false);
    assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    assert.ok(reply.detail.message, 'the refusal carries the write failure it answers');
    assert.deepEqual(progress(world), before.progress);
    assert.deepEqual(world.holdings(), before.holdings);
    assert.ok(world.revision() > before.revision, 'the plan and its discard moved the revision');
    assert.equal(world.run().executionJournal, null, 'the plan was discarded');
    assert.equal(world.authority.availability().available, true);
  });

  it('leaves a partial decrement recovery-required, its confirmed prefix retained', async () => {
    const world = await materialWorld({ materials: [{ id: 'fuel', options: [coal('coal', 2)] }] });
    const item = world.actor.items.find((entry) => entry.componentId === 'coal');
    item.update = async () => {
      item.system.quantity -= 1;
      item._source.system.quantity = item.system.quantity;
      return item;
    };
    const logged = world.stepState().log.length;
    const reply = await world.take('idle');
    assert.equal(reply.recoveryRequired, true, JSON.stringify(reply));
    assert.equal(world.run().executionJournal.status, 'recoveryRequired');
    assert.equal(world.stepState().log.length, logged, 'nothing was recorded');
    assert.equal(world.authority.availability().available, false);
    const { confirmed, uncertain } = journalEffect(world, 'consume-materials').receipt;
    assert.equal(uncertain, true);
    assert.deepEqual(
      confirmed.map(({ itemUuid, quantity }) => ({ itemUuid, quantity })),
      [{ itemUuid: item.uuid, quantity: 1 }],
      'the one Coal the write took is the confirmed prefix'
    );
  });

  it('answers a vetoed currency write as material-short when it is first', async () => {
    const world = await materialWorld({
      materials: [{ id: 'fee', options: [silver()] }],
      currency: true,
    });
    world.actor.update = async () => undefined;
    const before = { progress: progress(world), holdings: world.holdings() };
    const reply = await world.take('idle');
    assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    assert.deepEqual(progress(world), before.progress);
    assert.deepEqual(world.holdings(), before.holdings);
    assert.equal(world.run().executionJournal, null);
  });

  it('leaves a vetoed currency write recovery-required after Coal was used up', async () => {
    const world = await materialWorld({
      materials: [
        { id: 'fuel', options: [coal()] },
        { id: 'fee', options: [silver()] },
      ],
      currency: true,
    });
    world.actor.update = async () => undefined;
    const reply = await world.take('idle');
    assert.equal(reply.recoveryRequired, true, JSON.stringify(reply));
    assert.equal(held(world), 2, 'the Coal stays used up');
    assert.equal(world.run().executionJournal.status, 'recoveryRequired');
  });

  it('fails a spend that settles nothing, never committing over it', async () => {
    const world = await materialWorld({
      materials: [{ id: 'fee', options: [silver()] }],
      currency: true,
    });
    world.actor.update = async () => {
      throw new Error('socket closed');
    };
    const logged = world.stepState().log.length;
    const reply = await world.take('idle');
    assert.equal(reply.recoveryRequired, true, JSON.stringify(reply));
    const { status, effects } = world.run().executionJournal;
    assert.equal(status, 'recoveryRequired');
    assert.equal(effects.find((effect) => effect.effectId === 'record-attempt').phase, 'planned');
    assert.equal(world.stepState().log.length, logged);
  });

  it('leaves a spend that settles part recovery-required', async () => {
    const world = await materialWorld({
      materials: [
        { id: 'fee', options: [silver('silver', 2)] },
        { id: 'tithe', options: [silver('shard', 2, 'shard')] },
      ],
      currency: true,
      currencyUnits: TWO_TERMINAL_CURRENCY_UNITS,
      purse: { gp: 1, sp: 0, gem: 1, shard: 0 },
    });
    const update = world.actor.update;
    let writes = 0;
    world.actor.update = async (payload) => ((writes += 1) === 1 ? update(payload) : undefined);
    const reply = await world.take('idle');
    assert.equal(reply.recoveryRequired, true, JSON.stringify(reply));
    assert.equal(world.run().executionJournal.status, 'recoveryRequired');
    const { gp, sp } = purse(world);
    assert.equal(gp * 10 + sp, 8, 'the settled silver stands');
    assert.deepEqual(journalEffect(world, 'spend-materials').receipt, {
      confirmed: [{ unit: 'sp', amount: 2 }],
      uncertain: true,
    });
    // The Journal's own projection of the live run, as a GM reads it.
    const run = world.run();
    const listing = new RunJournalBuilder({
      craftingRunManager: { getActiveRuns: () => [run], getRunHistory: () => [] },
      getResultItem: () => null,
      getComponent: () => null,
      getSystem: () => world.system,
    }).buildListing({ actor: world.actor, viewer: { id: 'gm', isGM: true } });
    const { recoveryEvidence: evidence } = listing.activeRuns[0];
    const spend = evidence.effects.find((effect) => effect.kind === 'spendCurrency');
    assert.deepEqual(spend.receipt, { items: [], currencies: [{ unit: 'sp', amount: 2 }] });
  });
});

describe('materials are never refunded', () => {
  it('returns only the step inputs on a refunding cancel', async () => {
    const world = await materialWorld();
    world.system.features.refundOnPlayerCancel = true;
    const ore = held(world, 'ore');
    await world.take('idle');
    await world.take('idle');
    const cancelled = await world.cancel();
    assert.equal(cancelled.success, true, JSON.stringify(cancelled));
    assert.equal(cancelled.restoredCount, 1);
    assert.equal(held(world, 'ore'), ore + 1, 'the step input returns');
    assert.equal(held(world), 1, 'the used-up Coal does not');
  });

  it('keeps both on a terminal failure, and lists only the step inputs', async () => {
    const world = await materialWorld({ actionId: 'heave', steps: 1, fuel: 5 });
    const ended = await world.take('heave');
    assert.equal(ended.iterative.stepEnd.kind, 'failure', JSON.stringify(ended));
    assert.equal(held(world), 2);
    const stage = world.historyRun().steps[0];
    assert.deepEqual(
      stage.consumedIngredients.map((entry) => entry.itemUuid),
      ['Actor.smith.Item.ore-0']
    );
    const card = world.messages.find((message) =>
      String(message.content ?? '').includes('fabricate-craft-chat')
    );
    assert.ok(card, 'the craft card was posted');
    assert.doesNotMatch(String(card.content), /coal/);
  });

  it('never folds a consume-materials receipt into the step inputs', () => {
    const { journal } = iterativeEnginePort(Object.create(CraftingEngine.prototype));
    const state = { consumedItems: [], usedTools: [], resultItems: [], resultRecords: [] };
    const receipt = {
      items: [{ actorUuid: 'Actor.smith', itemUuid: 'Actor.smith.Item.coal-0', quantity: 1 }],
    };
    journal.hydrate(state, { 'consume-materials': receipt });
    assert.deepEqual(state.consumedItems, []);
  });
});

describe('the recovery panel', () => {
  it('names the attempt and step effects instead of other', () => {
    assert.ok(SAFE_EXECUTION_EFFECT_KINDS.has('recordIterativeAttempt'));
    assert.ok(SAFE_EXECUTION_EFFECT_KINDS.has('finalizeIterativeStep'));
  });
});

describe('what the journal records of a material attempt', () => {
  it('plans the Item refs and spend it applies, and keeps their confirmed receipts', async () => {
    const world = await materialWorld({
      materials: [
        { id: 'fuel', options: [coal()] },
        { id: 'fee', options: [silver()] },
      ],
      currency: true,
    });
    assert.equal((await world.take('idle')).success, true);
    const [consume, spend] = world.run().executionJournal.effects;
    assert.deepEqual(consume.planned, [
      {
        actorUuid: 'Actor.smith',
        itemUuid: 'Actor.smith.Item.coal-0',
        quantity: 1,
        ingredient: {
          match: { type: 'component', componentId: 'coal' },
          componentId: 'coal',
          quantity: 1,
        },
      },
    ]);
    assert.deepEqual(consume.receipt, {
      items: [
        {
          actorUuid: 'Actor.smith',
          itemUuid: 'Actor.smith.Item.coal-0',
          name: 'coal',
          img: 'icons/commodities/metal/ingot-iron.webp',
          quantity: 1,
        },
      ],
    });
    const planned = [
      {
        unit: 'sp',
        amount: 2,
        ingredient: { match: { type: 'currency', unit: 'sp', amount: 2 }, quantity: 1 },
      },
    ];
    assert.deepEqual(spend.planned, planned);
    assert.deepEqual(spend.receipt.settledSpends, planned, 'the receipt confirms the whole plan');
    assert.equal(spend.receipt.valid, true);
  });
});

describe('what a refusing material reports it holds', () => {
  it('names what the sources hold toward a short component option', async () => {
    const world = await materialWorld({
      materials: [{ id: 'fuel', options: [coal('coal', 2)] }],
      stocks: { coal: 1 },
    });
    const reply = await unchangedBy(world, () => world.take('idle'));
    assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    assert.deepEqual(reply.detail, { materialId: 'fuel', held: [{ optionId: 'coal', held: 1 }] });
  });

  it('judges each option of a vetoed currency material after the earlier picks', async () => {
    const world = await materialWorld({
      materials: [
        { id: 'fuel', options: [coal()] },
        { id: 'toll', options: [coal('burn'), silver()] },
      ],
      stocks: { coal: 1 },
      currency: true,
    });
    world.engine.actorPropertyCoinSpender.check = () => ({ valid: false, message: 'Vetoed.' });
    const payload = { materialChoices: [{ materialId: 'toll', optionId: 'silver' }] };
    const reply = await unchangedBy(world, () => world.take('idle', { payload }));
    assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    assert.deepEqual(reply.detail, {
      materialId: 'toll',
      held: [
        { optionId: 'burn', held: 0 },
        { optionId: 'silver', held: 2 },
      ],
    });
  });
});

describe('the currency gates before any write', () => {
  it('refuses a purse short of every currency material together, whatever the spender reads', async () => {
    const world = await materialWorld({
      materials: [
        { id: 'fee', options: [silver('silver', 6)] },
        { id: 'toll', options: [silver('silver', 6)] },
      ],
      currency: true,
    });
    world.engine.actorPropertyCoinSpender.check = () => ({ valid: true });
    const reply = await unchangedBy(world, () => world.take('idle'));
    assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    assert.equal(reply.detail.materialId, 'toll');
  });
});

describe('a currency spend that is not confirmed in full', () => {
  /** A world whose spend answers `settle(spends)` instead of writing the purse. */
  async function spendingWorld(settle) {
    const world = await materialWorld({
      materials: [{ id: 'fee', options: [silver()] }],
      currency: true,
    });
    world.overridePort({
      materials: { spendCurrency: () => async (_actor, _recipe, spends) => settle(spends) },
    });
    return world;
  }

  it('never commits over a valid settlement that settled less than the plan', async () => {
    const world = await spendingWorld(() => ({
      valid: true,
      groups: [{ attempted: true, settled: false }],
      settledSpends: [],
    }));
    const logged = world.stepState().log.length;
    const reply = await world.take('idle');
    assert.equal(reply.recoveryRequired, true, JSON.stringify(reply));
    assert.equal(world.run().executionJournal.status, 'recoveryRequired');
    assert.equal(world.stepState().log.length, logged, 'the attempt was not recorded');
  });

  it('never commits over a settlement that covers the plan but is not valid', async () => {
    const world = await spendingWorld((spends) => ({
      valid: false,
      message: 'Half spent.',
      groups: [],
      settledSpends: spends,
    }));
    const logged = world.stepState().log.length;
    const reply = await world.take('idle');
    assert.equal(reply.recoveryRequired, true, JSON.stringify(reply));
    assert.equal(world.run().executionJournal.status, 'recoveryRequired');
    assert.equal(world.stepState().log.length, logged, 'the attempt was not recorded');
  });

  it('answers material-short when every group was unattempted or wrote nothing', async () => {
    const world = await materialWorld({
      materials: [
        { id: 'fee', options: [silver('silver', 2)] },
        { id: 'tithe', options: [silver('shard', 2, 'shard')] },
      ],
      currency: true,
      currencyUnits: TWO_TERMINAL_CURRENCY_UNITS,
      purse: { gp: 1, sp: 0, gem: 1, shard: 0 },
    });
    world.actor.update = async () => undefined;
    const before = { progress: progress(world), holdings: world.holdings() };
    const reply = await world.take('idle');
    assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    assert.deepEqual(progress(world), before.progress);
    assert.deepEqual(world.holdings(), before.holdings);
    assert.equal(world.run().executionJournal, null, 'the plan was discarded');
  });
});

describe('a material attempt on a rolling action while the check is off', () => {
  it('lands through the journal, uses up its material and prepares no check', async () => {
    const library = materialLibrary(FUEL, 'hammer');
    library.check = { enabled: false, landingOutcomeId: null };
    const world = iterativeCommandWorld({ library, stocks: { coal: 3 } });
    assert.equal((await world.start()).success, true);
    const reply = await world.service.handleRequest(describeRequest(world), 'gm');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(Object.hasOwn(reply, 'prepareToken'), false);
    assert.deepEqual(effectIds(world), ['consume-materials', 'record-attempt']);
    assert.equal(held(world), 2);
    assert.deepEqual(world.stepState().log.at(-1).check, {
      success: true,
      outcomeId: 'hit',
      value: null,
      landed: true,
    });
    assert.equal(world.run().steps[0].resolutionSnapshot.kind, 'none');
  });
});

describe('a material attempt on a rolling action whose landing resolves none', () => {
  it('refuses roll-unavailable before any plan is written or material used', async () => {
    const library = materialLibrary(FUEL, 'hammer');
    library.check = { enabled: false, landingOutcomeId: null };
    const world = iterativeCommandWorld({ library, stocks: { coal: 3 } });
    assert.equal((await world.start()).success, true);
    const journal = structuredClone(world.run().executionJournal);
    world.editTerms((terms) => {
      terms.iterative.check = { enabled: false, landingOutcomeId: 'nope' };
    });
    const reply = await unchangedBy(world, () =>
      world.service.handleRequest(describeRequest(world), 'gm')
    );
    assert.equal(reply.reason, 'roll-unavailable', JSON.stringify(reply));
    assert.deepEqual(world.run().executionJournal, journal, 'no plan was written');
    assert.ok(!effectIds(world).includes('consume-materials'), 'no material plan');
    assert.equal(held(world), 3);
    assert.deepEqual(world.stepState().log, []);
  });
});
