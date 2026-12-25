/**
 * Focused unit coverage for `GatheringStaminaService` — the per-actor stamina subsystem
 * extracted from `GatheringRichStateService`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { GatheringStaminaService } from '../src/systems/GatheringStaminaService.js';
import { FakeActor } from './helpers/run-manager-fakes.js';
import { applyFaithfulWrite, countForcedDeletions, forEachDeletionForm, recordWrite } from './helpers/forcedDeletion.js';

const HOUR = 3600;

// `setFlag` merges as Foundry's does, so a write holding only what changes keeps the rest.
function makeFakeActor() {
  const flags = {};
  return {
    id: 'actor-1',
    uuid: 'Actor.actor-1',
    getFlag: (ns, key) => flags[ns]?.[key],
    setFlag: async (ns, key, value) => {
      applyFaithfulWrite(flags, `${ns}.${key}`, value);
      return value;
    }
  };
}

// The raw persisted pool, so the accrual anchor (which `getActorStamina` does not
// project) can be asserted directly.
function staminaEntry(actor, systemId = 'sys') {
  return actor.getFlag('fabricate', 'gatheringState')?.stamina?.[systemId] || {};
}

function makeService({
  economy = { stamina: { enabled: true, max: '40', start: '', regen: { policy: 'none' } }, nodes: { enabled: false } },
  evaluate = null,
  now = () => 0,
  secondsPerUnit = () => HOUR
} = {}) {
  const hooks = [];
  const service = new GatheringStaminaService({
    getSystemEconomy: () => economy,
    evaluateExpression: evaluate
      ? async (payload) => evaluate(payload)
      : null,
    secondsPerUnit,
    now,
    callHook: (name, payload) => hooks.push({ name, payload }),
    historyEvent: (type, data = {}) => ({ id: `${type}-stub`, type, worldTime: now(), ...data })
  });
  return { service, hooks };
}

// --- getActorStamina -------------------------------------------------------

test('getActorStamina reads null for an unseeded pool', () => {
  const { service } = makeService();
  const state = service.getActorStamina(makeFakeActor(), 'sys');
  assert.equal(state.current, null);
  assert.equal(state.max, null);
  assert.equal(state.regenerationMode, 'manual');
});

test('getActorStamina applies maxOverride as the effective cap', async () => {
  const { service } = makeService();
  const actor = makeFakeActor();
  await service.setActorStamina(actor, { systemId: 'sys', current: 30, max: 40, maxOverride: 20 });
  const state = service.getActorStamina(actor, 'sys');
  assert.equal(state.max, 20, 'override wins over rolled max');
  assert.equal(state.rolledMax, 40);
  assert.equal(state.maxOverride, 20);
  assert.equal(state.current, 20, 'current clamped to effective cap');
});

test('getActorStamina maps legacy provider:external to a read-only max', async () => {
  const { service } = makeService();
  const actor = makeFakeActor();
  await actor.setFlag('fabricate', 'gatheringState', {
    stamina: { sys: { max: 10, current: 5, provider: 'external' } }
  });
  assert.equal(service.getActorStamina(actor, 'sys').maxReadOnly, true);
});

// --- seedActorStaminaIfNeeded ---------------------------------------------

test('seedActorStaminaIfNeeded rolls max/start once and persists numbers', async () => {
  const { service, hooks } = makeService({
    economy: { stamina: { enabled: true, max: '40', start: '', regen: { policy: 'overTime', unit: 'hours' } } },
    now: () => 100
  });
  const actor = makeFakeActor();
  const entry = await service.seedActorStaminaIfNeeded({ actor, systemId: 'sys' });
  assert.equal(entry.max, 40);
  assert.equal(entry.current, 40, 'blank start ⇒ full');
  assert.equal(entry.regenerationMode, 'auto');
  assert.equal(entry.lastRegenWorldTime, 100, 'anchor seeded from now()');
  assert.ok(hooks.some((h) => h.name === 'fabricate.gathering.staminaSeeded'));
});

test('seedActorStaminaIfNeeded is idempotent unless forced', async () => {
  const { service } = makeService({
    economy: { stamina: { enabled: true, max: '40', start: '', regen: { policy: 'none' } } }
  });
  const actor = makeFakeActor();
  await service.seedActorStaminaIfNeeded({ actor, systemId: 'sys' });
  await service.adjustActorStamina(actor, { systemId: 'sys', delta: -10 });
  const again = await service.seedActorStaminaIfNeeded({ actor, systemId: 'sys' });
  assert.equal(again.current, 30, 'kept the existing pool');
  const forced = await service.seedActorStaminaIfNeeded({ actor, systemId: 'sys', force: true });
  assert.equal(forced.current, 40, 'force re-rolls to full');
});

test('seedActorStaminaIfNeeded no-ops when stamina disabled or max blank', async () => {
  const disabled = makeService({ economy: { stamina: { enabled: false } } });
  assert.equal(await disabled.service.seedActorStaminaIfNeeded({ actor: makeFakeActor(), systemId: 'sys' }), null);

  const noMax = makeService({ economy: { stamina: { enabled: true, max: '', start: '' } } });
  assert.equal(await noMax.service.seedActorStaminaIfNeeded({ actor: makeFakeActor(), systemId: 'sys' }), null);
});

// --- _evaluateStaminaExpression -------------------------------------------

test('_evaluateStaminaExpression returns null for blank and resolves the evaluator', async () => {
  const seen = [];
  const { service } = makeService({ evaluate: (p) => { seen.push(p); return 7; } });
  assert.equal(await service._evaluateStaminaExpression({ expression: '' }), null);
  const value = await service._evaluateStaminaExpression({ expression: '1d1+6', actor: makeFakeActor(), kind: 'staminaMax' });
  assert.equal(value, 7);
  assert.equal(seen[0].kind, 'staminaMax');
});

// --- setActorStamina / adjustActorStamina ---------------------------------

test('setActorStamina preserves the regen anchor on a manual GM set', async () => {
  const { service } = makeService();
  const actor = makeFakeActor();
  await actor.setFlag('fabricate', 'gatheringState', {
    stamina: { sys: { max: 40, current: 20, lastRegenWorldTime: 555 } }
  });
  const next = await service.setActorStamina(actor, { systemId: 'sys', current: 10 });
  assert.equal(next.current, 10);
  assert.equal(next.lastRegenWorldTime, 555, 'anchor untouched');
});

test('adjustActorStamina clamps to the effective cap and floors at zero', async () => {
  const { service } = makeService();
  const actor = makeFakeActor();
  await service.setActorStamina(actor, { systemId: 'sys', current: 5, max: 40 });
  assert.equal((await service.adjustActorStamina(actor, { systemId: 'sys', delta: 100 })).current, 40);
  assert.equal((await service.adjustActorStamina(actor, { systemId: 'sys', delta: -1000 })).current, 0);
});

// --- regenerateActorStamina (anchor math) ---------------------------------

test('regenerateActorStamina adds per-interval amount and advances the anchor', async () => {
  const { service } = makeService({
    economy: { stamina: { enabled: true, max: '40', regen: { policy: 'overTime', unit: 'hours', amount: '2' } } },
    evaluate: () => 2,
    now: () => 0
  });
  const actor = makeFakeActor();
  await actor.setFlag('fabricate', 'gatheringState', {
    stamina: { sys: { max: 40, current: 10, lastRegenWorldTime: 0, regenerationMode: 'auto' } }
  });
  const next = await service.regenerateActorStamina({ actor, systemId: 'sys', worldTime: 3 * HOUR });
  assert.equal(next.current, 16, '3 intervals × 2');
  assert.equal(next.lastRegenWorldTime, 3 * HOUR, 'anchor advanced by consumed intervals');
});

// `lastRegenWorldTime` is an accrual anchor and is monotonic non-decreasing.
test('regenerateActorStamina freezes the anchor without gain when time runs backwards', async () => {
  const { service } = makeService({
    economy: { stamina: { enabled: true, max: '40', regen: { policy: 'overTime', unit: 'hours', amount: '2' } } },
    evaluate: () => 2
  });
  const actor = makeFakeActor();
  await actor.setFlag('fabricate', 'gatheringState', {
    stamina: { sys: { max: 40, current: 10, lastRegenWorldTime: 5 * HOUR } }
  });
  const result = await service.regenerateActorStamina({ actor, systemId: 'sys', worldTime: 2 * HOUR });
  assert.equal(result, null, 'no-op on backwards time');
  assert.equal(service.getActorStamina(actor, 'sys').current, 10);
  assert.equal(staminaEntry(actor).lastRegenWorldTime, 5 * HOUR, 'the anchor never moves backwards');
});

// The pool shape `setActorStamina` produces on an actor with NO prior pool: it carries the anchor
// forward only when a previous entry had one, so a GM `setGatheringStamina` on a fresh actor yields
// a pool with no anchor key at all.
test('regenerateActorStamina seeds an anchorless pool at now, then regenerates from the seed', async () => {
  const { service } = makeService({
    economy: { stamina: { enabled: true, max: '40', regen: { policy: 'overTime', unit: 'hours', amount: '2' } } },
    evaluate: () => 2
  });
  const actor = makeFakeActor();
  await actor.setFlag('fabricate', 'gatheringState', {
    stamina: { sys: { max: 40, current: 10, regenerationMode: 'auto' } }
  });
  const seeded = await service.regenerateActorStamina({ actor, systemId: 'sys', worldTime: 3 * HOUR });
  assert.equal(seeded, null, 'seeding is not a regeneration — it grants no backlog');
  assert.equal(staminaEntry(actor).lastRegenWorldTime, 3 * HOUR, 'anchored at now and persisted');
  assert.equal(staminaEntry(actor).current, 10, 'the count is untouched by the seed');
  // Second observation: a single call cannot distinguish "seeded correctly" from
  // "frozen forever", so prove the seeded pool still accrues.
  const later = await service.regenerateActorStamina({ actor, systemId: 'sys', worldTime: 5 * HOUR });
  assert.equal(later.current, 14, '2 intervals × 2 measured from the seeded anchor');
});

test('regenerateActorStamina no-ops when regen is off or the pool is unmaterialized', async () => {
  const off = makeService({ economy: { stamina: { enabled: true, max: '40', regen: { policy: 'none' } } } });
  assert.equal(await off.service.regenerateActorStamina({ actor: makeFakeActor(), systemId: 'sys', worldTime: HOUR }), null);

  const noPool = makeService({
    economy: { stamina: { enabled: true, max: '40', regen: { policy: 'overTime', unit: 'hours', amount: '2' } } }
  });
  assert.equal(await noPool.service.regenerateActorStamina({ actor: makeFakeActor(), systemId: 'sys', worldTime: HOUR }), null);
});

// persistence: cleared keys must not resurrect. `updateActorState` persists through
// `Actor#setFlag`, whose recursive merge never removes a key that is merely absent from the
// written payload, so a retired key rides that same write as a deletion mark.

class MergingStaminaActor extends FakeActor {
  updateCalls = [];
  setFlagCalls = [];

  async setFlag(namespace, key, value) {
    recordWrite(this.setFlagCalls, value, { namespace, key, value });
    applyFaithfulWrite(this._flags, `${namespace}.${key}`, value);
    return this;
  }

  /**
   * Foundry's flattened-path `Document#update`, reduced to what the service uses: a dotted path
   * below the `flags` root.
   */
  async update(patch) {
    recordWrite(this.updateCalls, patch);
    for (const [path, value] of Object.entries(patch)) {
      const segments = path.split('.');
      assert.equal(segments.shift(), 'flags', 'stamina deletions address the flags root');
      applyFaithfulWrite(this._flags, segments.join('.'), value);
    }
    return this;
  }
}

// The RAW persisted entry, read straight off the merge-faithful flag store, so a
// key's ABSENCE can be asserted rather than inferred from a projected `null`.
function persistedEntry(actor, systemId = 'sys') {
  return actor.getFlag('fabricate', 'gatheringState')?.stamina?.[systemId] || {};
}

forEachDeletionForm('setActorStamina deletes a cleared maxOverride instead of omitting it', async (deletion) => {
  deletion.apply();
  const actor = new MergingStaminaActor('Stamina');
  await makeService().service.setActorStamina(actor, { systemId: 'sys', current: 30, max: 40, maxOverride: 20 });
  assert.equal(persistedEntry(actor).maxOverride, 20, 'precondition: the override persisted');

  await makeService().service.setActorStamina(actor, { systemId: 'sys', current: 12, maxOverride: null });

  deletion.assertOperators(actor.setFlagCalls, 1);
  assert.ok(
    !Object.hasOwn(persistedEntry(actor), 'maxOverride'),
    'a cleared override must be DELETED from the flag; an omitted key survives the setFlag merge'
  );
  // Read back through a FRESH service, which holds no state of its own and so
  // sees exactly what a reload would.
  const reloaded = makeService().service.getActorStamina(actor, 'sys');
  assert.equal(reloaded.maxOverride, null, 'the cleared override must not resurrect');
  assert.equal(reloaded.max, 40, 'the effective cap falls back to the rolled max');
});

forEachDeletionForm('setActorStamina clearing an override leaves the rest of the entry intact', async (deletion) => {
  deletion.apply();
  const { service } = makeService({ now: () => 500 });
  const actor = new MergingStaminaActor('Stamina');
  await service.setActorStamina(actor, { systemId: 'sys', current: 30, max: 40, maxOverride: 20, maxReadOnly: true, regenerationMode: 'auto' });
  await actor.update({ 'flags.fabricate.gatheringState.stamina.sys.lastRegenWorldTime': 120 });

  await makeService().service.setActorStamina(actor, { systemId: 'sys', current: 12, maxOverride: '', regenerationMode: 'auto' });

  deletion.assertOperators(actor.setFlagCalls, 1);
  const stored = persistedEntry(actor);
  assert.ok(!Object.hasOwn(stored, 'maxOverride'), 'the override is gone');
  assert.equal(stored.max, 40, 'the rolled max survives');
  assert.equal(stored.current, 12);
  assert.equal(stored.regenerationMode, 'auto');
  assert.equal(stored.maxReadOnly, true);
  assert.equal(stored.lastRegenWorldTime, 120, 'the regen anchor is preserved, not reset');
});

test('setActorStamina clearing an override that was never set writes no deletion', async () => {
  const actor = new MergingStaminaActor('Stamina');
  const updates = [];
  const realUpdate = actor.update.bind(actor);
  actor.update = async (patch) => { updates.push(patch); return realUpdate(patch); };

  await makeService().service.setActorStamina(actor, { systemId: 'sys', current: 5, max: 20, maxOverride: null });

  assert.equal(updates.length, 0, 'nothing was retired, so no deletion update is issued');
  assert.equal(makeService().service.getActorStamina(actor, 'sys').maxOverride, null);
  assert.equal(persistedEntry(actor).max, 20);
});

forEachDeletionForm('a forced reseed deletes the override the rerolled pool no longer carries', async (deletion) => {
  deletion.apply();
  const { service } = makeService({
    economy: { stamina: { enabled: true, max: '50', start: '50', regen: { policy: 'none' } } },
    evaluate: () => 50
  });
  const actor = new MergingStaminaActor('Stamina');
  await service.seedActorStaminaIfNeeded({ actor, systemId: 'sys' });
  await service.setActorStamina(actor, { systemId: 'sys', current: 10, maxOverride: 15 });
  assert.equal(persistedEntry(actor).maxOverride, 15, 'precondition: the override persisted');

  const rerolled = await service.seedActorStaminaIfNeeded({ actor, systemId: 'sys', force: true });

  deletion.assertOperators(actor.setFlagCalls, 1);
  assert.equal(rerolled.current, 50);
  assert.ok(!Object.hasOwn(persistedEntry(actor), 'maxOverride'), 'the reroll DELETES the override');
  assert.equal(makeService().service.getActorStamina(actor, 'sys').maxOverride, null);
  assert.equal(makeService().service.getActorStamina(actor, 'sys').max, 50);
});

forEachDeletionForm('rewriting a legacy provider:external pool deletes the retired provider key', async (deletion) => {
  deletion.apply();
  const actor = new MergingStaminaActor('Stamina');
  await actor.setFlag('fabricate', 'gatheringState', {
    stamina: { sys: { max: 12, current: 4, provider: 'external', regenerationMode: 'manual' } }
  });

  await makeService().service.setActorStamina(actor, { systemId: 'sys', current: 4, max: 12, maxReadOnly: false });

  deletion.assertOperators(actor.setFlagCalls, 1);
  assert.ok(
    !Object.hasOwn(persistedEntry(actor), 'provider'),
    'the retired legacy key must be deleted, or the read-time compat clause re-asserts maxReadOnly'
  );
  assert.equal(makeService().service.getActorStamina(actor, 'sys').maxReadOnly, false);
});

// The exact V13 patch for one rewrite retiring two fields at once: the entry's own fields, both
// deletion keys, and the whole rebuilt history, and nothing else of the flag.
const RETIRE_TWO_GOLDEN = {
  stamina: {
    sys: { maxReadOnly: false, regenerationMode: 'manual', current: 4, max: 12, '-=provider': null, '-=maxOverride': null }
  },
  history: [{ id: 'stamina.set-stub', type: 'stamina.set', worldTime: 0, systemId: 'sys', current: 4, max: 12, maxOverride: null }]
};

forEachDeletionForm('retiring maxOverride and a legacy provider together deletes both in ONE update', async (deletion) => {
  deletion.apply();
  const actor = new MergingStaminaActor('Stamina');
  await actor.setFlag('fabricate', 'gatheringState', {
    stamina: { sys: { max: 12, current: 4, provider: 'external', maxOverride: 6, regenerationMode: 'manual' } }
  });
  const before = actor.setFlagCalls.length;

  await makeService().service.setActorStamina(actor, { systemId: 'sys', current: 4, max: 12, maxOverride: null, maxReadOnly: false });

  assert.equal(actor.setFlagCalls.length - before, 1, 'the value and both deletions are one write');
  assert.equal(actor.updateCalls.length, 0);
  if (!deletion.v14) assert.deepEqual(actor.setFlagCalls.at(-1).value, RETIRE_TWO_GOLDEN);
  deletion.assertOperators(actor.setFlagCalls.slice(before), 2);
  const stored = persistedEntry(actor);
  assert.ok(!Object.hasOwn(stored, 'provider') && !Object.hasOwn(stored, 'maxOverride'), 'both retired keys are gone');
  assert.equal(stored.max, 12, 'the retained fields survive');
});

test('an unsafe dotted system id is never addressed with a deletion key', async () => {
  const actor = new MergingStaminaActor('Stamina');
  const updates = [];
  actor.update = async (patch) => { updates.push(patch); return actor; };
  await actor.setFlag('fabricate', 'gatheringState', {
    stamina: { 'dotted.id': { max: 12, current: 4, maxOverride: 6 } }
  });

  await makeService().service.setActorStamina(actor, { systemId: 'dotted.id', current: 4, maxOverride: null });

  assert.equal(updates.length, 0, 'a dotted segment would re-split and delete the wrong node');
});

forEachDeletionForm('a stored field no writer knows survives a set, a seed and a forced seed', async (deletion) => {
  deletion.apply();
  const { service } = makeService({ evaluate: () => 40 });
  const actor = new MergingStaminaActor('Stamina');
  await actor.setFlag('fabricate', 'gatheringState', {
    stamina: { sys: { current: 4, maxOverride: 6, unknownField: 7, 'has space': 1 } }
  });

  await service.seedActorStaminaIfNeeded({ actor, systemId: 'sys' });
  await service.setActorStamina(actor, { systemId: 'sys', current: 4, maxOverride: null });
  await service.seedActorStaminaIfNeeded({ actor, systemId: 'sys', force: true });

  const stored = persistedEntry(actor);
  assert.equal(stored.unknownField, 7);
  assert.equal(stored['has space'], 1);
  assert.ok(!Object.hasOwn(stored, 'maxOverride'), 'only a named retired key is deleted');
  assert.equal(actor.updateCalls.length, 0);
});

test('a system id holding a dot is written without deletion marks and warned about once', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { service } = makeService();
  const actor = new MergingStaminaActor('Stamina');
  const retired = { current: 1, max: 5, provider: 'external', maxOverride: 4 };
  await actor.setFlag('fabricate', 'gatheringState', { stamina: { 'warned.once': retired } });
  actor.setFlagCalls.length = 0;
  await service.setActorStamina(actor, { systemId: 'warned.once', current: 3, maxOverride: null });
  await service.setActorStamina(actor, { systemId: 'warned.once', current: 2, maxOverride: null });

  assert.equal(warn.mock.callCount(), 1);
  assert.equal(countForcedDeletions(actor.setFlagCalls), 0);
  const marks = actor.setFlagCalls.flatMap((call) => Object.keys(call.value?.stamina?.['warned.once'] ?? {}));
  assert.ok(marks.every((key) => !key.startsWith('-=')), 'no V13 deletion key either');
});
