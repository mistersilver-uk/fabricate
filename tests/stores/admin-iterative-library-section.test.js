/** The iterative library section: every write is one `updateSystem(id, { iterative })` and a refresh. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { get, writable } from 'svelte/store';

import { ITERATIVE_LIBRARY_VERSION } from '../../src/systems/normalize/iterativeLibrary.js';
import { createIterativeLibrarySection } from '../../src/ui/svelte/stores/adminIterativeLibrarySection.js';

const LIBRARY = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [
    { id: 'iron', label: 'Iron', limit: 'global', min: 0, max: 9 },
    { id: 'heat', label: 'Heat', limit: 'none' },
  ],
  actions: [
    {
      id: 'stoke',
      label: 'Stoke',
      categories: [],
      usesSession: true,
      availability: { combine: 'all', rules: [] },
      costs: [],
      check: 'none',
      effects: [],
    },
  ],
});

function harness({ iterative = LIBRARY, systemId = 'sys', fail = null, sessions = {} } = {}) {
  const calls = { updates: [], refreshes: 0, notices: [], prompts: [] };
  const system = { id: 'sys', ...(iterative && { iterative: structuredClone(iterative) }) };
  const services = {
    notify: {
      error: (message) => {
        calls.notices.push(message);
      },
    },
    getCraftingSystemManager: () => ({
      getSystem: (id) => (id === system.id ? system : null),
      updateSystem: async (id, patch) => {
        if (fail) throw fail;
        calls.updates.push([id, patch]);
        Object.assign(system, structuredClone(patch));
      },
    }),
    ...sessions,
  };
  const selected = writable(systemId);
  const section = createIterativeLibrarySection({
    services,
    selectedSystemId: selected,
    refresh: async () => {
      calls.refreshes += 1;
    },
    confirmDiscardDirty: (key, fallback) => {
      calls.prompts.push([key, fallback]);
      return 'discard';
    },
  });
  return { section, calls, system, selected };
}

const lastWrite = (calls) => calls.updates.at(-1)[1].iterative;

describe('the iterative library section: Counters', () => {
  it('adds a Counter under its placeholder name and answers the id minted from it', async () => {
    const { section, calls } = harness();
    assert.equal(await section.addCounter(), 'newCounter');
    assert.equal(await section.addCounter(), 'newCounter2');
    assert.equal(calls.updates.length, 2);
    assert.equal(calls.refreshes, 2);
    assert.deepEqual(lastWrite(calls).counters.slice(2), [
      { id: 'newCounter', label: 'New counter', limit: 'none' },
      { id: 'newCounter2', label: 'New counter 2', limit: 'none' },
    ]);
    assert.equal(calls.updates[0][0], 'sys');
  });

  it('starts an empty library from an absent block', async () => {
    const { section, calls } = harness({ iterative: null });
    assert.equal(await section.addCounter(), 'newCounter');
    assert.equal(lastWrite(calls).version, ITERATIVE_LIBRARY_VERSION);
    assert.equal(Object.hasOwn(lastWrite(calls), 'sessionSupply'), false, 'no policy is invented');
    assert.deepEqual(lastWrite(calls).actions, []);
  });

  it('writes a patch once, trims the name and drops an unset key', async () => {
    const { section, calls } = harness();
    assert.equal(await section.updateCounter('iron', { label: ' Iron ore ', max: null }), true);
    assert.equal(calls.updates.length, 1);
    assert.deepEqual(lastWrite(calls).counters[0], {
      id: 'iron',
      label: 'Iron ore',
      limit: 'global',
      min: 0,
    });
    assert.equal(
      await section.updateCounter('iron', { description: 'Mined', limit: 'perRecipe' }),
      true
    );
    assert.equal(lastWrite(calls).counters[0].description, 'Mined');
  });

  it('writes a change of case to the counter own name', async () => {
    const { section, calls } = harness();
    assert.equal(await section.updateCounter('iron', { label: 'IRON' }), true);
    assert.equal(calls.updates.length, 1);
    assert.equal(lastWrite(calls).counters[0].label, 'IRON');
  });

  it('refuses an empty name and another counter name without writing', async () => {
    const { section, calls } = harness();
    assert.equal(await section.updateCounter('heat', { label: ' iron ' }), false);
    assert.equal(await section.updateCounter('heat', { label: '' }), false);
    assert.equal(await section.updateCounter('missing', { label: 'x' }), false);
    assert.equal(calls.updates.length, 0);
    assert.equal(calls.refreshes, 0);
  });

  it('keeps the stored bounds when the limit is switched off', async () => {
    const { section, calls } = harness();
    await section.updateCounter('iron', { limit: 'none' });
    assert.deepEqual(lastWrite(calls).counters[0], {
      id: 'iron',
      label: 'Iron',
      limit: 'none',
      min: 0,
      max: 9,
    });
  });

  it('reorders by index, and refuses a move that goes nowhere', async () => {
    const { section, calls } = harness();
    assert.equal(await section.reorderCounters(0, 1), true);
    assert.deepEqual(
      lastWrite(calls).counters.map((counter) => counter.id),
      ['heat', 'iron']
    );
    assert.equal(await section.reorderCounters(1, 1), false);
    assert.equal(await section.reorderCounters(0, 5), false);
    assert.equal(calls.updates.length, 1);
  });

  it('deletes a Counter and rewrites nothing that names it', async () => {
    const { section, calls } = harness();
    assert.equal(await section.deleteCounter('iron'), true);
    assert.deepEqual(
      lastWrite(calls).counters.map((counter) => counter.id),
      ['heat']
    );
    assert.deepEqual(lastWrite(calls).actions, LIBRARY.actions);
    assert.equal(await section.deleteCounter('iron'), false);
  });
});

describe('the iterative library section: Crafting Actions', () => {
  it('stages a blank draft that has no id until it is saved', () => {
    const { section } = harness();
    assert.deepEqual(section.newActionDraft(), {
      id: '',
      label: '',
      categories: [],
      usesSession: true,
      availability: { combine: 'all', rules: [] },
      costs: [],
      check: 'none',
      effects: [],
    });
  });

  it('mints a new action id from its label when it is first saved', async () => {
    const { section, calls } = harness();
    const draft = (label) => ({ ...section.newActionDraft(), label });
    assert.equal(await section.saveAction(draft(' Quench ')), 'quench');
    assert.equal(await section.saveAction(draft('Stoke')), 'stoke2');
    assert.equal(await section.saveAction(draft('')), 'action');
    assert.deepEqual(
      lastWrite(calls).actions.map((action) => [action.id, action.label]),
      [
        ['stoke', 'Stoke'],
        ['quench', 'Quench'],
        ['stoke2', 'Stoke'],
        ['action', ''],
      ]
    );
  });

  it('replaces a saved action in place and keeps its id when the label changes', async () => {
    const { section, calls } = harness();
    const draft = { ...structuredClone(LIBRARY.actions[0]), label: 'Fire up' };
    assert.equal(await section.saveAction(draft), 'stoke');
    assert.deepEqual(
      lastWrite(calls).actions.map((action) => [action.id, action.label]),
      [['stoke', 'Fire up']]
    );
  });

  it('copies an action under a new id and answers it', async () => {
    const { section, calls } = harness();
    assert.equal(await section.duplicateAction('stoke'), 'stokeCopy');
    assert.deepEqual(
      lastWrite(calls).actions.map((action) => [action.id, action.label]),
      [
        ['stoke', 'Stoke'],
        ['stokeCopy', 'Stoke copy'],
      ]
    );
    assert.equal(await section.duplicateAction('missing'), false);
  });

  it('deletes an action, answering whether it did', async () => {
    const { section, calls } = harness();
    assert.equal(await section.deleteAction('stoke'), true);
    assert.deepEqual(lastWrite(calls).actions, []);
    assert.equal(await section.deleteAction('stoke'), false);
  });

  it('asks the shared unsaved-changes prompt for a dirty action draft', () => {
    const { section, calls } = harness();
    assert.equal(section.confirmDiscardDirtyActionDraft(), 'discard');
    assert.equal(calls.prompts[0][0], 'FABRICATE.Admin.Manager.Iterative.DiscardDirtyContent');
  });
});

describe('the iterative library section: the session supply policy', () => {
  const POLICY = {
    mode: 'both',
    start: 2,
    every: 1,
    unit: 'days',
    bankLimited: true,
    bankLimit: 4,
  };
  const KEPT = { mode: 'time', every: 0, junk: true };

  for (const [name, sessionSupply] of [
    ['a readable policy', POLICY],
    ['a policy kept as authored', KEPT],
  ]) {
    it(`every Counter and Action write keeps ${name} deep-equal`, async () => {
      const { section, calls } = harness({ iterative: { ...LIBRARY, sessionSupply } });
      await section.addCounter();
      await section.updateCounter('iron', { label: 'Iron ore' });
      await section.reorderCounters(0, 1);
      await section.deleteCounter('heat');
      await section.duplicateAction('stoke');
      await section.deleteAction('stoke');
      assert.equal(calls.updates.length, 6);
      for (const [, patch] of calls.updates) {
        assert.deepEqual(patch.iterative.sessionSupply, sessionSupply);
      }
    });
  }
});

describe('the iterative library section: writing the session supply policy (issue 3081)', () => {
  const BOTH = { mode: 'both', start: 3, every: 8, unit: 'hours', bankLimited: true, bankLimit: 5 };

  it('writes a change over the defaults when no policy is authored yet', async () => {
    const { section, calls } = harness();
    assert.equal(await section.updateSessionSupply({ mode: 'gm' }), true);
    assert.deepEqual(lastWrite(calls).sessionSupply, { ...BOTH, mode: 'gm' });
    assert.deepEqual(lastWrite(calls).counters, LIBRARY.counters, 'the library rides along');
  });

  it('writes one field over the authored policy', async () => {
    const { section, calls } = harness({ iterative: { ...LIBRARY, sessionSupply: BOTH } });
    assert.equal(await section.updateSessionSupply({ bankLimited: false }), true);
    assert.deepEqual(lastWrite(calls).sessionSupply, { ...BOTH, bankLimited: false });
  });

  it('writes nothing over a policy kept as authored, or a change out of range', async () => {
    const kept = harness({ iterative: { ...LIBRARY, sessionSupply: { mode: 'sometimes' } } });
    assert.equal(await kept.section.updateSessionSupply({ mode: 'gm' }), false);
    assert.equal(kept.calls.updates.length, 0);
    const { section, calls } = harness({ iterative: { ...LIBRARY, sessionSupply: BOTH } });
    assert.equal(await section.updateSessionSupply({ every: 0 }), false);
    assert.equal(calls.updates.length, 0);
  });

  it('discards the unsaved rows on a switch to a mode without grants, and keeps them otherwise', async () => {
    const { section } = harness({ iterative: { ...LIBRARY, sessionSupply: BOTH } });
    section.setSessionDelta('pc-1', 2);
    await section.updateSessionSupply({ mode: 'gm' });
    assert.equal(section.sessionDraftDirty(), true, 'GM grants keeps them');
    await section.updateSessionSupply({ every: 4 });
    assert.equal(section.sessionDraftDirty(), true);
    await section.updateSessionSupply({ mode: 'time' });
    assert.equal(section.sessionDraftDirty(), false, 'Game time has no grants');
  });

  it('keeps the unsaved rows on a switch to Both', async () => {
    const { section } = harness({
      iterative: { ...LIBRARY, sessionSupply: { ...BOTH, mode: 'gm' } },
    });
    section.setSessionDelta('pc-1', 2);
    assert.equal(await section.updateSessionSupply({ mode: 'both' }), true);
    assert.equal(section.sessionDraftDirty(), true, 'Both grants, so the rows stay');
  });

  it('discards the unsaved rows on No limit too, and keeps them when the switch is refused', async () => {
    const { section } = harness({ iterative: { ...LIBRARY, sessionSupply: BOTH } });
    section.setSessionDelta('pc-1', 2);
    await section.updateSessionSupply({ mode: 'none' });
    assert.equal(section.sessionDraftDirty(), false, 'No limit has no grants');
    const kept = harness({ iterative: { ...LIBRARY, sessionSupply: { mode: 'sometimes' } } });
    kept.section.setSessionDelta('pc-1', 2);
    assert.equal(await kept.section.updateSessionSupply({ mode: 'time' }), false);
    assert.equal(kept.section.sessionDraftDirty(), true, 'a refused write discards nothing');
  });

  it('resets a policy kept as authored to the defaults, its one way out, and drops the rows', async () => {
    const { section, calls } = harness({
      iterative: { ...LIBRARY, sessionSupply: { mode: 'sometimes' } },
    });
    section.setSessionDelta('pc-1', 2);
    assert.equal(await section.resetSessionSupply(), true);
    assert.deepEqual(lastWrite(calls).sessionSupply, { ...BOTH, mode: 'none' });
    assert.deepEqual(lastWrite(calls).actions, LIBRARY.actions, 'the library rides along');
    assert.equal(section.sessionDraftDirty(), false, 'No limit has no grants');
    const newer = harness({
      iterative: {
        ...LIBRARY,
        version: ITERATIVE_LIBRARY_VERSION + 1,
        sessionSupply: { mode: 'x' },
      },
    });
    assert.equal(
      await newer.section.resetSessionSupply(),
      false,
      'a newer library is never written'
    );
    assert.equal(newer.calls.updates.length, 0);
  });

  it('asks the shared unsaved-changes prompt for the unsaved rows', () => {
    const { section, calls } = harness();
    assert.equal(section.confirmDiscardDirtySessionDraft(), 'discard');
    assert.equal(
      calls.prompts.at(-1)[0],
      'FABRICATE.Admin.Manager.Iterative.Sessions.DiscardDirtyContent'
    );
  });
});

describe('the iterative library section: saving the Sessions table (issue 3081)', () => {
  /** Services answering each Save in turn from `answers`: a function of the request, or a throw. */
  function sessionsHarness(answers) {
    const sent = [];
    const entries = { 'pc-1': { available: 2 }, 'pc-2': { available: 5 } };
    const queue = [...answers];
    const services = {
      getWorldTime: () => 100,
      getSessionSupplyRoster: () =>
        Object.entries(entries).map(([actorId, entry]) => ({ actorId, name: actorId, entry })),
      adjustCraftingSessions: async (request) => {
        sent.push(structuredClone(request));
        const next = queue.shift();
        if (next instanceof Error) throw next;
        return next(request);
      },
    };
    const built = harness({ sessions: services });
    return { ...built, sent, entries };
  }
  const applied = (request) => ({
    success: true,
    results: request.adjustments.map(({ actorId }) => ({ actorId, success: true })),
  });

  it('sends each changed row as a delta under one requestId, and clears the draft once applied', async () => {
    const { section, sent } = sessionsHarness([applied]);
    section.setSessionDelta('pc-1', 3);
    section.addSessionToEach(['pc-1', 'pc-2']);
    assert.equal(await section.saveSessionDraft(), true);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].systemId, 'sys');
    assert.ok(typeof sent[0].requestId === 'string' && sent[0].requestId !== '');
    assert.deepEqual(sent[0].adjustments, [
      { actorId: 'pc-1', delta: 4 },
      { actorId: 'pc-2', delta: 1 },
    ]);
    assert.equal(section.sessionDraftDirty(), false);
    assert.equal(get(section.sessionSave).status, 'idle');
  });

  it('keeps a delta while a spend moves the count it was made against', () => {
    const { section, entries } = sessionsHarness([]);
    section.refreshSessionRoster();
    section.setSessionDelta('pc-1', 1);
    entries['pc-1'] = { available: 1 };
    section.refreshSessionRoster();
    assert.deepEqual(get(section.sessionRoster).rows[0].entry, { available: 1 });
    assert.deepEqual(get(section.sessionDraft).deltas, { 'pc-1': 1 });
  });

  it('retries an unanswered Save under the same requestId, so the ledger applies it once', async () => {
    const { section, sent } = sessionsHarness([new Error('socket closed'), applied]);
    section.setSessionDelta('pc-1', 2);
    assert.equal(await section.saveSessionDraft(), false);
    assert.equal(section.sessionDraftDirty(), true, 'the row stays unsaved');
    assert.equal(section.sessionDraftLocked(), true, 'and held for the Retry');
    assert.equal(await section.retrySessionSave(), true);
    assert.equal(sent.length, 2);
    assert.equal(sent[1].requestId, sent[0].requestId);
    assert.deepEqual(sent[1], sent[0]);
    assert.equal(section.sessionDraftDirty(), false);
  });

  it('retries a refusal that answered no rows with the answer retry', async () => {
    const refused = (request) => ({ success: false, reason: 'command-timeout', retry: request });
    const { section, sent } = sessionsHarness([refused, applied]);
    section.setSessionDelta('pc-2', -1);
    await section.saveSessionDraft();
    assert.equal(get(section.sessionSave).reason, 'command-timeout');
    await section.retrySessionSave();
    assert.equal(sent[1].requestId, sent[0].requestId);
  });

  it('re-sends only the failed rows under a fresh requestId once rows were answered', async () => {
    const partly = (request) => ({
      success: false,
      results: [
        { actorId: 'pc-1', success: true, available: 4 },
        { actorId: 'pc-2', success: false, reason: 'actor-not-found' },
      ],
      retry: { ...request, requestId: 'fresh', adjustments: [request.adjustments[1]] },
    });
    const { section, sent } = sessionsHarness([partly, applied]);
    section.setSessionDelta('pc-1', 2);
    section.setSessionDelta('pc-2', 1);
    assert.equal(await section.saveSessionDraft(), false);
    assert.deepEqual(get(section.sessionDraft).deltas, { 'pc-2': 1 }, 'the failed row stays dirty');
    assert.deepEqual(get(section.sessionSave).failedIds, ['pc-2']);
    assert.equal(get(section.sessionSave).reason, 'actor-not-found');
    section.setSessionDelta('pc-2', 9);
    assert.deepEqual(get(section.sessionDraft).deltas, { 'pc-2': 1 }, 'held for the Retry');
    await section.retrySessionSave();
    assert.notEqual(sent[1].requestId, sent[0].requestId);
    assert.equal(sent[1].requestId, 'fresh', 'the answer’s own retry, sent as it came');
    assert.deepEqual(sent[1].adjustments, [{ actorId: 'pc-2', delta: 1 }]);
    assert.equal(section.sessionDraftDirty(), false);
  });

  it('holds every row while a Save is in flight, and sends no second Save', async () => {
    const { section, sent } = sessionsHarness([() => new Promise(() => {})]);
    section.setSessionDelta('pc-1', 2);
    void section.saveSessionDraft();
    assert.equal(get(section.sessionSave).status, 'saving');
    section.setSessionDelta('pc-1', 5);
    section.addSessionToEach(['pc-1', 'pc-2']);
    assert.deepEqual(get(section.sessionDraft).deltas, { 'pc-1': 2 }, 'the rows stay as sent');
    assert.equal(await section.saveSessionDraft(), false);
    assert.equal(sent.length, 1);
  });

  it('sends no second Save while a Retry is pending, and holds "+1" for it', async () => {
    const { section, sent } = sessionsHarness([new Error('socket closed')]);
    section.setSessionDelta('pc-1', 2);
    await section.saveSessionDraft();
    section.addSessionToEach(['pc-1', 'pc-2']);
    assert.deepEqual(get(section.sessionDraft).deltas, { 'pc-1': 2 });
    assert.equal(await section.saveSessionDraft(), false);
    assert.equal(sent.length, 1, 'a fresh requestId could apply the unanswered grant twice');
  });

  it('discards the draft and the pending Retry together', async () => {
    const { section } = sessionsHarness([new Error('socket closed')]);
    section.setSessionDelta('pc-1', 2);
    await section.saveSessionDraft();
    section.discardSessionDraft();
    assert.equal(section.sessionDraftDirty(), false);
    assert.equal(get(section.sessionSave).retry, null);
  });

  /** A Save answered only when the test says, and the answer to give it. */
  function heldAnswer() {
    let answer = null;
    const answered = new Promise((resolve) => {
      answer = resolve;
    });
    return { reply: () => answered, answer };
  }
  const unanswered = (request) => ({ success: false, reason: 'command-timeout', retry: request });

  it('keys the Save and its Retry to their system, so another system is neither held nor shown it', async () => {
    const { section, selected } = sessionsHarness([new Error('socket closed')]);
    section.setSessionDelta('pc-1', 2);
    await section.saveSessionDraft();
    assert.equal(get(section.sessionSave).systemId, 'sys');
    selected.set('other');
    assert.equal(section.sessionDraftLocked(), false, 'the other system is not held');
    assert.equal(await section.retrySessionSave(), false, 'nor can it send the Retry');
    selected.set('sys');
    assert.equal(section.sessionDraftLocked(), true, 'the Retry still waits in its own system');
    assert.deepEqual(get(section.sessionDraft).deltas, { 'pc-1': 2 });
  });

  it('settles nothing from a Save answered after a discard', async () => {
    const held = heldAnswer();
    const { section } = sessionsHarness([held.reply]);
    section.setSessionDelta('pc-1', 2);
    const saved = section.saveSessionDraft();
    section.discardSessionDraft();
    section.setSessionDelta('pc-2', 1);
    held.answer(unanswered({ requestId: 'late' }));
    assert.equal(await saved, false);
    assert.equal(get(section.sessionSave).status, 'idle', 'no failure for a discarded Save');
    assert.deepEqual(get(section.sessionDraft).deltas, { 'pc-2': 1 }, 'the new change is kept');
  });

  it('settles nothing from a Save answered after a switch to a source without grants', async () => {
    const held = heldAnswer();
    const { section } = sessionsHarness([held.reply]);
    section.setSessionDelta('pc-1', 2);
    const saved = section.saveSessionDraft();
    assert.equal(await section.updateSessionSupply({ mode: 'time' }), true);
    held.answer(unanswered({ requestId: 'late' }));
    await saved;
    assert.deepEqual(get(section.sessionSave).failedIds, [], 'never "0 characters"');
    assert.equal(get(section.sessionSave).retry, null, 'and no Retry of the discarded grants');
  });

  it('ends a Save whose rows another system’s draft replaced, and leaves that draft', async () => {
    const held = heldAnswer();
    const { section, selected } = sessionsHarness([held.reply]);
    section.setSessionDelta('pc-1', 2);
    const saved = section.saveSessionDraft();
    selected.set('other');
    section.setSessionDelta('pc-9', 1);
    held.answer(unanswered({ requestId: 'late' }));
    await saved;
    assert.deepEqual(get(section.sessionDraft), { systemId: 'other', deltas: { 'pc-9': 1 } });
    selected.set('sys');
    assert.equal(section.sessionDraftLocked(), false, 'the Save is over, its rows gone');
  });

  it('re-reads the roster with the run memo only while the Sessions screen watches it', async () => {
    const { section, entries } = sessionsHarness([]);
    section.watchActiveRuns(true);
    section.watchSessionRoster(true);
    entries['pc-1'] = { available: 7 };
    section.scheduleActiveRunsRefresh();
    await Promise.resolve();
    assert.deepEqual(get(section.sessionRoster).rows[0].entry, { available: 7 });
    section.watchSessionRoster(false);
    entries['pc-1'] = { available: 1 };
    section.scheduleActiveRunsRefresh();
    await Promise.resolve();
    assert.deepEqual(get(section.sessionRoster).rows[0].entry, { available: 7 }, 'not walked');
  });
});

describe('the iterative library section: keys no Counter or Action write edits', () => {
  const EXTENSIONS = {
    actionAdjustments: [{ id: 'halfCost', op: 'multiply', target: 'cost', amount: '0.5' }],
    recipeValues: [{ id: 'quench', label: 'Quench', defaultValue: 2 }],
    componentRules: [
      { componentId: 'comp-ore', rules: [{ id: 'warm', counterId: 'heat', op: 'add' }] },
    ],
    futureKey: { kept: true },
  };

  it('every write keeps each of them deep-equal, so the whole library survives', async () => {
    const { section, calls } = harness({ iterative: { ...LIBRARY, ...EXTENSIONS } });
    await section.addCounter();
    await section.updateCounter('iron', { label: 'Iron ore' });
    await section.deleteCounter('heat');
    await section.duplicateAction('stoke');
    assert.equal(calls.updates.length, 4);
    for (const [, patch] of calls.updates) {
      for (const [key, value] of Object.entries(EXTENSIONS)) {
        assert.deepEqual(patch.iterative[key], value, key);
      }
    }
  });
});

describe('the iterative library section: statuses and every-session effects (#3016)', () => {
  const E4_KEYS = {
    statuses: [
      { id: 'molten', label: 'Molten', maxStacks: 3 },
      { id: 'odd', label: 'Odd', maxStacks: 0 },
    ],
    everySession: [
      {
        id: 'cool',
        when: { combine: 'all', rules: [{ source: 'status', op: 'notIn', statusIds: ['molten'] }] },
        target: { kind: 'counter', counterId: 'heat' },
        op: 'subtract',
        amount: '1',
      },
    ],
  };

  for (const [name, keys] of [
    ['readable lists', E4_KEYS],
    ['lists kept as authored', { statuses: { molten: true }, everySession: 'cool' }],
  ]) {
    it(`every Counter and Action write keeps both keys deep-equal, for ${name}`, async () => {
      const { section, calls } = harness({ iterative: { ...LIBRARY, ...keys } });
      await section.addCounter();
      await section.updateCounter('iron', { label: 'Iron ore' });
      await section.reorderCounters(0, 1);
      await section.deleteCounter('heat');
      await section.duplicateAction('stoke');
      await section.deleteAction('stoke');
      assert.equal(calls.updates.length, 6);
      for (const [, patch] of calls.updates) {
        assert.deepEqual(patch.iterative.statuses, keys.statuses, 'statuses');
        assert.deepEqual(patch.iterative.everySession, keys.everySession, 'everySession');
      }
    });
  }

  it('rides the build version over an older library, writing copies of both lists', async () => {
    const older = { ...LIBRARY, version: ITERATIVE_LIBRARY_VERSION - 1, ...E4_KEYS };
    const { section, calls, system } = harness({ iterative: older });
    const stored = system.iterative.statuses;
    await section.addCounter();
    const written = lastWrite(calls);
    assert.equal(written.version, ITERATIVE_LIBRARY_VERSION);
    assert.deepEqual(written.statuses, E4_KEYS.statuses);
    assert.notEqual(written.statuses, stored, 'a clone, not the stored list');
  });
});

describe('the iterative library section: the circumstances (issue 3017)', () => {
  const READABLE = {
    enabled: true,
    startId: 'normal',
    roll: '1d100',
    list: [
      {
        id: 'normal',
        label: 'Normal',
        tint: 'sage',
        range: { min: 1, max: 100 },
        next: { circumstanceId: 'normal', always: false, roll: '1d6', range: { min: 1, max: 2 } },
        checkBonus: 1,
      },
    ],
  };
  const KEPT = { enabled: 'yes', list: 'normal', junk: true };

  for (const [name, circumstances] of [
    ['a readable block', READABLE],
    ['a block kept as authored', KEPT],
  ]) {
    it(`every Counter and Action write keeps ${name} deep-equal, as a copy`, async () => {
      const { section, calls, system } = harness({ iterative: { ...LIBRARY, circumstances } });
      const stored = system.iterative.circumstances;
      await section.addCounter();
      await section.updateCounter('iron', { label: 'Iron ore' });
      await section.reorderCounters(0, 1);
      await section.deleteCounter('heat');
      await section.duplicateAction('stoke');
      await section.deleteAction('stoke');
      assert.equal(calls.updates.length, 6);
      for (const [, patch] of calls.updates) {
        assert.deepEqual(patch.iterative.circumstances, circumstances);
      }
      assert.notEqual(lastWrite(calls).circumstances, stored, 'a clone, not the stored block');
    });
  }
});

describe('the iterative library section: a write over an older library with E6 keys', () => {
  const componentRules = [
    { componentId: 'comp-ore', rules: [{ id: 'warm', counterId: 'heat', op: 'add', amount: '1' }] },
  ];

  it('stamps the build version and writes a copy of each key, not the stored list', async () => {
    const older = { ...LIBRARY, version: ITERATIVE_LIBRARY_VERSION - 1, componentRules };
    const { section, calls, system } = harness({ iterative: older });
    const stored = system.iterative.componentRules;
    await section.addCounter();
    const written = lastWrite(calls);
    assert.equal(written.version, ITERATIVE_LIBRARY_VERSION);
    assert.deepEqual(written.componentRules, componentRules);
    assert.notEqual(written.componentRules, stored, 'a clone, not the stored list');
    assert.notEqual(written.componentRules[0], stored[0]);
  });
});

describe('the iterative library section: refusals', () => {
  it('writes nothing while the library was made by a newer version', async () => {
    // Every call has a real target, so only the version guard can refuse it.
    const { section, calls } = harness({
      iterative: {
        version: ITERATIVE_LIBRARY_VERSION + 1,
        counters: LIBRARY.counters,
        actions: LIBRARY.actions,
      },
    });
    assert.equal(await section.addCounter(), false);
    assert.equal(await section.updateCounter('iron', { label: 'x' }), false);
    assert.equal(await section.reorderCounters(0, 1), false);
    assert.equal(await section.deleteCounter('iron'), false);
    assert.equal(await section.saveAction(section.newActionDraft()), false);
    assert.equal(await section.duplicateAction('stoke'), false);
    assert.equal(await section.deleteAction('stoke'), false);
    assert.equal(calls.updates.length, 0);
    assert.equal(calls.refreshes, 0);
  });

  it('writes nothing with no system selected', async () => {
    const { section, calls } = harness({ systemId: '' });
    assert.equal(await section.addCounter(), false);
    assert.equal(calls.updates.length, 0);
  });

  it('reports a failed write and answers false without refreshing', async () => {
    const { section, calls } = harness({ fail: new Error('disk full') });
    assert.equal(await section.addCounter(), false);
    assert.deepEqual(calls.notices, ['disk full']);
    assert.equal(calls.refreshes, 0);
  });
});

describe('the iterative library section: the check switch (#3019)', () => {
  const CHECK = { enabled: false, landingOutcomeId: 'hit' };

  it('every Counter and Action write keeps check, and any other key, deep-equal', async () => {
    const iterative = { ...LIBRARY, check: CHECK, sessionSupply: { mode: 'gm' }, laterKey: [1] };
    const { section, calls } = harness({ iterative });
    await section.addCounter();
    await section.updateCounter('iron', { label: 'Iron ore' });
    await section.reorderCounters(0, 1);
    await section.deleteCounter('heat');
    await section.saveAction({ ...LIBRARY.actions[0], label: 'Stoke up' });
    await section.duplicateAction('stoke');
    await section.deleteAction('stoke');
    assert.equal(calls.updates.length, 7);
    for (const [, patch] of calls.updates) {
      assert.deepEqual(patch.iterative.check, CHECK);
      assert.deepEqual(patch.iterative.laterKey, [1]);
      assert.equal(patch.iterative.version, ITERATIVE_LIBRARY_VERSION);
    }
  });

  it('saves the check switch through one write, keeping the rest of the library', async () => {
    const { section, calls } = harness({
      iterative: { ...LIBRARY, sessionSupply: { mode: 'gm' } },
    });
    assert.equal(await section.saveCheck({ enabled: false, landingOutcomeId: ' hit ' }), true);
    assert.equal(calls.updates.length, 1);
    assert.equal(calls.refreshes, 1);
    assert.deepEqual(lastWrite(calls), {
      ...LIBRARY,
      sessionSupply: { mode: 'gm' },
      check: { enabled: false, landingOutcomeId: 'hit' },
    });
    assert.equal(await section.saveCheck({ enabled: true }), true);
    assert.deepEqual(lastWrite(calls).check, { enabled: true, landingOutcomeId: null });
  });

  it('refuses to save the check switch on a newer library', async () => {
    const newer = { ...LIBRARY, version: ITERATIVE_LIBRARY_VERSION + 1 };
    const { section, calls } = harness({ iterative: newer });
    assert.equal(await section.saveCheck(CHECK), false);
    assert.equal(calls.updates.length, 0);
  });
});

describe('the iterative library section: the other writes keep statuses and every-session effects (#3016 QE)', () => {
  const KEYS = {
    statuses: [{ id: 'molten', label: 'Molten', maxStacks: 3 }],
    everySession: [
      {
        id: 'cool',
        when: { combine: 'all' },
        target: { kind: 'counter', counterId: 'heat' },
        op: 'subtract',
        amount: '1',
      },
    ],
  };

  it('saveAction and saveCheck write both keys back deep-equal', async () => {
    const { section, calls } = harness({ iterative: { ...LIBRARY, ...KEYS } });
    await section.saveAction({ ...structuredClone(LIBRARY.actions[0]), label: 'Stoke up' });
    await section.saveCheck({ enabled: false, landingOutcomeId: 'hit' });
    assert.equal(calls.updates.length, 2);
    for (const [, patch] of calls.updates) {
      assert.deepEqual(patch.iterative.statuses, KEYS.statuses, 'statuses');
      assert.deepEqual(patch.iterative.everySession, KEYS.everySession, 'everySession');
    }
  });
});

describe('the iterative library section: Statuses (#3089)', () => {
  const WITH_STATUSES = {
    ...LIBRARY,
    statuses: [
      { id: 'roaring', label: 'Roaring', maxStacks: 1 },
      { id: 'veneration', label: 'Veneration', description: 'Blessed.', maxStacks: 2 },
    ],
  };

  it('adds a status under a unique placeholder name with one stack, and answers its id', async () => {
    const { section, calls } = harness();
    assert.equal(await section.addStatus(), 'newStatus');
    assert.equal(await section.addStatus(), 'newStatus2');
    assert.deepEqual(lastWrite(calls).statuses, [
      { id: 'newStatus', label: 'New status', maxStacks: 1 },
      { id: 'newStatus2', label: 'New status 2', maxStacks: 1 },
    ]);
  });

  it('refuses a duplicate or empty name, and writes nothing', async () => {
    const { section, calls } = harness({ iterative: WITH_STATUSES });
    assert.equal(await section.updateStatus('roaring', { label: ' veneration ' }), false);
    assert.equal(await section.updateStatus('roaring', { label: ' '.repeat(3) }), false);
    assert.deepEqual(calls.updates, [], 'commit is never reached');
    assert.equal(calls.refreshes, 0);
  });

  it('writes the name, the description and the stacks, and forwards the whole library', async () => {
    const { section, calls } = harness({ iterative: WITH_STATUSES });
    assert.equal(await section.updateStatus('roaring', { label: ' Blazing ', maxStacks: 3 }), true);
    assert.equal(await section.updateStatus('veneration', { description: '' }), true);
    assert.equal(calls.updates.length, 2);
    assert.deepEqual(calls.updates[0], [
      'sys',
      {
        iterative: {
          ...WITH_STATUSES,
          statuses: [{ id: 'roaring', label: 'Blazing', maxStacks: 3 }, WITH_STATUSES.statuses[1]],
        },
      },
    ]);
    assert.equal(Object.hasOwn(lastWrite(calls).statuses[1], 'description'), false);
  });

  it('refuses stacks that are not a positive integer', async () => {
    const { section, calls } = harness({ iterative: WITH_STATUSES });
    for (const maxStacks of [0, -1, 1.5, '2', null]) {
      assert.equal(await section.updateStatus('roaring', { maxStacks }), false, String(maxStacks));
    }
    assert.deepEqual(calls.updates, []);
  });

  it('reorders and deletes, refusing an unknown id or index', async () => {
    const { section, calls } = harness({ iterative: WITH_STATUSES });
    assert.equal(await section.reorderStatuses(0, 1), true);
    assert.deepEqual(
      lastWrite(calls).statuses.map((entry) => entry.id),
      ['veneration', 'roaring']
    );
    assert.equal(await section.reorderStatuses(0, 5), false);
    assert.equal(await section.deleteStatus('ghost'), false);
    assert.equal(await section.deleteStatus('veneration'), true);
    assert.deepEqual(
      lastWrite(calls).statuses.map((entry) => entry.id),
      ['roaring']
    );
  });

  it('refuses to write a statuses list held as authored that is not an array', async () => {
    const { section, calls } = harness({ iterative: { ...LIBRARY, statuses: 'kept' } });
    assert.equal(await section.addStatus(), false);
    assert.equal(await section.deleteStatus('x'), false);
    assert.deepEqual(calls.updates, []);
  });
});

describe('the iterative library section: Every session (#3089)', () => {
  const WITH_EFFECTS = {
    ...LIBRARY,
    everySession: [
      {
        id: 'cool',
        when: { combine: 'all' },
        target: { kind: 'counter', counterId: 'heat' },
        op: 'subtract',
        amount: '1',
      },
    ],
  };

  it('adds a decrement of the first counter, with an id from the kind', async () => {
    const { section, calls } = harness();
    assert.equal(await section.addEverySession(), 'everySession');
    assert.equal(await section.addEverySession(), 'everySession2');
    assert.deepEqual(lastWrite(calls).everySession[0], {
      id: 'everySession',
      target: { kind: 'counter', counterId: 'iron' },
      op: 'subtract',
      amount: '1',
      when: { combine: 'all' },
    });
  });

  it('refuses to add one while the library has no counter', async () => {
    const { section, calls } = harness({ iterative: { ...LIBRARY, counters: [] } });
    assert.equal(await section.addEverySession(), false);
    assert.deepEqual(calls.updates, []);
  });

  it('writes an op, a target, an amount, a description and its rules, dropping an empty description', async () => {
    const { section, calls } = harness({ iterative: WITH_EFFECTS });
    const when = {
      combine: 'any',
      rules: [{ source: 'status', op: 'notIn', statusIds: ['roaring'] }],
    };
    assert.equal(
      await section.updateEverySession('cool', {
        op: 'set',
        target: { kind: 'counter', counterId: 'iron' },
        amount: '0',
        description: 'The piece cools.',
        when,
      }),
      true
    );
    assert.deepEqual(lastWrite(calls).everySession[0], {
      id: 'cool',
      when,
      target: { kind: 'counter', counterId: 'iron' },
      op: 'set',
      amount: '0',
      description: 'The piece cools.',
    });
    assert.equal(await section.updateEverySession('cool', { description: '' }), true);
    assert.equal(Object.hasOwn(lastWrite(calls).everySession[0], 'description'), false);
    assert.equal(await section.updateEverySession('ghost', { op: 'add' }), false);
  });

  it('reorders and deletes without a confirm', async () => {
    const { section, calls } = harness({ iterative: WITH_EFFECTS });
    await section.addEverySession();
    assert.equal(await section.reorderEverySession(1, 0), true);
    assert.deepEqual(
      lastWrite(calls).everySession.map((entry) => entry.id),
      ['everySession', 'cool']
    );
    assert.equal(await section.deleteEverySession('everySession'), true);
    assert.deepEqual(
      lastWrite(calls).everySession.map((entry) => entry.id),
      ['cool']
    );
  });
});

describe('the iterative library section: Action Adjustments (#3088)', () => {
  const halve = {
    id: 'halve',
    name: 'Halve',
    op: 'multiply',
    target: 'cost',
    counterId: 'heat',
    from: { kind: 'all' },
    amount: '0.5',
    when: { combine: 'all', rules: [] },
  };
  const WITH_MODIFIERS = { ...LIBRARY, actionAdjustments: [halve] };

  it('adds an unnamed Action Adjustment that changes nothing until edited, with an id from the kind', async () => {
    const { section, calls } = harness();
    assert.equal(await section.addActionAdjustment(), 'actionAdjustment');
    assert.equal(await section.addActionAdjustment(), 'actionAdjustment2');
    assert.deepEqual(lastWrite(calls).actionAdjustments[0], {
      id: 'actionAdjustment',
      name: '',
      op: 'add',
      target: 'cost',
      counterId: null,
      from: { kind: 'all' },
      amount: '0',
      when: { combine: 'all', rules: [] },
    });
  });

  it('writes every key, forwarding the whole library and keeping the id', async () => {
    const { section, calls } = harness({ iterative: WITH_MODIFIERS });
    const when = {
      combine: 'any',
      rules: [{ source: 'counter', counterId: 'iron', op: '>=', value: 2 }],
    };
    const patch = {
      name: ' Steady hands ',
      op: 'subtract',
      target: 'increase',
      counterId: 'iron',
      from: { kind: 'action', actionId: 'stoke' },
      amount: '1 + @recipe.quality',
      when,
    };
    assert.equal(await section.updateActionAdjustment('halve', patch), true);
    assert.deepEqual(calls.updates[0], [
      'sys',
      {
        iterative: {
          ...WITH_MODIFIERS,
          actionAdjustments: [{ ...patch, id: 'halve', name: 'Steady hands' }],
        },
      },
    ]);
    assert.equal(
      await section.updateActionAdjustment('halve', {
        from: { kind: 'category', category: ' Fire ' },
      }),
      true
    );
    assert.deepEqual(lastWrite(calls).actionAdjustments[0].from, {
      kind: 'category',
      category: 'Fire',
    });
  });

  it('writes every counter as null, and refuses a counter the library lacks such as "any"', async () => {
    const { section, calls } = harness({ iterative: WITH_MODIFIERS });
    assert.equal(await section.updateActionAdjustment('halve', { counterId: null }), true);
    assert.equal(lastWrite(calls).actionAdjustments[0].counterId, null);
    for (const counterId of ['any', 'ghost', '', undefined]) {
      assert.equal(
        await section.updateActionAdjustment('halve', { counterId }),
        false,
        String(counterId)
      );
    }
    assert.equal(calls.updates.length, 1, 'no refused value reaches commit');
  });

  it('refuses a value outside its enum, an unknown action, a blank category or a bad While', async () => {
    const { section, calls } = harness({ iterative: WITH_MODIFIERS });
    const refused = [
      { op: 'divide' },
      { target: 'set' },
      { from: { kind: 'action', actionId: 'ghost' } },
      { from: { kind: 'category', category: '  ' } },
      { from: { kind: 'everything' } },
      { amount: 2 },
      { when: { combine: 'some', rules: [] } },
      { when: { combine: 'all' } },
    ];
    for (const patch of refused) {
      assert.equal(
        await section.updateActionAdjustment('halve', patch),
        false,
        JSON.stringify(patch)
      );
    }
    assert.equal(await section.updateActionAdjustment('ghost', { name: 'x' }), false);
    assert.deepEqual(calls.updates, []);
  });

  it('reorders and deletes, and refuses a list held as authored', async () => {
    const { section, calls } = harness({ iterative: WITH_MODIFIERS });
    await section.addActionAdjustment();
    assert.equal(await section.reorderActionAdjustments(1, 0), true);
    assert.deepEqual(
      lastWrite(calls).actionAdjustments.map((entry) => entry.id),
      ['actionAdjustment', 'halve']
    );
    assert.equal(await section.deleteActionAdjustment('halve'), true);
    assert.deepEqual(
      lastWrite(calls).actionAdjustments.map((entry) => entry.id),
      ['actionAdjustment']
    );
    const kept = harness({ iterative: { ...LIBRARY, actionAdjustments: 'kept' } });
    assert.equal(await kept.section.addActionAdjustment(), false);
    assert.deepEqual(kept.calls.updates, []);
  });
});

describe('the iterative library section: Recipe values (#3088)', () => {
  const WITH_VALUES = {
    ...LIBRARY,
    recipeValues: [
      { id: 'quality', label: 'Quality', defaultValue: 2 },
      { id: 'heatCap', label: 'Heat cap', defaultValue: 10 },
    ],
  };

  it('adds a value under a unique placeholder name defaulting to 0, and answers its id', async () => {
    const { section, calls } = harness();
    assert.equal(await section.addRecipeValue(), 'newValue');
    assert.equal(await section.addRecipeValue(), 'newValue2');
    assert.deepEqual(lastWrite(calls).recipeValues, [
      { id: 'newValue', label: 'New value', defaultValue: 0 },
      { id: 'newValue2', label: 'New value 2', defaultValue: 0 },
    ]);
  });

  it('writes the name and the default, keeping the id, and refuses a bad name or default', async () => {
    const { section, calls } = harness({ iterative: WITH_VALUES });
    assert.equal(
      await section.updateRecipeValue('quality', { label: ' Finish ', defaultValue: -1.5 }),
      true
    );
    assert.deepEqual(lastWrite(calls).recipeValues[0], {
      id: 'quality',
      label: 'Finish',
      defaultValue: -1.5,
    });
    for (const patch of [
      { label: 'heat cap' },
      { label: ' ' },
      { defaultValue: null },
      { defaultValue: Number('not a number') },
      { defaultValue: '3' },
    ]) {
      assert.equal(await section.updateRecipeValue('quality', patch), false, JSON.stringify(patch));
    }
    assert.equal(calls.updates.length, 1);
  });

  it('reorders and deletes, and refuses a list held as authored', async () => {
    const { section, calls } = harness({ iterative: WITH_VALUES });
    assert.equal(await section.reorderRecipeValues(0, 1), true);
    assert.deepEqual(
      lastWrite(calls).recipeValues.map((entry) => entry.id),
      ['heatCap', 'quality']
    );
    assert.equal(await section.deleteRecipeValue('quality'), true);
    assert.deepEqual(
      lastWrite(calls).recipeValues.map((entry) => entry.id),
      ['heatCap']
    );
    const kept = harness({ iterative: { ...LIBRARY, recipeValues: {} } });
    assert.equal(await kept.section.addRecipeValue(), false);
  });
});
