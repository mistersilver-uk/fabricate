import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  claimDeletesOn,
  lostReleaseRaces,
  releaseDeleteFailures,
  releaseRaceProofs,
} from '../scripts/foundry-operations/scenarios/interruptions.mjs';

const claimPage = (claimId) => ({
  _id: 'FabRunAuthority1',
  flags: { fabricate: { journalRunClaimId: claimId } },
});
const write = (seq, action, entries) => ({
  seq,
  frame: {
    kind: 'write',
    documentType: 'JournalEntryPage',
    action,
    ids: entries.map((entry) => entry?._id ?? entry),
    entries,
  },
});
const GONE = 'JournalEntryPage "FabRunAuthority1" does not exist! ';
const ack = (seq, request, error = false, errorMessage = error ? GONE : null) => ({
  seq,
  frame: { kind: 'ack', error, errorMessage },
  request,
});
const broadcast = (seq, action, entries, userId) => ({
  seq,
  frame: {
    kind: 'broadcast',
    documentType: 'JournalEntryPage',
    action,
    ids: entries.map((entry) => entry?._id ?? entry),
    entries,
    userId,
  },
});

test('two deletes of one claim from one tab: the first removes it, the second is refused', () => {
  const create = write(1, 'create', [claimPage('X')]);
  const first = write(3, 'delete', ['FabRunAuthority1']);
  const second = write(4, 'delete', ['FabRunAuthority1']);
  const deletes = claimDeletesOn('A2', [
    create,
    ack(2, create),
    first,
    second,
    ack(5, first),
    ack(6, second, true),
  ]);
  assert.deepEqual(
    deletes.map(({ seq, intended, removed, refused }) => [
      seq,
      intended?.claimId,
      removed?.claimId,
      refused,
    ]),
    [
      [3, 'X', 'X', false],
      [4, 'X', undefined, true],
    ]
  );
});

test("a delete sent for one claim that lands on another's is seen as taking it", () => {
  const remove = write(2, 'delete', ['FabRunAuthority1']);
  const deletes = claimDeletesOn('A1', [
    broadcast(1, 'create', [claimPage('X')], 'gm'),
    remove,
    broadcast(3, 'delete', ['FabRunAuthority1'], 'gm'),
    broadcast(4, 'create', [claimPage('Y')], 'other'),
    ack(5, remove),
  ]);
  assert.equal(deletes.length, 1);
  assert.equal(deletes[0].intended.claimId, 'X');
  assert.deepEqual(deletes[0].removed, { claimId: 'Y', by: 'other' });
});

test('a refused claim create leaves the claim unknown and ignores other pages', () => {
  const create = write(1, 'create', [claimPage('X')]);
  const other = write(3, 'delete', ['somePage000000001']);
  const deletes = claimDeletesOn('A1', [create, ack(2, create, true), other, ack(4, other)]);
  assert.deepEqual(deletes, []);
});

test('only a tab whose delete lost to another tab has lost a release race', () => {
  const x = { claimId: 'X' };
  const won = { label: 'A2', intended: x, removed: x, refused: false, sentAt: 1 };
  const lost = {
    label: 'A1',
    intended: x,
    removed: null,
    refused: true,
    refusal: GONE,
    answeredAt: 2,
  };
  assert.deepEqual(lostReleaseRaces([won, lost], 'X'), ['A1']);
  assert.deepEqual(lostReleaseRaces([{ ...lost, label: 'A2' }, won], 'X'), []);
  assert.deepEqual(lostReleaseRaces([lost], 'X'), []);
  assert.deepEqual(lostReleaseRaces([won, { ...lost, intended: { claimId: 'Y' } }], 'X'), []);
});

// The V13 run's own order: A1 made claim E and deleted it; A2 received that delete, then sent its
// own release delete of the claim, which the server refused. Times are the wire's, in ms.
const E = 'e9678e46';
const a1Create = { ...write(451, 'create', [claimPage(E)]), at: 37_354 };
const a1Delete = { ...write(494, 'delete', ['FabRunAuthority1']), at: 49_100 };
const a1Wire = [a1Create, { ...ack(452, a1Create), at: 37_370 }, a1Delete];
const a1Answer = (at = 49_120) => ({ ...ack(495, a1Delete), at });
const a2Create = { ...broadcast(377, 'create', [claimPage(E)], 'gm'), at: 37_360 };
const a2Gone = { ...broadcast(400, 'delete', ['FabRunAuthority1'], 'gm'), at: 49_130 };
const a2Delete = { ...write(401, 'delete', ['FabRunAuthority1']), at: 49_140 };
const a2Refused = { ...ack(402, a2Delete, true), at: 49_150 };

function raceOf({ a2 = [a2Create, a2Gone, a2Delete, a2Refused], a1At } = {}) {
  return [...claimDeletesOn('A1', [...a1Wire, a1Answer(a1At)]), ...claimDeletesOn('A2', a2)];
}

test("a release delete sent after the winner's broadcast arrived is a proven lost race", () => {
  const deletes = raceOf();
  const a2 = deletes.find((d) => d.label === 'A2');
  assert.equal(a2.intended, null);
  assert.deepEqual(a2.goneBefore, { claimId: E, seq: 400, at: 49_130 });
  assert.deepEqual(releaseRaceProofs(deletes, E), [
    { label: 'A2', winner: 494, refusal: 401, sentAfterBroadcast: 400 },
  ]);
  assert.deepEqual(lostReleaseRaces(deletes, E), ['A2']);
});

test('near misses of that race prove nothing', () => {
  const otherClaim = { ...broadcast(377, 'create', [claimPage('other')], 'gm'), at: 37_360 };
  const nearMisses = {
    "another claim's delete": raceOf({ a2: [otherClaim, a2Gone, a2Delete, a2Refused] }),
    'no refusal': raceOf({
      a2: [a2Create, a2Gone, a2Delete, { ...ack(402, a2Delete), at: 49_150 }],
    }),
    'no earlier delete of that claim': raceOf({ a2: [a2Delete, a2Refused] }),
    'a winner that answered after the refusal': raceOf({ a1At: 49_160 }).map((d) =>
      d.label === 'A1' ? { ...d, sentAt: 49_160 } : d
    ),
  };
  for (const [name, deletes] of Object.entries(nearMisses)) {
    assert.deepEqual(releaseRaceProofs(deletes, E), [], name);
  }
  // Sent while A2's copy still showed the claim: the ordinary race, never the late-broadcast one.
  const sentFirst = raceOf({
    a2: [a2Create, a2Delete, { ...a2Gone, at: 49_145 }, a2Refused],
  });
  assert.deepEqual(
    releaseRaceProofs(sentFirst, E).map((proof) => proof.sentAfterBroadcast),
    [null]
  );
});

test('a releaser with no delete of its own passes only when beaten, as proved, and the claim is gone', () => {
  const check = (deletes, claimGone) =>
    releaseDeleteFailures(deletes, { label: 'A2', claimId: E, claimGone }).join('; ');
  assert.equal(check(raceOf(), true), '');
  assert.match(check(raceOf(), false), /A2 sent 0 deletes/);
  assert.match(check(raceOf({ a2: [a2Delete, a2Refused] }), true), /A2 sent 0 deletes/);
});

test('a refusal for any other reason proves no race', () => {
  const otherRefusal = { ...ack(402, a2Delete, true, 'You lack permission'), at: 49_150 };
  const deletes = raceOf({ a2: [a2Create, a2Gone, a2Delete, otherRefusal] });
  assert.deepEqual(releaseRaceProofs(deletes, E), []);
  assert.match(
    releaseDeleteFailures(deletes, { label: 'A2', claimId: E, claimGone: true }).join('; '),
    /A2 sent 0 deletes/
  );
});

test('a beaten releaser with two refused deletes fails', () => {
  const again = { ...write(403, 'delete', ['FabRunAuthority1']), at: 49_160 };
  const deletes = raceOf({
    a2: [a2Create, a2Gone, a2Delete, a2Refused, again, { ...ack(404, again, true), at: 49_170 }],
  });
  assert.match(
    releaseDeleteFailures(deletes, { label: 'A2', claimId: E, claimGone: true }).join('; '),
    /A2 sent 0 deletes/
  );
});
