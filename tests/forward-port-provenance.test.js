/** The forward-port's change-provenance verifier. */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  ACCEPTANCE_RULES,
  PROVENANCE_CODES,
  REFUSAL_CAUSES,
  parseAssociations,
  parseRevListParents,
  readMergeContentStatus,
} from '../scripts/lib/forwardPortProvenance.js';

import {
  FIXTURES,
  REPOSITORY,
  PR_COMMIT,
  MERGE_COMMIT,
  REMERGED_TREE,
  CONSTRUCTED,
  capturedPulls,
  derivedPulls,
  runWith,
  verifyInMemory,
  refusedFor,
  causesOf,
  acceptedFor,
  mergeCommitLine,
  ordinaryCommitLine,
} from './helpers/forward-port-provenance-fixtures.js';

// ── 1. POSITIVE CONTROL, FROM RECORDED DATA ─────────────────────────────────────────────────────

test('the recorded release-line range is accepted in full, from the captured payloads on disk', () => {
  const result = runWith([
    `${FIXTURES}/rev-list-parents.txt`,
    `${FIXTURES}/merges`,
    `${FIXTURES}/pulls`,
    `--repository=${REPOSITORY}`,
  ]);

  assert.equal(
    result.code,
    0,
    `expected every recorded commit to be accounted for, got:\n${result.out}`
  );
  assert.equal(result.verdict.accepted.length, 4);
  assert.equal(result.verdict.refused.length, 0);
  // Both rules are exercised by the real range, and each names the rule that admitted the commit.
  const prCommit = acceptedFor(result, PR_COMMIT);
  assert.equal(prCommit.rule, ACCEPTANCE_RULES.PULL_REQUEST_AUTHORED);
  assert.ok(prCommit.detail.includes('#1421'));
  assert.equal(acceptedFor(result, MERGE_COMMIT).rule, ACCEPTANCE_RULES.CONTENT_FREE_MERGE);
  assert.ok(result.verdict.accepted.some((verdict) => verdict.detail.includes('#1425')));
});

test('the captured REST payload is read through its real field names', () => {
  const [association] = parseAssociations(capturedPulls());

  assert.deepEqual(association, {
    number: 1421,
    baseRef: 'release',
    repository: REPOSITORY,
    mergedAt: '2026-09-01T07:48:19Z',
    mergeCommitSha: MERGE_COMMIT,
    state: 'closed',
  });

  // The trap this pins: REST reports `state: "closed"` for a MERGED pull request, exactly as it
  // does for an abandoned one, and carries no `merged` boolean at all.
  assert.ok(!Object.hasOwn(JSON.parse(capturedPulls())[0], 'merged'), 'REST carries no `merged`');
});

test('the captured rev-list listing parses to its real topology', () => {
  const commits = parseRevListParents(readFileSync(`${FIXTURES}/rev-list-parents.txt`, 'utf8'));

  assert.equal(commits.length, 4);
  const byId = Object.fromEntries(commits.map((commit) => [commit.sha, commit.parents]));
  assert.equal(byId[MERGE_COMMIT].length, 2, 'the merge commit has two parents');
  assert.equal(byId[PR_COMMIT].length, 1, 'the pull request commit has one');
});

// ── 2. THE TWO ACCEPTANCE RULES, ISOLATED ───────────────────────────────────────────────────────

test('the ordinary release shape — a CI --no-ff promote merge with NO pull request — is accepted', () => {
  // promote-to-early-access.yml merges a beta tag into `release` with the App token, and that merge
  // is associated with no pull request at all.
  const result = verifyInMemory({
    commits: mergeCommitLine(CONSTRUCTED.ordinaryMerge, 'chore(#627): promote v1.9.2 into release'),
    merges: { [CONSTRUCTED.ordinaryMerge]: 'content-free\n' },
    // Deliberately a THROWING accessor: the content-free rule must decide from local evidence
    // alone, so a failed or unavailable association read cannot red the routine release.
    pulls: { [CONSTRUCTED.ordinaryMerge]: new Error('the association read must not be reached') },
  });

  assert.equal(result.code, 0, result.out);
  assert.equal(
    acceptedFor(result, CONSTRUCTED.ordinaryMerge).rule,
    ACCEPTANCE_RULES.CONTENT_FREE_MERGE
  );
});

test('an EVIL merge — content present in no parent — is refused', () => {
  const result = verifyInMemory({
    commits: mergeCommitLine(CONSTRUCTED.evilMerge, 'chore: forward-port release into main'),
    merges: { [CONSTRUCTED.evilMerge]: `carries-content ${REMERGED_TREE}\n` },
    pulls: { [CONSTRUCTED.evilMerge]: '[]' },
  });

  assert.equal(result.code, 1);
  assert.match(result.err, new RegExp(`REFUSED ${CONSTRUCTED.evilMerge}`));
  // BOTH halves of why: rule 1 did not hold for the merge, AND rule 2 found nothing either.
  assert.deepEqual(refusedFor(result, CONSTRUCTED.evilMerge).causes, [
    REFUSAL_CAUSES.MERGE_CARRIES_CONTENT,
    REFUSAL_CAUSES.NO_ASSOCIATION,
  ]);
});

test('EVERY merge-content verdict except `content-free` leaves the merge to rule 2', () => {
  // The collector re-merges a merge's two parents and states its conclusion as one token. Only
  // `content-free` is an acceptance.
  for (const [verdict, reason] of [
    [`carries-content ${REMERGED_TREE}`, REFUSAL_CAUSES.MERGE_CARRIES_CONTENT],
    ['remerge-conflicted', REFUSAL_CAUSES.MERGE_REMERGE_CONFLICTED],
    ['parent-count 3', REFUSAL_CAUSES.MERGE_PARENT_COUNT],
  ]) {
    const refused = verifyInMemory({
      commits: mergeCommitLine(CONSTRUCTED.evilMerge, 'chore: a merge'),
      merges: { [CONSTRUCTED.evilMerge]: `${verdict}\n` },
      pulls: { [CONSTRUCTED.evilMerge]: '[]' },
    });
    assert.equal(refused.code, 1, `'${verdict}' must not pass rule 1: ${refused.out}`);
    assert.deepEqual(refusedFor(refused, CONSTRUCTED.evilMerge).causes, [
      reason,
      REFUSAL_CAUSES.NO_ASSOCIATION,
    ]);

    const accounted = verifyInMemory({
      commits: mergeCommitLine(CONSTRUCTED.evilMerge, 'chore: a merge'),
      merges: { [CONSTRUCTED.evilMerge]: `${verdict}\n` },
      pulls: { [CONSTRUCTED.evilMerge]: capturedPulls() },
    });
    assert.equal(
      accounted.code,
      0,
      `'${verdict}' must still be accountable by a merged release-based pull request: ${accounted.err}`
    );
  }
});

test('the merge-content vocabulary is read from the FIRST token, and its detail is ignored', () => {
  // The collector writes `carries-content <tree>` and `parent-count <n>`: the verdict is the first
  // token and the rest is diagnostic detail this module reports but never interprets.
  assert.deepEqual(readMergeContentStatus('content-free\n'), {
    contentFree: true,
    verdict: 'content-free',
    reason: '',
  });

  const carries = readMergeContentStatus(`carries-content ${REMERGED_TREE}\n`);
  assert.equal(carries.contentFree, false);
  assert.equal(carries.verdict, 'carries-content');

  assert.equal(readMergeContentStatus('parent-count 5\n').verdict, 'parent-count');
  assert.equal(readMergeContentStatus('remerge-conflicted\n').contentFree, false);
});

test('a merge-content verdict the verifier does not know is UNVERIFIABLE, never a pass', () => {
  // The collector and the verifier are two files that have to agree on one vocabulary.
  for (const [label, status, expected] of [
    ['unknown', 'content-free-ish\n', PROVENANCE_CODES.STATUS_UNKNOWN],
    ['empty', '   \n', PROVENANCE_CODES.STATUS_EMPTY],
  ]) {
    const { code, errorCode } = verifyInMemory({
      commits: mergeCommitLine(CONSTRUCTED.ordinaryMerge, 'chore: promote'),
      merges: { [CONSTRUCTED.ordinaryMerge]: status },
      pulls: { [CONSTRUCTED.ordinaryMerge]: capturedPulls() },
    });
    assert.equal(code, 2, `a ${label} verdict must fail closed`);
    assert.equal(errorCode, expected);
  }
});

// ── 3. REFUSALS ─────────────────────────────────────────────────────────────────────────────────

test('a commit with no associated pull request is refused BY SHA, with its subject and author', () => {
  const result = verifyInMemory({
    commits: ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT, 'fix: pushed straight to release'),
    pulls: { [CONSTRUCTED.loose]: '[]' },
  });

  assert.equal(result.code, 1);
  assert.match(result.err, new RegExp(`REFUSED ${CONSTRUCTED.loose}`));
  assert.ok(result.err.includes('fix: pushed straight to release'), 'the subject is named');
  assert.ok(result.err.includes('A Contributor'), 'the author is named');
  assert.deepEqual(refusedFor(result, CONSTRUCTED.loose).causes, [REFUSAL_CAUSES.NO_ASSOCIATION]);
});

test('a merged pull request based on the WRONG line is refused', () => {
  // A merged, reviewed pull request based on `main` is not an accounting for a `release` commit.
  const result = verifyInMemory({
    commits: ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
    pulls: {
      [CONSTRUCTED.loose]: derivedPulls((pull) => {
        pull.base.ref = 'main';
      }),
    },
  });

  assert.equal(result.code, 1);
  assert.deepEqual(refusedFor(result, CONSTRUCTED.loose).causes, [REFUSAL_CAUSES.WRONG_BASE]);
});

test('an UNMERGED pull request is refused', () => {
  const result = verifyInMemory({
    commits: ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
    pulls: {
      [CONSTRUCTED.loose]: derivedPulls((pull) => {
        pull.merged_at = null;
        pull.state = 'open';
      }),
    },
  });

  assert.equal(result.code, 1);
  assert.deepEqual(refusedFor(result, CONSTRUCTED.loose).causes, [REFUSAL_CAUSES.NOT_MERGED]);
});

test('an ABANDONED pull request is refused, even though its state reads `closed`', () => {
  // The whole reason merged-ness is derived from `merged_at` and never from `state`.
  const result = verifyInMemory({
    commits: ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
    pulls: {
      [CONSTRUCTED.loose]: derivedPulls((pull) => {
        pull.merged_at = null;
      }),
    },
  });

  assert.equal(result.code, 1);
  assert.deepEqual(refusedFor(result, CONSTRUCTED.loose).causes, [REFUSAL_CAUSES.NOT_MERGED]);
});

test('a BLANK merged_at is not a merge date', () => {
  // `merged_at` is the single field the whole predicate rests on, and it is a string — so the
  // difference between "absent" and "present but empty" is real.
  const result = verifyInMemory({
    commits: ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
    pulls: {
      [CONSTRUCTED.loose]: derivedPulls((pull) => {
        pull.merged_at = ' '.repeat(3);
      }),
    },
  });

  assert.equal(result.code, 1);
  assert.deepEqual(refusedFor(result, CONSTRUCTED.loose).causes, [REFUSAL_CAUSES.NOT_MERGED]);
});

test("an association naming ANOTHER repository's pull request is refused", () => {
  const result = verifyInMemory({
    commits: ordinaryCommitLine(CONSTRUCTED.loose, MERGE_COMMIT),
    pulls: {
      [CONSTRUCTED.loose]: derivedPulls((pull) => {
        pull.base.repo.full_name = 'someone-else/fabricate';
      }),
    },
  });

  assert.equal(result.code, 1);
  assert.deepEqual(refusedFor(result, CONSTRUCTED.loose).causes, [REFUSAL_CAUSES.OTHER_REPOSITORY]);
});

test('the accepted-base list is a parameter, not a hardcoded `release`', () => {
  const argv = [
    `${FIXTURES}/rev-list-parents.txt`,
    `${FIXTURES}/merges`,
    `${FIXTURES}/pulls`,
    `--repository=${REPOSITORY}`,
    '--accepted-bases=main',
  ];

  const result = runWith(argv);
  assert.equal(
    result.code,
    1,
    'the recorded range is release-based, so a main-only list must refuse it'
  );
  assert.ok(result.verdict.refused.length > 0);
  for (const refused of result.verdict.refused) {
    assert.ok(
      refused.causes.includes(REFUSAL_CAUSES.WRONG_BASE),
      `${refused.sha} is on the wrong base`
    );
  }
});

// ── 3b. A COMMIT CARRIED BY A REVIEWED PULL REQUEST'S MERGE ────────────────────────────────────

/** A release-line PR merge: first parent the release tip before it, second the PR's own commit. */
const REVIEWED_MERGE = {
  merge: 'eeee555555555555555555555555555555555555',
  releaseTip: 'ffff666666666666666666666666666666666666',
  fix: '1111777777777777777777777777777777777777',
};

/** The commit listing of a range holding one PR merge and the one commit it brought in. */
function reviewedMergeRange() {
  return [
    `${REVIEWED_MERGE.merge} ${REVIEWED_MERGE.releaseTip} ${REVIEWED_MERGE.fix}` +
      '\tA Maintainer\tfix(#2891): resolve the check pill (#2950)',
    ordinaryCommitLine(REVIEWED_MERGE.fix, REVIEWED_MERGE.releaseTip, 'fix(#2891): the fix'),
  ].join('\n');
}

/**
 * The captured payload re-pointed so `sha` is the pull request's own merge commit.
 * @param {string} sha The merge commit.
 * @param {(pull: object) => void} [mutate] A further change, so a negative control varies one clause.
 * @returns {string} The payload text.
 */
const landedPulls = (sha, mutate = () => {}) =>
  derivedPulls((pull) => {
    pull.merge_commit_sha = sha;
    mutate(pull);
  });

/** The fix's own association: an earlier merged pull request against a hotfix line. */
const hotfixLinePulls = () =>
  derivedPulls((pull) => {
    pull.base.ref = '1.14.x';
  });

test('a commit GitHub attributes only to a hotfix-line PR is accepted when a reviewed release PR merged it', () => {
  const result = verifyInMemory({
    commits: reviewedMergeRange(),
    merges: { [REVIEWED_MERGE.merge]: 'content-free\n', [REVIEWED_MERGE.fix]: 'parent-count 1\n' },
    pulls: {
      [REVIEWED_MERGE.merge]: landedPulls(REVIEWED_MERGE.merge),
      [REVIEWED_MERGE.fix]: hotfixLinePulls(),
    },
  });

  assert.equal(result.code, 0, result.out);
  assert.ok(acceptedFor(result, REVIEWED_MERGE.fix).detail.includes(REVIEWED_MERGE.merge));
  const credited = acceptedFor(result, REVIEWED_MERGE.fix);
  assert.equal(credited.rule, ACCEPTANCE_RULES.MERGED_BY_REVIEWED_PULL_REQUEST);
  assert.ok(credited.detail.includes('1.14.x'), 'its own association names the hotfix line');
});

test('the merge only credits what it brought: a merge whose PR targets another line credits nothing', () => {
  const { code, err, verdict } = verifyInMemory({
    commits: reviewedMergeRange(),
    merges: { [REVIEWED_MERGE.merge]: 'content-free\n', [REVIEWED_MERGE.fix]: 'parent-count 1\n' },
    pulls: {
      [REVIEWED_MERGE.merge]: landedPulls(REVIEWED_MERGE.merge, (pull) => {
        pull.base.ref = 'main';
      }),
      [REVIEWED_MERGE.fix]: hotfixLinePulls(),
    },
  });

  assert.equal(code, 1);
  assert.match(err, new RegExp(`REFUSED ${REVIEWED_MERGE.fix}`));
  assert.deepEqual(causesOf(verdict, REVIEWED_MERGE.fix), [REFUSAL_CAUSES.WRONG_BASE]);
});

test('a merge with no pull request — the CI promote shape — credits nothing it brought', () => {
  const { code, err, verdict } = verifyInMemory({
    commits: reviewedMergeRange(),
    merges: { [REVIEWED_MERGE.merge]: 'content-free\n', [REVIEWED_MERGE.fix]: 'parent-count 1\n' },
    pulls: { [REVIEWED_MERGE.merge]: '[]', [REVIEWED_MERGE.fix]: hotfixLinePulls() },
  });

  assert.equal(code, 1);
  assert.match(err, new RegExp(`REFUSED ${REVIEWED_MERGE.fix}`));
  assert.deepEqual(causesOf(verdict, REVIEWED_MERGE.fix), [REFUSAL_CAUSES.WRONG_BASE]);
});

test("a commit on the reviewed merge's FIRST parent is not credited by it", () => {
  // The first parent is the line the pull request merged INTO, so its commits are not the PR's.
  const commits = [
    `${REVIEWED_MERGE.merge} ${REVIEWED_MERGE.fix} ${REVIEWED_MERGE.releaseTip}` +
      '\tA Maintainer\tMerge pull request #2950',
    ordinaryCommitLine(REVIEWED_MERGE.fix, CONSTRUCTED.ordinaryParent, 'fix: pushed straight'),
    ordinaryCommitLine(REVIEWED_MERGE.releaseTip, CONSTRUCTED.ordinaryParent, 'fix: the PR commit'),
  ].join('\n');
  const { code, err, verdict } = verifyInMemory({
    commits,
    merges: { [REVIEWED_MERGE.merge]: 'content-free\n' },
    pulls: {
      [REVIEWED_MERGE.merge]: landedPulls(REVIEWED_MERGE.merge),
      [REVIEWED_MERGE.fix]: '[]',
      [REVIEWED_MERGE.releaseTip]: hotfixLinePulls(),
    },
  });

  assert.equal(code, 1);
  assert.match(err, new RegExp(`REFUSED ${REVIEWED_MERGE.fix}`));
  assert.deepEqual(causesOf(verdict, REVIEWED_MERGE.fix), [REFUSAL_CAUSES.NO_ASSOCIATION]);
  assert.doesNotMatch(err, new RegExp(`REFUSED ${REVIEWED_MERGE.releaseTip}`));
});

test('a refused MERGE commit is never credited by a reviewed merge that brought it', () => {
  const commits = [
    `${REVIEWED_MERGE.merge} ${REVIEWED_MERGE.releaseTip} ${CONSTRUCTED.evilMerge}` +
      '\tA Maintainer\tMerge pull request #2950',
    `${CONSTRUCTED.evilMerge} ${CONSTRUCTED.ordinaryParent} ${CONSTRUCTED.loose}` +
      '\tA Contributor\tchore: evil merge',
    ordinaryCommitLine(CONSTRUCTED.loose, CONSTRUCTED.ordinaryParent),
  ].join('\n');
  const { code, err, verdict } = verifyInMemory({
    commits,
    merges: {
      [REVIEWED_MERGE.merge]: 'content-free\n',
      [CONSTRUCTED.evilMerge]: `carries-content ${REMERGED_TREE}\n`,
      [CONSTRUCTED.loose]: 'parent-count 1\n',
    },
    pulls: {
      [REVIEWED_MERGE.merge]: landedPulls(REVIEWED_MERGE.merge),
      [CONSTRUCTED.evilMerge]: '[]',
      [CONSTRUCTED.loose]: '[]',
    },
  });

  assert.equal(code, 1);
  assert.match(err, new RegExp(`REFUSED ${CONSTRUCTED.evilMerge}`));
  assert.deepEqual(causesOf(verdict, CONSTRUCTED.evilMerge), [
    REFUSAL_CAUSES.MERGE_CARRIES_CONTENT,
    REFUSAL_CAUSES.NO_ASSOCIATION,
  ]);
  assert.doesNotMatch(err, new RegExp(`REFUSED ${CONSTRUCTED.loose}`));
});

test('an unreadable association for the crediting merge is unverifiable, not a refusal', () => {
  const { code, errorCode } = verifyInMemory({
    commits: reviewedMergeRange(),
    merges: { [REVIEWED_MERGE.merge]: 'content-free\n', [REVIEWED_MERGE.fix]: 'parent-count 1\n' },
    pulls: {
      [REVIEWED_MERGE.merge]: '{"message":"API rate limit exceeded"}',
      [REVIEWED_MERGE.fix]: hotfixLinePulls(),
    },
  });

  assert.equal(code, 2);
  assert.equal(errorCode, PROVENANCE_CODES.PAYLOAD_RATE_LIMITED);
});

test('a commit on BOTH parents of a reviewed merge is not credited — a straight push a PR branched from', () => {
  // X was pushed to `release` with no review; the PR commit P was cut from it. X is reachable from
  // the merge's second parent too, so only the first-parent exclusion keeps it refused.
  const straightPush = CONSTRUCTED.loose;
  const commits = [
    `${REVIEWED_MERGE.merge} ${straightPush} ${REVIEWED_MERGE.fix}` +
      '\tA Maintainer\tMerge pull request #2950',
    ordinaryCommitLine(REVIEWED_MERGE.fix, straightPush, 'fix: the PR commit'),
    ordinaryCommitLine(straightPush, CONSTRUCTED.ordinaryParent, 'fix: pushed straight'),
  ].join('\n');
  const { code, err, verdict } = verifyInMemory({
    commits,
    merges: { [REVIEWED_MERGE.merge]: 'content-free\n' },
    pulls: {
      [REVIEWED_MERGE.merge]: landedPulls(REVIEWED_MERGE.merge),
      [straightPush]: '[]',
      [REVIEWED_MERGE.fix]: hotfixLinePulls(),
    },
  });

  assert.equal(code, 1);
  assert.match(err, new RegExp(`REFUSED ${straightPush}`));
  assert.deepEqual(causesOf(verdict, straightPush), [REFUSAL_CAUSES.NO_ASSOCIATION]);
  assert.doesNotMatch(err, new RegExp(`REFUSED ${REVIEWED_MERGE.fix}`));
});

for (const [label, mutate] of [
  [
    'an UNMERGED pull request',
    (pull) => {
      pull.merged_at = null;
      pull.state = 'closed';
    },
  ],
  [
    "ANOTHER repository's pull request",
    (pull) => {
      pull.base.repo.full_name = 'someone-else/fabricate';
    },
  ],
]) {
  test(`a merge whose association is ${label} credits nothing it brought`, () => {
    const { code, err, verdict } = verifyInMemory({
      commits: reviewedMergeRange(),
      merges: {
        [REVIEWED_MERGE.merge]: 'content-free\n',
        [REVIEWED_MERGE.fix]: 'parent-count 1\n',
      },
      pulls: {
        [REVIEWED_MERGE.merge]: landedPulls(REVIEWED_MERGE.merge, mutate),
        [REVIEWED_MERGE.fix]: hotfixLinePulls(),
      },
    });

    assert.equal(code, 1);
    assert.match(err, new RegExp(`REFUSED ${REVIEWED_MERGE.fix}`));
    assert.deepEqual(causesOf(verdict, REVIEWED_MERGE.fix), [REFUSAL_CAUSES.WRONG_BASE]);
  });
}

test('a content-free merge that brought no refused commit is still never asked for its associations', () => {
  // The CI promote merge's association read must stay unreached even when an UNRELATED commit in
  // the range is refused, or that refusal would be masked as unverifiable.
  const commits = [
    mergeCommitLine(CONSTRUCTED.ordinaryMerge, 'chore(#627): promote v1.9.2 into release'),
    ordinaryCommitLine(CONSTRUCTED.loose, CONSTRUCTED.ordinaryParent, 'fix: pushed straight'),
  ].join('\n');
  const { code, err, verdict } = verifyInMemory({
    commits,
    merges: { [CONSTRUCTED.ordinaryMerge]: 'content-free\n' },
    pulls: {
      [CONSTRUCTED.ordinaryMerge]: new Error('the association read must not be reached'),
      [CONSTRUCTED.loose]: '[]',
    },
  });

  assert.equal(code, 1);
  assert.match(err, new RegExp(`REFUSED ${CONSTRUCTED.loose}`));
  assert.deepEqual(causesOf(verdict, CONSTRUCTED.loose), [REFUSAL_CAUSES.NO_ASSOCIATION]);
});

test('an octopus merge credits a commit it brought through ANY later parent', () => {
  const thirdParentCommit = CONSTRUCTED.loose;
  const commits = [
    `${REVIEWED_MERGE.merge} ${REVIEWED_MERGE.releaseTip} ${CONSTRUCTED.ordinaryParent} ` +
      `${thirdParentCommit}\tA Maintainer\tMerge pull request #2950`,
    ordinaryCommitLine(thirdParentCommit, REVIEWED_MERGE.releaseTip, 'fix: the third parent'),
  ].join('\n');
  const { code, out, verdict } = verifyInMemory({
    commits,
    merges: { [REVIEWED_MERGE.merge]: 'content-free\n' },
    pulls: {
      [REVIEWED_MERGE.merge]: landedPulls(REVIEWED_MERGE.merge),
      [thirdParentCommit]: hotfixLinePulls(),
    },
  });

  assert.equal(code, 0, out);
  const credited = acceptedFor({ verdict }, thirdParentCommit);
  assert.equal(credited.rule, ACCEPTANCE_RULES.MERGED_BY_REVIEWED_PULL_REQUEST);
  assert.ok(credited.detail.includes(REVIEWED_MERGE.merge), 'the crediting merge is named');
});

test('a back-merge INSIDE a reviewed PR credits nothing: only the PR merge commit itself does', () => {
  // U reached `release` unreviewed; the PR branch synced with `git merge release` (B), then landed
  // as P. GitHub lists the PR for B because B is ON its branch, but B is not its merge commit, and
  // U was already in the PR's base, outside its diff.
  const [unreviewed, feature, backMerge, prMerge] = [
    CONSTRUCTED.loose,
    REVIEWED_MERGE.fix,
    REVIEWED_MERGE.releaseTip,
    REVIEWED_MERGE.merge,
  ];
  const commits = [
    `${prMerge} ${unreviewed} ${backMerge}\tA Maintainer\tMerge pull request #2950`,
    `${backMerge} ${feature} ${unreviewed}\tA Contributor\tMerge branch 'release' into feature`,
    ordinaryCommitLine(feature, CONSTRUCTED.ordinaryParent, 'feat: reviewed work'),
    ordinaryCommitLine(unreviewed, CONSTRUCTED.ordinaryParent, 'fix: pushed straight'),
  ].join('\n');
  const { code, err, verdict } = verifyInMemory({
    commits,
    merges: { [prMerge]: 'content-free\n', [backMerge]: 'content-free\n' },
    pulls: {
      [prMerge]: landedPulls(prMerge),
      [backMerge]: landedPulls(prMerge),
      [feature]: landedPulls(prMerge),
      [unreviewed]: '[]',
    },
  });

  assert.equal(code, 1);
  assert.match(err, new RegExp(`REFUSED ${unreviewed}`));
  assert.deepEqual(causesOf(verdict, unreviewed), [REFUSAL_CAUSES.NO_ASSOCIATION]);
});

test('a merge listed by a PR that is NOT its merge commit credits nothing it brought', () => {
  const { code, err, verdict } = verifyInMemory({
    commits: reviewedMergeRange(),
    merges: { [REVIEWED_MERGE.merge]: 'content-free\n', [REVIEWED_MERGE.fix]: 'parent-count 1\n' },
    // The captured payload's merge_commit_sha is its own pull request's merge, not this one.
    pulls: { [REVIEWED_MERGE.merge]: capturedPulls(), [REVIEWED_MERGE.fix]: hotfixLinePulls() },
  });

  assert.equal(code, 1);
  assert.match(err, new RegExp(`REFUSED ${REVIEWED_MERGE.fix}`));
  assert.deepEqual(causesOf(verdict, REVIEWED_MERGE.fix), [REFUSAL_CAUSES.WRONG_BASE]);
});
