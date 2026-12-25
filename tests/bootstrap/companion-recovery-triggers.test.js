/**
 * The companion recovery check's triggers on the real boot: each event the availability refresh
 * hears about the Run Authority ledger or its pages, the bootstrap closure whether it resolves or
 * rejects, and an operation page update whose expanded changes carry the record, as each version's
 * write produces them. None is awaited, and none lets a failing check escape its hook.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { setConsumerRegistrationWake } from '../../src/bootstrap/companionOperationFacade.js';
import { forcedReplacementEntry } from '../../src/config/flags.js';
import { COMPANION_OPERATION_RECORD_FLAG } from '../../src/systems/companionOperationStore.js';
import { JOURNAL_RUN_CLAIM_PAGE_ID } from '../../src/systems/journalRunAuthority.js';
import { withFabricateLifecycleReplay } from '../helpers/extension-composition-harness.js';
import { installForcedReplacement } from '../helpers/forcedDeletion.js';
import { expandObject } from '../helpers/foundryExpandObject.js';

const handlers = (event) =>
  [...globalThis.Hooks.registrations.values()]
    .filter((entry) => entry.event === event)
    .map(({ handler }) => handler);
const nextTask = () => new Promise((resolve) => setImmediate(resolve));

/** The changes a record transition hands the hook: V14's with the operator, else V13's. */
function replacementChanges(v14) {
  const restore = v14 ? installForcedReplacement() : () => {};
  try {
    const entry = forcedReplacementEntry('flags.fabricate', 'companionOperationRecord', {});
    return expandObject(Object.fromEntries([entry]));
  } finally {
    restore();
  }
}

test(
  'the recovery check runs on each ledger event, after the bootstrap closure, and on record updates',
  { timeout: 300_000 },
  async (t) => {
    const errors = t.mock.method(console, 'error', () => {});
    await withFabricateLifecycleReplay(async ({ world, ready }) => {
      await ready();
      const { fabricate } = world;
      const composed = Object.getOwnPropertyDescriptor(fabricate, 'companionOperations');
      let checks = 0;
      let answer = () => Promise.resolve();
      const field = { configurable: true, writable: true };
      const recover = () => {
        checks += 1;
        return answer();
      };
      Object.defineProperty(fabricate, 'companionOperations', { ...field, value: { recover } });
      const commands = fabricate.journalRunCommands;
      const bootstrap = commands.bootstrapJournalRunAuthority;
      let booted = () => Promise.resolve();
      commands.bootstrapJournalRunAuthority = () => booted();
      const count = async (fire) => {
        const before = checks;
        fire();
        await nextTask();
        return checks - before;
      };
      try {
        const ledgerEvents = [
          'createJournalEntry',
          'updateJournalEntry',
          'deleteJournalEntry',
          'createJournalEntryPage',
          'deleteJournalEntryPage',
        ];
        const refresh = handlers('deleteJournalEntry').find((handler) =>
          ledgerEvents.every((event) => handlers(event).includes(handler))
        );
        const ledger = { getFlag: (_scope, key) => key === 'journalRunAuthorityLedger' };
        assert.equal(await count(() => refresh(ledger, {}, 'user-lab-gm')), 1);
        assert.equal(await count(() => refresh({ parent: ledger }, {}, 'user-lab-gm')), 1);
        assert.equal(await count(() => refresh({ parent: {} }, {}, 'user-lab-gm')), 0);
        const [onDelete] = handlers('deleteJournalEntry');
        assert.equal(await count(() => onDelete(ledger, {}, 'user-lab-gm')), 1, 'an extra ledger');

        const [onPage] = handlers('updateJournalEntryPage').slice(-1);
        const archive = expandObject({ [COMPANION_OPERATION_RECORD_FLAG]: {} });
        const v13 = replacementChanges(false);
        assert.ok(Object.hasOwn(v13.flags.fabricate, '==companionOperationRecord'));
        for (const changes of [archive, v13, replacementChanges(true)]) {
          assert.equal(await count(() => onPage({}, changes)), 1);
        }
        assert.equal(await count(() => onPage({}, { name: 'renamed' })), 0, 'no record, no check');

        const [onUser] = handlers('updateUser');
        const user = globalThis.game.user;
        assert.equal(await count(() => onUser(user, { active: true }, {}, user.id)), 1);
        booted = () => Promise.reject(new Error('bootstrap failed'));
        assert.equal(await count(() => onUser(user, { active: true }, {}, user.id)), 1);

        answer = () => Promise.reject(new Error('recovery failed'));
        assert.equal(await count(() => refresh(ledger, {}, 'user-lab-gm')), 1);
        answer = () => {
          throw new Error('recovery threw');
        };
        assert.equal(await count(() => refresh(ledger, {}, 'user-lab-gm')), 1);
        assert.ok(errors.mock.callCount() >= 2, 'each failure is logged, never unhandled');
      } finally {
        commands.bootstrapJournalRunAuthority = bootstrap;
        if (composed) Object.defineProperty(fabricate, 'companionOperations', composed);
      }
    });
  }
);

test(
  'a registration wakes one check only after the ready check, and GM clients hear each record change',
  { timeout: 300_000 },
  async (t) => {
    setConsumerRegistrationWake(null);
    const errors = t.mock.method(console, 'error', () => {});
    await withFabricateLifecycleReplay(async ({ world, init, ready }) => {
      await init();
      const { fabricate } = world;
      let checks = 0;
      const service = {
        recover: async () => {
          checks += 1;
        },
      };
      // Every check reaches the counter, the composed service never replacing it.
      const field = { configurable: true, get: () => service, set: () => {} };
      Object.defineProperty(fabricate, 'companionOperations', field);
      t.mock.method(globalThis.game.modules, 'get', () => ({ active: true }));
      const handler = (name) => ({
        module: 'woken',
        handler: name,
        version: 1,
        validate: () => true,
        apply: () => null,
        probe: () => null,
      });
      const readying = ready();
      await fabricate.registerConsumerEffectHandler(handler('early'));
      await readying;
      await nextTask();
      assert.equal(checks, 1, 'a registration before the ready check wakes nothing');
      await fabricate.registerConsumerEffectHandler(handler('late'));
      await nextTask();
      assert.equal(checks, 2, 'one check per new registration after it');

      const heard = [];
      t.mock.method(globalThis.Hooks, 'callAll', (name, payload) => {
        if (name === 'fabricate.companion.operationChanged') heard.push(payload.operationId);
      });
      const ledger = { getFlag: (_scope, key) => key === 'journalRunAuthorityLedger' };
      const page = (id, parent = ledger) => ({ id, parent });
      const [onCreate] = handlers('createJournalEntryPage').slice(-1);
      const [onUpdate] = handlers('updateJournalEntryPage').slice(-1);
      const record = expandObject({ [COMPANION_OPERATION_RECORD_FLAG]: {} });
      onCreate({ ...page('CreatedOperatio1'), ...record });
      for (const changes of [replacementChanges(false), replacementChanges(true)]) {
        onUpdate(page('UpdatedOperatio1'), changes, {}, 'another-gm');
      }
      onUpdate(page(JOURNAL_RUN_CLAIM_PAGE_ID), record);
      onUpdate(page('RenamedOperatio1'), { name: 'renamed' });
      onUpdate(page('ElsewhereOpera01', {}), record);
      const { user } = globalThis.game;
      globalThis.game.user = { ...user, isGM: false };
      onUpdate(page('PlayerOperation1'), record);
      globalThis.game.user = user;
      assert.deepEqual(heard, ['CreatedOperatio1', 'UpdatedOperatio1', 'UpdatedOperatio1']);
      const hostile = Object.defineProperty({ id: 'HostileOperati01' }, 'parent', {
        get: () => assert.fail('a getter'),
      });
      assert.doesNotThrow(() => onUpdate(hostile, record));
      assert.doesNotThrow(() => onCreate(hostile));
      assert.equal(errors.mock.callCount(), 2, 'each failure is logged');
    });
  }
);
