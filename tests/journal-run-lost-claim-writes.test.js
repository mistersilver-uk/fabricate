/**
 * A command whose claim another GM released while its handler ran: it writes no Run Authority
 * state and deletes nothing, so the other GM's reconciliation and its audit entry stand.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { JOURNAL_RUN_CLAIM_PAGE_ID } from '../src/systems/journalRunAuthority.js';

import { foundryAuthorityFixture } from './helpers/foundryAuthorityFixture.js';

const command = (requestId) => ({ requestId, senderId: 'gm', sessionId: 'session' });

async function bootedLedger() {
  let ids = 0;
  const authority = foundryAuthorityFixture({ randomUUID: () => `uuid-${++ids}` });
  assert.equal((await authority.bootstrapRecovery()).success, true);
  return { authority, ledger: authority.journal[0] };
}

/**
 * What another GM's reconciliation leaves: the request `reconciled`, one audit entry, and the
 * claim page deleted on the server and, unless `staleLocally`, in this browser's copy too.
 */
function reconcileElsewhere(ledger, requestId, { staleLocally = false } = {}) {
  const state = ledger.flags.fabricate.journalRunAuthorityState;
  const claimId = state.requests[requestId].claimId ?? 'claim';
  state.requests[requestId] = { ...state.requests[requestId], status: 'reconciled', claimId: null };
  state.reconciliations = [{ claimId, requestId, disposition: 'reconciled', at: 1 }];
  ledger.serverPages.delete(JOURNAL_RUN_CLAIM_PAGE_ID);
  if (!staleLocally) ledger.pages.delete(JOURNAL_RUN_CLAIM_PAGE_ID);
  return ledger.updates.length;
}

/** Another GM's live claim on the fixed page, in the server copy and this browser's alike. */
function seatForeignClaim(ledger) {
  const flags = { journalRunClaimId: 'claim-other', journalRunRequestId: 'other' };
  const page = { id: JOURNAL_RUN_CLAIM_PAGE_ID, getFlag: (_scope, key) => flags[key] };
  ledger.serverPages.set(page.id, page);
  ledger.pages.set(page.id, page);
}

const UNCERTAIN = Object.freeze({ success: false, reason: 'uncertain', recoveryRequired: true });

/** Run `requestId`, whose handler answers `answer` after another GM reconciled it. */
async function runReconciledElsewhere(answer, options = {}) {
  const { authority, ledger } = await bootedLedger();
  let writes = null;
  const reply = await authority.run(command('r1'), async () => {
    writes = reconcileElsewhere(ledger, 'r1', options);
    return structuredClone(answer);
  });
  return { authority, ledger, reply, written: ledger.updates.length - writes };
}

function assertReconciliationStands(ledger) {
  const { requests, reconciliations } = ledger.state;
  assert.deepEqual([requests.r1.status, reconciliations.length], ['reconciled', 1]);
}

describe('a holder whose claim another GM released', () => {
  it('writes nothing when its handler asks for recovery', async () => {
    const { ledger, reply, written } = await runReconciledElsewhere(UNCERTAIN);
    assert.deepEqual(reply, UNCERTAIN, 'the caller is answered as before');
    assert.equal(written, 0);
    assertReconciliationStands(ledger);
  });

  it('asks the server before a recovery write its local copy would allow', async () => {
    const { ledger, written } = await runReconciledElsewhere(UNCERTAIN, { staleLocally: true });
    assert.equal(written, 0);
    assertReconciliationStands(ledger);
  });

  it('writes nothing for a success once its local copy shows the page gone', async () => {
    const { ledger, reply, written } = await runReconciledElsewhere({ success: true });
    assert.deepEqual(reply, { success: true });
    assert.equal(written, 0);
    assertReconciliationStands(ledger);
  });

  it('keeps the audit entry when a stale local page lets a settled write through', async () => {
    // The stated limit: the request reads `settled` again, and both statuses are finished.
    const { ledger, written } = await runReconciledElsewhere(
      { success: true },
      { staleLocally: true }
    );
    assert.equal(written, 1);
    assert.equal(ledger.state.reconciliations.length, 1);
  });

  it('writes nothing for a persist the handler makes after the release', async () => {
    const { authority, ledger } = await bootedLedger();
    let written = null;
    await authority.run(command('r1'), async ({ persist }) => {
      const writes = reconcileElsewhere(ledger, 'r1');
      await persist();
      written = ledger.updates.length - writes;
      return { success: true };
    });
    assert.equal(written, 0);
    assertReconciliationStands(ledger);
  });

  it('publishes what the ledger then shows, not recovery required', async () => {
    const { authority } = await runReconciledElsewhere(UNCERTAIN);
    assert.deepEqual(authority.availability(), { available: true, reason: null });
  });

  it('still writes the audit entry of its own reconciliation', async () => {
    const { authority, ledger } = await bootedLedger();
    await authority.run(command('r1'), async () => structuredClone(UNCERTAIN));
    const { claimId } = ledger.state.requests.r1;
    const answer = await authority.reconcile({ claimId, disposition: 'reconciled' });
    assert.equal(answer.success, true);
    assert.deepEqual(
      ledger.state.reconciliations.map((entry) => entry.requestId),
      ['r1']
    );
  });

  it('refuses as claim-held, running nothing, when the page is taken before its first write', async () => {
    let ids = 0;
    let taken = null;
    let handled = false;
    const authority = foundryAuthorityFixture(
      { randomUUID: () => `uuid-${++ids}` },
      {
        // Progress is reported once the claim is acquired, before the first `processing` write.
        onProgress: () => {
          if (taken !== null) return;
          const [ledger] = authority.journal;
          ledger.serverPages.delete(JOURNAL_RUN_CLAIM_PAGE_ID);
          ledger.pages.delete(JOURNAL_RUN_CLAIM_PAGE_ID);
          seatForeignClaim(ledger);
          taken = ledger.updates.length;
        },
      }
    );
    assert.equal((await authority.bootstrapRecovery()).success, true);
    const reply = await authority.run(command('r1'), async () => {
      handled = true;
      return { success: true };
    });
    assert.deepEqual([reply.reason, handled], ['claim-held', false]);
    assert.equal(authority.journal[0].updates.length, taken, 'no write follows');
  });
});
