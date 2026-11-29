import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS,
  JOURNAL_RUN_CLAIM_PAGE_ID,
  JOURNAL_RUN_QUEUE_WAIT_MS,
  createFoundryJournalRunAuthority,
  createJournalRunAuthority,
} from '../src/systems/journalRunAuthority.js';
import { JOURNAL_RUN_COMMAND_TIMEOUT_MS } from '../src/systems/journalRunCommands.js';
import { evaluatePreparedRunCheck } from '../src/systems/checkRoll.js';
import { executedCheckDisplay } from '../src/ui/presenters/checkDisplay.js';
import { byCodePoint } from './helpers/codePointOrder.js';
import { sharedAuthorityWorld } from './helpers/sharedAuthorityWorld.js';
import { defineStructureContract } from './helpers/structureContract.js';
import { deletedKey, forEachDeletionForm, isForcedDeletion } from './helpers/forcedDeletion.js';

const isMergeable = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value) && !isForcedDeletion(value);

/** `mergeObject` as `Document#update` applies it: a deep merge honouring both deletion forms. */
function mergeUpdate(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    const deleted = deletedKey(key, value);
    if (deleted !== null) delete target[deleted];
    else if (isMergeable(value) && isMergeable(target[key])) mergeUpdate(target[key], value);
    else target[key] = isMergeable(value) ? mergeUpdate({}, value) : structuredClone(value);
  }
  return target;
}

/** A dotted `Document#update` payload: each key is expanded, then merged, never replaced. */
function applyDocumentUpdate(document, changes) {
  for (const [path, value] of Object.entries(changes)) {
    const segments = path.split('.');
    const leaf = segments.pop();
    const parent = segments.reduce((node, segment) => (node[segment] ??= {}), document);
    mergeUpdate(parent, { [leaf]: value });
  }
}

/**
 * Models the V13.351/V14.365 server rules the arbitration rests on: `keepId` is what preserves a
 * requested embedded `_id` (without it the id is silently replaced by a fresh one), and only then
 * does the parent collection's duplicate-`_id` check reject the second create.
 */
function foundryAuthorityFixture(crypto, { failServerRead = () => false, onProgress } = {}) {
  const journal = [];
  const claimCalls = [];
  // Every message the real `SocketInterface.#handleError` would have shown the user.
  const serverRejections = [];
  const getCalls = [];
  let generatedPageIds = 0;
  let ledgerSeq = 0;
  const makeEntry = (source) => {
    const document = { flags: structuredClone(source.flags) };
    const updates = [];
    // The SERVER's pages, and the broadcast-fed LOCAL mirror of them, kept as two collections so
    // a test can drive them apart the way a missed delete broadcast does in a real world.
    const serverPages = new Map();
    const pages = new Map();
    ledgerSeq += 1;
    const entryId = ledgerSeq === 1 ? 'ledger' : `ledger-${ledgerSeq}`;
    return {
      id: entryId,
      _id: entryId,
      _stats: { createdTime: 5000 },
      pages,
      serverPages,
      flags: document.flags,
      updates,
      getFlag: (scope, key) => document.flags?.[scope]?.[key],
      // A flag write DEEP-MERGES, as core's does: a key omitted from it survives.
      update: async (changes) => {
        updates.push(changes);
        applyDocumentUpdate(document, changes);
      },
      get state() {
        return document.flags.fabricate.journalRunAuthorityState;
      },
      createEmbeddedDocuments: async (_type, [pageSource], options = {}) => {
        claimCalls.push({ source: pageSource, options });
        generatedPageIds += 1;
        const id =
          options.keepId && pageSource._id ? pageSource._id : `generated-${generatedPageIds}`;
        if (serverPages.has(id)) {
          // `_createDocuments` throws this inside the database semaphore, which is what makes
          // the fixed-`_id` claim an atomic compare-and-set.
          const message = `The _id [${id}] already exists within the parent collection`;
          serverRejections.push(message);
          throw new Error(message);
        }
        const page = { id, getFlag: (scope, key) => pageSource.flags?.[scope]?.[key] };
        serverPages.set(page.id, page);
        pages.set(page.id, page);
        return [page];
      },
      // Core resolves the DELETED DOCUMENTS, not their ids. A looser double answering ids kept the
      // adapter's `item === page.id` fallback alive and hid the fall-open branch beside it. It also
      // never REFUSED, which is how a vacuous absence guard came to ship beside it.
      deleteEmbeddedDocuments: async (type, ids) => {
        for (const id of ids) {
          if (!pages.has(id)) {
            throw new Error(`${type} id [${id}] does not exist in the EmbeddedCollection`);
          }
        }
        for (const id of ids) {
          if (!serverPages.has(id)) {
            const message = `${type} "${id}" does not exist!`;
            serverRejections.push(message);
            throw new Error(message);
          }
        }
        const removed = ids.map((id) => serverPages.get(id));
        for (const id of ids) {
          serverPages.delete(id);
          pages.delete(id);
        }
        return removed;
      },
      /** Another realm's delete, whose broadcast this client never received. */
      dropServerPage: (id) => serverPages.delete(id),
    };
  };
  const game = {
    journal,
    user: { id: 'gm', isGM: true },
    users: { activeGM: { id: 'gm', isGM: true } },
  };
  const JournalEntry = {
    create: async (source) => {
      const entry = makeEntry(source);
      journal.push(entry);
      return entry;
    },
  };
  // The authoritative server read the provisioner and the claim release both rest on.
  const CONFIG = {
    DatabaseBackend: {
      get: async (_documentClass, { query = {} } = {}) => {
        getCalls.push(query);
        // `get` dispatches through `SocketInterface`, whose `#handleError` toasts and THEN
        // rejects, so the read is a rejecting seam exactly like the writes beside it.
        if (failServerRead(query)) {
          const message = 'You do not have permission to browse this Journal';
          serverRejections.push(message);
          throw new Error(message);
        }
        return journal
          .filter((entry) => Object.entries(query).every(([key, value]) => entry[key] === value))
          .map((entry) => ({
            _id: entry._id,
            id: entry.id,
            _stats: entry._stats,
            pages: new Map(entry.serverPages),
            getFlag: entry.getFlag,
          }));
      },
    },
  };
  const authority = createFoundryJournalRunAuthority({
    game,
    JournalEntry,
    CONFIG,
    crypto,
    reconstructExecutions: async () => ({ success: true, reconstructed: 0 }),
    onProgress,
  });
  return Object.assign(authority, { claimCalls, journal, makeEntry, serverRejections, getCalls });
}

/**
 * Seat a claim page belonging to ANOTHER realm on one ledger, server copy and local mirror alike,
 * exactly as the create broadcast would have delivered it.
 */
function seatForeignClaim(entry, claimId, acquiredAt = Date.now()) {
  const flags = {
    fabricate: {
      journalRunClaimId: claimId,
      journalRunRequestId: 'req-elsewhere',
      journalRunClaimedAt: acquiredAt,
    },
  };
  const page = {
    id: JOURNAL_RUN_CLAIM_PAGE_ID,
    getFlag: (scope, key) => flags[scope]?.[key],
  };
  entry.serverPages.set(page.id, page);
  entry.pages.set(page.id, page);
  return page;
}

describe('journal run authority ledger', () => {
  it('uses the one global fixed 16-character embedded page id', () => {
    assert.equal(JOURNAL_RUN_CLAIM_PAGE_ID.length, 16);
  });

  it('reconciles a claim whose page is already gone, rather than refusing or throwing', async () => {
    // The maintainer hit this on the release button.
    const world = sharedAuthorityWorld();
    const authority = world.realm();
    await authority.setup();
    world.ledger.state.requests['req-uncertain'] = {
      kind: 'command',
      status: 'recoveryRequired',
      claimId: 'claim-gone',
    };
    world.ledger.claim = null;

    const released = await authority.reconcile({
      claimId: 'claim-gone',
      disposition: 'reconciled',
    });
    assert.equal(released.success, true, 'an already-absent claim reports the goal state reached');
    assert.equal(
      authority.availability().available,
      true,
      'and the run the claim blocked is usable again'
    );

    world.ledger.claim = {
      id: JOURNAL_RUN_CLAIM_PAGE_ID,
      claimId: 'someone-elses',
      requestId: 'req-other',
      acquiredAt: 1000,
    };
    assert.equal(
      (await authority.reconcile({ claimId: 'claim-gone', disposition: 'reconciled' })).reason,
      'claim-mismatch',
      'a DIFFERENT live claim is still a refusal, so the tolerance is not a blanket yes'
    );
  });

  it('announces a refusal LIFTING, and never the refusal itself', async () => {
    // M25: availability is read when a surface builds, so a refusal captured while a command held
    // the claim outlives that claim in the rendered view.
    const world = sharedAuthorityWorld();
    let restored = 0;
    const authority = world.realm('gm', { onAvailabilityRestored: () => (restored += 1) });

    assert.equal(authority.availability().available, false, 'it starts refused');
    assert.equal(restored, 0, 'and being refused announces nothing');

    await authority.setup();
    assert.deepEqual(authority.availability(), { available: true, reason: null });
    assert.equal(restored, 1, 'the first lift is announced exactly once');

    await authority.refreshAvailability();
    assert.equal(restored, 1, 'a re-publication of the SAME available answer announces nothing');

    const held = await authority.run(
      { requestId: 'req-1', senderId: 'gm', sessionId: 'session' },
      async () => {
        // What `main.js` does on `createJournalEntryPage`: the claim is live, so this is true.
        await authority.refreshAvailability();
        assert.deepEqual(authority.availability(), { available: false, reason: 'claim-held' });
        assert.equal(restored, 1, 'publishing the refusal announces nothing');
        return { success: true };
      }
    );

    assert.equal(held.success, true);
    assert.equal(world.ledger.claim, null);
    assert.deepEqual(authority.availability(), { available: true, reason: null });
    assert.equal(restored, 2, 'releasing the claim announces the lift');
  });

  it('creates the arbitrating claim page with keepId, whose absence is a silent no-op', async () => {
    const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
    assert.equal((await authority.setup()).success, true);
    const claim = authority.claimCalls.at(0);
    assert.equal(claim.source._id, JOURNAL_RUN_CLAIM_PAGE_ID);
    assert.deepEqual(claim.options, { keepId: true });

    const ledger = authority.journal.at(0);
    await ledger.createEmbeddedDocuments('JournalEntryPage', [{ _id: JOURNAL_RUN_CLAIM_PAGE_ID }], {
      keepId: true,
    });
    await assert.rejects(
      () =>
        ledger.createEmbeddedDocuments(
          'JournalEntryPage',
          [{ _id: JOURNAL_RUN_CLAIM_PAGE_ID }],
          { keepId: true }
        ),
      /already exists within the parent collection/,
      'the lock exists only because the server rejects a duplicate embedded id'
    );

    // Mutation control for the invisible half: dropping `keepId` raises NO error. The fixed id
    // is discarded, a fresh one is written, and the cross-browser lock quietly stops existing.
    const withoutKeepId = authority.makeEntry({
      flags: { fabricate: { journalRunAuthorityState: {} } },
    });
    const [first] = await withoutKeepId.createEmbeddedDocuments('JournalEntryPage', [
      { _id: JOURNAL_RUN_CLAIM_PAGE_ID },
    ]);
    const [second] = await withoutKeepId.createEmbeddedDocuments('JournalEntryPage', [
      { _id: JOURNAL_RUN_CLAIM_PAGE_ID },
    ]);
    assert.notEqual(first.id, JOURNAL_RUN_CLAIM_PAGE_ID);
    assert.notEqual(first.id, second.id);
  });

  it('releases a claim the server already lost, without a delete it would reject', async () => {
    // The maintainer's own world, reproduced. `entry.pages` is the BROADCAST-FED local copy, so it
    // can still show a claim page another realm's reaper has already deleted.
    const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
    assert.equal((await authority.setup()).success, true);
    const ledger = authority.journal.at(0);

    const response = await authority.run(
      { requestId: 'reaped-claim', senderId: 'player', sessionId: 'one' },
      async () => {
        ledger.dropServerPage(JOURNAL_RUN_CLAIM_PAGE_ID);
        assert.equal(
          ledger.pages.has(JOURNAL_RUN_CLAIM_PAGE_ID),
          true,
          'the local copy still shows the page, which is the whole problem'
        );
        return { success: true };
      }
    );

    assert.deepEqual(response, { success: true });
    assert.deepEqual(
      authority.serverRejections,
      [],
      'nothing was dispatched that the server would refuse, so the user saw no toast'
    );
    assert.deepEqual(
      authority.availability(),
      { available: true, reason: null },
      'and absence is the goal state, so the run is not left behind a recovery notice'
    );
  });

  it('still fails the release when the claim survives the attempt', async () => {
    // The tolerance is not a blanket yes: a delete that failed with the claim STILL on the
    // server is a real failure, and the answer comes from asking the server again rather than
    // from `entry.pages`, which a rejected delete leaves untouched.
    const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
    assert.equal((await authority.setup()).success, true);
    const ledger = authority.journal.at(0);
    const dispatch = ledger.deleteEmbeddedDocuments;

    const response = await authority.run(
      { requestId: 'refused-delete', senderId: 'player', sessionId: 'one' },
      async () => {
        ledger.deleteEmbeddedDocuments = async () => {
          throw new Error('User lacks permission to delete this JournalEntryPage');
        };
        return { success: true };
      }
    );
    ledger.deleteEmbeddedDocuments = dispatch;

    assert.deepEqual(response, { success: true });
    assert.deepEqual(authority.availability(), {
      available: false,
      reason: 'claim-release-failed',
    });
    assert.equal(
      ledger.serverPages.has(JOURNAL_RUN_CLAIM_PAGE_ID),
      true,
      'the claim really did survive, which is why the release reports failure'
    );
  });

  it('never deletes a claim page a different claim holds', async () => {
    const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
    assert.equal((await authority.setup()).success, true);
    const ledger = authority.journal.at(0);

    await authority.run(
      { requestId: 'stolen-claim', senderId: 'player', sessionId: 'one' },
      async () => {
        ledger.dropServerPage(JOURNAL_RUN_CLAIM_PAGE_ID);
        ledger.pages.delete(JOURNAL_RUN_CLAIM_PAGE_ID);
        seatForeignClaim(ledger, 'someone-elses');
        return { success: true };
      }
    );

    assert.equal(
      ledger.serverPages.get(JOURNAL_RUN_CLAIM_PAGE_ID)?.getFlag('fabricate', 'journalRunClaimId'),
      'someone-elses',
      "another holder's claim is left exactly where it was"
    );
    assert.deepEqual(authority.availability(), {
      available: false,
      reason: 'claim-release-failed',
    });
    assert.deepEqual(authority.serverRejections, []);
  });

  /**
   * FI1. The release CONFIRMS server-side before deleting, and the confirming read can reject — the
   * same seam, the same `#handleError`, as the writes around it.
   */
  it('answers a release whose confirming server read rejects, rather than letting it escape', async () => {
    let failRead = false;
    const authority = foundryAuthorityFixture(
      { randomUUID: () => 'secure-uuid' },
      { failServerRead: () => failRead }
    );
    assert.equal((await authority.setup()).success, true);

    const response = await authority.run(
      { requestId: 'read-rejects', senderId: 'player', sessionId: 'one' },
      async () => {
        failRead = true;
        return { success: true, handlerRan: true };
      }
    );

    assert.deepEqual(
      response,
      { success: true, handlerRan: true },
      'the command answers its caller rather than rejecting out of the queue'
    );
    assert.ok(authority.serverRejections.length > 0, 'and the read really did reject');
    // An unreadable server is UNSETTLED, never "the claim is gone": the release falls through to
    // the local delete, which the fixture's server honours, so the claim is genuinely released.
    assert.deepEqual(authority.availability(), { available: true, reason: null });
  });

  it('refuses a contended acquire before any create is dispatched', async () => {
    // Why `claimOn` KEEPS its rejection.
    const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
    assert.equal((await authority.setup()).success, true);
    const ledger = authority.journal.at(0);
    seatForeignClaim(ledger, 'held-elsewhere');
    const dispatchedCreates = authority.claimCalls.length;

    const response = await authority.run(
      { requestId: 'contended', senderId: 'player', sessionId: 'one' },
      async () => ({ success: true, handlerRan: true })
    );

    assert.deepEqual(response, { success: false, reason: 'claim-held' });
    assert.equal(
      authority.claimCalls.length,
      dispatchedCreates,
      'no create was dispatched, so there was no duplicate-id rejection to toast'
    );
    assert.deepEqual(authority.serverRejections, []);
    assert.equal(
      ledger.serverPages.get(JOURNAL_RUN_CLAIM_PAGE_ID)?.getFlag('fabricate', 'journalRunClaimId'),
      'held-elsewhere',
      'and the incumbent claim is untouched'
    );
  });

  it('reaps a stale local claim the server already lost and carries on', async () => {
    // The same drift reached through the reaper rather than the release.
    const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
    assert.equal((await authority.setup()).success, true);
    const ledger = authority.journal.at(0);
    seatForeignClaim(ledger, 'stale-local-only', Date.now() - JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS - 1);
    ledger.dropServerPage(JOURNAL_RUN_CLAIM_PAGE_ID);

    const response = await authority.run(
      { requestId: 'after-stale-reap', senderId: 'player', sessionId: 'one' },
      async () => ({ success: true })
    );

    assert.deepEqual(response, { success: true });
    assert.deepEqual(authority.serverRejections, []);
    assert.deepEqual(authority.availability(), { available: true, reason: null });
  });

  it('scopes the release read to one ledger rather than the whole journal', async () => {
    // The provisioner's duplicate hunt must read every entry; a release must not. `find` matches
    // the `_id` query server-side, so an ordinary release ships one entry.
    const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
    assert.equal((await authority.setup()).success, true);
    assert.deepEqual(
      authority.getCalls.filter((query) => Object.keys(query).length > 0),
      [{ _id: 'ledger' }],
      'the only narrowed read is the one the release makes'
    );
    assert.ok(
      authority.getCalls.some((query) => Object.keys(query).length === 0),
      'and the provisioner still reads every entry, because a duplicate could be any of them'
    );
  });

  it('uses Web Crypto UUIDs for authority claims and prepare tokens', async () => {
    const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
    assert.equal((await authority.setup()).success, true);
    const response = await authority.run(
      { requestId: 'secure-token', senderId: 'player', sessionId: 'one' },
      ({ issuePrepareToken }) => ({
        success: true,
        token: issuePrepareToken({ actorUuid: 'Actor.a', runId: 'run-1' }),
      })
    );
    assert.equal(response.token, 'secure-uuid');
  });

  it('uses Web Crypto bytes when randomUUID is unavailable', async () => {
    let calls = 0;
    const authority = foundryAuthorityFixture({
      getRandomValues: (bytes) => {
        calls += 1;
        bytes.set(Array.from({ length: bytes.length }, (_value, index) => index));
        return bytes;
      },
    });
    assert.equal((await authority.setup()).success, true);
    const response = await authority.run(
      { requestId: 'secure-bytes-token', senderId: 'player', sessionId: 'one' },
      ({ issuePrepareToken }) => ({
        success: true,
        token: issuePrepareToken({ actorUuid: 'Actor.a', runId: 'run-1' }),
      })
    );
    assert.equal(response.token, '000102030405060708090a0b0c0d0e0f');
    assert.ok(calls >= 4, 'boot, claims, and the token use secure random values');
  });

  it('fails closed when Web Crypto is unavailable and has no Math.random fallback', async (t) => {
    const insecure = [];
    t.mock.method(Math, 'random', () => insecure.push('Math.random') && 0.5);
    const authority = foundryAuthorityFixture({});
    assert.deepEqual(await authority.setup(), {
      success: false,
      reason: 'secure-random-unavailable',
    });
    assert.deepEqual(insecure, [], 'no insecure draw stands in for the missing Web Crypto');
  });

  // Every draw in the module, not only setup's: ids come from Web Crypto and nowhere else.
  defineStructureContract(
    'draws its randomness from Web Crypto alone',
    'src/systems/journalRunAuthority.js',
    { reads: ['webCrypto.randomUUID', 'webCrypto.getRandomValues'], readsNo: ['Math.random'] }
  );

  it('provisions one private ledger for the active GM and keeps setup an idempotent ensure', async () => {
    const world = sharedAuthorityWorld();
    const player = world.realm('player');
    assert.deepEqual(await player.setup(), {
      success: false,
      reason: 'active-gm-required',
    });
    assert.deepEqual(world.ledgers(), [], 'a player realm never provisions a ledger');

    const gm = world.realm();
    assert.equal(gm.availability().reason, 'ledger-missing');
    assert.deepEqual(await gm.setup(), { success: true, ledgerId: 'ledger' });
    assert.equal(world.ledgers().length, 1);
    assert.equal(world.ledger.source.ownership.default, 0);
    assert.equal(world.ledger.source.flags.fabricate.journalRunAuthorityLedger, true);
    assert.deepEqual(await gm.setup(), { success: true, ledgerId: 'ledger' });
    assert.equal(world.ledgers().length, 1, 'the ensure never provisions a second ledger');
  });

  it('provisions on boot recovery and on a first command, with no explicit setup at all', async () => {
    const booted = sharedAuthorityWorld();
    const scopes = [];
    const booting = booted.realm('gm', {
      reconstructExecutions: async (scope) => (scopes.push(scope), { success: true }),
    });
    assert.deepEqual(await booting.bootstrapRecovery(), { success: true });
    assert.equal(booted.ledgers().length, 1);
    assert.deepEqual(scopes, [{ operationId: null, orphaned: true }], 'boot reconstruction runs');

    const commanded = sharedAuthorityWorld();
    assert.deepEqual(
      await commanded
        .realm()
        .run({ requestId: 'first-command', senderId: 'player', sessionId: 'one' }, async () => ({
          success: true,
          ran: true,
        })),
      { success: true, ran: true }
    );
    assert.equal(commanded.ledgers().length, 1, 'the command path provisions lazily');
  });

  it('leaves a player with no elected GM refusing rather than provisioning', async () => {
    const world = sharedAuthorityWorld();
    const player = world.realm('player', { getActiveGM: () => null });
    assert.deepEqual(await player.refreshAvailability(), {
      available: false,
      reason: 'active-gm-missing',
    });
    assert.equal(
      (
        await player.run(
          { requestId: 'player-command', senderId: 'player', sessionId: 'one' },
          async () => ({ success: true })
        )
      ).reason,
      'active-gm-required'
    );
    assert.deepEqual(world.ledgers(), []);
  });

  it('reports a revoked JOURNAL_CREATE permission rather than failing unlabelled', async () => {
    const world = sharedAuthorityWorld();
    const gm = world.realm('gm', { canCreateLedger: () => false });
    assert.deepEqual(await gm.bootstrapRecovery(), {
      success: false,
      reason: 'ledger-create-denied',
    });
    assert.deepEqual(gm.availability(), { available: false, reason: 'ledger-create-denied' });
    assert.deepEqual(world.ledgers(), []);
  });

  it('converges two racing GM sessions that both create on exactly one ledger', async () => {
    const world = sharedAuthorityWorld();
    let releaseSlowCreate;
    const slowCreateHeld = new Promise((resolve) => (releaseSlowCreate = resolve));
    // The session that creates SECOND wins here, which is exactly what the "whoever created
    // first always sees both and defers" argument gets wrong: the loser is the earlier create.
    const slow = world.realm('gm', { beforeCreate: () => slowCreateHeld });
    const fast = world.realm();

    const slowBoot = slow.bootstrapRecovery();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(await fast.bootstrapRecovery(), { success: true });
    const winner = world.ledger.id;
    releaseSlowCreate();

    assert.deepEqual(await slowBoot, { success: true });
    assert.deepEqual(
      world.ledgers().map((entry) => entry.id),
      [winner],
      'the ledger holding durable evidence wins and the pristine duplicate is deleted'
    );
    assert.deepEqual(slow.availability(), { available: true, reason: null });
  });

  it('elects the same ledger from two independent sessions, pristine then used', async () => {
    const world = sharedAuthorityWorld();
    const early = world.addLedger();
    world.addLedger();

    assert.deepEqual(await world.realm().bootstrapRecovery(), { success: true });
    assert.deepEqual(
      world.ledgers().map((entry) => entry.id),
      [early.id],
      'the earliest createdTime wins the total order both sessions compute from the same values'
    );

    // A second session meeting the now-used ledger plus a fresh pristine duplicate must reach
    // the same answer, and must never elect the empty one over recorded request evidence.
    world.addLedger();
    assert.deepEqual(await world.realm().bootstrapRecovery(), { success: true });
    assert.deepEqual(
      world.ledgers().map((entry) => entry.id),
      [early.id]
    );
  });

  it('refuses to elect between two ledgers that both hold durable evidence', async () => {
    const world = sharedAuthorityWorld();
    world.addLedger({ version: 1, requests: { 'request-a': { status: 'settled' } } });
    world.addLedger({ version: 1, requests: { 'request-b': { status: 'settled' } } });
    const gm = world.realm();

    assert.deepEqual(await gm.bootstrapRecovery(), { success: false, reason: 'ledger-ambiguous' });
    assert.equal(world.ledgers().length, 2, 'neither used ledger is deleted');
    assert.deepEqual(gm.availability(), { available: false, reason: 'ledger-ambiguous' });
  });

  // A READ THAT DID NOT ANSWER AUTHORISES NOTHING.
  it('never provisions from an authoritative read that failed to answer', async () => {
    for (const [label, listLedgerRecords] of [
      ['a rejection', async () => { throw new Error('socket closed'); }],
      ['an adapter that cannot perform it', async () => null],
    ]) {
      const world = sharedAuthorityWorld();
      const gm = world.realm('gm', { listLedgerRecords });
      const boot = await gm.bootstrapRecovery();
      assert.equal(boot.success, false, label);
      assert.equal(boot.reason, 'ledger-unsettled', `${label} is unsettled, not ambiguous`);
      assert.equal(world.ledgers().length, 0, `${label} created no ledger`);
      assert.equal(
        world.log.filter(([kind]) => kind === 'create').length,
        0,
        `${label} reached no create at all`
      );
    }
  });

  it('still provisions when the authoritative read answers an empty world', async () => {
    // The control for the pair above: an ANSWER of "none" is what authorises the create, so the
    // refusal cannot be a blanket one.
    const world = sharedAuthorityWorld();
    const gm = world.realm('gm', { listLedgerRecords: async () => [] });
    assert.deepEqual(await gm.bootstrapRecovery(), { success: true });
    assert.equal(world.ledgers().length, 1);
  });

  it('retries the claim and the receipt write after a racing session deletes the ledger', async () => {
    const world = sharedAuthorityWorld();
    const doomed = world.addLedger();
    let replaced = 0;
    const replaceLedger = (entry) => {
      if (replaced > 0 || entry.id !== doomed.id) return;
      replaced += 1;
      world.addLedger();
      world.removeLedger(doomed.id);
    };
    const gm = world.realm('gm', { beforeClaim: replaceLedger });

    assert.deepEqual(await gm.bootstrapRecovery(), { success: true });
    assert.equal(replaced, 1, 'the racing deletion actually happened');
    assert.deepEqual(world.ledgers().map((entry) => entry.id), ['ledger-2']);
    assert.equal(
      Object.values(world.ledger.state.requests).at(0)?.kind,
      'bootRecovery',
      'the receipt landed on the surviving ledger rather than deadlocking the boot'
    );
  });

  it('releases a claim for a refusal that wrote nothing and retains it for an uncertain effect', async () => {
    const world = sharedAuthorityWorld();
    const authority = world.realm();
    await authority.setup();
    const redeem = (grant, requestId) =>
      authority.consumeExecutionGrant(grant, {
        operation: 'pause',
        actorUuid: 'Actor.a',
        requestId,
      });

    // Direction one: the grant is redeemed, then an in-memory guard refuses before any document
    // write, so the handler RETURNS its refusal and the claim must not survive it.
    const refused = await authority.run(
      { requestId: 'pre-write-refusal', senderId: 'player', sessionId: 'one' },
      async ({ createExecutionGrant }) => {
        const grant = createExecutionGrant({ operation: 'pause', actorUuid: 'Actor.a' });
        assert.ok(redeem(grant, 'pre-write-refusal'));
        return {
          success: false,
          reason: 'lifecycle-refused',
          message: 'The run is already paused',
        };
      }
    );
    assert.deepEqual(refused, {
      success: false,
      reason: 'lifecycle-refused',
      message: 'The run is already paused',
    });
    assert.equal(world.ledger.claim, null, 'a refusal that wrote nothing releases its claim');
    assert.deepEqual(authority.availability(), { available: true, reason: null });
    assert.deepEqual(
      await authority.run(
        { requestId: 'still-usable', senderId: 'player', sessionId: 'one' },
        async () => ({ success: true })
      ),
      { success: true },
      'the run stays usable after a refusal'
    );

    // Direction two: the same redeemed grant with a THROWN failure is genuinely uncertain, so
    // the claim is retained and only reconciliation clears it.
    const uncertain = await authority.run(
      { requestId: 'uncertain-effect', senderId: 'player', sessionId: 'two' },
      async ({ createExecutionGrant }) => {
        const grant = createExecutionGrant({ operation: 'pause', actorUuid: 'Actor.a' });
        assert.ok(redeem(grant, 'uncertain-effect'));
        throw new Error('write acknowledgement lost');
      }
    );
    assert.equal(uncertain.recoveryRequired, true);
    const claimId = world.ledger.claim.claimId;
    assert.deepEqual(authority.availability(), { available: false, reason: 'recovery-required' });
    assert.equal(
      (
        await authority.run(
          { requestId: 'blocked', senderId: 'player', sessionId: 'two' },
          async () => ({ success: true })
        )
      ).reason,
      'claim-held'
    );
    assert.equal(
      (await authority.reconcile({ claimId, disposition: 'reconciled' })).success,
      true,
      'only reconcileJournalRunAuthority clears a retained claim'
    );
    assert.equal(world.ledger.claim, null);
  });

  it('arbitrates two independent realms through the shared embedded claim', async () => {
    const world = sharedAuthorityWorld();
    const first = world.realm();
    const second = world.realm();
    await first.setup();

    let finish;
    const held = new Promise((resolve) => (finish = resolve));
    const firstRun = first.run(
      { requestId: 'request-a', senderId: 'player', sessionId: 'one' },
      async () => {
        await held;
        return { success: true, value: 'settled' };
      }
    );
    await new Promise((resolve) => setImmediate(resolve));

    const competing = await second.run(
      { requestId: 'request-b', senderId: 'player', sessionId: 'two' },
      async () => ({ success: true, value: 'must-not-run' })
    );
    assert.equal(competing.success, false);
    assert.equal(competing.reason, 'claim-held');

    finish();
    assert.deepEqual(await firstRun, { success: true, value: 'settled' });
    assert.equal(world.ledger.claim, null);
    const writeIndex = world.log.findLastIndex(([kind]) => kind === 'write');
    const releaseIndex = world.log.findLastIndex(([kind]) => kind === 'release');
    assert.ok(writeIndex > -1 && releaseIndex > writeIndex, 'settlement is durable before release');
  });

  it('bootstraps and executes when this realm becomes the elected GM', async () => {
    const world = sharedAuthorityWorld();
    await world.realm().setup();
    let activeGmId = 'gm';
    let reconstructions = 0;
    let executions = 0;
    const successor = world.realm('successor', {
      getCurrentUser: () => ({ id: 'successor', isGM: true }),
      getActiveGM: () => ({ id: activeGmId, active: true, isGM: true }),
      reconstructExecutions: async (scope) => {
        reconstructions += 1;
        assert.deepEqual(scope, { operationId: null, orphaned: true });
        return { success: true, reconstructed: 0 };
      },
    });

    assert.equal(
      (
        await successor.run(
          { requestId: 'before-election', senderId: 'player', sessionId: 'one' },
          async () => (++executions, { success: true })
        )
      ).reason,
      'active-gm-required'
    );
    activeGmId = 'successor';

    assert.deepEqual(
      await successor.run(
        { requestId: 'after-election', senderId: 'player', sessionId: 'one' },
        async () => (++executions, { success: true, executions })
      ),
      { success: true, executions: 1 }
    );
    assert.equal(reconstructions, 1);
    assert.equal(world.ledger.claim, null);
  });

  it('lets a surviving same-user GM tab bootstrap on its next command', async () => {
    const world = sharedAuthorityWorld();
    let finishWinningBoot;
    const winningBootHeld = new Promise((resolve) => (finishWinningBoot = resolve));
    const bootWinner = world.realm('gm', {
      reconstructExecutions: async () => {
        await winningBootHeld;
        return { success: true, reconstructed: 0 };
      },
    });
    let reconstructions = 0;
    const survivor = world.realm('gm', {
      reconstructExecutions: async (scope) => {
        reconstructions += 1;
        assert.deepEqual(scope, { operationId: null, orphaned: true });
        return { success: true, reconstructed: 0 };
      },
    });
    const winnerSetup = bootWinner.setup();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal((await survivor.bootstrapRecovery()).reason, 'claim-held');
    finishWinningBoot();
    await winnerSetup;
    let executions = 0;

    assert.deepEqual(
      await survivor.run(
        { requestId: 'survivor-command', senderId: 'player', sessionId: 'one' },
        async () => (++executions, { success: true })
      ),
      { success: true }
    );
    assert.equal(reconstructions, 1);
    assert.equal(executions, 1);
    assert.equal(world.ledger.claim, null);
  });

  it('releases the acquired claim and performs no work when the elected GM changes', async () => {
    let activeGmId = 'gm';
    let claim = null;
    let handlerCalls = 0;
    let changeElectionOnClaim = false;
    const ledger = { id: 'ledger', state: { version: 1, requests: {}, prepareTokens: {} } };
    const authority = createJournalRunAuthority({
      currentUser: () => ({ id: 'gm', isGM: true }),
      activeGM: () => ({ id: activeGmId, isGM: true }),
      listLedgers: async () => [ledger],
      createLedger: async () => ledger,
      readState: async () => structuredClone(ledger.state),
      writeState: async (_entry, state) => { ledger.state = structuredClone(state); },
      createClaim: async (_entry, source) => {
        claim = { id: JOURNAL_RUN_CLAIM_PAGE_ID, ...source };
        if (changeElectionOnClaim) activeGmId = 'replacement-gm';
        return claim;
      },
      readClaim: async () => claim,
      deleteClaim: async (_entry, claimId) => {
        if (claim?.claimId !== claimId) return false;
        claim = null;
        return true;
      },
      reconstructExecutions: async () => ({ success: true, reconstructed: 0 }),
      randomId: () => 'claim-id',
    });
    assert.equal((await authority.bootstrapRecovery()).success, true);
    changeElectionOnClaim = true;

    const response = await authority.run(
      { requestId: 'changed-election', senderId: 'player', sessionId: 'one' },
      async () => (++handlerCalls, { success: true })
    );

    assert.deepEqual(response, { success: false, reason: 'active-gm-required' });
    assert.equal(handlerCalls, 0);
    assert.equal(claim, null);
    assert.equal(Object.hasOwn(ledger.state.requests, 'changed-election'), false);
  });

  it('returns a durable settled response for duplicate delivery without replay', async () => {
    const world = sharedAuthorityWorld();
    const authority = world.realm();
    await authority.setup();
    let calls = 0;
    const request = { requestId: 'same-request', senderId: 'player', sessionId: 'one' };
    const run = () =>
      authority.run(request, async () => {
        calls += 1;
        return { success: true, receipt: calls };
      });

    assert.deepEqual(await run(), { success: true, receipt: 1 });
    assert.deepEqual(await run(), { success: true, receipt: 1 });
    assert.equal(calls, 1);
    assert.deepEqual(
      await authority.run(
        { requestId: 'same-request', senderId: 'other', sessionId: 'two' },
        async () => ({ success: true, receipt: 'must-not-run' })
      ),
      { success: false, reason: 'request-id-collision' }
    );
  });

  it('retains an ambiguous claim and requires exact recorded reconciliation', async () => {
    const world = sharedAuthorityWorld();
    const authority = world.realm();
    await authority.setup();

    const result = await authority.run(
      { requestId: 'uncertain', senderId: 'player', sessionId: 'one' },
      async ({ createExecutionGrant }) => {
        const grant = createExecutionGrant({ operation: 'execute', actorUuid: 'Actor.a' });
        assert.ok(
          authority.consumeExecutionGrant(grant, {
            operation: 'execute',
            actorUuid: 'Actor.a',
            requestId: 'uncertain',
          })
        );
        throw new Error('write acknowledgement lost');
      }
    );

    assert.equal(result.recoveryRequired, true);
    const claimId = world.ledger.claim.claimId;
    assert.deepEqual(await authority.reconcile({ claimId: 'wrong', disposition: 'abandoned' }), {
      success: false,
      reason: 'claim-mismatch',
    });
    assert.equal(world.ledger.claim.claimId, claimId);
    assert.equal((await authority.reconcile({ claimId, disposition: 'abandoned' })).success, true);
    assert.equal(world.ledger.claim, null);
    assert.equal(world.ledger.state.requests.uncertain.status, 'abandoned');
  });

  it('boot reconstruction scans orphaned journals only under a newly acquired claim', async () => {
    const world = sharedAuthorityWorld();
    const scopes = [];
    const authority = world.realm('gm', {
      reconstructExecutions: async (scope) => {
        scopes.push(scope);
        return { success: true, reconstructed: 2 };
      },
    });
    await authority.setup();

    assert.deepEqual(scopes, [{ operationId: null, orphaned: true }]);
    assert.equal(world.ledger.claim, null);
    assert.deepEqual(authority.availability(), { available: true, reason: null });
  });

  it('ordinary observation and a retained claim never trigger orphan reconstruction', async () => {
    const world = sharedAuthorityWorld();
    let reconstructions = 0;
    const authority = world.realm('gm', {
      reconstructExecutions: async () => (++reconstructions, { success: true }),
    });
    await authority.setup();
    reconstructions = 0;
    const player = world.realm('player', {
      reconstructExecutions: async () => (++reconstructions, { success: true }),
    });
    assert.deepEqual(await player.bootstrapRecovery(), { available: true, reason: null });
    assert.equal(reconstructions, 0);
    world.ledger.claim = {
      id: JOURNAL_RUN_CLAIM_PAGE_ID,
      claimId: 'live-claim',
      requestId: 'live-operation',
      // The stamp a real claim always carries; the reaper ages it to tell live from leaked.
      acquiredAt: 1000,
    };

    assert.equal((await authority.refreshAvailability()).reason, 'claim-held');
    assert.equal((await authority.bootstrapRecovery()).reason, 'claim-held');
    assert.equal((await player.bootstrapRecovery()).reason, 'claim-held');
    let handlerCalls = 0;
    const pendingRealm = world.realm('gm', {
      reconstructExecutions: async () => (++reconstructions, { success: true }),
    });
    assert.equal(
      (
        await pendingRealm.run(
          { requestId: 'must-not-run', senderId: 'player', sessionId: 'one' },
          async () => (++handlerCalls, { success: true })
        )
      ).reason,
      'claim-held'
    );
    assert.equal(reconstructions, 0);
    assert.equal(handlerCalls, 0);
    assert.equal(world.ledger.claim.claimId, 'live-claim');
  });

  // The claim reaper. `ledgerResult` used to answer `claim-held` for ANY claim with no liveness
  // test of any kind, so one leaked claim blocked every user on every surface permanently until a
  // GM ran a console API — which is how an ordinary recipe came to show a claim-held callout.

  it('outlasts the longest a caller waits before treating its reply as unknown', () => {
    assert.ok(
      JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS >= JOURNAL_RUN_COMMAND_TIMEOUT_MS * 4,
      'the window must comfortably outlast the longest a client waits for its own reply, or a '
        + 'slow command is judged dead while it is still running'
    );
  });

  it('bounds the queue wait at the command timeout, not at the claim window', () => {
    // Issue 1759. The two numbers answer different questions and must not be confused: the claim
    // window asks how long a command may still be RUNNING, and is four times the command timeout so
    // a slow command is never misjudged.
    assert.equal(JOURNAL_RUN_QUEUE_WAIT_MS, JOURNAL_RUN_COMMAND_TIMEOUT_MS);
    assert.ok(
      JOURNAL_RUN_QUEUE_WAIT_MS < JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS,
      'waiting for a turn must give up sooner than a claim is judged dead'
    );
  });

  it('reaps a leaked claim and retains an uncertain one, at any age', async () => {
    const world = sharedAuthorityWorld();
    const authority = world.realm();
    await authority.setup();
    const plant = (claimId, requestId, request, acquiredAt = 1000) => {
      world.ledger.state.requests[requestId] = request;
      world.ledger.claim = { id: JOURNAL_RUN_CLAIM_PAGE_ID, claimId, requestId, acquiredAt };
      world.setNow(acquiredAt + JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
    };

    // DIRECTION ONE — the request this claim guarded is SETTLED, so releasing it is provably
    // safe: the very next thing its owner does is release it, and that evidently never ran.
    plant('leaked', 'settled-request', { kind: 'command', status: 'settled', response: {} });
    assert.deepEqual(
      await authority.refreshAvailability(),
      { available: true, reason: null },
      'a leaked claim self-heals with no console call at all'
    );
    assert.ok(!world.ledger.claim, 'and the claim page is gone');
    assert.deepEqual(
      await authority.run(
        { requestId: 'after-reap', senderId: 'player', sessionId: 'one' },
        async () => ({ success: true })
      ),
      { success: true },
      'the world is usable again'
    );

    // DIRECTION TWO — the mutation control for the same code path. An uncertain effect is
    // exactly what the recovery design exists for, so its claim is NEVER reaped, however old.
    plant('kept', 'uncertain-request', { kind: 'command', status: 'recoveryRequired' }, 9000);
    world.setNow(9000 + JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS * 1000);
    assert.deepEqual(
      await authority.refreshAvailability(),
      {
        available: false,
        reason: 'recovery-required',
        // Issue 1648: the identity a GM needs to reconcile it in the app, rather than only from
        // a console macro that first had to read the claim page's flags by hand.
        retained: {
          claimId: 'kept',
          requestId: 'uncertain-request',
          requestKind: 'command',
          requestStatus: 'recoveryRequired',
          failureReason: null,
          failureMessage: null,
          claimedAt: 9000,
        },
      },
      'a retained claim publishes the exact token reconciliation requires'
    );
    assert.equal(world.ledger.claim?.claimId, 'kept', 'the uncertain claim is still held');
    let handlerCalls = 0;
    assert.equal(
      (
        await authority.run(
          { requestId: 'must-not-run', senderId: 'player', sessionId: 'one' },
          async () => (++handlerCalls, { success: true })
        )
      ).reason,
      'recovery-required'
    );
    assert.equal(handlerCalls, 0);
    assert.equal(
      (await authority.reconcile({ claimId: 'kept', disposition: 'reconciled' })).success,
      true,
      'only reconcileJournalRunAuthority clears it, exactly as before'
    );
  });

  it('keeps a dead session half-applied command retained rather than releasing it', async () => {
    const world = sharedAuthorityWorld();
    const authority = world.realm();
    await authority.setup();
    // `processing` and old: the holding session cannot still be running it, but the effect may
    // have half applied, so this is NOT provably safe and takes the conservative path.
    world.ledger.state.requests['abandoned-command'] = { kind: 'command', status: 'processing' };
    world.ledger.claim = {
      id: JOURNAL_RUN_CLAIM_PAGE_ID,
      claimId: 'orphan',
      requestId: 'abandoned-command',
      acquiredAt: 1000,
    };
    world.setNow(1000 + JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
    assert.deepEqual(await authority.refreshAvailability(), {
      available: false,
      reason: 'recovery-required',
      retained: {
        claimId: 'orphan',
        requestId: 'abandoned-command',
        requestKind: 'command',
        requestStatus: 'processing',
        failureReason: null,
        failureMessage: null,
        claimedAt: 1000,
      },
    });
    assert.equal(world.ledger.claim?.claimId, 'orphan');
  });

  describe('the retained identity a refusal caches (what a GM release prompt reads)', () => {
    const plantRetained = (world, claimId = 'orphan') => {
      world.ledger.state.requests['abandoned-command'] = { kind: 'command', status: 'processing' };
      world.ledger.claim = {
        id: JOURNAL_RUN_CLAIM_PAGE_ID,
        claimId,
        requestId: 'abandoned-command',
        acquiredAt: 1000,
      };
      world.setNow(1000 + JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
    };
    const retained = (claimId) => ({
      claimId,
      requestId: 'abandoned-command',
      requestKind: 'command',
      requestStatus: 'processing',
      failureReason: null,
      failureMessage: null,
      claimedAt: 1000,
    });
    const next = { requestId: 'next', senderId: 'player', sessionId: 'one' };

    it('is present after a refused run()', async () => {
      const world = sharedAuthorityWorld();
      const authority = world.realm();
      await authority.setup();
      plantRetained(world);
      assert.equal((await authority.run(next, async () => ({ success: true }))).reason, 'recovery-required');
      assert.deepEqual(authority.availability(), {
        available: false,
        reason: 'recovery-required',
        retained: retained('orphan'),
      });
    });

    it('is present after a refused bootstrapRecovery()', async () => {
      const world = sharedAuthorityWorld();
      await world.realm().setup();
      plantRetained(world);
      const booting = world.realm();
      assert.equal((await booting.bootstrapRecovery()).reason, 'recovery-required');
      assert.deepEqual(booting.availability(), {
        available: false,
        reason: 'recovery-required',
        retained: retained('orphan'),
      });
    });

    it('is absent after a command that must recover, until the next refused run()', async () => {
      const world = sharedAuthorityWorld();
      const authority = world.realm();
      await authority.setup();
      const settled = await authority.run(next, async () => ({ success: false, recoveryRequired: true }));
      assert.equal(settled.recoveryRequired, true);
      assert.deepEqual(authority.availability(), { available: false, reason: 'recovery-required' });

      const again = { ...next, requestId: 'again' };
      assert.equal((await authority.run(again, async () => ({ success: true }))).reason, 'claim-held');
      assert.ok(!('retained' in authority.availability()), 'a live claim is held, not offered');

      world.setNow(world.ledger.claim.acquiredAt + JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
      assert.equal((await authority.run(again, async () => ({ success: true }))).reason, 'recovery-required');
      const cached = authority.availability();
      assert.equal(cached.reason, 'recovery-required');
      assert.equal(cached.retained.claimId, world.ledger.claim.claimId);
    });
  });

  it('reports a claim inside its live window as held, and never touches it', async () => {
    const world = sharedAuthorityWorld();
    const authority = world.realm();
    await authority.setup();
    // The bound's own mutation control: the SAME leaked fixture one millisecond earlier is a
    // real concurrent command, and `claim-held` is the honest answer for it.
    world.ledger.state.requests['settled-request'] = { kind: 'command', status: 'settled' };
    world.ledger.claim = {
      id: JOURNAL_RUN_CLAIM_PAGE_ID,
      claimId: 'fresh',
      requestId: 'settled-request',
      acquiredAt: 1000,
    };
    world.setNow(1000 + JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS);
    assert.deepEqual(await authority.refreshAvailability(), {
      available: false,
      reason: 'claim-held',
    });
    assert.equal(world.ledger.claim?.claimId, 'fresh');
  });

  it('lets a player realm read past a leaked claim without writing to the ledger', async () => {
    const world = sharedAuthorityWorld();
    await world.realm().setup();
    world.ledger.state.requests['settled-request'] = { kind: 'command', status: 'settled' };
    world.ledger.claim = {
      id: JOURNAL_RUN_CLAIM_PAGE_ID,
      claimId: 'leaked',
      requestId: 'settled-request',
      acquiredAt: 1000,
    };
    world.setNow(1000 + JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
    const player = world.realm('player');
    assert.deepEqual(await player.refreshAvailability(), { available: true, reason: null });
    assert.equal(
      world.ledger.claim?.claimId,
      'leaked',
      'the player judged the claim but only the elected GM may release it'
    );
  });

  // A ledger swap mid-command. `writeLedgerState` retries onto the ledger that replaced a deleted
  // one, and the claim page lives INSIDE the ledger it was created on — so the command used to run
  // to completion holding no lock on the ledger it was writing to.

  it('re-claims on the replacement ledger when a racing deletion swaps it mid-command', async () => {
    const world = sharedAuthorityWorld();
    const gm = world.realm();
    await gm.setup();
    const doomed = world.ledger;
    let swapped = 0;
    let armed = false;
    const swapOnFirstWrite = (entry) => {
      if (!armed || swapped > 0 || entry.id !== doomed.id) return;
      swapped += 1;
      world.addLedger();
      world.removeLedger(doomed.id);
    };
    const swapping = world.realm('gm', { beforeWrite: swapOnFirstWrite });
    // Arm AFTER this realm's own boot write, so the swap lands on the command's write.
    assert.equal((await swapping.bootstrapRecovery()).success, true);
    armed = true;
    let heldDuringHandler = null;
    const result = await swapping.run(
      { requestId: 'swapped-command', senderId: 'player', sessionId: 'one' },
      async () => {
        heldDuringHandler = world.ledger.claim?.claimId ?? null;
        return { success: true };
      }
    );
    assert.equal(swapped, 1, 'the racing deletion actually happened');
    assert.deepEqual(result, { success: true });
    assert.ok(heldDuringHandler, 'the command held a claim on the ledger it was writing to');
    assert.ok(!world.ledger.claim, 'and released it on that same replacement');
  });

  it('refuses rather than executing unlocked when the replacement is already claimed', async () => {
    const world = sharedAuthorityWorld();
    const gm = world.realm();
    await gm.setup();
    const doomed = world.ledger;
    let swapped = 0;
    let armed = false;
    const swapOnFirstWrite = (entry) => {
      if (!armed || swapped > 0 || entry.id !== doomed.id) return;
      swapped += 1;
      const replacement = world.addLedger();
      // The other session got there first, so this command CANNOT re-acquire.
      replacement.claim = {
        id: JOURNAL_RUN_CLAIM_PAGE_ID,
        claimId: 'other-session',
        requestId: 'other-request',
        acquiredAt: 1000,
      };
      world.removeLedger(doomed.id);
    };
    const swapping = world.realm('gm', { beforeWrite: swapOnFirstWrite });
    assert.equal((await swapping.bootstrapRecovery()).success, true);
    armed = true;
    let handlerCalls = 0;
    const result = await swapping.run(
      { requestId: 'unlocked-command', senderId: 'player', sessionId: 'one' },
      async () => (++handlerCalls, { success: true })
    );
    assert.equal(swapped, 1);
    assert.equal(handlerCalls, 0, 'the handler never ran against a ledger this command lost');
    assert.equal(result.reason, 'claim-held');
    assert.equal(world.ledger.claim?.claimId, 'other-session', 'the other session keeps its lock');
  });

  it('reconstructs the retained operation before reconciliation releases its claim', async () => {
    const world = sharedAuthorityWorld();
    const events = [];
    const authority = world.realm('gm', {
      reconstructExecutions: async (scope) => {
        events.push(['reconstruct', scope]);
        return { success: true, reconstructed: 1 };
      },
    });
    await authority.setup();
    events.length = 0;
    world.ledger.claim = {
      id: JOURNAL_RUN_CLAIM_PAGE_ID,
      claimId: 'retained',
      requestId: 'operation-7',
    };
    world.ledger.state.requests['operation-7'] = {
      status: 'recoveryRequired',
      operationId: 'operation-7',
      claimId: 'retained',
    };
    const releaseStart = world.log.length;

    assert.equal((await authority.reconcile({
      claimId: 'retained',
      disposition: 'reconciled',
    })).success, true);
    const release = world.log.slice(releaseStart).find(([kind]) => kind === 'release');
    assert.deepEqual(events, [[
      'reconstruct',
      { operationId: 'operation-7', orphaned: false },
    ]]);
    assert.ok(release, 'the claim is released after reconstruction succeeds');
  });

  it('retains the reconciliation claim when reconstruction persistence is uncertain', async () => {
    const world = sharedAuthorityWorld();
    let reconstructionFails = false;
    const authority = world.realm('gm', {
      reconstructExecutions: async () =>
        reconstructionFails
          ? { success: false, reason: 'persist-failed' }
          : { success: true, reconstructed: 0 },
    });
    await authority.setup();
    reconstructionFails = true;
    world.ledger.claim = {
      id: JOURNAL_RUN_CLAIM_PAGE_ID,
      claimId: 'retained',
      requestId: 'operation-8',
    };

    const response = await authority.reconcile({
      claimId: 'retained',
      disposition: 'abandoned',
    });
    assert.deepEqual(response, {
      success: false,
      reason: 'reconstruction-failed',
      claimId: 'retained',
    });
    assert.equal(world.ledger.claim.claimId, 'retained');
  });

  it('persists one-use prepare tokens and refuses release, replay, expiry, and binding mismatch', async () => {
    const world = sharedAuthorityWorld();
    const authority = world.realm();
    await authority.setup();
    const binding = {
      senderId: 'player',
      actorUuid: 'Actor.a',
      runType: 'crafting',
      runId: 'run-1',
      expectedRevision: 2,
    };

    const prepared = await authority.run(
      { requestId: 'prepare', senderId: 'player', sessionId: 'one' },
      ({ issuePrepareToken }) => ({
        success: true,
        token: issuePrepareToken(binding, { expiresAt: 2000 }),
      })
    );
    const resolve = (requestId, token, overrides = {}) =>
      authority.run(
        { requestId, senderId: 'player', sessionId: 'one' },
        ({ consumePrepareToken }) => ({
          success: consumePrepareToken(token, { ...binding, ...overrides }) !== null,
        })
      );
    assert.deepEqual(await resolve('resolve', prepared.token), { success: true });
    assert.deepEqual(await resolve('replay', prepared.token), { success: false });

    const released = await authority.run(
      { requestId: 'prepare-release', senderId: 'player', sessionId: 'one' },
      ({ issuePrepareToken, releasePrepareToken }) => {
        const token = issuePrepareToken(binding, { expiresAt: 2000 });
        releasePrepareToken(token, binding);
        return { success: true, token };
      }
    );
    assert.deepEqual(await resolve('released', released.token), { success: false });
    assert.deepEqual(await resolve('mismatch', 'unknown', { runId: 'other' }), { success: false });

    const expires = await authority.run(
      { requestId: 'prepare-expiry', senderId: 'player', sessionId: 'one' },
      ({ issuePrepareToken }) => ({
        success: true,
        token: issuePrepareToken(binding, { expiresAt: 1500 }),
      })
    );
    world.setNow(1501);
    assert.deepEqual(await resolve('expired', expires.token), { success: false });

    const senderBound = await authority.run(
      { requestId: 'prepare-sender', senderId: 'player', sessionId: 'one' },
      ({ issuePrepareToken }) => ({ success: true, token: issuePrepareToken(binding) })
    );
    const wrongSender = await authority.run(
      { requestId: 'wrong-sender', senderId: 'other', sessionId: 'two' },
      ({ consumePrepareToken }) => ({
        success: consumePrepareToken(senderBound.token, binding) !== null,
      })
    );
    assert.deepEqual(wrongSender, { success: false });
  });

  it('keeps prepared evaluation and recipient replies outside every replicated ledger write', async () => {
    const world = sharedAuthorityWorld();
    const authority = world.realm();
    await authority.setup();
    const binding = {
      actorUuid: 'Actor.a', runType: 'crafting', runId: 'run-1', expectedRevision: 2,
      privateEvaluation: { formula: 'SECRET_FORMULA', catalogue: ['SECRET_CHOICE'] },
      // The persisted whitelist keeps the whole advantage offer (issue 2007).
      decisionPolicy: {
        allowsSituationalModifier: true,
        allowAdvantage: true,
        advantageOffer: { advantage: true, disadvantage: false, kind: 'keep', detail: null },
      },
    };
    const request = { requestId: 'private-prepare', senderId: 'player', sessionId: 'one' };
    const prepare = () => authority.run(request, ({ issuePrepareToken }) => ({
      success: true, checkRequired: true,
      prepareToken: issuePrepareToken(binding),
      promptDescriptor: { formula: 'SECRET_PROMPT' },
    }));
    const first = await prepare();
    assert.deepEqual(await prepare(), first);
    assert.equal(world.ledger.state.requests[request.requestId].response.promptDescriptor, undefined);
    assert.equal(world.ledger.state.prepareTokens[first.prepareToken].binding.privateEvaluation, undefined);
    let consumed;
    await authority.run(
      { requestId: 'private-consume', senderId: 'player', sessionId: 'one' },
      ({ consumePrepareToken }) => {
        consumed = consumePrepareToken(first.prepareToken, binding);
        return { success: consumed !== null };
      }
    );
    assert.deepEqual(consumed.binding.privateEvaluation, binding.privateEvaluation);
    assert.deepEqual(world.ledger.state.prepareTokens[first.prepareToken].binding.decisionPolicy,
      binding.decisionPolicy);
    assert.deepEqual(await prepare(), { success: false, reason: 'prepare-token-invalid' });
    const replicated = world.log.filter(([kind]) => ['create', 'write'].includes(kind));
    assert.ok(replicated.some(([kind]) => kind === 'create'));
    for (const [, document] of replicated) {
      assert.doesNotMatch(JSON.stringify(document), /SECRET_FORMULA|SECRET_CHOICE|SECRET_PROMPT/);
    }
  });

  it('replies with executed evidence naming the typed formula only in its ruled field (Q5)', async () => {
    const originalRoll = globalThis.Roll;
    globalThis.Roll = class EvidenceRoll {
      constructor(formula) {
        this.formula = String(formula);
        this.total = Number.isFinite(Number(this.formula)) ? Number(this.formula) : 9;
        this.dice = [];
      }
      async evaluate() { return this; }
      evaluateSync() { return this; }
      toJSON() { return { formula: this.formula, total: this.total }; }
      static replaceFormulaData(formula) { return formula; }
      static validate() { return true; }
    };
    try {
      const preparation = () => ({
        mode: 'simple', slot: 'simple', rollFormula: '3d6',
        checkConfig: {
          rollFormula: '3d6', thresholdMode: 'meet',
          evaluation: {
            product: 'sum', direction: 'under',
            target: { source: 'attribute', expression: '@skills.SECRET_PATH.value', adjustmentKind: 'add' },
          },
          craftingModifier: {
            catalogue: [{ id: 'steady', label: 'SECRET_LABEL', expression: '1' }],
            systemPolicy: 'addAll', defaultModifierPolicy: 'SECRET_POLICY', defaultModifierIds: ['steady'],
          },
        },
        decisionPolicy: {
          target: 10, targetSource: 'attribute',
          targetTerms: [
            { kind: 'anchor', value: 12, path: '@skills.SECRET_PATH.value' },
            { kind: 'adjustment', value: -2 },
          ],
        },
      });
      const actor = { getRollData: () => ({}) };
      const visible = await evaluatePreparedRunCheck(preparation(), actor);
      assert.deepEqual(visible.data.targetTerms, [
        { kind: 'anchor', value: 12 },
        { kind: 'adjustment', value: -2 },
        { kind: 'benefit', value: 1, source: 'library' },
      ]);
      const hidden = await evaluatePreparedRunCheck(preparation(), actor, {}, { secret: true });
      assert.ok(!Object.hasOwn(hidden.data, 'targetTerms'), 'a secret projection omits them');
      assert.equal(visible.data.resolvedFormula, '3d6', 'the dice line has its formula (M1)');
      assert.equal(visible.data.rollFormula, '3d6', 'and its typed formula (G7)');
      assert.ok(!Object.hasOwn(hidden.data, 'resolvedFormula'), 'a secret roll hands back none');
      assert.ok(!Object.hasOwn(hidden.data, 'rollFormula'), 'nor its typed formula');

      const world = sharedAuthorityWorld();
      const authority = world.realm();
      await authority.setup();
      const reply = await authority.run(
        { requestId: 'evidence-reply', senderId: 'player', sessionId: 'one' },
        () => ({ success: true, check: executedCheckDisplay(visible) })
      );
      assert.equal(reply.check.evidence.target, 11, 'anchor 12, adjustment −2, library +1');
      // The typed formula is the player-visible fact the prompt already states (maintainer ruling).
      const { targetExpression, ...evidence } = reply.check.evidence;
      assert.equal(targetExpression, '@skills.SECRET_PATH.value');
      const sentinels = /SECRET_PATH|SECRET_LABEL|SECRET_POLICY/;
      assert.doesNotMatch(JSON.stringify({ ...reply, check: { ...reply.check, evidence } }), sentinels);
      assert.doesNotMatch(JSON.stringify(visible.data.targetTerms), sentinels);
      const ruledField = '"targetExpression":"@skills.SECRET_PATH.value"';
      for (const [, document] of world.log.filter(([kind]) => ['create', 'write'].includes(kind))) {
        assert.doesNotMatch(JSON.stringify(document).replaceAll(ruledField, ''), sentinels);
      }
    } finally {
      if (originalRoll === undefined) delete globalThis.Roll;
      else globalThis.Roll = originalRoll;
    }
  });

  it('scrubs legacy private bindings and caller-only replies during active-GM bootstrap', async () => {
    const world = sharedAuthorityWorld();
    world.addLedger({
      version: 1,
      requests: {
        legacy: {
          kind: 'command', status: 'settled', senderId: 'player', sessionId: 'one',
          response: { success: true, checkRequired: true, prepareToken: 'old',
            promptDescriptor: { formula: 'LEGACY_PROMPT' },
            rollHandoff: { formula: 'LEGACY_HANDOFF' } },
        },
      },
      prepareTokens: {
        old: { status: 'active', binding: {
          senderId: 'player', actorUuid: 'Actor.a', runType: 'crafting', runId: 'run-1',
          expectedRevision: 2, privateEvaluation: { formula: 'LEGACY_FORMULA' },
        }, expiresAt: 2000 },
      },
      reconciliations: [],
    });
    const authority = world.realm();
    assert.equal((await authority.bootstrapRecovery()).success, true);
    assert.equal(world.ledger.state.prepareTokens.old.status, 'released');
    assert.equal(world.ledger.state.requests.legacy.response.promptDescriptor, undefined);
    assert.equal(world.ledger.state.requests.legacy.response.rollHandoff, undefined);
    assert.deepEqual(
      await authority.run({ requestId: 'legacy', senderId: 'player', sessionId: 'one' },
        () => ({ success: true })),
      { success: false, reason: 'prepare-token-invalid' }
    );
    for (const [kind, state] of world.log) {
      if (kind === 'write') assert.doesNotMatch(JSON.stringify(state), /LEGACY_/);
    }
  });

  it('routes an issued token and preparation replay only to its issuing GM tab', async () => {
    const world = sharedAuthorityWorld();
    const issuer = world.realm();
    const otherTab = world.realm();
    await issuer.setup();
    const binding = { actorUuid: 'Actor.a', runType: 'crafting', runId: 'run-1', expectedRevision: 2,
      privateEvaluation: { formula: 'private' } };
    const prepareRequest = { requestId: 'prepare-tab', senderId: 'player', sessionId: 'one' };
    const prepared = await issuer.run(prepareRequest, ({ issuePrepareToken }) => ({
      success: true, checkRequired: true, prepareToken: issuePrepareToken(binding),
      promptDescriptor: { label: 'visible only to recipient' },
    }));
    const tokenRequest = { requestId: 'consume-tab', senderId: 'player', sessionId: 'one',
      payload: { prepareToken: prepared.prepareToken } };
    const claims = world.log.filter(([kind]) => kind === 'claim').length;
    assert.equal(await otherTab.shouldHandleRequest(prepareRequest), false);
    assert.equal(await otherTab.shouldHandleRequest(tokenRequest), false);
    assert.equal(world.log.filter(([kind]) => kind === 'claim').length, claims);
    assert.equal(await issuer.shouldHandleRequest(tokenRequest), true);
    let calls = 0;
    await issuer.run(tokenRequest, ({ consumePrepareToken }) => {
      calls += 1;
      return { success: consumePrepareToken(prepared.prepareToken, binding) !== null };
    });
    assert.equal(calls, 1);
    assert.equal(await otherTab.shouldHandleRequest(tokenRequest), false);
  });

  it('rejects cache loss and a newly elected GM without consuming a prepared check', async () => {
    const world = sharedAuthorityWorld();
    const issuer = world.realm();
    await issuer.setup();
    const binding = { actorUuid: 'Actor.a', runType: 'crafting', runId: 'run-1', expectedRevision: 2,
      privateEvaluation: { formula: 'private' } };
    const prepared = await issuer.run(
      { requestId: 'prepare-lost', senderId: 'player', sessionId: 'one' },
      ({ issuePrepareToken }) => ({ success: true, prepareToken: issuePrepareToken(binding) })
    );
    const replacement = world.realm('gm2', {
      getCurrentUser: () => ({ id: 'gm2', isGM: true }),
      getActiveGM: () => ({ id: 'gm2', isGM: true }),
    });
    await replacement.bootstrapRecovery();
    let evaluated = 0;
    const attempt = await replacement.run(
      { requestId: 'consume-lost', senderId: 'player', sessionId: 'one',
        payload: { prepareToken: prepared.prepareToken } },
      ({ consumePrepareToken }) => {
        const snapshot = consumePrepareToken(prepared.prepareToken, binding);
        if (snapshot) evaluated += 1;
        return { success: snapshot !== null, reason: snapshot ? null : 'prepare-token-invalid' };
      }
    );
    assert.deepEqual(attempt, { success: false, reason: 'prepare-token-invalid' });
    assert.equal(evaluated, 0);
    assert.equal(world.ledger.state.prepareTokens[prepared.prepareToken].status, 'active');
    const fresh = await replacement.run(
      { requestId: 'prepare-fresh', senderId: 'player', sessionId: 'one' },
      ({ issuePrepareToken }) => ({ success: true, prepareToken: issuePrepareToken(binding) })
    );
    assert.notEqual(fresh.prepareToken, prepared.prepareToken);
  });

  it('replays a committed outcome after tab loss without handoff or a second effect', async () => {
    const world = sharedAuthorityWorld();
    const issuer = world.realm();
    await issuer.setup();
    const request = { requestId: 'committed', senderId: 'player', sessionId: 'one' };
    let effects = 0;
    const first = await issuer.run(request, () => ({
      success: true, receipt: ++effects,
      rollHandoff: { formula: 'PRIVATE_HANDOFF', total: 17 },
    }));
    assert.equal(first.rollHandoff.formula, 'PRIVATE_HANDOFF');
    assert.equal(world.ledger.state.requests.committed.response.rollHandoff, undefined);
    const reloaded = world.realm();
    assert.equal(await reloaded.shouldHandleRequest(request), true);
    assert.equal((await reloaded.bootstrapRecovery()).success, true);
    assert.deepEqual(await reloaded.run(request, () => ({ success: true, receipt: ++effects })),
      { success: true, receipt: 1 });
    assert.equal(effects, 1);
    for (const [kind, state] of world.log) {
      if (kind === 'write') assert.doesNotMatch(JSON.stringify(state), /PRIVATE_HANDOFF/);
    }
  });

  /**
   * An execution grant is a bearer token, so the ONLY thing standing between it and an unrelated
   * privileged call is the per-field binding comparison and the single-use flag (issue 1648).
   */
  it('redeems an execution grant once, and only for the binding it was issued for', async () => {
    const world = sharedAuthorityWorld();
    const authority = world.realm();
    await authority.setup();
    const issued = { operation: 'pause', actorUuid: 'Actor.a', runId: 'run-1' };
    const exact = { ...issued, requestId: 'bound', senderId: 'player' };

    const observed = await authority.run(
      { requestId: 'bound', senderId: 'player', sessionId: 'one' },
      async ({ createExecutionGrant }) => {
        const grant = createExecutionGrant(issued);
        const forged = {
          operation: { ...exact, operation: 'execute' },
          actorUuid: { ...exact, actorUuid: 'Actor.evil' },
          runId: { ...exact, runId: 'run-999' },
          requestId: { ...exact, requestId: 'another-request' },
          senderId: { ...exact, senderId: 'other' },
          // The `actor` document form of the same field, which resolves through uuid then id.
          actor: { ...exact, actor: { uuid: 'Actor.evil' } },
        };
        return {
          refused: Object.fromEntries(
            Object.entries(forged).map(([key, expected]) => [
              key,
              authority.consumeExecutionGrant(grant, expected),
            ])
          ),
          unknownGrant: authority.consumeExecutionGrant({ authority: 'forged' }, exact),
          // A grant carrying the actor as a document, matched by uuid rather than by string.
          byDocument: authority.consumeExecutionGrant(
            createExecutionGrant(issued),
            { ...exact, actor: { uuid: 'Actor.a' } }
          ),
          first: authority.consumeExecutionGrant(grant, exact),
          replay: authority.consumeExecutionGrant(grant, exact),
          success: true,
        };
      }
    );

    assert.deepEqual(
      observed.refused,
      {
        operation: null,
        actorUuid: null,
        runId: null,
        requestId: null,
        senderId: null,
        actor: null,
      },
      'every bound field is compared, so no forged field is redeemable'
    );
    assert.equal(observed.unknownGrant, null, 'a grant this authority never issued is not a grant');
    assert.deepEqual(observed.byDocument, {}, 'the matching binding still redeems');
    assert.deepEqual(observed.first, {}, 'the exact binding redeems');
    assert.equal(observed.replay, null, 'and a consumed grant is never redeemable again');
  });

  it('refuses a command that never gets its turn, instead of waiting for one forever', async () => {
    // Issue 1759. Every authority command serialises through ONE promise chain, and nothing on it
    // had a bound of its own: `sendCommand` times out, the queue did not.
    const world = sharedAuthorityWorld();
    const authority = world.realm('gm', { queueWaitMs: 25 });
    let releaseWedge = null;
    const wedged = authority.run(
      { requestId: 'wedge', senderId: 'player', sessionId: 'one' },
      () =>
        new Promise((resolve) => {
          releaseWedge = () => resolve({ success: true, ran: 'wedge' });
        })
    );
    // Let the wedged command reach its handler, so it is genuinely HOLDING the line rather than
    // merely queued ahead.
    await Promise.resolve();

    let blockedReachedHandler = false;
    const blocked = await authority.run(
      { requestId: 'blocked', senderId: 'player', sessionId: 'two' },
      async () => {
        blockedReachedHandler = true;
        return { success: true };
      }
    );

    assert.deepEqual(blocked, {
      success: false,
      reason: 'queue-timeout',
      blockedBy: 'command:wedge',
    });
    assert.equal(blockedReachedHandler, false, 'a refused command writes nothing');

    // The bound covers the WAIT, never the task: the command that had already started is left
    // to settle on its own terms, because abandoning it mid-write is the exact uncertainty the
    // claim exists to record.
    releaseWedge();
    assert.deepEqual(await wedged, { success: true, ran: 'wedge' });

    // The refusal does not poison the client: once the line is free, commands run again.
    assert.deepEqual(
      await authority.run(
        { requestId: 'after', senderId: 'player', sessionId: 'three' },
        async () => ({ success: true, ran: 'after' })
      ),
      { success: true, ran: 'after' }
    );

    // And the refused turn is FORFEIT, not deferred. Its caller has already been told nothing
    // was changed, so a handler that ran once the line freed would make that answer a lie.
    assert.equal(blockedReachedHandler, false, 'the forfeited turn never runs late');
  });

  it('names the command that really holds the line, not one that finished before it', async () => {
    // Found in review of the first version of this fix, and proved before it was believed. The
    // refusal captured `queueHolder` when it ENQUEUED, which is not when it refuses.
    const world = sharedAuthorityWorld();
    const authority = world.realm('gm', { queueWaitMs: 25 });
    assert.equal(
      (
        await authority.run({ requestId: 'first', senderId: 'player', sessionId: 'one' }, async () => ({
          success: true,
        }))
      ).success,
      true,
      'a command runs and finishes, so it is the last name the holder took'
    );

    // Both enqueued in ONE tick, with no await between them: this is the interleaving that
    // capturing early gets wrong.
    let releaseWedge = null;
    const wedged = authority.run(
      { requestId: 'wedge', senderId: 'player', sessionId: 'two' },
      () => new Promise((resolve) => (releaseWedge = () => resolve({ success: true })))
    );
    const blocked = await authority.run(
      { requestId: 'blocked', senderId: 'player', sessionId: 'three' },
      async () => ({ success: true })
    );

    assert.equal(blocked.blockedBy, 'command:wedge', JSON.stringify(blocked));
    releaseWedge();
    await wedged;
  });

  it('bounds the wait for every queued entry point, not only for commands', async () => {
    // `run` is not the only task on the chain. `bootstrapRecovery` and `reconcile` queue too, so a
    // wedge stalls them the same way and each has to be able to say so.
    const world = sharedAuthorityWorld();
    const authority = world.realm('gm', { queueWaitMs: 25 });
    let releaseWedge = null;
    const wedged = authority.run(
      { requestId: 'wedge', senderId: 'player', sessionId: 'one' },
      () => new Promise((resolve) => (releaseWedge = () => resolve({ success: true })))
    );
    await Promise.resolve();

    assert.deepEqual(await authority.reconcile({ claimId: 'c1', disposition: 'reconciled' }), {
      success: false,
      reason: 'queue-timeout',
      blockedBy: 'command:wedge',
    });
    assert.deepEqual(await authority.bootstrapRecovery(), {
      success: false,
      reason: 'queue-timeout',
      blockedBy: 'command:wedge',
    });

    releaseWedge();
    await wedged;
  });

  it('keeps a rejecting task rejecting its own caller, and only its own caller', async () => {
    // `queue` returns a race now, not the task's own promise.
    const world = sharedAuthorityWorld();
    world.addLedger();
    let explode = true;
    const authority = world.realm('gm', {
      queueWaitMs: 25,
      beforeList: async () => {
        if (explode) throw new Error('adapter exploded');
      },
    });
    const unhandled = [];
    const record = (reason) => unhandled.push(reason);
    process.on('unhandledRejection', record);
    try {
      await assert.rejects(
        () => authority.reconcile({ claimId: 'c1', disposition: 'reconciled' }),
        /adapter exploded/
      );
      explode = false;
      assert.equal(
        (await authority.reconcile({ claimId: 'c1', disposition: 'reconciled' })).success,
        true,
        'the chain survives its own rejection'
      );
      await new Promise((resolve) => setImmediate(resolve));
      assert.deepEqual(unhandled, [], 'and leaves no unhandled rejection behind');
    } finally {
      process.off('unhandledRejection', record);
    }
  });

  it('reports a handler that throws as a failed operation, never as a queue timeout', async () => {
    // The race must not launder an exception into the refusal beside it.
    const world = sharedAuthorityWorld();
    const authority = world.realm('gm', { queueWaitMs: 25 });
    const response = await authority.run(
      { requestId: 'throws', senderId: 'player', sessionId: 'one' },
      async () => {
        throw new Error('handler exploded');
      }
    );
    assert.equal(response.reason, 'operation-failed', JSON.stringify(response));
    assert.match(response.message, /handler exploded/);
  });

  it('records the logical operation identity, defaulting to the request for run callers', async () => {
    const world = sharedAuthorityWorld();
    const authority = world.realm();
    await authority.run({ requestId: 'legacy', senderId: 'gm', sessionId: 'one' }, async () => ({
      success: true,
    }));
    await authority.run(
      { requestId: 'retry-2', operationId: 'Operation0000001', senderId: 'gm', sessionId: 'two' },
      async () => ({ success: true })
    );
    const { requests } = world.ledger.state;
    assert.equal(requests.legacy.operationId, 'legacy', 'an omitted operationId is the request');
    assert.equal(requests['retry-2'].operationId, 'Operation0000001');
    assert.equal(requests['retry-2'].sessionId, 'two', 'request and session stay their own');
  });

  it('hands the handler the exact held claim and verifies it against the server copy', async () => {
    const world = sharedAuthorityWorld();
    let elected = true;
    const authority = world.realm('gm', {
      getActiveGM: () => (elected ? { id: 'gm', isGM: true } : { id: 'other', isGM: true }),
    });
    const observed = [];
    await authority.run({ requestId: 'held', senderId: 'gm', sessionId: 'one' }, async (helpers) => {
      const { heldClaim } = helpers;
      assert.ok(Object.isFrozen(heldClaim));
      assert.equal(heldClaim.ledger, world.ledger, 'the exact live ledger the claim is on');
      assert.equal(heldClaim.requestId, 'held');
      assert.equal(heldClaim.claimId, world.ledger.claim.claimId);
      assert.deepEqual(await heldClaim.readAuthoritativeLedger(world.ledger.id), {
        status: 'available',
        ledger: world.ledger,
      });
      observed.push(['held', await heldClaim.claimStillHeld()]);

      const original = world.ledger.claim;
      world.ledger.claim = { ...original, requestId: 'another-request' };
      observed.push(['request mismatch', await heldClaim.claimStillHeld()]);
      world.ledger.claim = { ...original, claimId: 'replacement' };
      observed.push(['replaced', await heldClaim.claimStillHeld()]);
      world.ledger.claim = null;
      observed.push(['removed', await heldClaim.claimStillHeld()]);
      world.ledger.claim = original;
      elected = false;
      observed.push(['election lost', await heldClaim.claimStillHeld()]);
      elected = true;
      observed.push(['restored', await heldClaim.claimStillHeld()]);
      return { success: true };
    });
    assert.deepEqual(observed, [
      ['held', true],
      ['request mismatch', false],
      ['replaced', false],
      ['removed', false],
      ['election lost', false],
      ['restored', true],
    ]);
  });

  it('fails the held-claim check closed whenever the server copy cannot be read', async () => {
    for (const [label, readAuthoritativeLedger] of [
      ['a rejection', async () => Promise.reject(new Error('socket closed'))],
      ['an unavailable answer', async () => ({ status: 'unavailable' })],
      ['a different ledger', async () => ({ status: 'available', ledger: { id: 'elsewhere' } })],
      ['no reader at all', null],
    ]) {
      const world = sharedAuthorityWorld();
      const authority = world.realm('gm', { readAuthoritativeLedger });
      let held;
      let read;
      await authority.run({ requestId: 'r', senderId: 'gm', sessionId: 's' }, async (helpers) => {
        held = await helpers.heldClaim.claimStillHeld();
        read = await helpers.heldClaim.readAuthoritativeLedger(world.ledger.id);
        return { success: true };
      });
      assert.equal(held, false, label);
      assert.deepEqual(read, { status: 'unavailable' }, label);
    }
  });

  it('never deletes a duplicate ledger holding operation or unrecognised pages', async () => {
    const world = sharedAuthorityWorld();
    world.addLedger();
    const evidence = world.addLedger();
    evidence.pages = 1;
    const gm = world.realm('gm', { hasLedgerEvidence: async (ledger) => (ledger.pages ?? 0) > 0 });
    assert.deepEqual(await gm.bootstrapRecovery(), { success: true });
    assert.deepEqual(
      world.ledgers().map((entry) => entry.id),
      [evidence.id],
      'the page-bearing ledger outranks the empty one, which alone is deleted'
    );

    const ambiguous = sharedAuthorityWorld();
    ambiguous.addLedger().pages = 1;
    ambiguous.addLedger().pages = 1;
    const judge = ambiguous.realm('gm', {
      hasLedgerEvidence: async (ledger) => (ledger.pages ?? 0) > 0,
    });
    assert.deepEqual(await judge.bootstrapRecovery(), {
      success: false,
      reason: 'ledger-ambiguous',
    });
    assert.equal(ambiguous.ledgers().length, 2, 'two evidence-bearing ledgers need a person');
  });

  it('treats an unanswered page inspection as unsettled, never as permission to delete', async () => {
    for (const [label, hasLedgerEvidence] of [
      ['a null answer', async () => null],
      ['a rejection', async () => Promise.reject(new Error('socket closed'))],
    ]) {
      const world = sharedAuthorityWorld();
      world.addLedger();
      world.addLedger();
      const gm = world.realm('gm', { hasLedgerEvidence });
      const boot = await gm.bootstrapRecovery();
      assert.deepEqual(boot, { success: false, reason: 'ledger-unsettled' }, label);
      assert.equal(world.ledgers().length, 2, `${label} deleted nothing`);
    }
  });

  it('inspects live and server pages in the Foundry adapter before deleting a duplicate', async () => {
    let failRead = false;
    const authority = foundryAuthorityFixture(
      { randomUUID: () => 'uuid' },
      { failServerRead: (query) => failRead && Object.hasOwn(query, '_id') }
    );
    const source = {
      flags: {
        fabricate: {
          journalRunAuthorityLedger: true,
          journalRunAuthorityState: { version: 1, requests: {}, prepareTokens: {} },
        },
      },
    };
    const first = authority.makeEntry(source);
    const second = authority.makeEntry(source);
    second._stats = { createdTime: 6000 };
    authority.journal.push(first, second);
    for (const entry of [first, second]) {
      entry.delete = async () => authority.journal.splice(authority.journal.indexOf(entry), 1);
    }
    // A malformed operation page known only to the server: its create broadcast never arrived.
    second.serverPages.set('Operation0000001', { id: 'Operation0000001', getFlag: () => null });

    failRead = true;
    assert.equal((await authority.bootstrapRecovery()).reason, 'ledger-unsettled');
    assert.equal(authority.journal.length, 2, 'an unanswered page read deletes nothing');

    failRead = false;
    assert.deepEqual(await authority.bootstrapRecovery(), { success: true });
    assert.deepEqual(authority.journal, [second], 'only the empty earlier ledger is deleted');
  });
});

// The flag write deep-merges, so a scrub that only omits a key leaves it on every player client.
forEachDeletionForm('deletes legacy private fields from the persisted Foundry flag on boot', async (deletion) => {
  deletion.apply();
  const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
  const response = { success: true, checkRequired: true, prepareToken: 'old' };
  const ledger = authority.makeEntry({ flags: { fabricate: {
    journalRunAuthorityLedger: true,
    journalRunAuthorityState: {
      version: 1,
      requests: { legacy: { kind: 'command', status: 'settled', senderId: 'player', sessionId: 'one',
        response: { ...response, promptDescriptor: { formula: 'LEGACY_PROMPT' },
          rollHandoff: { formula: 'LEGACY_HANDOFF' } } } },
      prepareTokens: { old: { status: 'active', expiresAt: 2000, binding: {
        senderId: 'player', actorUuid: 'Actor.a', runType: 'crafting', runId: 'run-1',
        expectedRevision: 2, privateEvaluation: { formula: 'LEGACY_FORMULA' } } } },
      reconciliations: [],
    },
  } } });
  authority.journal.push(ledger);

  assert.equal((await authority.bootstrapRecovery()).success, true);

  assert.doesNotMatch(JSON.stringify(ledger.flags), /LEGACY_/);
  assert.deepEqual(ledger.state.requests.legacy.response, response, 'the safe outcome survives');
  assert.equal(ledger.state.prepareTokens.old.status, 'released');
  assert.equal(ledger.state.prepareTokens.old.binding.runId, 'run-1');
  deletion.assertOperators(ledger.updates[0], 3);
  assert.ok(ledger.updates.length > 1, 'the deletions precede the state write, never share it');
});

const STATE_PATH = 'flags.fabricate.journalRunAuthorityState';
const command = (requestId) => ({ requestId, senderId: 'player', sessionId: 'one' });
const settledWriteOf = (changes, requestId) =>
  changes[STATE_PATH]?.requests?.[requestId]?.status === 'settled';

/** The keys one payload node deletes, in either deletion form. */
const deletedKeys = (node) =>
  Object.entries(node).flatMap(([key, value]) => {
    const deleted = deletedKey(key, value);
    return deleted === null ? [] : [deleted];
  });

/**
 * Record, in dispatch order, each server call a command makes on `ledger` and each server claim
 * read; `onUpdate(changes)` runs before an update lands and may hold or reject it.
 */
function traceServerCalls(authority, ledger, { events = [], onUpdate = async () => {} } = {}) {
  const { update, createEmbeddedDocuments, deleteEmbeddedDocuments } = ledger;
  ledger.update = async (changes) => {
    events.push('write');
    await onUpdate(changes);
    return update(changes);
  };
  ledger.createEmbeddedDocuments = (...args) => {
    events.push('claim');
    return createEmbeddedDocuments(...args);
  };
  ledger.deleteEmbeddedDocuments = (...args) => {
    events.push('delete');
    return deleteEmbeddedDocuments(...args);
  };
  const push = authority.getCalls.push.bind(authority.getCalls);
  authority.getCalls.push = (query) => {
    if (Object.hasOwn(query, '_id')) events.push(`read:${query._id}`);
    return push(query);
  };
  return events;
}

describe('journal run authority settle and release (issue 3072)', () => {
  it('confirms the claim while the settled write is in flight, and deletes only after both', async () => {
    const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
    await authority.setup();
    const ledger = authority.journal[0];
    let landWrite = null;
    let writeHeld = null;
    const held = new Promise((resolve) => (writeHeld = resolve));
    const events = traceServerCalls(authority, ledger, {
      onUpdate: (changes) =>
        settledWriteOf(changes, 'overlap') &&
        new Promise((resolve) => {
          landWrite = resolve;
          writeHeld();
        }),
    });

    const running = authority.run(command('overlap'), async () => ({ success: true }));
    await held;
    assert.deepEqual(
      events,
      ['claim', 'write', 'write', `read:${ledger.id}`],
      'the confirmation is dispatched while the settled write is still unanswered'
    );
    landWrite();
    assert.deepEqual(await running, { success: true });
    assert.deepEqual(
      events,
      ['claim', 'write', 'write', `read:${ledger.id}`, 'delete'],
      'four sequential trips: the delete uses that confirmation and follows both answers'
    );
    assert.equal(ledger.serverPages.has(JOURNAL_RUN_CLAIM_PAGE_ID), false);
    assert.deepEqual(authority.serverRejections, []);
  });

  it('confirms afresh on the replacement ledger a settled write moved to', async () => {
    const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
    await authority.setup();
    const doomed = authority.journal[0];
    let replacement = null;
    const events = traceServerCalls(authority, doomed, {
      onUpdate: async (changes) => {
        if (!settledWriteOf(changes, 'moved')) return;
        replacement = authority.makeEntry({ flags: structuredClone(doomed.flags) });
        authority.journal[0] = replacement;
        throw new Error('JournalEntry "ledger" does not exist!');
      },
    });

    assert.deepEqual(await authority.run(command('moved'), async () => ({ success: true })), {
      success: true,
    });
    assert.ok(replacement, 'the racing deletion actually happened');
    assert.equal(replacement.state.requests.moved.status, 'settled');
    const reads = events.filter((event) => event.startsWith('read:'));
    assert.deepEqual(reads, [`read:${doomed.id}`, `read:${replacement.id}`]);
    assert.equal(
      replacement.serverPages.has(JOURNAL_RUN_CLAIM_PAGE_ID),
      false,
      'the re-claim on the replacement is released, not mistaken for the lost ledger read absent'
    );
    assert.deepEqual(authority.availability(), { available: true, reason: null });
  });

  it('dispatches no delete when the settled write rejects', async () => {
    const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
    await authority.setup();
    const ledger = authority.journal[0];
    const events = traceServerCalls(authority, ledger, {
      onUpdate: async (changes) => {
        if (settledWriteOf(changes, 'refused')) throw new Error('write refused');
      },
    });

    await assert.rejects(
      authority.run(command('refused'), async () => ({ success: true })),
      /write refused/
    );
    assert.equal(events.includes('delete'), false);
    assert.equal(
      ledger.serverPages.has(JOURNAL_RUN_CLAIM_PAGE_ID),
      true,
      'the claim stays the durable stop signal'
    );
  });

  it('reports progress after the claim and each ledger write, never after the command settles', async () => {
    const events = [];
    const authority = foundryAuthorityFixture(
      { randomUUID: () => 'secure-uuid' },
      {
        onProgress: (request) => {
          events.push(`progress:${request.requestId}`);
        },
      }
    );
    await authority.setup();
    const ledger = authority.journal[0];
    traceServerCalls(authority, ledger, { events });
    let latePersist = null;

    const reply = await authority.run(command('watched'), async ({ persist }) => {
      await persist();
      latePersist = persist;
      return { success: true };
    });

    assert.deepEqual(reply, { success: true });
    const progress = 'progress:watched';
    assert.deepEqual(events, [
      'claim',
      progress,
      'write',
      progress,
      'write',
      progress,
      'write',
      `read:${ledger.id}`,
      'delete',
    ]);
    await latePersist();
    assert.equal(events.at(-1), 'write', 'a write after the command settled reports nothing');
  });

  it('reports no progress for a command that never acquires its claim', async () => {
    const calls = [];
    const authority = foundryAuthorityFixture(
      { randomUUID: () => 'secure-uuid' },
      {
        onProgress: (request) => {
          calls.push(request.requestId);
        },
      }
    );
    await authority.setup();
    seatForeignClaim(authority.journal[0], 'other-claim');
    const reply = await authority.run(command('blocked'), async () => ({ success: true }));
    assert.equal(reply.reason, 'claim-held');
    assert.deepEqual(calls, []);
  });

  it('never fails a command whose progress consumer throws or rejects', async () => {
    const throwing = () => {
      throw new Error('progress consumer failed');
    };
    const rejecting = async () => throwing();
    for (const onProgress of [throwing, rejecting]) {
      const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' }, { onProgress });
      await authority.setup();
      const reply = await authority.run(command('noisy'), async () => ({ success: true }));
      assert.deepEqual(reply, { success: true });
      assert.deepEqual(authority.availability(), { available: true, reason: null });
    }
  });
});

forEachDeletionForm('prunes finished ledger records inside the settled-state write, adding no update', async (deletion) => {
  deletion.apply();
  const authority = foundryAuthorityFixture({ randomUUID: () => 'secure-uuid' });
  const longAgo = Date.now() - 2 * 24 * 60 * 60 * 1000;
  const settled = (settledAt) => ({ kind: 'command', status: 'settled', senderId: 'player',
    sessionId: 'one', settledAt, response: { success: true } });
  const binding = { senderId: 'player', actorUuid: 'Actor.a', runType: 'crafting', runId: 'run-1' };
  const ledger = authority.makeEntry({ flags: { fabricate: {
    journalRunAuthorityLedger: true,
    journalRunAuthorityState: {
      version: 1,
      requests: { stale: settled(longAgo), recent: settled(Date.now()), 'dotted.stale': settled(longAgo),
        abandoned: { ...settled(longAgo), status: 'abandoned' } },
      prepareTokens: { spent: { status: 'consumed', expiresAt: longAgo, binding },
        live: { status: 'active', expiresAt: Date.now() + 60_000, binding } },
      reconciliations: [],
    },
  } } });
  authority.journal.push(ledger);
  assert.equal((await authority.bootstrapRecovery()).success, true);
  const before = ledger.updates.length;

  assert.deepEqual(await authority.run(command('fresh'), async () => ({ success: true })), { success: true });

  const written = ledger.updates.slice(before);
  assert.equal(written.length, 2, 'the processing and settled writes, and no other update');
  assert.deepEqual(Object.keys(written[1]), [STATE_PATH], 'one value-tree write, no dotted deletion');
  assert.deepEqual(deletedKeys(written[1][STATE_PATH].requests), ['stale']);
  assert.deepEqual(deletedKeys(written[1][STATE_PATH].prepareTokens), ['spent']);
  deletion.assertOperators(written, 2);
  assert.deepEqual(
    Object.keys(ledger.state.requests).toSorted(byCodePoint),
    ['abandoned', 'boot-secure-uuid', 'dotted.stale', 'fresh', 'recent'],
    'a protected status, a young record and an unaddressable key all survive'
  );
  assert.deepEqual(Object.keys(ledger.state.prepareTokens), ['live']);
});
