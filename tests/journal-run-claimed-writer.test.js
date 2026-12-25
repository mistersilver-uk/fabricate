/**
 * The claimed ledger writer's check before each write: this browser's copy of the claim page, and
 * the server's when that copy cannot tell or a recovery write asks.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { claimedLedgerWriter } from '../src/systems/journalRunClaimedWriter.js';

const OWN = Object.freeze({ claimId: 'claim-1' });
const OTHER = Object.freeze({ claimId: 'claim-2' });

/**
 * One ledger and its replacement. `local` and `server` are the claim each copy shows (`null` for
 * none); a `server` of `'unread'` answers unavailable, and `listed` says whether the ledger is
 * still in this browser's list. `moveTo` sends the next write to the replacement.
 */
function world({ local = OWN, server = OWN, listed = true, reclaims = true } = {}) {
  const ledger = { id: 'ledger', page: local };
  const replacement = { id: 'replacement', page: null };
  const seen = { writes: [], serverReads: 0, moveTo: null, server, listed };
  const writer = claimedLedgerWriter({
    ledger,
    claimId: 'claim-1',
    requestId: 'request-1',
    writeLedgerState: async (entry) => {
      seen.writes.push(entry.id);
      const next = seen.moveTo ?? entry;
      seen.moveTo = null;
      return next;
    },
    claimOn: async () => (reclaims ? OWN : null),
    readClaim: async (entry) => {
      if (entry.page instanceof Error) throw entry.page;
      return entry.page;
    },
    listLedgers: async () => (seen.listed ? [ledger, replacement] : [replacement]),
    readAuthoritativeLedger: async (id) => {
      seen.serverReads += 1;
      if (seen.server === 'unread') return { status: 'unavailable' };
      return { status: 'available', ledger: { id, page: seen.server } };
    },
  });
  return { writer, ledger, replacement, seen };
}

const persist = (writer, options = {}) => writer.persist({ requests: {} }, undefined, options);

describe('claimedLedgerWriter', () => {
  it('writes on its own local page with no server read', async () => {
    const { writer, seen } = world({ server: null });
    await persist(writer, {});
    assert.deepEqual([seen.writes, seen.serverReads, writer.claimGone], [['ledger'], 0, false]);
  });

  it('writes nothing once its local copy shows another claim', async () => {
    const { writer, seen } = world({ local: OTHER });
    await persist(writer, {});
    assert.deepEqual([seen.writes, writer.claimGone], [[], true]);
  });

  for (const [label, server, writes] of [
    ['its own page', OWN, ['ledger']],
    ['no page', null, []],
    ['another claim', OTHER, []],
    ['nothing, unread', 'unread', ['ledger']],
  ]) {
    it(`asks the server before a recovery write, which shows ${label}`, async () => {
      const { writer, seen } = world({ server });
      await persist(writer, { confirm: true });
      assert.deepEqual([seen.writes, seen.serverReads], [writes, 1]);
    });
  }

  it('writes nothing once a page it showed is gone, with no server read', async () => {
    const { writer, ledger, seen } = world();
    await persist(writer, {});
    ledger.page = null;
    await persist(writer, {});
    assert.deepEqual([seen.writes, seen.serverReads, writer.claimGone], [['ledger'], 0, true]);
  });

  it('writes on when the page went with its ledger, for the replacement path', async () => {
    const { writer, ledger, seen } = world();
    await persist(writer, {});
    ledger.page = null;
    seen.listed = false;
    await persist(writer, {});
    assert.deepEqual([seen.writes, writer.claimGone], [['ledger', 'ledger'], false]);
  });

  for (const [label, server, listed, writes] of [
    ['shows its page', OWN, true, ['ledger']],
    ['shows none', null, true, []],
    ['is unread, the ledger listed', 'unread', true, ['ledger']],
    ['is unread, the ledger gone', 'unread', false, ['ledger']],
  ]) {
    it(`asks the server for a page its copy never showed, which ${label}`, async () => {
      const { writer, seen } = world({ local: null, server, listed });
      await persist(writer, {});
      const gone = writes.length === 0;
      assert.deepEqual([seen.writes, seen.serverReads, writer.claimGone], [writes, 1, gone]);
    });
  }

  it('writes no recovery record once a page it showed is gone and the server is unread', async () => {
    const { writer, ledger, seen } = world({ server: 'unread' });
    await persist(writer, {});
    ledger.page = null;
    await persist(writer, { confirm: true });
    assert.deepEqual([seen.writes, seen.serverReads, writer.claimGone], [['ledger'], 1, true]);
  });

  it('writes its recovery record when the page went with its ledger and the server is unread', async () => {
    const { writer, ledger, seen } = world({ server: 'unread' });
    await persist(writer, {});
    ledger.page = null;
    seen.listed = false;
    await persist(writer, { confirm: true });
    assert.deepEqual([seen.writes, writer.claimGone], [['ledger', 'ledger'], false]);
  });

  it('writes on when its claim page cannot be read', async () => {
    const { writer, seen } = world({ local: new Error('unreadable') });
    await persist(writer, {});
    assert.deepEqual([seen.writes, writer.claimGone], [['ledger'], false]);
  });

  it('still writes after a re-claim lost the lock, for its recovery record', async () => {
    const { writer, replacement, seen } = world({ reclaims: false });
    seen.moveTo = replacement;
    await persist(writer, {});
    replacement.page = OTHER;
    await persist(writer, { confirm: true });
    assert.equal(writer.lockLost, true);
    assert.deepEqual(seen.writes, ['ledger', 'replacement']);
  });

  it('checks the replacement afresh after a re-claim there', async () => {
    const { writer, replacement, seen } = world();
    await persist(writer, {});
    seen.moveTo = replacement;
    await persist(writer, {});
    // The re-claimed page has not reached this copy yet; the server shows it.
    await persist(writer, {});
    assert.deepEqual(seen.writes, ['ledger', 'ledger', 'replacement']);
    assert.equal(writer.claimGone, false);
  });
});
