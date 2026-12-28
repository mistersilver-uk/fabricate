/**
 * The GM's task inspector names each failing rule of a misconfigured task in a localized sentence
 * of its own: every rule the engine's start-path validation words is read into one, and a task
 * needing both "at least one" and "exactly one" result set is told the second alone.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { before, describe, it } from 'node:test';

import { gatheringAmountRefusals } from '../src/systems/gatheringAmountRefusal.js';
import { unversionedChoiceRefusals } from '../src/systems/gatheringChoiceGroupAward.js';
import { validateTaskConfiguration } from '../src/systems/GatheringEngine.js';
import {
  ENGINE_RULES,
  misconfigurationRules,
  reportRefusal,
} from '../src/ui/svelte/apps/gathering/gatheringBlockedReasons.js';

import { gatheringFixture, runRealGatheringAttempt } from './helpers/real-gathering-attempt.js';
import { withRoll } from './helpers/seededRoll.js';

const en = JSON.parse(readFileSync(resolve(import.meta.dirname, '../lang/en.json'), 'utf8'));
const RULES = en.FABRICATE.App.Gathering.Detail.Rule;
const PREFIX = 'FABRICATE.App.Gathering.Detail.Rule.';
/** A key echo that refuses a rule key en.json does not ship, so a rule is told by its key. */
const localize = (key, data) => {
  if (key.startsWith(PREFIX)) assert.equal(typeof RULES[key.slice(PREFIX.length)], 'string', key);
  return data ? `${key} ${JSON.stringify(data)}` : key;
};
const refused = (task) => [
  {
    code: 'TASK_MISCONFIGURED',
    data: { taskId: task.id, errors: validateTaskConfiguration(task) },
  },
];
const step = (id) => ({ id, componentId: 'c1', quantity: 1 });
// The engine's group names reach the rules with angle brackets stripped.
const plain = (text) => text.replaceAll(/[<>]/g, '');

/** The start gate's own sentences for a Progressive step whose component has a DC of 0. */
async function progressiveGateErrors() {
  const fixture = gatheringFixture({
    mode: 'progressive',
    components: [{ id: 'coal', name: 'Coal', difficulty: 0 }],
    resultGroups: [
      { id: 'g', name: 'Steps', results: [{ id: 's', componentId: 'coal', quantity: 1 }] },
    ],
  });
  fixture.system.gatheringCraftingCheck.progressive = { rollFormula: '1d20', awardMode: 'equal' };
  const rolled = { success: true, status: 'success', value: 20, data: { total: 20 } };
  const result = await runRealGatheringAttempt({
    ...fixture,
    versioned: true,
    resolvedCheckResult: rolled,
  });
  return result.response.blockedReasons.flatMap((reason) => reason.data?.errors ?? []);
}

describe('misconfigurationRules', () => {
  let gateErrors = [];
  before(async () => {
    gateErrors = await progressiveGateErrors();
  });

  it('tells a Progressive task with no result set one line: it needs exactly one', () => {
    const task = { id: 't', resolutionMode: 'progressive', resultGroups: [] };
    assert.equal(validateTaskConfiguration(task).length, 2, 'the engine words two rules');
    assert.deepEqual(misconfigurationRules(refused(task), localize), [`${PREFIX}ResultSetCount`]);
  });

  it('says "result set" for a Progressive task holding two, and for a routed task holding none', () => {
    const two = {
      id: 't',
      resolutionMode: 'progressive',
      resultGroups: [
        { id: 'a', name: 'A', results: [step('1')] },
        { id: 'b', name: 'B', results: [step('2')] },
      ],
    };
    assert.deepEqual(misconfigurationRules(refused(two), localize), [`${PREFIX}ResultSetCount`]);
    const routed = { id: 't', resolutionMode: 'routed', resultGroups: [] };
    const rules = misconfigurationRules(refused(routed), localize);
    assert.ok(rules.includes(`${PREFIX}ResultSetNone`), rules.join(' | '));
    const words = [RULES.ResultSetCount, RULES.ResultSetNone];
    assert.ok(
      words.every((rule) => /result set/.test(rule)),
      'both say "result set"'
    );
  });

  // One broken task per rule, run through the real validator, so a reworded engine sentence that
  // no longer matches its rule fails here rather than reaching a GM in the engine's own words.
  const result = (overrides = {}) => ({ id: 'r', componentId: 'c1', quantity: 1, ...overrides });
  const straight = (results, extra = {}) => ({
    resolutionMode: 'straight',
    resultGroups: [{ id: 'g', name: 'Ore', results }],
    ...extra,
  });
  const BROKEN = {
    Mode: { resolutionMode: 'bogus' },
    ResultSetCount: { resolutionMode: 'progressive', resultGroups: [] },
    ResultSetNone: { resolutionMode: 'routed', resultGroups: [] },
    ResultSetNames: {
      resolutionMode: 'straight',
      resultGroups: [{ id: 'g', name: '', results: [result()] }],
    },
    ResultSetReserved: {
      resolutionMode: 'straight',
      resultGroups: [{ id: 'g', name: 'Failure', results: [result()] }],
    },
    ResultSetDuplicate: {
      resolutionMode: 'straight',
      resultGroups: [
        { id: 'g', name: 'Ore', results: [result()] },
        { id: 'h', name: 'ore', results: [result()] },
      ],
    },
    ResultNone: straight([]),
    ResultQuantity: straight([result({ quantity: -1 })]),
    ResultChoice: {
      resolutionMode: 'progressive',
      resultGroups: [{ id: 'g', name: 'Ore', results: [result({ alternatives: [] })] }],
    },
    ResultChoiceAllOf: straight([
      result({ alternatives: [result({ id: 'a' }), { id: 'b', allOf: [result({ id: 'c' })] }] }),
    ]),
    ResultChoiceInvalid: straight([result({ alternatives: [result({ id: 'a' })] })]),
    ResultKind: straight([result({ kind: 'essence' })]),
    ResultAmount: straight([result({ quantityFormula: 'unrollable' })]),
    ResultAmountNeverPositive: straight([result({ quantityFormula: '0' })]),
    DropRowNone: { resolutionMode: 'd100', dropRows: [] },
    DropRowRate: {
      resolutionMode: 'd100',
      dropRows: [{ id: 'r', componentId: 'c1', dropRate: 140, quantity: 1 }],
    },
    DropRowComponent: {
      resolutionMode: 'd100',
      dropRows: [{ id: 'r', dropRate: 50, quantity: 1 }],
    },
    DropRowQuantity: {
      resolutionMode: 'd100',
      dropRows: [{ id: 'r', componentId: 'c1', dropRate: 50, quantity: 0 }],
    },
    DropRowAmount: {
      resolutionMode: 'd100',
      dropRows: [
        { id: 'r', componentId: 'c1', dropRate: 50, quantity: 1, quantityFormula: 'unrollable' },
      ],
    },
    DropRowAmountNeverPositive: {
      resolutionMode: 'd100',
      dropRows: [{ id: 'r', componentId: 'c1', dropRate: 50, quantity: 1, quantityFormula: '0' }],
    },
    CheckFormula: {
      resolutionMode: 'routed',
      resultGroups: [{ id: 'g', name: 'Ore', results: [result()] }],
    },
    TimeRequirement: straight([result()], { timeRequirement: { hours: -1 } }),
    FailureMode: straight([result()], { failureOutcome: { mode: 'chant' } }),
    FailureText: straight([result()], { failureOutcome: { mode: 'text', text: '' } }),
    FailureMacro: straight([result()], { failureOutcome: { mode: 'macro' } }),
  };
  /** A dice engine that cannot roll `unrollable` and rolls any number as itself. */
  class NumberRoll {
    total = 0;

    constructor(formula) {
      this.formula = formula;
    }
    evaluateSync() {
      if (this.formula === 'unrollable') throw new Error('not a formula');
      this.total = Number(this.formula);
      return this;
    }
  }

  it('reads each rule the engine words for a broken task into its own key, and reaches every rule', () =>
    withRoll(NumberRoll, () => {
      const hit = new Set();
      for (const [rule, task] of Object.entries(BROKEN)) {
        const errors = validateTaskConfiguration({ id: rule, ...task });
        assert.ok(errors.length > 0, `${rule}: the task is refused`);
        for (const error of errors) {
          const entry = ENGINE_RULES.find(([pattern]) => pattern.test(plain(error)));
          assert.ok(entry, `${rule}: "${error}" has a rule`);
          hit.add(entry[1]);
        }
        const keys = misconfigurationRules(refused({ id: rule, ...task }), localize);
        assert.ok(
          keys.every((key) => key.startsWith(PREFIX)),
          `${rule}: ${keys.join(' | ')}`
        );
        assert.ok(
          keys.some((key) => key.split(' ', 1)[0] === `${PREFIX}${rule}`),
          `${rule}: its own rule is told, among ${keys.join(' | ')}`
        );
      }
      // The start gate's own sentence, for a choice a start with no run journal cannot settle.
      const chosen = straight([
        result({ alternatives: [result({ id: 'a' }), result({ id: 'b' })] }),
      ]);
      for (const error of unversionedChoiceRefusals({ task: chosen }, true)) {
        const entry = ENGINE_RULES.find(([pattern]) => pattern.test(plain(error)));
        assert.equal(entry?.[1], `${PREFIX}ResultChoiceUnversioned`, `"${error}" has its rule`);
        hit.add(entry[1]);
      }
      // The start gate's own sentence, for an amount this character's roll data cannot total.
      const unrollable = { resolutionMode: 'd100', dropRows: [{ quantityFormula: 'unrollable' }] };
      for (const error of gatheringAmountRefusals(unrollable, null, NumberRoll)) {
        const entry = ENGINE_RULES.find(([pattern]) => pattern.test(plain(error)));
        assert.equal(entry?.[1], `${PREFIX}AmountForCharacter`, `"${error}" has its rule`);
        hit.add(entry[1]);
      }
      assert.ok(gateErrors.length > 0, 'the start gate refuses a step with no DC');
      for (const error of gateErrors) {
        const entry = ENGINE_RULES.find(([pattern]) => pattern.test(plain(error)));
        assert.equal(entry?.[1], `${PREFIX}StepDifficulty`, `"${error}" has its rule`);
        hit.add(entry[1]);
      }
      assert.deepEqual(
        misconfigurationRules(
          [{ code: 'TASK_MISCONFIGURED', data: { errors: gateErrors } }],
          localize
        ),
        [`${PREFIX}StepDifficulty ${JSON.stringify({ name: 'Coal' })}`]
      );
      const missed = ENGINE_RULES.map(([, key]) => key).filter((key) => !hit.has(key));
      assert.deepEqual(missed, [], 'every rule is reached by a real engine sentence');
    }));

  it('leaves an engine sentence no rule names in its own words', () => {
    const errors = ['Gathering result has a shape nobody has named yet'];
    const reasons = [{ code: 'TASK_MISCONFIGURED', data: { errors } }];
    assert.deepEqual(misconfigurationRules(reasons, localize), errors);
  });

  it('fills a result set name into its sentence', () => {
    const errors = ['Gathering result group "Ore" duplicates "ore"'];
    const reasons = [{ code: 'TASK_MISCONFIGURED', data: { errors } }];
    assert.deepEqual(misconfigurationRules(reasons, localize), [
      `${PREFIX}ResultSetDuplicate ${JSON.stringify({ name: 'Ore', other: 'ore' })}`,
    ]);
    assert.match(RULES.ResultSetDuplicate, /\{name\}.*\{other\}/, 'both names are slots');
  });
});

describe('reportRefusal', () => {
  const misconfigured = [{ code: 'TASK_MISCONFIGURED', data: { errors: ['x'] } }];
  const quiet = (run) => {
    const warn = console.warn;
    console.warn = () => {};
    try {
      return run();
    } finally {
      console.warn = warn;
    }
  };

  it('notifies everyone, and keeps a misconfigured refusal for a GM alone', () => {
    const notes = [];
    const notify = (message) => {
      notes.push(message);
    };
    const key = (k) => k;
    assert.equal(
      quiet(() => reportRefusal(misconfigured, key, notify, true)),
      misconfigured
    );
    assert.equal(reportRefusal(misconfigured, key, notify, false), null);
    const tools = [{ code: 'TOOL_BLOCKED' }];
    assert.equal(
      quiet(() => reportRefusal(tools, key, notify, true)),
      null
    );
    assert.equal(notes.length, 3, 'each refusal is notified');
  });
});
