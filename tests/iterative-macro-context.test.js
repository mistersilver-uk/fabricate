/** `context.iterative`'s facts, read from a step state (`data-models` § Property Macro Contract). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { iterativeMacroFacts } from '../src/systems/iterative/iterativeMacroContext.js';
import {
  appendAttemptEntry,
  archiveRunTerms,
  ITERATIVE_LOG_LIMIT,
} from '../src/systems/iterative/iterativeStepState.js';
import { ITERATIVE_STEP_STATE_VERSION } from '../src/systems/iterative/preflightAttempt.js';

import { logEntry, state } from './helpers/iterativeAttemptFixtures.js';

const hit = (value) => ({ success: true, outcomeId: 'hit', value });
const miss = { success: false, outcomeId: 'miss', value: 3 };

/** `count` attempts, each checked `checkOf(n)`, ended at the last one on group `g`. */
function ended(count, checkOf, kind = 'success') {
  let current = state({ values: { heat: 9, temper: 2 } });
  for (let n = 1; n <= count; n += 1) {
    current = appendAttemptEntry(current, { ...logEntry(n, 'hammer'), check: checkOf(n) }, `a${n}`);
  }
  return { ...current, terminal: { kind, attempt: count, resultGroupId: 'g' } };
}

const facts = (check, kind = 'success', attempt = 2) => ({
  counters: { heat: 9, ember: 5, fuel: 3, temper: 2 },
  terminal: { kind, attempt, resultGroupId: 'g' },
  check,
});

describe('iterativeMacroFacts', () => {
  it('answers null for an absent, unsupported or unended state', () => {
    assert.equal(iterativeMacroFacts(undefined), null);
    assert.equal(iterativeMacroFacts(null), null);
    const newer = { ...ended(1, () => miss), version: ITERATIVE_STEP_STATE_VERSION + 1 };
    assert.equal(iterativeMacroFacts(newer), null);
    assert.equal(iterativeMacroFacts(state()), null);
  });

  it('keys every counter by id and reads the terminal attempt, not the first', () => {
    const raw = ended(2, (n) => (n === 1 ? miss : hit(17)));
    assert.deepEqual(iterativeMacroFacts(raw), facts(hit(17)));
  });

  it('reads a failure and an unchecked terminal attempt as such', () => {
    assert.deepEqual(iterativeMacroFacts(ended(2, () => null, 'failure')), facts(null, 'failure'));
  });

  it('carries a landed check whole', () => {
    const landed = { success: true, outcomeId: 'hit', value: null, landed: true };
    assert.deepEqual(iterativeMacroFacts(ended(2, () => landed)).check, landed);
  });

  it('reads the newest entry once the log is compacted past its limit', () => {
    const count = ITERATIVE_LOG_LIMIT + 3;
    const raw = ended(count, (n) => hit(n));
    assert.equal(raw.log.length, ITERATIVE_LOG_LIMIT);
    assert.notEqual(raw.compacted, null);
    assert.deepEqual(iterativeMacroFacts(raw), facts(hit(count), 'success', count));
  });

  it('reads the same facts from the archived, trimmed state', () => {
    const raw = ended(14, (n) => hit(n));
    const run = { steps: [{ iterative: raw }] };
    archiveRunTerms(run);
    assert.equal(run.steps[0].iterative.log.length, 10);
    assert.deepEqual(iterativeMacroFacts(run.steps[0].iterative), facts(hit(14), 'success', 14));
  });
});
