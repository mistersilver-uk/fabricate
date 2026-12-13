import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CHECK_NEVER_FAILS,
  CHECK_TO_ISSUES,
  allChecksDetail,
  checksValidationRowStates,
} from '../src/ui/svelte/apps/manager/checks/checksValidationRows.js';
import { CHECK_READINESS_ISSUE_IDS } from '../src/ui/svelte/apps/manager/checks/checksReadiness.js';
import { CHECK_TICK_LABELS } from '../src/ui/svelte/apps/manager/checks/checksCopy.js';

import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const check = (id, satisfied) => ({ id, satisfied });
const issue = (id, severity = 'warning', data = null) => ({ id, severity, data });

describe('CHECK_TO_ISSUES', () => {
  it('names only registered issue ids, and is frozen', () => {
    assert.ok(Object.isFrozen(CHECK_TO_ISSUES));
    for (const [checkId, owners] of Object.entries(CHECK_TO_ISSUES)) {
      assert.ok(Array.isArray(owners) && owners.length > 0, `${checkId} names at least one owner`);
      for (const owner of owners) {
        assert.ok(
          CHECK_READINESS_ISSUE_IDS.includes(owner),
          `${checkId} -> ${owner}, which is not a registered issue id`
        );
      }
    }
  });
});

// The completeness guard: a check id in neither map fails silently green,
// exactly the `progressiveHigherIsBetter` defect — `checksValidationRowStates`
// falls through to `issueRowStatus(null)`, which used to be masked by `ChecksValidationTab`'s
// `passRow` fallback rather than caught here. `CHECK_TICK_LABELS` is the tick-id source of truth
// `tests/checks-readiness.test.js` already proves exhaustive against the evaluator's own branches.
describe('every check id is mapped to an owning issue, or explicitly never fails', () => {
  const tickIds = Object.keys(CHECK_TICK_LABELS);

  it('is a non-vacuous sweep', () => {
    assert.ok(tickIds.length >= 20, 'CHECK_TICK_LABELS was read');
  });

  it('CHECK_TO_ISSUES and CHECK_NEVER_FAILS are disjoint', () => {
    const overlap = CHECK_NEVER_FAILS.filter((id) => Object.hasOwn(CHECK_TO_ISSUES, id));
    assert.deepEqual(overlap, [], 'an id in both is a contradiction — it both fails and never does');
  });

  it('covers every tick id, and FAILS if a mapping is removed', () => {
    const unmapped = tickIds.filter(
      (id) => !Object.hasOwn(CHECK_TO_ISSUES, id) && !CHECK_NEVER_FAILS.includes(id)
    );
    assert.deepEqual(
      unmapped,
      [],
      'these ids own no issue and are not declared exempt, so an unsatisfied check would ' +
        'fall through to a bare warn cross with no issue text, or, before the completeness guard, ' +
        'render a false-green pass: ' + unmapped.join(', ')
    );
  });
});

// The behaviour: a fault reads once, as its issue, at that issue's severity;
// the checklist line keeps its tick/cross on the SAME row rather than adding a second one.
describe('checksValidationRowStates', () => {
  it('merges a failing check with the issue it owns into ONE row', () => {
    const readiness = {
      checks: [check('hasRollFormula', false)],
      issues: [issue('noRollFormula', 'warning')],
    };
    const rows = checksValidationRowStates(readiness);
    assert.equal(rows.length, 1, 'the fault reads once, not twice');
    assert.deepEqual(rows[0], {
      checkId: 'hasRollFormula',
      satisfied: false,
      issue: readiness.issues[0],
      status: 'warn',
    });
  });

  it('leaves a satisfied check as a pass row with no issue', () => {
    const readiness = { checks: [check('hasRollFormula', true)], issues: [] };
    const rows = checksValidationRowStates(readiness);
    assert.deepEqual(rows, [
      { checkId: 'hasRollFormula', satisfied: true, issue: null, status: 'pass' },
    ]);
  });

  it('gives an issue no check claims its own route-only row', () => {
    const readiness = { checks: [], issues: [issue('modifierAverageUnavailable')] };
    const rows = checksValidationRowStates(readiness);
    assert.deepEqual(rows, [
      { checkId: '', satisfied: false, issue: readiness.issues[0], status: 'warn' },
    ]);
  });

  // A check that can fail two independent ways at once: both are real, distinct
  // faults, so both must still be reported — one merged onto the check, one on its own.
  it('claims only the first of two simultaneous owners, and keeps the second as its own row', () => {
    const dangling = issue('danglingTierStepTarget', 'warning');
    const ambiguous = issue('multipleTierStepTargets', 'warning');
    const readiness = {
      checks: [check('tierStepTargetsResolve', false)],
      issues: [dangling, ambiguous],
    };
    const rows = checksValidationRowStates(readiness);
    assert.equal(rows.length, 2, 'two distinct faults, two rows');
    assert.deepEqual(rows[0], {
      checkId: 'tierStepTargetsResolve',
      satisfied: false,
      issue: dangling,
      status: 'warn',
    });
    assert.deepEqual(rows[1], {
      checkId: '',
      satisfied: false,
      issue: ambiguous,
      status: 'warn',
    });
  });

  // The false-green regression: an unsatisfied check with no claimed issue —
  // whether `CHECK_TO_ISSUES` names an owner the readiness result did not actually raise, or an id
  // has no owner at all — must never read `pass`. Before this fix `ChecksValidationTab`'s
  // `issue ? issueRow(...) : passRow(...)` sent every unclaimed row through `passRow`, which
  // hard-coded `status: 'pass'` regardless of `satisfied`.
  it('is warn, never a false-green pass, for an unsatisfied check no issue claims', () => {
    const readiness = { checks: [check('progressiveHigherIsBetter', false)], issues: [] };
    const rows = checksValidationRowStates(readiness);
    assert.deepEqual(rows, [
      { checkId: 'progressiveHigherIsBetter', satisfied: false, issue: null, status: 'warn' },
    ]);
  });

  // The regression this suite guards: success-counting checks can fail up to seven
  // ways at once, and before this fix each one drew a generic warning checklist row AND its own
  // issue row — fourteen rows, double-counted, for seven real faults.
  it('draws exactly one row per fault, however many success-counting checks fail at once', () => {
    const ids = [
      ['countPoolReadable', 'countPoolInvalid', 'critical'],
      ['countThresholdReadable', 'countThresholdInvalid', 'critical'],
      ['countFacesOnDie', 'countFaceBeyondDie', 'warning'],
      ['countExplosionStops', 'countExplodeUnbounded', 'critical'],
      ['countTiersSetSuccesses', 'countTierWithoutSuccesses', 'warning'],
      ['countRequiredWithinMaxPool', 'countRequiredExceedsMaxPool', 'critical'],
      ['countRequiredWithinBasePool', 'countRequiredExceedsBasePool', 'warning'],
    ];
    const readiness = {
      checks: ids.map(([checkId]) => check(checkId, false)),
      issues: ids.map(([, issueId, severity]) => issue(issueId, severity)),
    };
    const rows = checksValidationRowStates(readiness);
    assert.equal(rows.length, 7, 'seven faults, seven rows — not fourteen');
    for (const [row, [checkId, , severity]] of rows.map((row, index) => [row, ids[index]])) {
      assert.equal(row.checkId, checkId);
      assert.equal(row.issue.severity, severity);
    }
  });
});

describe('allChecksDetail', () => {
  const SLOTTED = createKeyedI18n({ fillSlots: true });
  const text = (key, data) => (data ? SLOTTED.format(key, data) : SLOTTED.localize(key));
  const COUNT = 'FABRICATE.Admin.Manager.Checks.Count';
  const each = rendered(`${COUNT}.InsetEach`);
  const pool = { die: 10, base: '6', threshold: '8', required: 2 };
  const detail = (check) => allChecksDetail({ authoredMode: 'Simple', check }, text);
  const counting = (direction, overrides = {}) => ({
    product: 'count',
    direction,
    pool: { ...pool, ...overrides },
  });

  it('names an exceed comparison with >, and the meet default with ≥', () => {
    const evaluation = counting('over');
    assert.equal(detail({ thresholdMode: 'exceed', evaluation }), `Simple · 6d10 ${each} > 8`);
    assert.equal(detail({ evaluation }), `Simple · 6d10 ${each} ≥ 8`);
  });

  it('names a roll-under pool with ≤', () => {
    const evaluation = counting('under', { threshold: '3' });
    assert.equal(detail({ evaluation }), `Simple · 6d10 ${each} ≤ 3`);
  });

  it('joins the explode and cancel clauses with the same separator', () => {
    const evaluation = counting('over', {
      explode: { enabled: true, faces: { kind: 'best', value: 10 }, once: false },
      cancel: { enabled: true, faces: { kind: 'worst', value: 1 } },
    });
    assert.equal(
      detail({ rollFormula: '1d20+@abilities.int.mod', evaluation }),
      [
        `Simple · 6d10 ${each} ≥ 8`,
        rendered(`${COUNT}.InsetExplodes`, { faces: '10' }),
        rendered(`${COUNT}.InsetCancels`, { faces: '1' }),
      ].join(' · ')
    );
  });

  it('keeps a summing check on its formula', () => {
    assert.equal(detail({ rollFormula: '1d20+2' }), 'Simple · 1d20+2');
  });
});
