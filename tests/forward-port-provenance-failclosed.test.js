/** The forward-port's change-provenance verifier: every unverifiable input fails closed. */

import assert from 'node:assert/strict';
import test from 'node:test';

import { PROVENANCE_CODES } from '../scripts/lib/forwardPortProvenance.js';

import {
  REPOSITORY,
  PR_COMMIT,
  MERGE_COMMIT,
  CONSTRUCTED,
  capturedPulls,
  runWith,
  verifyInMemory,
  ordinaryCommitLine,
} from './helpers/forward-port-provenance-fixtures.js';

// ── 4. FAIL-CLOSED: EVERY UNVERIFIABLE INPUT EXITS 2 ────────────────────────────────────────────

test('an empty or malformed commit listing is unverifiable, never "nothing to check"', () => {
  const empty = verifyInMemory({ commits: '   \n\n' });
  assert.equal(empty.code, 2);
  assert.equal(empty.errorCode, PROVENANCE_CODES.EMPTY_LISTING);

  const malformed = verifyInMemory({ commits: 'not a sha at all\n' });
  assert.equal(malformed.code, 2);
  assert.equal(malformed.errorCode, PROVENANCE_CODES.MALFORMED_COMMIT_LINE);
  assert.ok(malformed.err.includes('not a sha at all'), 'the offending line is quoted');

  // The object-id pattern is ANCHORED.
  const almostASha = verifyInMemory({
    commits: `${'d'.repeat(40)}zzz ${MERGE_COMMIT}\tA Contributor\tchore: something`,
  });
  assert.equal(almostASha.code, 2);
  assert.equal(almostASha.errorCode, PROVENANCE_CODES.MALFORMED_COMMIT_LINE);

  // A repeated sha cannot come out of `git rev-list`, so a listing containing one was not produced
  // the way this verifier's contract says it was.
  const line = ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT);
  const duplicated = verifyInMemory({ commits: `${line}\n${line}` });
  assert.equal(duplicated.code, 2);
  assert.equal(duplicated.errorCode, PROVENANCE_CODES.DUPLICATE_COMMIT);
  assert.ok(duplicated.err.includes(CONSTRUCTED.loose), 'the repeated sha is named');
});

test('a range above the commit cap is an unexpected shape, and is not decided one commit at a time', () => {
  const commits = Array.from({ length: 201 }, (_, index) =>
    ordinaryCommitLine(String(index).padStart(40, '0'), MERGE_COMMIT)
  ).join('\n');

  const { code, errorCode } = verifyInMemory({ commits });
  assert.equal(code, 2);
  assert.equal(errorCode, PROVENANCE_CODES.RANGE_TOO_LARGE);

  // ...and the cap is a parameter that fires BEFORE any evidence is read, so the assertion above is
  // not merely counting to 201: raising it moves the refusal on to the first unreadable payload.
  const raised = verifyInMemory({ commits, options: ['--max-commits=250'] });
  assert.notEqual(
    raised.errorCode,
    PROVENANCE_CODES.RANGE_TOO_LARGE,
    'raising the cap must lift it'
  );
  assert.equal(raised.errorCode, PROVENANCE_CODES.EVIDENCE_UNREADABLE);
});

test('an evidence file that cannot be read is unverifiable, for either kind of evidence', () => {
  const missingStatus = verifyInMemory({
    commits: `${CONSTRUCTED.evilMerge} ${CONSTRUCTED.ordinaryParent} ${MERGE_COMMIT}`,
  });
  assert.equal(missingStatus.code, 2);
  assert.equal(missingStatus.errorCode, PROVENANCE_CODES.EVIDENCE_UNREADABLE);
  assert.ok(missingStatus.err.includes(CONSTRUCTED.evilMerge), 'the commit is named');

  const missingAssociations = verifyInMemory({
    commits: ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
  });
  assert.equal(missingAssociations.code, 2);
  assert.equal(missingAssociations.errorCode, PROVENANCE_CODES.EVIDENCE_UNREADABLE);
  assert.ok(missingAssociations.err.includes(CONSTRUCTED.loose), 'the commit is named');
});

test('a network failure part-way through the per-commit reads makes the WHOLE range unverifiable', () => {
  // Not "the resolved prefix passed and the remainder is unknown": a forward-port whose provenance
  // is partly established is not established.
  const { code, err, errorCode, verdict } = verifyInMemory({
    commits: [
      ordinaryCommitLine(PR_COMMIT, MERGE_COMMIT),
      ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
    ].join('\n'),
    pulls: {
      [PR_COMMIT]: capturedPulls(),
      [CONSTRUCTED.loose]: new Error('ECONNRESET'),
    },
  });

  assert.equal(code, 2);
  assert.equal(errorCode, PROVENANCE_CODES.EVIDENCE_UNREADABLE);
  assert.ok(err.includes('ECONNRESET'), 'the underlying failure is named');
  assert.equal(verdict, undefined, 'the resolved prefix must not be reported as a pass');
});

test('an empty or non-JSON association payload is unverifiable, never "no pull request"', () => {
  for (const [label, payload, expected] of [
    ['empty', '', PROVENANCE_CODES.PAYLOAD_EMPTY],
    ['non-JSON', '<html>502 Bad Gateway</html>', PROVENANCE_CODES.PAYLOAD_NOT_JSON],
  ]) {
    const { code, errorCode } = verifyInMemory({
      commits: ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
      pulls: { [CONSTRUCTED.loose]: payload },
    });
    assert.equal(code, 2, `a ${label} payload must fail closed`);
    assert.equal(errorCode, expected);
  }
});

test('a rate-limited read and a permissions 403 are unverifiable, and are named APART', () => {
  const refusal = (message) =>
    verifyInMemory({
      commits: ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
      pulls: {
        [CONSTRUCTED.loose]: JSON.stringify({
          message,
          documentation_url: 'https://docs.github.com/rest',
        }),
      },
    });

  const limited = refusal('API rate limit exceeded for installation ID 1234.');
  assert.equal(limited.code, 2);
  assert.equal(limited.errorCode, PROVENANCE_CODES.PAYLOAD_RATE_LIMITED);

  const forbidden = refusal('Resource not accessible by integration');
  assert.equal(forbidden.code, 2);
  assert.equal(forbidden.errorCode, PROVENANCE_CODES.PAYLOAD_API_ERROR);
});

test('a FULL association page may be truncated, so it is incomplete rather than "no association"', () => {
  // The endpoint paginates. An answer on page 2 must not read as an absence of association.
  const page = JSON.stringify([JSON.parse(capturedPulls())[0], JSON.parse(capturedPulls())[0]]);
  const { code, errorCode } = verifyInMemory({
    commits: ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
    pulls: { [CONSTRUCTED.loose]: page },
    options: ['--per-page=2'],
  });

  assert.equal(code, 2);
  assert.equal(errorCode, PROVENANCE_CODES.PAYLOAD_TRUNCATED);
});

test('an association missing a field the predicate reads is refused as unreadable, not guessed at', () => {
  const { code, errorCode } = verifyInMemory({
    commits: ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
    pulls: { [CONSTRUCTED.loose]: JSON.stringify([{ number: 7, base: { ref: 'release' } }]) },
  });

  assert.equal(code, 2);
  assert.equal(errorCode, PROVENANCE_CODES.MALFORMED_ASSOCIATION);
});

test('a missing or malformed --repository is refused rather than defaulted', () => {
  const absent = runWith(['memory/commits.txt', 'memory/diffs', 'memory/pulls'], {
    'memory/commits.txt': ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
  });
  assert.equal(absent.code, 2);
  assert.equal(absent.errorCode, PROVENANCE_CODES.INVALID_REPOSITORY);
});

test('argv mistakes exit 2, and --help does not', () => {
  assert.equal(runWith([]).code, 2);
  assert.equal(runWith(['--help']).code, 0);

  const tooFew = runWith(['only-one-path', `--repository=${REPOSITORY}`]);
  assert.equal(tooFew.code, 2);
  assert.equal(tooFew.errorCode, PROVENANCE_CODES.WRONG_PATH_COUNT);

  const unknown = runWith(['a', 'b', 'c', `--repository=${REPOSITORY}`, '--bogus']);
  assert.equal(unknown.code, 2);
  assert.equal(unknown.errorCode, PROVENANCE_CODES.UNKNOWN_OPTION);
  assert.ok(unknown.err.includes('--bogus'), 'the option is named');

  const emptyList = runWith(['a', 'b', 'c', `--repository=${REPOSITORY}`, '--accepted-bases=']);
  assert.equal(emptyList.code, 2);
  assert.equal(emptyList.errorCode, PROVENANCE_CODES.EMPTY_OPTION_LIST);

  const badNumber = runWith(['a', 'b', 'c', `--repository=${REPOSITORY}`, '--per-page=zero']);
  assert.equal(badNumber.code, 2);
  assert.equal(badNumber.errorCode, PROVENANCE_CODES.OPTION_NOT_POSITIVE_INTEGER);
  assert.ok(badNumber.err.includes('zero'), 'the rejected value is named');
});

test('an observer that throws does not change the exit path', () => {
  const run = (observe) =>
    runWith(['a', 'b', 'c', `--repository=${REPOSITORY}`, '--bogus'], {}, observe);
  assert.equal(run(undefined).code, 2);
  assert.equal(run(() => assert.fail('a spectating observer failed')).code, 2);
});
