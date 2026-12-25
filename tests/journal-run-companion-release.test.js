/**
 * The Run Authority side of a companion recovery release: a reconciliation marked
 * `companionRecovery` releases only a companion operation's claim whose request settled
 * `recoveryRequired`, logs its origin, and retention removes the `reconciled` request it leaves.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS,
  createJournalRunAuthority,
} from '../src/systems/journalRunAuthority.js';
import { createFoundryClaimRelease } from '../src/systems/journalRunClaimRelease.js';
import { createJournalExecutionReconstructor } from '../src/systems/journalRunCommands.js';
import {
  JOURNAL_RUN_REQUEST_RETENTION_MS,
  pruneJournalRunAuthorityState,
} from '../src/systems/journalRunLedgerRetention.js';

import { bareScope } from './helpers/sharedAuthorityWorld.js';

const ORIGIN = { origin: 'companionRecovery' };

/**
 * A real authority, one browser of the elected GM `gmId` at time `at`, over an in-memory ledger
 * whose claim is `ledger.claim`; pass another's `ledger` for a second browser over the same one.
 */
function ledgerAuthority(reconstructExecutions = async () => ({ success: true }), options = {}) {
  const { gmId = 'gm', at = 1000 } = options;
  const gm = { id: gmId, isGM: true };
  const state = { version: 1, requests: {}, prepareTokens: {}, reconciliations: [] };
  const ledger = options.ledger ?? { id: 'ledger', state, claim: null };
  let sequence = 0;
  const authority = createJournalRunAuthority({
    currentUser: () => gm,
    activeGM: () => gm,
    listLedgers: async () => [ledger],
    listLedgerRecords: async () => [{ id: 'ledger', createdTime: 1 }],
    readState: async () => structuredClone(ledger.state),
    writeState: async (_entry, next) => {
      ledger.state = structuredClone(next);
    },
    createClaim: async (_entry, source) => {
      if (ledger.claim) throw new Error('claim-held');
      ledger.claim = structuredClone(source);
      return ledger.claim;
    },
    readClaim: async () => ledger.claim,
    deleteClaim: async (_entry, claimId, _confirmed, extra) => {
      if (ledger.claim?.claimId !== claimId) return false;
      ledger.releasedFor = extra?.origin;
      ledger.claim = null;
      return true;
    },
    reconstructExecutions,
    randomId: () => `${gmId}-${at}-${++sequence}`,
    now: () => at,
  });
  return { authority, ledger };
}

/** Retain the claim through a run whose handler returned `recoveryRequired`. */
async function retain(authority, request) {
  const response = { success: false, reason: 'claim-lost', recoveryRequired: true };
  await authority.run({ senderId: 'gm', sessionId: 's', ...request }, async () => response);
}

describe('a companion recovery release through reconciliation', () => {
  it("releases a companion operation's retained claim and logs its origin", async () => {
    const { authority, ledger } = ledgerAuthority();
    await retain(authority, { requestId: 'request-1', operationId: 'Operation000001' });
    const { claimId } = ledger.claim;

    const answer = await authority.reconcile({ claimId, disposition: 'reconciled' }, ORIGIN);
    assert.equal(answer.success, true);
    assert.equal(ledger.claim, null);
    assert.equal(ledger.state.requests['request-1'].status, 'reconciled');
    const [entry] = ledger.state.reconciliations;
    assert.deepEqual(
      [entry.origin, entry.claimId, entry.requestId],
      [ORIGIN.origin, claimId, 'request-1']
    );
    assert.equal(authority.availability().available, true);
    assert.equal(ledger.releasedFor, ORIGIN.origin, 'the delete knows it is automatic');
  });

  const companion = { kind: 'command', operationId: 'Operation000001' };
  const others = [
    ['a Journal run', { kind: 'command', operationId: 'r', status: 'recoveryRequired' }],
    ['a boot recovery', { kind: 'bootRecovery', operationId: null, status: 'recoveryRequired' }],
    ['a companion run still processing', { ...companion, status: 'processing' }],
    [
      'a request that names another claim',
      { ...companion, status: 'recoveryRequired', claimId: 'x' },
    ],
    ['a request with no record', null],
  ];
  for (const [label, request] of others) {
    it(`refuses a marked release of ${label}, writing nothing`, async () => {
      const { authority, ledger } = ledgerAuthority();
      ledger.claim = { claimId: 'c', requestId: 'r', acquiredAt: 1 };
      if (request) ledger.state.requests.r = { claimId: 'c', ...request };
      const before = structuredClone(ledger);

      const answer = await authority.reconcile({ claimId: 'c', disposition: 'reconciled' }, ORIGIN);
      assert.deepEqual([answer.success, answer.reason], [false, 'claim-mismatch']);
      assert.deepEqual(ledger, before);
    });
  }

  const browsers = [
    ['another browser of the issuing GM inside the live window', 'gm', 0, 'claim-held'],
    ['another browser of the issuing GM after the live window', 'gm', 1, null],
    ['a browser of another GM at once', 'gm2', 0, null],
  ];
  for (const [label, gmId, late, refusal] of browsers) {
    it(`${refusal ? 'refuses' : 'allows'} a marked release by ${label}`, async () => {
      const issuing = ledgerAuthority();
      await retain(issuing.authority, { requestId: 'request-1', operationId: 'Operation000001' });
      const before = structuredClone(issuing.ledger);
      const at = 1000 + late * (JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
      const { authority } = ledgerAuthority(undefined, { ledger: issuing.ledger, gmId, at });

      const { claimId } = before.claim;
      const answer = await authority.reconcile({ claimId, disposition: 'reconciled' }, ORIGIN);
      assert.equal(answer.reason ?? null, refusal);
      assert.deepEqual(issuing.ledger.claim, refusal ? before.claim : null);
      if (refusal) assert.deepEqual(issuing.ledger, before);
    });
  }

  it('deletes for a marked release only once the server has answered', async () => {
    const page = { id: 'FabRunAuthority1', getFlag: () => 'c' };
    const deleted = [];
    const entry = {
      id: 'ledger',
      pages: { get: () => page },
      deleteEmbeddedDocuments: async (_type, ids) => {
        deleted.push(...ids);
        return [page];
      },
    };
    const release = createFoundryClaimRelease(async () => null);
    assert.equal(await release(entry, 'c', undefined, ORIGIN), false);
    assert.deepEqual(deleted, []);
    assert.equal(await release(entry, 'c'), true, "a GM's own release keeps today's behaviour");
    assert.deepEqual(deleted, ['FabRunAuthority1']);
  });

  it('reconstructs no run execution for a companion request id', async () => {
    const scopes = [];
    const manager = {
      reconstructVersionedExecutions: async (scope) => {
        scopes.push(scope);
        return { success: true, reconstructed: scope.operationId === 'run-1' ? 1 : 0 };
      },
    };
    const reconstruct = createJournalExecutionReconstructor({
      getCraftingRunManager: () => manager,
      getGatheringRunManager: () => manager,
    });
    let results = [];
    const { authority, ledger } = ledgerAuthority(async (scope) => {
      const answer = await reconstruct(scope);
      if (!scope.orphaned) results = answer.results;
      return answer;
    });
    await retain(authority, { requestId: 'request-1', operationId: 'Operation000001' });
    const { claimId } = ledger.claim;

    await authority.reconcile({ claimId, disposition: 'reconciled' }, ORIGIN);
    const scoped = scopes.filter(({ orphaned }) => !orphaned).map(bareScope);
    assert.deepEqual(scoped, [
      { operationId: 'request-1', orphaned: false },
      { operationId: 'request-1', orphaned: false },
    ]);
    assert.deepEqual(
      results.map(({ reconstructed }) => reconstructed),
      [0, 0]
    );
  });
});

describe('retention of reconciled requests', () => {
  it("removes a companion operation's reconciled request once aged, and keeps a Journal run's", () => {
    const now = 10 * JOURNAL_RUN_REQUEST_RETENTION_MS;
    const old = now - JOURNAL_RUN_REQUEST_RETENTION_MS - 1;
    const reconciled = (operationId, reconciledAt) => ({
      kind: 'command',
      operationId,
      status: 'reconciled',
      reconciledAt,
    });
    const state = {
      requests: {
        companionOld: reconciled('Operation000001', old),
        companionFresh: reconciled('Operation000002', now - 1),
        runOld: reconciled('runOld', old),
        abandoned: { ...reconciled('Operation000003', old), status: 'abandoned' },
        settledOld: { kind: 'command', status: 'settled', settledAt: old },
      },
      prepareTokens: {},
      reconciliations: [],
    };

    const { requests } = pruneJournalRunAuthorityState(state, now);
    assert.deepEqual(new Set(requests), new Set(['companionOld', 'settledOld']));
  });
});
