/**
 * One release of a claim is in flight in a browser, up to a bound: a release that starts while
 * another of the same claim runs waits for it, then asks the server again, so a GM's release that
 * wakes the availability refresh deletes the claim page once and no caller's answer changes.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS,
  createJournalRunAuthority,
} from '../src/systems/journalRunAuthority.js';
import { createFoundryClaimRelease } from '../src/systems/journalRunClaimRelease.js';
import { JOURNAL_RUN_CLAIM_PAGE_ID } from '../src/systems/journalRunHeldClaim.js';

const tick = () => new Promise((resolve) => setImmediate(resolve));
const ticks = async (count) => {
  for (let turn = 0; turn < count; turn += 1) await tick();
};
const never = () => new Promise(() => {});
const WAIT_MS = 50;

/**
 * A ledger as one browser and the server see it. A delete reaches the server after a few turns,
 * and one that finds the page gone is refused, as Foundry refuses it with an error notice.
 * `faults` lists what the next deletes and reads do instead: hang, or fail with the page kept.
 */
function foundryLedger(claimId) {
  const page = (id) => ({ id: JOURNAL_RUN_CLAIM_PAGE_ID, getFlag: () => id });
  const server = { claimId };
  const local = new Map([[JOURNAL_RUN_CLAIM_PAGE_ID, page(claimId)]]);
  const deletes = { sent: 0, refused: 0 };
  const faults = { deletes: [], reads: [] };
  const entry = {
    id: 'ledger',
    pages: { get: (id) => local.get(id) ?? null },
    async deleteEmbeddedDocuments(_type, [id]) {
      deletes.sent += 1;
      const fault = faults.deletes.shift();
      if (fault === 'hang') await never();
      await ticks(4);
      if (fault === 'fail') throw new Error('The server lost the request.');
      if (!server.claimId) {
        deletes.refused += 1;
        throw new Error(`JournalEntryPage "${id}" does not exist!`);
      }
      const removed = local.get(id);
      server.claimId = null;
      local.delete(id);
      return [removed];
    },
  };
  const readServerClaim = async () => {
    if (faults.reads.shift() === 'hang') await never();
    await tick();
    return server.claimId ? { present: true, claimId: server.claimId } : { present: false };
  };
  /** Another claim taken on the server and seen here, as a fresh acquire leaves it. */
  const reclaim = (id) => {
    server.claimId = id;
    local.set(JOURNAL_RUN_CLAIM_PAGE_ID, page(id));
  };
  return { entry, server, deletes, faults, readServerClaim, reclaim };
}

describe('one release per claim in a browser', () => {
  it("deletes a GM's released claim once when its state write wakes the refresh", async () => {
    const ledger = foundryLedger('claim-1');
    const gm = { id: 'gm', isGM: true };
    const at = 1000 + JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1;
    let state = {
      version: 1,
      requests: { r: { kind: 'command', status: 'recoveryRequired', claimId: 'claim-1' } },
      prepareTokens: {},
      reconciliations: [],
    };
    const refreshes = [];
    const authority = createJournalRunAuthority({
      currentUser: () => gm,
      activeGM: () => gm,
      listLedgers: async () => [ledger.entry],
      listLedgerRecords: async () => [{ id: 'ledger', createdTime: 1 }],
      readState: async () => structuredClone(state),
      writeState: async (_entry, next) => {
        state = structuredClone(next);
        // Foundry's `updateJournalEntry` for the ledger wakes the availability refresh.
        refreshes.push(authority.refreshAvailability());
      },
      createClaim: async () => null,
      readClaim: async () =>
        ledger.entry.pages.get(JOURNAL_RUN_CLAIM_PAGE_ID)
          ? { claimId: ledger.server.claimId, requestId: 'r', acquiredAt: 1000 }
          : null,
      deleteClaim: createFoundryClaimRelease(ledger.readServerClaim),
      reconstructExecutions: async () => ({ success: true }),
      randomId: () => 'id',
      now: () => at,
    });

    const answer = await authority.reconcile({ claimId: 'claim-1', disposition: 'reconciled' });
    await Promise.all(refreshes);
    assert.deepEqual([answer.success, answer.disposition], [true, 'reconciled']);
    assert.equal(refreshes.length, 1, 'the write woke one refresh');
    assert.deepEqual(ledger.deletes, { sent: 1, refused: 0 });
    assert.equal(authority.availability().available, true);
  });

  it('answers every overlapping caller as the server stands, sending one delete', async () => {
    const ledger = foundryLedger('claim-1');
    const release = createFoundryClaimRelease(ledger.readServerClaim);
    const confirmed = await ledger.readServerClaim();
    const answers = await Promise.all([
      release(ledger.entry, 'claim-1'),
      release(ledger.entry, 'claim-1', confirmed),
      release(ledger.entry, 'claim-1', undefined, { origin: 'companionRecovery' }),
    ]);
    assert.deepEqual(answers, [true, true, true]);
    assert.deepEqual(ledger.deletes, { sent: 1, refused: 0 });
  });

  it('never deletes a fresh claim on an older claim’s behalf', async () => {
    const ledger = foundryLedger('claim-1');
    const release = createFoundryClaimRelease(ledger.readServerClaim);
    const first = release(ledger.entry, 'claim-1');
    const second = release(ledger.entry, 'claim-1');
    await first;
    ledger.reclaim('claim-2');
    assert.deepEqual([await first, await second], [true, false]);
    assert.equal(ledger.server.claimId, 'claim-2');
    assert.deepEqual(ledger.deletes, { sent: 1, refused: 0 });
  });

  it('runs releases of different claims or ledgers on their own', async () => {
    const one = foundryLedger('claim-1');
    const two = foundryLedger('claim-1');
    two.entry.id = 'other-ledger';
    const release = createFoundryClaimRelease(async (ledgerId) =>
      (ledgerId === 'ledger' ? one : two).readServerClaim()
    );
    const pending = [
      release(one.entry, 'claim-1'),
      release(two.entry, 'claim-1'),
      release(one.entry, 'claim-9'),
    ];
    for (let turn = 0; turn < 3; turn += 1) await tick();
    assert.deepEqual([one.deletes.sent, two.deletes.sent], [1, 1], 'both deletes are in flight');
    assert.deepEqual(await Promise.all(pending), [true, true, false]);
    assert.deepEqual([one.deletes.sent, two.deletes.sent], [1, 1]);
  });

  it('retries after a failed release, giving the later caller its own answer', async () => {
    const ledger = foundryLedger('claim-1');
    ledger.faults.deletes.push('fail');
    const release = createFoundryClaimRelease(ledger.readServerClaim);
    const answers = await Promise.all([
      release(ledger.entry, 'claim-1'),
      release(ledger.entry, 'claim-1'),
    ]);
    assert.deepEqual(answers, [false, true]);
    assert.deepEqual(ledger.deletes, { sent: 2, refused: 0 });
    assert.equal(ledger.server.claimId, null);
  });
});

describe('a release that never settles', () => {
  for (const fault of ['deletes', 'reads']) {
    it(`stops holding later releases once the bound passes (${fault})`, async (t) => {
      t.mock.timers.enable({ apis: ['setTimeout'] });
      const ledger = foundryLedger('claim-1');
      ledger.faults[fault].push('hang');
      const release = createFoundryClaimRelease(ledger.readServerClaim, { waitMs: WAIT_MS });
      void release(ledger.entry, 'claim-1');
      let answer = null;
      const later = release(ledger.entry, 'claim-1').then((value) => (answer = value));
      await ticks(10);
      assert.equal(answer, null, 'the later release waits its turn');
      t.mock.timers.tick(WAIT_MS - 1);
      await ticks(10);
      assert.equal(answer, null, 'and keeps waiting until the bound');
      t.mock.timers.tick(1);
      await later;
      assert.equal(answer, true);
      assert.equal(ledger.server.claimId, null);
      // The key is free: the next release reads the server at once.
      assert.equal(await release(ledger.entry, 'claim-1'), true);
      assert.equal(ledger.deletes.sent, fault === 'deletes' ? 2 : 1);
    });
  }

  it('makes a third caller wait one bound, not one per hung release before it', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const ledger = foundryLedger('claim-1');
    ledger.faults.deletes.push('hang', 'hang');
    const release = createFoundryClaimRelease(ledger.readServerClaim, { waitMs: WAIT_MS });
    void release(ledger.entry, 'claim-1');
    void release(ledger.entry, 'claim-1');
    const third = release(ledger.entry, 'claim-1');
    await ticks(10);
    t.mock.timers.tick(WAIT_MS);
    assert.equal(await third, true);
    assert.equal(ledger.server.claimId, null);
  });
});
