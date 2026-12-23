/** Player cancel of an in-progress craft. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { craftingFacade } from '../src/bootstrap/craftingFacade.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { CraftingRunManager } from '../src/systems/CraftingRunManager.js';
import {
  createJournalRunCommandService,
  installCraftingJournalRunAuthority,
} from '../src/systems/journalRunCommands.js';

import { cancelAsAuthority } from './helpers/legacyCancelAuthority.js';
import { replicatedAuthorityFixture } from './helpers/replicatedJournalAuthority.js';

function getProperty(object, path) {
  if (!object || !path) return undefined;
  return String(path)
    .split('.')
    .reduce((value, key) => (value == null ? undefined : value[key]), object);
}
function setProperty(object, path, value) {
  const keys = String(path).split('.');
  let cursor = object;
  for (let i = 0; i < keys.length - 1; i += 1) {
    cursor[keys[i]] = cursor[keys[i]] || {};
    cursor = cursor[keys[i]];
  }
  cursor[keys[keys.length - 1]] = value;
  return object;
}

let _idCounter = 0;
globalThis.foundry = {
  utils: {
    getProperty,
    setProperty,
    randomID: () => `id-${++_idCounter}`,
    deepClone: (value) => JSON.parse(JSON.stringify(value ?? null)),
  },
};
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } };

class FakeItem {
  constructor(id, name, quantity = 1) {
    this.id = id;
    this.uuid = `Item.${id}`;
    this.name = name;
    this.img = `icons/${id}.png`;
    this.parent = null;
    this.system = { quantity };
  }
  toObject() {
    return { name: this.name, img: this.img, type: 'loot', system: { ...this.system } };
  }
}

class FakeActor {
  constructor(
    name,
    { isOwner = true, gp = 0, failCreate = false, failUpdate = false, schemaPaths = null } = {}
  ) {
    this.id = `actor-${name}`;
    this.uuid = `Actor.${name}`;
    this.name = name;
    this.isOwner = isOwner;
    this.items = [];
    this.system = { currency: { gp, sp: 0 } };
    this._flags = {};
    this.created = [];
    this._updates = [];
    this._failCreate = failCreate;
    this._failUpdate = failUpdate;
    // When set, the actor has a SCHEMA: a payload naming a path outside it is pruned by
    // `SchemaField`, the diff is empty, and `Document#update` resolves `undefined` having written
    // nothing.
    this._schemaPaths = schemaPaths ? new Set(schemaPaths) : null;
  }
  getFlag(ns, key) {
    return this._flags?.[ns]?.[key];
  }
  async setFlag(ns, key, value) {
    this._flags[ns] = this._flags[ns] || {};
    this._flags[ns][key] = value;
    return this;
  }
  async update(payload) {
    if (this._failUpdate) throw new Error('update refused');
    this._updates.push(payload);
    if (this._schemaPaths && !Object.keys(payload).every((path) => this._schemaPaths.has(path))) {
      return undefined;
    }
    for (const [path, value] of Object.entries(payload)) setProperty(this, path, value);
    // Resolves the document, as a real `Document#update` does when it applied a change.
    return this;
  }
  async createEmbeddedDocuments(type, data) {
    if (this._failCreate) throw new Error('createEmbeddedDocuments refused');
    const created = data.map((d, i) => {
      const item = new FakeItem(
        `restored-${this.created.length + i}`,
        d.name,
        d.system?.quantity || 1
      );
      item.parent = this;
      return item;
    });
    this.created.push(...created);
    return created;
  }
}

const CURRENCY_UNITS = [
  {
    id: 'gp',
    label: 'Gold',
    abbreviation: 'gp',
    actorPath: 'system.currency.gp',
    contains: [{ unitId: 'sp', amount: 10 }],
  },
  { id: 'sp', label: 'Silver', abbreviation: 'sp', actorPath: 'system.currency.sp', contains: [] },
];

function makeSystem() {
  return {
    id: 'sys-cancel',
    features: { refundOnPlayerCancel: true },
    components: [{ id: 'wood', name: 'Wood', registeredItemUuid: 'Item.wood-src' }],
    // The system carries only participation; the ladder is world scope.
    requirements: {
      currency: { enabled: true },
    },
  };
}

function setupGame(system, { sourceActor, currencyUnits = CURRENCY_UNITS } = {}) {
  const woodSource = new FakeItem('wood-src', 'Wood', 1);
  globalThis.fromUuid = async (uuid) => (uuid === 'Item.wood-src' ? woodSource : null);
  globalThis.fromUuidSync = (uuid) =>
    sourceActor && uuid === sourceActor.uuid ? sourceActor : null;
  globalThis.game = {
    fabricate: {
      getCraftingSystemManager: () => ({ getSystem: (id) => (id === system.id ? system : null) }),
      getCurrencyConfigStore: () => ({
        get: () => ({
          spendStrategy: 'actorProperty',
          providerId: '',
          macros: {},
          units: currencyUnits,
        }),
      }),
    },
    user: { id: 'user-1' },
    time: { worldTime: 1000 },
    actors: [],
  };
}

// Build an active timed run whose current step is CONSUMED (has a START snapshot)
// but not yet resolved — the exact state a mid-run cancel targets.
async function seedConsumedRun(
  runManager,
  craftingActor,
  sourceActor,
  { currencySpends = [{ unit: 'gp', amount: 5 }] } = {}
) {
  const recipe = {
    id: 'recipe-cancel',
    craftingSystemId: 'sys-cancel',
    getExecutionSteps: () => [{ id: 'step-1', name: 'Timed Step' }],
  };
  const run = await runManager.createRun(craftingActor, recipe, [sourceActor], 'user-1');
  await runManager.markStepPrepared(craftingActor, run, 0, {
    selectedIngredientSetId: 'set-1',
    currencySpends,
    resolvedEssences: {},
    consumedSummary: [
      {
        itemUuid: 'Item.wood',
        actorUuid: sourceActor.uuid,
        quantity: 2,
        name: 'Wood',
        img: 'icons/wood.png',
        componentId: 'wood',
      },
    ],
  });
  run.status = 'waitingTime';
  run.steps[0].status = 'waitingTime';
  await runManager.updateRun(craftingActor, run);
  return run;
}

// A two-step run: step 0 already SUCCEEDED (produced results, no recoverable snapshot),
// step 1 is waitingTime with a consumed START snapshot — the mid-run cancel target.
async function seedMultiStepRun(runManager, craftingActor, sourceActor) {
  const recipe = {
    id: 'recipe-multi',
    craftingSystemId: 'sys-cancel',
    getExecutionSteps: () => [
      { id: 'step-0', name: 'Step 0' },
      { id: 'step-1', name: 'Step 1' },
    ],
  };
  const run = await runManager.createRun(craftingActor, recipe, [sourceActor], 'user-1');
  // Step 0 succeeded and produced an output.
  run.steps[0].status = 'succeeded';
  run.steps[0].createdResults = [{ itemUuid: 'Item.plank', quantity: 1, name: 'Plank' }];
  // Step 1 consumed at START and is waiting.
  run.currentStepIndex = 1;
  run.status = 'waitingTime';
  run.steps[1].status = 'waitingTime';
  run.steps[1].preparedConsumption = {
    selectedIngredientSetId: 'set-1',
    currencySpends: [{ unit: 'gp', amount: 3 }],
    resolvedEssences: {},
    consumedSummary: [
      {
        itemUuid: 'Item.wood2',
        actorUuid: sourceActor.uuid,
        quantity: 4,
        name: 'Wood',
        img: 'icons/wood.png',
        componentId: 'wood',
      },
    ],
  };
  await runManager.updateRun(craftingActor, run);
  return run;
}

function makeEngine(runManager) {
  return new CraftingEngine(
    { getRecipe: () => ({ craftingSystemId: 'sys-cancel' }) },
    runManager,
    null
  );
}

/**
 * The active GM's command service, executing crafting cancels on its own engine and run manager
 * over `actor`, as the Journal wires them; `sent` records every command a client sends.
 */
function gmCancelAuthority(actor) {
  const gm = { id: 'gm', isGM: true };
  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  let requests = 0;
  const service = createJournalRunCommandService({
    authority: replicatedAuthorityFixture().authority,
    currentUser: () => gm,
    activeGM: () => gm,
    getUser: (userId) => (userId === gm.id ? gm : null),
    resolveUuid: async (uuid) => (uuid === actor.uuid ? actor : null),
    emit: () => {},
    randomId: () => `request-${++requests}`,
    operations: {
      crafting: {
        getRun: ({ actor: target, runId }) => {
          runManager.invalidateCache(target.id);
          return runManager.getRun(target, runId);
        },
        cancel: (command) => engine.cancelVersionedRun(command),
      },
    },
  });
  installCraftingJournalRunAuthority({ engine, service });
  const sent = [];
  const client = (clientEngine) =>
    installCraftingJournalRunAuthority({
      engine: clientEngine,
      service: {
        executeJournalRunCommand: (command) => {
          sent.push(command);
          return service.executeJournalRunCommand(command);
        },
        consumeExecutionGrant: () => null,
      },
    });
  return { client, sent };
}

test('two clients cancelling one legacy run restore its consumption once', async () => {
  const system = makeSystem();
  const craftingActor = new FakeActor('Crafter', { gp: 0 });
  const sourceActor = new FakeActor('Source', { gp: 0 });
  setupGame(system, { sourceActor });
  const run = await seedConsumedRun(new CraftingRunManager(), craftingActor, sourceActor);
  const { client, sent } = gmCancelAuthority(craftingActor);
  const clients = [0, 1].map(() => client(makeEngine(new CraftingRunManager())));

  const results = await Promise.all(
    clients.map((engine) => engine.cancelCraft(craftingActor, [sourceActor], run.id))
  );

  assert.equal(sourceActor.created.length, 1, 'the consumed wood is restored once');
  assert.equal(craftingActor.system.currency.gp, 5, 'the 5 gp is refunded once');
  assert.deepEqual(
    sent.map(({ action, runId, expectedRevision }) => [action, runId, expectedRevision]),
    [
      ['cancel', run.id, 0],
      ['cancel', run.id, 0],
    ],
    'neither client reverses locally; both ask the authority at the initial revision'
  );
  assert.equal(results.filter((result) => result.success === true).length, 1);
  const history = new CraftingRunManager().getRunHistory(craftingActor);
  assert.deepEqual(
    history.map((entry) => [entry.id, entry.status]),
    [[run.id, 'cancelled']]
  );
  assert.equal(Object.hasOwn(history[0], 'lifecycleVersion'), false, 'the run stays legacy');
  assert.equal(Object.hasOwn(history[0], 'runRevision'), false);
});

for (const { failUpdate, key } of [
  { failUpdate: false, key: 'FABRICATE.App.Journal.Actions.CancelledRefunded' },
  { failUpdate: true, key: 'FABRICATE.App.Journal.Actions.CancelledPartial' },
]) {
  test(`the facade words an authority legacy cancel from its top-level refund fields (${key})`, async () => {
    const system = makeSystem();
    const craftingActor = new FakeActor('Crafter', { gp: 0, failUpdate });
    const sourceActor = new FakeActor('Source', { gp: 0 });
    setupGame(system, { sourceActor });
    game.actors = { get: (id) => (id === craftingActor.id ? craftingActor : null) };
    const runManager = new CraftingRunManager();
    const run = await seedConsumedRun(runManager, craftingActor, sourceActor);
    const engine = gmCancelAuthority(craftingActor).client(makeEngine(runManager));
    const facade = { _requireReady() {}, craftingRunManager: runManager, craftingEngine: engine };

    const result = await craftingFacade.cancelCraftingRun.call(facade, {
      actorId: craftingActor.id,
      runId: run.id,
    });

    assert.equal(result.success, true, JSON.stringify(result));
    assert.equal(result.refunded, !failUpdate);
    assert.equal(result.partialRefund, failUpdate);
    assert.equal(result.message, key);
  });
}

test('cancel with refund ON restores ingredients, refunds currency, removes the run, produces nothing', async () => {
  const system = makeSystem();
  const craftingActor = new FakeActor('Crafter', { gp: 0 });
  const sourceActor = new FakeActor('Source', { gp: 0 });
  setupGame(system, { sourceActor });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  const run = await seedConsumedRun(runManager, craftingActor, sourceActor);

  const result = await cancelAsAuthority(engine, craftingActor, run.id);

  assert.equal(result.success, true);
  assert.equal(result.cancelled, true);
  assert.equal(result.refunded, true);
  assert.equal(result.restoredCount, 1, 'one consumed ingredient stack restored');

  // Ingredient restored onto the ORIGINAL source actor at the consumed quantity.
  assert.equal(sourceActor.created.length, 1, 'a restored item is created on the source actor');
  assert.equal(sourceActor.created[0].system.quantity, 2, 'restored at the consumed quantity');
  assert.equal(sourceActor.created[0].name, 'Wood');

  // Currency refunded to the crafting actor.
  assert.equal(craftingActor.system.currency.gp, 5, '5 gp is refunded');

  // Run removed from active, archived as cancelled, nothing produced.
  assert.equal(runManager.getActiveRuns(craftingActor).length, 0, 'no active run remains');
  const history = runManager.getRunHistory(craftingActor);
  assert.equal(history.length, 1, 'the cancelled run is archived');
  assert.equal(history[0].status, 'cancelled');
});

test('cancel with refund OFF removes the run without restoring ingredients or currency', async () => {
  const system = makeSystem();
  const craftingActor = new FakeActor('Crafter', { gp: 0 });
  const sourceActor = new FakeActor('Source', { gp: 0 });
  setupGame(system, { sourceActor });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  const run = await seedConsumedRun(runManager, craftingActor, sourceActor);
  system.features.refundOnPlayerCancel = false;

  const result = await cancelAsAuthority(engine, craftingActor, run.id);

  assert.equal(result.success, true);
  assert.equal(result.refunded, false);
  assert.equal(result.restoredCount, 0);
  assert.equal(sourceActor.created.length, 0, 'nothing restored when refund is off');
  assert.equal(craftingActor.system.currency.gp, 0, 'no currency refunded when refund is off');
  assert.equal(runManager.getActiveRuns(craftingActor).length, 0, 'run still removed');
  assert.equal(runManager.getRunHistory(craftingActor)[0].status, 'cancelled');
});

test('cancel reads the system feature flag, which no caller can override', async () => {
  const system = makeSystem();
  system.features.refundOnPlayerCancel = false; // GM forfeits inputs on cancel
  const craftingActor = new FakeActor('Crafter', { gp: 0 });
  const sourceActor = new FakeActor('Source', { gp: 0 });
  setupGame(system, { sourceActor });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  const run = await seedConsumedRun(runManager, craftingActor, sourceActor);

  const result = await cancelAsAuthority(engine, craftingActor, run.id, {
    refund: true,
    payload: { refund: true },
  });
  assert.equal(result.refunded, false, 'the system flag (false) forfeits inputs');
  assert.equal(sourceActor.created.length, 0, 'a refund field on the command restores nothing');
  assert.equal(craftingActor.system.currency.gp, 0, 'and refunds no currency');
});

test('cancel is refused for a non-owned crafting actor (owner-scoped)', async () => {
  const system = makeSystem();
  const craftingActor = new FakeActor('Crafter', { isOwner: false, gp: 0 });
  const sourceActor = new FakeActor('Source', { gp: 0 });
  setupGame(system, { sourceActor });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  const run = await seedConsumedRun(runManager, craftingActor, sourceActor);
  const requested = [];
  engine.installVersionedRunAuthority({
    requestCancel: async (command) => {
      requested.push(command.runId);
      return { success: true };
    },
  });

  const result = await engine.cancelCraft(craftingActor, [sourceActor], run.id);
  assert.equal(result.success, false, 'a non-owner cannot cancel');
  assert.deepEqual(requested, [], 'the refusal never reaches the cancel authority');
  assert.equal(runManager.getActiveRuns(craftingActor).length, 1, 'the run is untouched');
  assert.equal(sourceActor.created.length, 0, 'no reversal for a refused cancel');

  craftingActor.isOwner = true;
  await engine.cancelCraft(craftingActor, [sourceActor], run.id);
  assert.deepEqual(requested, [run.id], 'ownership alone admits the same cancel');
});

test('a finished/absent run cannot be cancelled (idempotent)', async () => {
  const system = makeSystem();
  const craftingActor = new FakeActor('Crafter', { gp: 0 });
  const sourceActor = new FakeActor('Source', { gp: 0 });
  setupGame(system, { sourceActor });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  const run = await seedConsumedRun(runManager, craftingActor, sourceActor);

  // First cancel succeeds and archives the run.
  const first = await cancelAsAuthority(engine, craftingActor, run.id);
  assert.equal(first.success, true);
  const refundsAfterFirst = sourceActor.created.length;

  // A second cancel of the same (now-archived) run is a no-op refusal — no double refund.
  const second = await cancelAsAuthority(engine, craftingActor, run.id);
  assert.equal(second.success, false, 'no active run to cancel a second time');
  assert.equal(sourceActor.created.length, refundsAfterFirst, 'no double restore');
  assert.equal(craftingActor.system.currency.gp, 5, 'no double refund');
});

test('cancel reports refunded:false (and partialRefund) when the currency refund FAILS', async () => {
  const system = makeSystem();
  // The crafting actor's update throws, so the currency refund cannot apply.
  const craftingActor = new FakeActor('Crafter', { gp: 0, failUpdate: true });
  const sourceActor = new FakeActor('Source', { gp: 0 });
  setupGame(system, { sourceActor });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  const run = await seedConsumedRun(runManager, craftingActor, sourceActor);

  const result = await cancelAsAuthority(engine, craftingActor, run.id);

  // Truthful outcome: the ingredient came back but the currency refund failed, so this
  // is NOT reported as a full refund.
  assert.equal(result.success, true, 'the cancel still completes');
  assert.equal(result.refunded, false, 'a failed currency refund is not reported as refunded');
  assert.equal(result.partialRefund, true, 'partial: the ingredient returned but currency did not');
  assert.equal(sourceActor.created.length, 1, 'the ingredient was still restored');
  assert.equal(runManager.getActiveRuns(craftingActor).length, 0, 'the run is still archived');
});

test('a mid-reversal RESTORE failure cannot double-restore: run is archived, not re-cancellable', async () => {
  const system = makeSystem();
  const craftingActor = new FakeActor('Crafter', { gp: 0 });
  // The source actor rejects item creation (permission / invalid type).
  const sourceActor = new FakeActor('Source', { gp: 0, failCreate: true });
  setupGame(system, { sourceActor });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  const run = await seedConsumedRun(runManager, craftingActor, sourceActor);

  // The restore throw is swallowed (best-effort) rather than propagating out of cancel.
  const result = await cancelAsAuthority(engine, craftingActor, run.id);
  assert.equal(result.success, true, 'the cancel completes despite the restore failure');
  assert.equal(result.refunded, false, 'a failed restore is not reported as a full refund');
  assert.equal(result.partialRefund, true, 'partial: currency refunded but the ingredient did not');
  assert.equal(sourceActor.created.length, 0, 'nothing was actually restored');
  assert.equal(craftingActor.system.currency.gp, 5, 'currency was still refunded');

  // Crucially, the run is archived, so a re-cancel is a no-op — no double-restore path.
  assert.equal(
    runManager.getActiveRuns(craftingActor).length,
    0,
    'the run is archived, not left active'
  );
  const second = await cancelAsAuthority(engine, craftingActor, run.id);
  assert.equal(second.success, false, 'the archived run cannot be re-cancelled');
});

// Truthful reversal reporting.

test('a reversal that recovers NOTHING (no currency recorded) reports partialRefund:false', async () => {
  const system = makeSystem();
  const craftingActor = new FakeActor('Crafter', { gp: 41 });
  // The source actor rejects item creation, so nothing is restored either.
  const sourceActor = new FakeActor('Source', { gp: 0, failCreate: true });
  setupGame(system, { sourceActor });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  // An empty record is what a step whose currency deduction settled NOTHING now writes.
  const run = await seedConsumedRun(runManager, craftingActor, sourceActor, {
    currencySpends: [],
  });

  const result = await cancelAsAuthority(engine, craftingActor, run.id);

  assert.equal(result.success, true, 'the cancel still completes');
  assert.equal(result.refunded, false, 'nothing was recovered');
  assert.equal(result.restoredCount, 0, 'the restore failed');
  assert.equal(
    result.partialRefund,
    false,
    'a total failure must never be reported as a partial refund'
  );
  assert.equal(craftingActor._updates.length, 0, 'no currency was recorded, so none is written');
  assert.equal(craftingActor.system.currency.gp, 41, 'the balance is exactly unchanged');
});

test('a reversal whose restore AND currency refund both fail reports partialRefund:false', async () => {
  const system = makeSystem();
  // `update` throws, so the currency refund cannot apply.
  const craftingActor = new FakeActor('Crafter', { gp: 41, failUpdate: true });
  const sourceActor = new FakeActor('Source', { gp: 0, failCreate: true });
  setupGame(system, { sourceActor });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  const run = await seedConsumedRun(runManager, craftingActor, sourceActor);

  const result = await cancelAsAuthority(engine, craftingActor, run.id);

  assert.equal(result.success, true);
  assert.equal(result.refunded, false);
  assert.equal(result.restoredCount, 0);
  assert.equal(
    result.partialRefund,
    false,
    'both halves failed, so nothing came back — an object-valued refund result read in ' +
      'boolean context would silently collapse this to true'
  );
  assert.equal(craftingActor.system.currency.gp, 41, 'the balance is exactly unchanged');
});

test('reverseRunConsumption reports the currency refund outcome, not a single boolean', async () => {
  const system = makeSystem();
  const craftingActor = new FakeActor('Crafter', { gp: 41 });
  const sourceActor = new FakeActor('Source', { gp: 0 });
  setupGame(system, { sourceActor });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);

  // Nothing recorded: the refund was never ATTEMPTED, which is not a success.
  const emptyRun = await seedConsumedRun(runManager, craftingActor, sourceActor, {
    currencySpends: [],
  });
  const noCurrency = await engine.reverseRunConsumption(craftingActor, emptyRun);
  assert.equal(noCurrency.currencyRefund.status, 'none');
  assert.equal(noCurrency.currencyRefund.attempted, false);
  assert.equal(noCurrency.currencyRefund.refundedGroups, 0);
  assert.equal(noCurrency.ok, true, 'an unattempted refund does not make the reversal incomplete');

  // A recorded group whose refund fails: total failure, with a live group count of zero.
  const failing = new FakeActor('Failer', { gp: 41, failUpdate: true });
  const failingRun = await seedConsumedRun(runManager, failing, sourceActor);
  const refundFailed = await engine.reverseRunConsumption(failing, failingRun);
  assert.equal(refundFailed.currencyRefund.status, 'failed');
  assert.equal(refundFailed.currencyRefund.attempted, true);
  assert.equal(refundFailed.currencyRefund.refundedGroups, 0);
  assert.equal(refundFailed.ok, false);
});

test('multi-step cancel reverses ONLY the consumed-but-unresolved step, never a succeeded step', async () => {
  const system = makeSystem();
  const craftingActor = new FakeActor('Crafter', { gp: 0 });
  const sourceActor = new FakeActor('Source', { gp: 0 });
  setupGame(system, { sourceActor });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  const run = await seedMultiStepRun(runManager, craftingActor, sourceActor);
  const step0ResultsBefore = JSON.stringify(run.steps[0].createdResults);

  const result = await cancelAsAuthority(engine, craftingActor, run.id);

  assert.equal(result.success, true);
  assert.equal(result.refunded, true);
  // Only step 1's inputs are restored (4 wood), NOT a phantom restore of step 0.
  assert.equal(result.restoredCount, 1, 'exactly one step reversed');
  assert.equal(sourceActor.created.length, 1, 'only step 1 ingredients restored');
  assert.equal(sourceActor.created[0].system.quantity, 4, 'step 1 quantity restored');
  assert.equal(craftingActor.system.currency.gp, 3, 'only step 1 currency (3 gp) refunded');

  // Step 0's produced output is untouched (the no-duplication invariant).
  const archived = runManager.getRunHistory(craftingActor)[0];
  assert.equal(
    JSON.stringify(archived.steps[0].createdResults),
    step0ResultsBefore,
    'the succeeded step 0 output is left intact'
  );
});

// A discarded currency write is reported to the craft path: `ActorPropertyCoinSpender.refund`
// reports it, asserted at the level a player actually experiences it.

/** The world ladder with `gp` pointing at a path no actor carries. */
const MISTYPED_CURRENCY_UNITS = [
  { ...CURRENCY_UNITS[0], actorPath: 'system.currency.gold' },
  CURRENCY_UNITS[1],
];

/** Run one player cancel with a refund, recording what `console.error` was told. */
async function cancelWithRefund({ currencyUnits, schemaPaths }) {
  const system = makeSystem();
  const craftingActor = new FakeActor('Crafter', { gp: 0, schemaPaths });
  const sourceActor = new FakeActor('Source', { gp: 0 });
  setupGame(system, { sourceActor, currencyUnits });

  const runManager = new CraftingRunManager();
  const engine = makeEngine(runManager);
  const run = await seedConsumedRun(runManager, craftingActor, sourceActor);

  const errors = [];
  const realError = console.error;
  console.error = (...args) => errors.push(args.join(' '));
  try {
    const result = await cancelAsAuthority(engine, craftingActor, run.id);
    return { result, errors, craftingActor, sourceActor };
  } finally {
    console.error = realError;
  }
}

test('a cancel whose currency write Foundry DISCARDED answers partialRefund', async () => {
  const { result, errors, craftingActor, sourceActor } = await cancelWithRefund({
    currencyUnits: MISTYPED_CURRENCY_UNITS,
    schemaPaths: ['system.currency.gp', 'system.currency.sp'],
  });

  assert.equal(result.success, true, 'the cancel itself still completes');
  assert.equal(result.refunded, false, 'a discarded write is NOT a refund');
  assert.equal(result.partialRefund, true, 'the inputs came back and the coin did not');
  assert.equal(result.restoredCount, 1, 'which is what makes the partial half assertable');
  assert.equal(sourceActor.created.length, 1, 'the consumed ingredient IS restored');
  assert.equal(craftingActor.system.currency.gold, undefined, 'and nothing was written');
  assert.equal(
    errors.length > 0,
    true,
    'the shipped console.error fires, on the one client that can fix the configuration'
  );
});

test('the positive control: a correct actorPath still refunds in full', async () => {
  const { result, errors, craftingActor } = await cancelWithRefund({
    currencyUnits: CURRENCY_UNITS,
    schemaPaths: ['system.currency.gp', 'system.currency.sp'],
  });

  assert.equal(result.refunded, true);
  assert.equal(result.partialRefund, false);
  assert.equal(craftingActor.system.currency.gp, 5, '5 gp is refunded');
  assert.deepEqual(errors, [], 'and nothing is reported');
});
