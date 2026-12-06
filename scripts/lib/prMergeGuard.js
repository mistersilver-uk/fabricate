/**
 * The merge guard's pure decision: given a PR, its base comparison, the head's check runs and
 * legacy statuses, and the base branch's required checks, list every reason the merge must not
 * happen. An empty list is the only path to a merge.
 */

/** Stable reason codes; callers and tests match on these, never on the detail text. */
export const REASON = Object.freeze({
  usage: 'usage',
  missingExpectHead: 'missing-expect-head',
  notOpen: 'not-open',
  draft: 'draft',
  notMergeable: 'not-mergeable',
  headMoved: 'head-moved',
  behindBase: 'behind-base',
  checkNotGreen: 'check-not-green',
  statusNotGreen: 'status-not-green',
  requiredCheckMissing: 'required-check-missing',
  noCheckRuns: 'no-check-runs',
  ghError: 'gh-error',
});

const GREEN_CONCLUSIONS = new Set(['success', 'neutral', 'skipped']);
const RED_STATUS_STATES = new Set(['pending', 'failure', 'error']);

/**
 * Keep the newest item per key. Newer means a later timestamp, then a higher id; an item with no
 * timestamp ranks newest, so an unstarted re-run is never hidden behind an older result.
 */
export function latestPerKey(items, keyOf, timeOf) {
  const latest = new Map();
  for (const item of items) {
    const key = keyOf(item);
    const current = latest.get(key);
    if (!current || isNewer(item, current, timeOf)) latest.set(key, item);
  }
  return [...latest.values()];
}

function isNewer(candidate, current, timeOf) {
  const a = timeOf(candidate) ?? null;
  const b = timeOf(current) ?? null;
  if (a !== b) {
    if (a === null) return true;
    if (b === null) return false;
    return a > b;
  }
  return (candidate.id ?? 0) > (current.id ?? 0);
}

/** The required status-check contexts named by a `GET rules/branches/{branch}` response. */
export function requiredContexts(rules) {
  return (rules ?? []).flatMap((rule) =>
    rule?.type === 'required_status_checks'
      ? (rule.parameters?.required_status_checks ?? []).map((check) => check.context)
      : []
  );
}

function prReasons(pr, expectHead) {
  const reasons = [];
  if (pr?.state !== 'open') reasons.push({ code: REASON.notOpen, detail: `state ${pr?.state}` });
  if (pr?.draft !== false) reasons.push({ code: REASON.draft, detail: 'the PR is a draft' });
  if (pr?.mergeable === false) {
    reasons.push({ code: REASON.notMergeable, detail: 'GitHub reports a conflict' });
  }
  if (pr?.head?.sha !== expectHead) {
    reasons.push({ code: REASON.headMoved, detail: `head is ${pr?.head?.sha}` });
  }
  return reasons;
}

function compareReasons(compare) {
  const behind = compare?.behind_by;
  if (Number.isFinite(behind) && behind === 0) return [];
  return [{ code: REASON.behindBase, detail: `behind_by ${behind}` }];
}

function checkRunReasons(checkRuns) {
  if (checkRuns.length === 0) return [{ code: REASON.noCheckRuns, detail: 'no check run on head' }];
  const latest = latestPerKey(
    checkRuns,
    (run) => run.name,
    (run) => run.completed_at ?? run.started_at
  );
  return latest
    .filter((run) => run.status !== 'completed' || !GREEN_CONCLUSIONS.has(run.conclusion))
    .map((run) => ({
      code: REASON.checkNotGreen,
      detail: `${run.name}: ${run.status}/${run.conclusion}`,
    }));
}

function statusReasons(statuses) {
  const latest = latestPerKey(
    statuses,
    (status) => status.context,
    (status) => status.updated_at ?? status.created_at
  );
  return latest
    .filter((status) => RED_STATUS_STATES.has(status.state))
    .map((status) => ({
      code: REASON.statusNotGreen,
      detail: `${status.context}: ${status.state}`,
    }));
}

function requiredReasons(required, checkRuns, statuses) {
  const present = new Set([
    ...checkRuns.map((run) => run.name),
    ...statuses.map((status) => status.context),
  ]);
  return required
    .filter((context) => !present.has(context))
    .map((context) => ({ code: REASON.requiredCheckMissing, detail: context }));
}

/**
 * Decide whether a PR may merge at `expectHead`.
 *
 * @returns {{ok: boolean, reasons: Array<{code: string, detail?: string}>}}
 */
export function decide({ pr, compare, checkRuns = [], statuses = [], required = [], expectHead }) {
  if (!expectHead) {
    return { ok: false, reasons: [{ code: REASON.missingExpectHead, detail: '--expect-head' }] };
  }
  const reasons = [
    ...prReasons(pr, expectHead),
    ...compareReasons(compare),
    ...checkRunReasons(checkRuns),
    ...statusReasons(statuses),
    ...requiredReasons(required, checkRuns, statuses),
  ];
  return { ok: reasons.length === 0, reasons };
}
