/**
 * The Group Salvage Run store (`data-models/spec.md` § Group Salvage Run): created and written
 * only by the active GM with the run lifecycle fields, its accepted terms and its execution
 * journal, and read past by every ordinary salvage path, through the manager and the real boot.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { withFabricateLifecycleReplay } from '../helpers/extension-composition-harness.js';
import { installFoundryEnv } from '../helpers/foundryEnv.js';
import { mergeHistoryFlag } from '../helpers/journal-fixtures.js';

import { ANA, contribution, stagedSettings, storedCheck } from './openCheckFixtures.js';

installFoundryEnv();

const { SalvageRunManager } = await import('../../src/systems/SalvageRunManager.js');
const { nativeHistoryRecord } = await import('../../src/systems/runHistoryEvidence.js');
const { RUN_CONTAINER_HISTORY_LIMIT } = await import('../../src/systems/runContainerStore.js');
const { resolveSalvageTarget } = await import('../../src/systems/salvageCheckTarget.js');
const { resolveSalvageCheck } = await import('../../src/systems/salvageCheckUsability.js');
const { groupSalvageTerms, snapshotSalvageTerms } =
  await import('../../src/systems/groupCheck/salvageGroupRunStore.js');

const SYSTEM_ID = 'sys-salvage';
const COMPONENT_ID = 'scrap';
const PLAYER = 'player-user';

class FakeActor {
  constructor(id) {
    this.id = id;
    this.uuid = `Actor.${id}`;
    this.isOwner = true;
    this.flags = {};
    this.writes = 0;
  }

  getFlag(namespace, key) {
    return this.flags[namespace]?.[key];
  }

  async setFlag(namespace, key, value) {
    this.writes += 1;
    this.flags[namespace] ??= {};
    this.flags[namespace][key] = mergeHistoryFlag(this.flags[namespace][key], value);
    return this;
  }
}

const stored = (actor) => structuredClone(actor.getFlag('fabricate', 'fabricate.salvageRuns'));

function world({ worldTime = 1000 } = {}) {
  const actor = new FakeActor('starter');
  let serial = 0;
  globalThis.game.actors = [actor];
  globalThis.game.time = { worldTime };
  globalThis.game.user = { id: 'gm-user', isGM: true };
  const gm = new SalvageRunManager({ randomID: () => `run-${++serial}` });
  return { actor, gm };
}

function salvageSystem(dc = 12) {
  const component = { id: COMPONENT_ID, name: 'Scrap', salvage: { enabled: true } };
  const system = {
    id: SYSTEM_ID,
    salvageResolutionMode: 'simple',
    salvageCraftingCheck: { simple: { rollFormula: '1d20', dc } },
  };
  return { system, component };
}

function openFields(actor, overrides = {}) {
  const { system, component } = salvageSystem();
  return {
    craftingSystemId: SYSTEM_ID,
    componentId: COMPONENT_ID,
    componentName: 'Scrap',
    userId: PLAYER,
    termsSnapshot: snapshotSalvageTerms(system, component),
    groupCheck: storedCheck({ kind: 'salvage', openedByUserId: PLAYER, asked: [ANA] }),
    ...overrides,
  };
}

async function refusedWith(code, call, actor, label = code) {
  const before = stored(actor);
  await assert.rejects(call, (error) => error?.code === code, `${label}: refused with ${code}`);
  assert.deepEqual(stored(actor), before, `${label}: nothing is written`);
}

test('a GM open records the player, the lifecycle fields and the accepted terms', async () => {
  const { actor, gm } = world();
  const { system, component } = salvageSystem();
  const fields = openFields(actor, { termsSnapshot: snapshotSalvageTerms(system, component) });
  const run = await gm.createGroupRun(actor, fields);
  system.salvageCraftingCheck.simple.dc = 30;
  component.salvage.dcOverride = 25;

  const saved = stored(actor).active[run.id];
  assert.deepEqual(
    [saved.userId, saved.actorUuid, saved.groupCheck.openedByUserId],
    [PLAYER, actor.uuid, PLAYER],
    'the open is recorded for the player, not the GM who wrote it'
  );
  assert.deepEqual(
    [saved.lifecycleVersion, saved.runRevision, saved.completionMode, saved.status],
    [1, 0, 'manual', 'inProgress']
  );
  assert.equal(saved.termsSnapshot.salvageCraftingCheck.simple.dc, 12, 'the terms are a copy');
  assert.equal(saved.termsSnapshot.component.salvage.dcOverride, undefined);
  assert.equal(saved.groupCheck.kind, 'salvage');
});

test('only the active GM creates or writes a group salvage run', async () => {
  const { actor, gm } = world();
  const run = await gm.createGroupRun(actor, openFields(actor));
  const player = new SalvageRunManager({ isPrimaryGM: () => false });
  const copy = player.getGroupRun(actor, run.id);
  const plan = { type: 'plan', plan: { operationId: 'op', requestId: 'req', baseRunRevision: 0 } };
  await refusedWith(
    'ACTIVE_GM_REQUIRED',
    () => player.createGroupRun(actor, openFields(actor)),
    actor
  );
  await refusedWith('ACTIVE_GM_REQUIRED', () => player.updateGroupRun(actor, copy), actor);
  await refusedWith(
    'ACTIVE_GM_REQUIRED',
    () => player.completeGroupRun(actor, copy, 'cancelled'),
    actor
  );
  await refusedWith(
    'ACTIVE_GM_REQUIRED',
    () => player.updateExecutionJournal(actor, run.id, plan),
    actor
  );
});

test('a group salvage run is made only by the GM open, from a usable open check', async () => {
  const { actor, gm } = world();
  await refusedWith(
    'GROUP_RUN',
    () => gm.createRun(actor, { ...openFields(actor), lifecycleVersion: 1 }),
    actor
  );
  for (const [label, overrides] of [
    ['a crafting check', { groupCheck: storedCheck({ kind: 'crafting' }) }],
    ['a closed check', { groupCheck: storedCheck({ kind: 'salvage', status: 'cancelled' }) }],
    ['a damaged check', { groupCheck: { version: 1, kind: 'salvage' } }],
    ['no user', { userId: '' }],
    ['terms of another component', { componentId: 'other' }],
  ]) {
    await refusedWith(
      'INVALID_GROUP_SALVAGE_RUN',
      () => gm.createGroupRun(actor, openFields(actor, overrides)),
      actor,
      label
    );
  }
});

test('a write advances the revision, refuses a stale copy and keeps what the store decides', async () => {
  const { actor, gm } = world();
  const run = await gm.createGroupRun(actor, openFields(actor));
  const stale = structuredClone(run);
  const changed = {
    ...structuredClone(run),
    componentId: 'other',
    termsSnapshot: { component: { id: 'other' } },
    groupCheck: { ...run.groupCheck, contributions: [contribution('help', ANA)] },
  };
  const written = await gm.updateGroupRun(actor, changed);
  assert.equal(written.runRevision, run.runRevision + 1);
  const saved = stored(actor).active[run.id];
  assert.equal(saved.groupCheck.contributions.length, 1, 'the change is written');
  assert.equal(saved.componentId, COMPONENT_ID, 'the subject is the store’s');
  assert.deepEqual(saved.termsSnapshot, run.termsSnapshot, 'the accepted terms never change');
  await refusedWith('STALE_RUN_REVISION', () => gm.updateGroupRun(actor, stale), actor);
  await refusedWith(
    'STALE_RUN_REVISION',
    () => gm.completeGroupRun(actor, stale, 'cancelled'),
    actor
  );
});

test('the finish archives it one revision on and drops its accepted terms', async () => {
  const { actor, gm } = world();
  const run = await gm.createGroupRun(actor, openFields(actor));
  await refusedWith('INVALID_STATUS', () => gm.completeGroupRun(actor, run, 'open'), actor);
  await refusedWith(
    'INVALID_STATUS',
    () => gm.updateGroupRun(actor, { ...run, status: 'succeeded' }),
    actor
  );
  const archived = await gm.completeGroupRun(actor, run, 'succeeded');
  const { active, history } = stored(actor);
  assert.equal(active[run.id], undefined, 'no longer active');
  assert.deepEqual(history, [archived]);
  assert.deepEqual([archived.status, archived.runRevision], ['succeeded', run.runRevision + 1]);
  assert.equal(Object.hasOwn(archived, 'termsSnapshot'), false);
  assert.deepEqual(
    nativeHistoryRecord(archived),
    archived,
    'history normalization keeps it unchanged'
  );
  assert.deepEqual(new SalvageRunManager().getRunHistory(actor), history);
});

test('its execution journal persists, and reconstruction recovers it alone', async () => {
  const { actor, gm } = world();
  const legacy = await gm.createRun(actor, { craftingSystemId: SYSTEM_ID, componentId: 'ore' });
  const run = await gm.createGroupRun(actor, openFields(actor));
  const plan = {
    operationId: 'op-1',
    requestId: 'req-1',
    baseRunRevision: run.runRevision,
    effects: [{ effectId: 'take', kind: 'take' }],
  };
  await gm.updateExecutionJournal(actor, run.id, [
    { type: 'plan', plan },
    { type: 'effectApplying', effectId: 'take' },
  ]);
  const legacyBefore = stored(actor).active[legacy.id];
  const planned = stored(actor).active[run.id];
  assert.deepEqual(
    [planned.executionJournal.status, planned.runRevision],
    ['planned', run.runRevision + 1]
  );
  await refusedWith('EXECUTION_IN_PROGRESS', () => gm.updateGroupRun(actor, planned), actor);
  assert.equal(await gm.updateExecutionJournal(actor, legacy.id, { type: 'abandonPlan' }), null);

  const result = await new SalvageRunManager().reconstructVersionedExecutions({
    operationId: 'op-1',
  });
  assert.deepEqual([result.inspected, result.reconstructed], [1, 1]);
  assert.equal(stored(actor).active[run.id].executionJournal.status, 'recoveryRequired');
  assert.deepEqual(stored(actor).active[legacy.id], legacyBefore, 'the legacy run is untouched');
});

test('reconstruction changes nothing for salvage runs without lifecycle fields', async () => {
  const { actor, gm } = world();
  const waiting = await gm.createRun(actor, { craftingSystemId: SYSTEM_ID, componentId: 'ore' });
  await gm.markRunWaitingForTime(actor, waiting, { minutes: 5 });
  await gm.createRun(actor, { craftingSystemId: SYSTEM_ID, componentId: 'ore', status: 'failed' });
  const before = stored(actor);
  const writes = actor.writes;
  for (const scope of [{ orphaned: true }, { operationId: 'op-1' }]) {
    const result = await new SalvageRunManager().reconstructVersionedExecutions(scope);
    assert.deepEqual([result.success, result.inspected, result.reconstructed], [true, 0, 0]);
  }
  assert.deepEqual(stored(actor), before);
  assert.equal(actor.writes, writes, 'nothing is written');
});

test('ordinary reads and writes pass a group salvage run by', async () => {
  const { actor, gm } = world();
  const run = await gm.createGroupRun(actor, openFields(actor));
  const before = stored(actor);
  assert.equal(gm.getActiveRun(actor, run.id), null);
  assert.equal(gm.findActiveRunForComponent(actor, SYSTEM_ID, COMPONENT_ID), null);
  assert.equal(await gm.updateRun(actor, structuredClone(run)), null);
  assert.equal(await gm.markRunInProgress(actor, { ...structuredClone(run), status: 'x' }), null);
  assert.equal(await gm.discardRun(actor, run.id), null);
  assert.equal(await gm.cancelRun(actor, run.id), null);
  await gm.completeRun(actor, structuredClone(run), 'failed', { failureReason: 'no stock' });
  assert.deepEqual(stored(actor), before, 'no ordinary write reached it');
  assert.equal(gm.getGroupRun(actor, run.id)?.id, run.id, 'the group read finds it');
  assert.deepEqual(
    gm.getActiveRuns(actor).map((entry) => entry.id),
    [run.id],
    'the Journal still lists it'
  );
});

test('the timed resume and the cleanup pass leave a group salvage run alone', async () => {
  const { actor, gm } = world();
  const run = await gm.createGroupRun(actor, openFields(actor));
  const timeGate = { requiredSeconds: 60, initiatedAt: 1000, availableAt: 1060 };
  await gm.updateGroupRun(actor, { ...run, status: 'waitingTime', timeGate });
  const finished = await gm.createGroupRun(actor, openFields(actor));
  await gm.completeGroupRun(actor, finished, 'succeeded');
  const legacy = await gm.createRun(actor, { craftingSystemId: SYSTEM_ID, componentId: 'ore' });
  await gm.markRunWaitingForTime(actor, legacy, { minutes: 1 });
  const before = stored(actor);

  const resumed = [];
  await gm.processWorldTime(1e9, async (_actor, entry) => {
    resumed.push(entry.id);
  });
  assert.deepEqual(resumed, [legacy.id], 'only the ordinary run resumes');
  assert.deepEqual(stored(actor).active[run.id], before.active[run.id]);

  await gm.cleanupInvalidRuns(new Set(), new Map());
  const after = stored(actor);
  assert.deepEqual(Object.keys(after.active), [run.id], 'the ordinary run is pruned');
  assert.deepEqual(after.active[run.id], before.active[run.id]);
  assert.deepEqual(
    after.history.map((entry) => entry.id),
    [finished.id]
  );
});

test('a subject delete archives an active one cancelled, one revision on', async () => {
  const removals = {
    component: (gm) => gm.removeRunsForComponent(COMPONENT_ID, { removeHistory: false }),
    system: (gm) => gm.removeRunsForSystem(SYSTEM_ID, { removeHistory: false }),
  };
  for (const [label, remove] of Object.entries(removals)) {
    const { actor, gm } = world();
    const run = await gm.createGroupRun(actor, openFields(actor));
    await remove(gm);
    const { active, history } = stored(actor);
    assert.equal(active[run.id], undefined, `${label}: no longer active`);
    assert.equal(history.length, 1, `${label}: archived once`);
    const [archived] = history;
    assert.deepEqual(
      [archived.id, archived.status, archived.runRevision],
      [run.id, 'cancelled', run.runRevision + 1],
      label
    );
    assert.equal(Object.hasOwn(archived, 'termsSnapshot'), false, `${label}: without its terms`);
  }
});

test('a subject delete that drops history leaves no group run, active or archived', async () => {
  for (const cancelActive of [true, false]) {
    const { actor, gm } = world();
    const ended = await gm.createGroupRun(actor, openFields(actor));
    await gm.completeGroupRun(actor, ended, 'succeeded');
    await gm.createGroupRun(actor, openFields(actor));
    await gm.removeRunsForSystem(SYSTEM_ID, { cancelActive, removeHistory: true });
    const fresh = new SalvageRunManager();
    assert.deepEqual([fresh.getActiveRuns(actor), fresh.getRunHistory(actor)], [[], []]);
  }
});

test('the history limit counts an archived group run as any salvage run', async () => {
  for (const [later, kept] of [
    [RUN_CONTAINER_HISTORY_LIMIT - 1, true],
    [RUN_CONTAINER_HISTORY_LIMIT, false],
  ]) {
    const { actor, gm } = world();
    const run = await gm.createGroupRun(actor, openFields(actor));
    await gm.completeGroupRun(actor, run, 'succeeded');
    for (let index = 1; index <= later; index += 1) {
      globalThis.game.time.worldTime = 1000 + index;
      const ordinary = await gm.createRun(actor, {
        craftingSystemId: SYSTEM_ID,
        componentId: 'ore',
      });
      await gm.completeRun(actor, ordinary, 'succeeded');
    }
    const history = new SalvageRunManager().getRunHistory(actor);
    assert.equal(
      history.some((entry) => entry.id === run.id),
      kept,
      `${later} later salvages: the group run is ${kept ? 'kept' : 'dropped'}`
    );
    assert.equal(history.length, Math.min(later + 1, RUN_CONTAINER_HISTORY_LIMIT));
  }
});

test('a write names the revision it read, and an older copy is refused at that revision', async () => {
  const { actor, gm } = world();
  const run = await gm.createGroupRun(actor, openFields(actor));
  const older = structuredClone(run);
  const current = await gm.updateGroupRun(actor, structuredClone(run));
  await refusedWith(
    'STALE_RUN_REVISION',
    () => gm.updateGroupRun(actor, older, { expectedRevision: current.runRevision }),
    actor,
    'an older copy at the stored revision'
  );
  const unnamed = structuredClone(current);
  delete unnamed.runRevision;
  await refusedWith('STALE_RUN_REVISION', () => gm.updateGroupRun(actor, unnamed), actor, 'update');
  await refusedWith(
    'STALE_RUN_REVISION',
    () => gm.completeGroupRun(actor, unnamed, 'cancelled'),
    actor,
    'complete'
  );
});

test('an uncertain receipt is kept by the active GM alone, one revision on', async () => {
  const { actor, gm } = world();
  const run = await gm.createGroupRun(actor, openFields(actor));
  const plan = {
    operationId: 'op-1',
    requestId: 'req-1',
    baseRunRevision: run.runRevision,
    effects: [{ effectId: 'take', kind: 'take' }],
  };
  await gm.updateExecutionJournal(actor, run.id, [
    { type: 'plan', plan },
    { type: 'effectApplying', effectId: 'take' },
  ]);
  const planned = stored(actor).active[run.id];
  const receipt = (manager) =>
    manager.retainUncertainReceipt(
      actor,
      run.id,
      'take',
      { count: 2 },
      {
        executionOperationId: 'op-1',
      }
    );
  await refusedWith(
    'ACTIVE_GM_REQUIRED',
    () => receipt(new SalvageRunManager({ isPrimaryGM: () => false })),
    actor
  );
  await receipt(gm);
  const kept = stored(actor).active[run.id];
  assert.equal(kept.runRevision, planned.runRevision + 1);
  assert.deepEqual(kept.executionJournal.effects[0].receipt, { count: 2, uncertain: true });
});

test('a group run whose check is null or damaged is still read past', async () => {
  for (const groupCheck of [null, { version: 9 }]) {
    const { actor, gm } = world();
    const run = await gm.createGroupRun(actor, openFields(actor));
    actor.flags.fabricate['fabricate.salvageRuns'].active[run.id].groupCheck = groupCheck;
    const fresh = new SalvageRunManager();
    const label = JSON.stringify(groupCheck);
    assert.equal(fresh.getActiveRun(actor, run.id), null, label);
    assert.equal(fresh.findActiveRunForComponent(actor, SYSTEM_ID, COMPONENT_ID), null, label);
    assert.equal(await fresh.discardRun(actor, run.id), null, label);
    assert.equal(fresh.getGroupRun(actor, run.id)?.id, run.id, label);
  }
});

test('a paused group run takes no write but may end', async () => {
  const { actor, gm } = world();
  const run = await gm.createGroupRun(actor, openFields(actor));
  actor.flags.fabricate['fabricate.salvageRuns'].active[run.id].pauseState = {
    pausedAt: 1000,
    remainingSeconds: 30,
  };
  const fresh = new SalvageRunManager();
  const paused = fresh.getGroupRun(actor, run.id);
  await refusedWith('RUN_PAUSED', () => fresh.updateGroupRun(actor, paused), actor);
  const ended = await fresh.completeGroupRun(actor, paused, 'cancelled');
  assert.equal(ended.status, 'cancelled');
  assert.deepEqual(
    stored(actor).history.map((entry) => entry.id),
    [run.id]
  );
});

test('a run already archived is not archived again', async () => {
  const { actor, gm } = world();
  const run = await gm.createGroupRun(actor, openFields(actor));
  const flag = actor.flags.fabricate['fabricate.salvageRuns'];
  const twin = { ...structuredClone(run), status: 'failed', finishedAt: 1000 };
  flag.history = [twin];
  const fresh = new SalvageRunManager();
  await fresh.completeGroupRun(actor, fresh.getGroupRun(actor, run.id), 'succeeded');
  const { active, history } = stored(actor);
  assert.equal(active[run.id], undefined, 'no longer active');
  assert.deepEqual(history, [twin], 'the archived twin stands, and no second copy is added');
});

test('a DC edit after the first stage grades on the accepted terms', async () => {
  const { actor, gm } = world();
  const { system, component } = salvageSystem(12);
  const groupCheck = storedCheck({
    kind: 'salvage',
    openedByUserId: PLAYER,
    asked: [],
    settings: stagedSettings(['a', 'b']),
  });
  const run = await gm.createGroupRun(actor, {
    ...openFields(actor),
    termsSnapshot: snapshotSalvageTerms(system, component),
    groupCheck,
  });
  const staged = contribution('stage', ANA, { stageId: 'a' });
  await gm.updateGroupRun(actor, {
    ...run,
    groupCheck: { ...run.groupCheck, contributions: [staged] },
  });
  system.salvageCraftingCheck.simple.dc = 30;
  component.salvage.dcOverride = 25;

  const terms = groupSalvageTerms(gm.getGroupRun(actor, run.id));
  const graded = (source, subject) =>
    resolveSalvageTarget(resolveSalvageCheck(source).config, subject, actor).target;
  assert.equal(graded(system, component), 25, 'the live terms moved');
  assert.equal(graded(terms.system, terms.component), 12, 'the stage grades as it opened');
});

test('the boot salvage paths, the resume and the Journal read past a group salvage run', async (t) => {
  await withFabricateLifecycleReplay(async ({ world: lab, loadModule }) => {
    const { normalizeGroupSettings } = await loadModule('/src/systems/groupCheck/groupSettings.js');
    const { snapshotSalvageTerms: snapshot } = await loadModule(
      '/src/systems/groupCheck/salvageGroupRunStore.js'
    );
    const f = lab.fabricate;
    const actor = lab.actorList[0];
    const system = f.craftingSystemManager.getSystem('lab-smithing');
    system.features.chatOutput = false;
    system.features.salvage = true;
    system.requirements.time.enabled = false;
    system.salvageResolutionMode = 'simple';
    system.salvageCraftingCheck = { simple: { rollFormula: '100', dc: 1 } };
    const component = Object.assign(
      system.components.find((entry) => entry.id === 'sm-iron-ingot'),
      {
        salvage: {
          enabled: true,
          ingredientQuantity: 1,
          resultGroups: [
            {
              id: 'back',
              name: 'Back to ore',
              results: [{ id: 'back-ore', componentId: 'sm-iron-ore', quantity: 1 }],
            },
          ],
        },
      }
    );
    const held = () => f.craftingEngine.findComponentItems(actor, component, system);
    const runs = f.getSalvageRunManager();
    const run = await runs.createGroupRun(actor, {
      craftingSystemId: system.id,
      componentId: component.id,
      userId: PLAYER,
      termsSnapshot: snapshot(system, component),
      groupCheck: storedCheck({ kind: 'salvage', openedByUserId: PLAYER, asked: [] }),
    });
    const timeGate = { requiredSeconds: 60, initiatedAt: 0, availableAt: 60 };
    await runs.updateGroupRun(actor, { ...run, status: 'waitingTime', timeGate });
    const flag = () => structuredClone(actor.getFlag('fabricate', 'fabricate.salvageRuns'));
    const target = { actorId: actor.id, systemId: system.id, componentId: component.id };
    const salvage = (options) =>
      f.craftingEngine.salvage(actor.uuid, system.id, component.id, options);

    await t.test('a required check refuses a salvage that names the group run', async () => {
      system.salvageCraftingCheck.group = normalizeGroupSettings({ level: 'required' });
      assert.ok(held().length > 0, 'the actor holds the component, so stock refuses nothing');
      const before = flag();
      for (const answer of [await f.salvageComponent(target), await salvage({ runId: run.id })]) {
        assert.equal(answer.reason, 'group-check-required');
      }
      assert.deepEqual(flag(), before);
      delete system.salvageCraftingCheck.group;
      const named = await salvage({ runId: run.id });
      assert.equal(named.code, 'SALVAGE_RUN_NOT_FOUND', 'an ordinary salvage never reuses it');
      assert.deepEqual(flag(), before);
    });

    await t.test('a plain salvage with no stock is refused', async () => {
      system.salvageCraftingCheck.group = normalizeGroupSettings({ level: 'optional' });
      await actor.deleteEmbeddedDocuments(
        'Item',
        held().map((item) => item.id)
      );
      assert.equal(held().length, 0, 'the stock is 0');
      const before = flag();
      const answer = await f.salvageComponent(target);
      assert.equal(answer.success, false, JSON.stringify(answer?.message));
      assert.equal(answer.code, 'SALVAGE_INSUFFICIENT_QUANTITY');
      assert.deepEqual(flag(), before);
    });

    await t.test('the timed resume does not touch it', async () => {
      const before = flag();
      await f.craftingEngine.processPendingSalvageRuns(1e9);
      assert.deepEqual(flag(), before);
    });

    await t.test('the Journal lists it with no ordinary pause or cancel', async () => {
      const waiting = runs.getGroupRun(actor, run.id);
      const uncertain = { consumption: 'complete', awards: 'uncertain' };
      await runs.updateGroupRun(actor, { ...waiting, historySettlement: uncertain });
      const ended = await runs.createGroupRun(actor, {
        craftingSystemId: system.id,
        componentId: component.id,
        userId: PLAYER,
        termsSnapshot: snapshot(system, component),
        groupCheck: storedCheck({ kind: 'salvage', openedByUserId: PLAYER, asked: [] }),
      });
      await runs.completeGroupRun(actor, ended, 'succeeded');
      const listing = f.listJournalForActor({ actorId: actor.id });
      assert.ok(
        listing.history.some((entry) => entry.id === ended.id),
        'the Journal lists the archived group run'
      );
      const listed = listing.activeRuns.find((entry) => entry.id === run.id);
      assert.ok(listed, 'the Journal lists it');
      assert.equal(listed.runType, 'salvage');
      const { execute, pause, resume, cancel, setCompletionMode, beginStep } = listed.actions;
      assert.deepEqual(
        { execute, pause, resume, cancel, setCompletionMode, beginStep },
        {
          execute: false,
          pause: false,
          resume: false,
          cancel: false,
          setCompletionMode: false,
          beginStep: false,
        }
      );
      assert.equal(listed.actions.reconcileUncertain, false, 'no Native Reconciliation');
      assert.equal(Object.hasOwn(listed.actions, 'recoveryClaim'), false, 'no recovery claim');
    });
  });
});
