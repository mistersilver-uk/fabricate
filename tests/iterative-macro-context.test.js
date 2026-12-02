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
import { iterativeMember } from '../src/systems/propertyMacroContext.js';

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

const endedAt = (attempt, extra = {}) =>
  state({
    log: [{ ...logEntry(attempt, 'hammer'), check: { success: true, outcomeId: 'hit', value: 5 } }],
    terminal: { kind: 'success', attempt, resultGroupId: 'g' },
    ...extra,
  });

describe('iterativeMacroFacts: shapes the state can take', () => {
  it('drops a counter entry that is not an object', () => {
    const raw = endedAt(1, {
      counters: [null, 3, ['heat', 1], 'x', { counterId: 'heat', value: 4 }],
    });
    assert.deepEqual(iterativeMacroFacts(raw).counters, { heat: 4 });
  });

  it('tolerates a null log entry beside the terminal attempt', () => {
    const raw = endedAt(2);
    raw.log = [null, { ...logEntry(2, 'hammer'), check: { success: true, value: 8 } }];
    assert.deepEqual(iterativeMacroFacts(raw).check, { success: true, value: 8 });
  });

  it('reads a null check, never undefined, when no entry carries the terminal attempt', () => {
    const raw = endedAt(1, { terminal: { kind: 'failure', attempt: 9, resultGroupId: null } });
    assert.equal(iterativeMacroFacts(raw).check, null);
  });

  it('never shares a reference with the step state it read', () => {
    const raw = endedAt(1);
    const read = iterativeMacroFacts(raw);
    read.counters.heat = 999;
    read.check.value = 999;
    read.terminal.attempt = 999;
    assert.equal(raw.counters.find((entry) => entry.counterId === 'heat').value, 2);
    assert.equal(raw.log[0].check.value, 5);
    assert.equal(raw.terminal.attempt, 1);
  });

  it('is plain JSON: it survives structuredClone and a JSON round trip unchanged', () => {
    const read = iterativeMacroFacts(endedAt(1));
    assert.deepEqual(structuredClone(read), read);
    assert.deepEqual(JSON.parse(JSON.stringify(read)), read);
  });
});

describe('iterativeMacroFacts: a forged step state (player-writable flags) is bounded', () => {
  const forged = () =>
    endedAt(1, {
      counters: JSON.parse(
        '[{"counterId":"__proto__","value":9},{"counterId":"constructor","value":8},{"counterId":"heat","value":1}]'
      ),
    });

  it('answers null for a newer state version, whatever it claims to have ended', () => {
    assert.equal(iterativeMacroFacts({ ...forged(), version: 999 }), null);
  });

  it('hands a macro only key-safe counter ids, numeric values and a scalar terminal', () => {
    const raw = forged();
    raw.counters.push(
      { counterId: 'prototype', value: 1 },
      { counterId: 'a.b', value: 1 },
      { counterId: 'toString x', value: 1 },
      { counterId: 7, value: 1 },
      { counterId: 'fuel', value: 'many' },
      { counterId: 'ember', value: Infinity },
      { counterId: 'temper-2', value: -3 }
    );
    raw.terminal = { kind: { deep: [] }, attempt: '1', resultGroupId: { x: 1 } };
    const { counters, terminal, check } = iterativeMacroFacts(raw);
    assert.deepEqual(Object.keys(counters), ['heat', 'temper-2']);
    assert.equal(Object.getPrototypeOf(counters), Object.prototype);
    assert.equal(Object.hasOwn(counters, '__proto__'), false);
    assert.deepEqual(terminal, { kind: '', attempt: 1, resultGroupId: null });
    assert.deepEqual(check, { success: true, outcomeId: 'hit', value: 5 }, 'matched as attempt 1');
  });

  it('reads a terminal attempt that is not a finite number as 0', () => {
    for (const attempt of [{ n: 1 }, 'x', null, NaN, '']) {
      const raw = endedAt(1, { terminal: { kind: 'success', attempt, resultGroupId: 'g' } });
      assert.equal(iterativeMacroFacts(raw).terminal.attempt, 0, String(attempt));
    }
  });

  it('keeps at most the first 64 key-safe counters', () => {
    const many = Array.from({ length: 70 }, (_, n) => ({ counterId: `c${n}`, value: n }));
    const kept = iterativeMacroFacts(endedAt(1, { counters: [{ counterId: 'a.b' }, ...many] }));
    assert.deepEqual(
      Object.keys(kept.counters),
      many.slice(0, 64).map((entry) => entry.counterId)
    );
  });

  it('reads a check over 16 KB serialised as null, and one at the limit whole', () => {
    const sized = (length) => {
      const raw = endedAt(1);
      raw.log[0].check = { note: '' };
      const overhead = JSON.stringify(raw.log[0].check).length;
      raw.log[0].check.note = 'x'.repeat(length - overhead);
      return raw;
    };
    assert.equal(iterativeMacroFacts(sized(16 * 1024)).check.note.length > 0, true);
    assert.equal(iterativeMacroFacts(sized(16 * 1024 + 1)).check, null);
  });

  it('builds the member without throwing for a deeply nested forged terminal', () => {
    let deep = [];
    for (let depth = 0; depth < 200_000; depth += 1) deep = [deep];
    const raw = endedAt(1, { terminal: { kind: deep, attempt: deep, resultGroupId: deep } });
    const read = iterativeMacroFacts(raw);
    assert.deepEqual(read.terminal, { kind: '', attempt: 0, resultGroupId: null });
    assert.doesNotThrow(() => iterativeMember(read));
  });
});
