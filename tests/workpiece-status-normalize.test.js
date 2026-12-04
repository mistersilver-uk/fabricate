/** Workpiece Statuses, Every-session Effects, status effects and status rules: the persisted shape (#3016). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildAttemptLibrary } from '../src/systems/iterative/attemptLibrary.js';
import { evaluateCounterRule } from '../src/systems/iterative/counterRule.js';
import {
  ITERATIVE_TERMS_EXTENSION_KEYS,
  iterativeTermsEntry,
} from '../src/systems/iterative/iterativeTerms.js';
import { everySessionFault } from '../src/systems/normalize/everySessionEffects.js';
import {
  counterRuleFault,
  normalizeCounterRule,
} from '../src/systems/normalize/iterativeCounterRule.js';
import {
  ITERATIVE_LIBRARY_VERSION,
  iterativeEntryFault,
  normalizeIterativeLibrary,
} from '../src/systems/normalize/iterativeLibrary.js';
import { workpieceStatusFault } from '../src/systems/normalize/workpieceStatuses.js';

const base = (extra = {}) => ({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [{ id: 'heat', label: 'Heat' }],
  actions: [],
  ...extra,
});
const normalized = (extra) => normalizeIterativeLibrary(base(extra));
const twice = (extra) => normalizeIterativeLibrary(normalized(extra));

const COOL = {
  id: 'cool',
  when: { combine: 'all' },
  target: { kind: 'counter', counterId: 'heat' },
  op: 'subtract',
  amount: '1',
};

describe('statuses', () => {
  it('emits no key for an absent, null or empty list', () => {
    for (const statuses of [undefined, null, []]) {
      assert.ok(!Object.hasOwn(normalized({ statuses }), 'statuses'), String(statuses));
    }
  });

  it('keeps a present non-array as authored', () => {
    assert.deepEqual(normalized({ statuses: { molten: true } }).statuses, { molten: true });
  });

  it('drops a missing, malformed or repeated id, trims the label and defaults maxStacks to 1', () => {
    const { statuses } = normalized({
      statuses: [
        { id: 'molten', label: '  Molten ', description: '  Flows. ', stray: 1 },
        { label: 'No id' },
        { id: 'Bad id', label: 'Bad' },
        { id: 'molten', label: 'Repeat' },
        { id: 'brittle', label: 'Brittle', description: '  ', maxStacks: 4 },
      ],
    });
    assert.deepEqual(statuses, [
      { id: 'molten', label: 'Molten', description: 'Flows.', maxStacks: 1 },
      { id: 'brittle', label: 'Brittle', maxStacks: 4 },
    ]);
  });

  it('keeps a status whose maxStacks is not a positive integer as authored, so it blocks', () => {
    for (const maxStacks of [0, -1, 1.5, '2', null]) {
      const raw = { id: 'odd', label: ' Odd ', maxStacks, stray: true };
      const [status] = normalized({ statuses: [raw] }).statuses;
      assert.deepEqual(status, { id: 'odd', label: ' Odd ', maxStacks }, String(maxStacks));
      assert.equal(workpieceStatusFault(status), 'maxStacks');
    }
  });

  it('changes nothing on a second normalization', () => {
    const statuses = [
      { id: 'molten', label: ' Molten ' },
      { id: 'odd', label: 'Odd', maxStacks: 0 },
    ];
    assert.deepEqual(twice({ statuses }), normalized({ statuses }));
  });
});

describe('every-session effects', () => {
  it('emits no key for an absent or empty list, and keeps a present non-array as authored', () => {
    assert.ok(!Object.hasOwn(normalized({}), 'everySession'));
    assert.ok(!Object.hasOwn(normalized({ everySession: [] }), 'everySession'));
    assert.equal(normalized({ everySession: 'cool' }).everySession, 'cool');
  });

  it('keeps only combine and rules on when, dropping every check key', () => {
    const [entry] = normalized({
      everySession: [
        {
          ...COOL,
          description: ' Cools. ',
          when: {
            combine: 'any',
            checkOutcomeIds: ['hit'],
            success: true,
            value: { op: '>=', value: 3 },
            rules: [{ source: 'status', statusIds: ['molten', 'molten'] }],
          },
          stray: true,
        },
      ],
    }).everySession;
    assert.deepEqual(entry, {
      id: 'cool',
      description: 'Cools.',
      when: { combine: 'any', rules: [{ source: 'status', op: 'in', statusIds: ['molten'] }] },
      target: { kind: 'counter', counterId: 'heat' },
      op: 'subtract',
      amount: '1',
    });
  });

  it('reads an absent when as combine all, with no rules key', () => {
    const [entry] = normalized({
      everySession: [{ ...COOL, when: undefined, amount: 2 }],
    }).everySession;
    assert.deepEqual(entry.when, { combine: 'all' });
    assert.equal(entry.amount, '2');
  });

  it('keeps an entry that does not parse with only its known keys', () => {
    const kept = [
      [{ ...COOL, target: { kind: 'status', statusId: 'molten' } }, 'target'],
      [{ ...COOL, op: 'apply' }, 'op'],
      [{ ...COOL, amount: {} }, 'amount'],
      [{ ...COOL, when: { combine: 'some', value: 2 } }, 'when'],
      [{ ...COOL, when: { rules: 'x' } }, 'when'],
    ];
    for (const [raw, fault] of kept) {
      assert.equal(everySessionFault(raw), fault);
      const [entry] = normalized({ everySession: [{ ...raw, stray: true }] }).everySession;
      assert.ok(!Object.hasOwn(entry, 'stray'), fault);
      assert.equal(everySessionFault(entry), fault, 'a second pass raises the same fault');
    }
    const [, repeat] = normalized({ everySession: [COOL, { ...COOL, amount: '2' }] }).everySession;
    assert.equal(everySessionFault(repeat), null, 'the entry itself parses');
    assert.equal(repeat.amount, '2', 'a repeated id is kept, and its list fault blocks');
  });

  it('changes nothing on a second normalization', () => {
    const everySession = [COOL, { ...COOL, id: 'odd', op: 'x' }];
    assert.deepEqual(twice({ everySession }), normalized({ everySession }));
  });
});

describe('a status effect', () => {
  const action = (effect) => ({
    id: 'quench',
    label: 'Quench',
    effects: [{ id: 'melt', when: { combine: 'all' }, ...effect }],
  });
  const effectOf = (effect) => normalized({ actions: [action(effect)] }).actions[0].effects[0];

  it('applies a status for a Status Duration, blank lasting until removed', () => {
    const target = { kind: 'status', statusId: 'molten', counterId: 'heat' };
    assert.deepEqual(effectOf({ target, op: 'apply', amount: ' 1d4 ' }), {
      id: 'melt',
      when: { combine: 'all' },
      target: { kind: 'status', statusId: 'molten' },
      op: 'apply',
      amount: '1d4',
    });
    assert.equal(effectOf({ target, op: 'apply' }).amount, '');
  });

  it('always writes a blank amount on remove', () => {
    const target = { kind: 'status', statusId: 'molten' };
    assert.equal(effectOf({ target, op: 'remove', amount: '3' }).amount, '');
    assert.equal(effectOf({ target, op: 'remove', amount: {} }).amount, '');
  });

  it('keeps a status effect that does not parse with its statusId', () => {
    const faults = [
      [{ target: { kind: 'status', statusId: 'Bad id' }, op: 'apply' }, 'target'],
      [{ target: { kind: 'status', statusId: 'molten' }, op: 'add' }, 'op'],
      [{ target: { kind: 'status', statusId: 'molten' }, op: 'apply', amount: [] }, 'amount'],
      [{ target: { kind: 'counter', counterId: 'heat' }, op: 'apply' }, 'op'],
    ];
    for (const [effect, fault] of faults) {
      const kept = effectOf(effect);
      assert.equal(iterativeEntryFault('effect', kept), fault, JSON.stringify(effect));
      assert.deepEqual(kept.target, effect.target);
    }
  });
});

describe('a status rule', () => {
  it('needs a non-empty id list', () => {
    for (const statusIds of [[], undefined, ['Bad id'], 'molten']) {
      const rule = { source: 'status', statusIds };
      assert.equal(counterRuleFault(rule), 'statusIds', JSON.stringify(statusIds));
      assert.deepEqual(
        normalizeCounterRule(rule),
        statusIds === undefined ? { source: 'status' } : rule
      );
    }
  });

  it("refuses a polarity outside in and notIn, and emits 'in' for an absent one", () => {
    const odd = { source: 'status', op: 'no', statusIds: ['molten'] };
    assert.equal(counterRuleFault(odd), 'op');
    assert.deepEqual(normalizeCounterRule(odd), odd, 'kept as authored');
    assert.deepEqual(normalizeCounterRule({ source: 'status', statusIds: ['b', 'a', 'b'] }), {
      source: 'status',
      op: 'in',
      statusIds: ['b', 'a'],
    });
    const notIn = { source: 'status', op: 'notIn', statusIds: ['molten'] };
    assert.deepEqual(normalizeCounterRule(notIn), notIn);
  });

  it('holds with in when any named status is active, and with notIn when none is', () => {
    const facts = (...ids) => ({
      counters: new Map(),
      sessionCount: 0,
      previousActionId: null,
      statuses: new Map(ids.map((id) => [id, { remaining: null, stacks: 1 }])),
    });
    const rule = (op) => ({ source: 'status', op, statusIds: ['molten', 'brittle'] });
    assert.equal(evaluateCounterRule(rule('in'), facts('brittle')), true);
    assert.equal(evaluateCounterRule(rule('in'), facts('other')), false);
    assert.equal(evaluateCounterRule(rule('notIn'), facts('other')), true);
    assert.equal(evaluateCounterRule(rule('notIn'), facts('molten')), false);
    assert.equal(evaluateCounterRule({ source: 'status', statusIds: ['molten'] }, facts()), false);
    const noStatuses = { counters: new Map(), sessionCount: 0, previousActionId: null };
    assert.equal(evaluateCounterRule(rule('notIn'), noStatuses), true, 'absent facts hold none');
  });

  it('normalizes through every rule list, an E6 Modifier While included (cross test)', () => {
    const status = { source: 'status', statusIds: ['molten'] };
    const library = normalized({
      actions: [{ id: 'quench', label: 'Quench', availability: { rules: [status] } }],
      actionAdjustments: [
        {
          id: 'hot',
          op: 'multiply',
          target: 'cost',
          amount: '0.5',
          when: { combine: 'all', rules: [status, { source: 'status', op: 'no', statusIds: [] }] },
        },
      ],
    });
    const emitted = { ...status, op: 'in' };
    assert.deepEqual(library.actions[0].availability.rules, [emitted]);
    assert.deepEqual(library.actionAdjustments[0].when.rules, [
      emitted,
      { source: 'status', op: 'no', statusIds: [] },
    ]);
  });
});

describe('the terms and the attempt library', () => {
  const system = (extra) => ({ resolutionMode: 'iterative', iterative: normalized(extra) });
  const recipe = { iterative: { counters: [{ counterId: 'heat' }] } };
  const KEYS = {
    statuses: [{ id: 'molten', label: 'Molten', maxStacks: 2 }],
    everySession: [COOL],
  };

  it('names its append-only extension keys', () => {
    // Each child appends its own key (conventions 10, 13): E4's two, then E5's circumstances.
    assert.deepEqual(ITERATIVE_TERMS_EXTENSION_KEYS, ['statuses', 'everySession', 'circumstances']);
    assert.ok(Object.isFrozen(ITERATIVE_TERMS_EXTENSION_KEYS));
  });

  it('carries both lists whole, as copies a later library edit cannot reach', () => {
    const live = system(KEYS);
    const { iterative } = iterativeTermsEntry(recipe, live);
    assert.deepEqual(iterative.statuses, live.iterative.statuses);
    assert.deepEqual(iterative.everySession, live.iterative.everySession);
    live.iterative.everySession[0].amount = '9';
    live.iterative.statuses.pop();
    assert.equal(iterative.everySession[0].amount, '1');
    assert.equal(iterative.statuses.length, 1);
  });

  it('carries no key the library does not hold', () => {
    const { iterative } = iterativeTermsEntry(recipe, system({}));
    for (const key of ITERATIVE_TERMS_EXTENSION_KEYS) assert.ok(!Object.hasOwn(iterative, key));
  });

  it('exposes both lists to an attempt, [] when absent and a non-array as it stands', () => {
    const library = buildAttemptLibrary(normalized(KEYS), recipe);
    assert.deepEqual(library.statuses, KEYS.statuses);
    assert.deepEqual(library.everySession, normalized(KEYS).everySession);
    assert.deepEqual(buildAttemptLibrary(normalized({}), recipe).everySession, []);
    assert.equal(buildAttemptLibrary({ everySession: 'x' }, recipe).everySession, 'x');
  });
});

describe('the previous library version', () => {
  it('reads as this version with neither key and needs no migration', () => {
    const older = normalizeIterativeLibrary(base({ version: ITERATIVE_LIBRARY_VERSION - 1 }));
    assert.equal(older.version, ITERATIVE_LIBRARY_VERSION);
    assert.ok(!Object.hasOwn(older, 'statuses'));
    assert.ok(!Object.hasOwn(older, 'everySession'));
  });

  it('keeps a newer library verbatim, its statuses untouched', () => {
    const newer = base({ version: ITERATIVE_LIBRARY_VERSION + 1, statuses: [{ id: 'x' }] });
    assert.deepEqual(normalizeIterativeLibrary(newer), newer);
  });
});

describe('QE gaps: kept-as-authored lists, rule shape and every-session faults (#3016)', () => {
  it('keeps a falsy present non-array list as authored, and an object as a copy', () => {
    for (const value of [false, 0, '']) {
      const library = normalized({ statuses: value, everySession: value });
      assert.equal(library.statuses, value, `statuses ${JSON.stringify(value)}`);
      assert.equal(library.everySession, value, `everySession ${JSON.stringify(value)}`);
    }
    const raw = { molten: true };
    assert.notEqual(normalized({ statuses: raw }).statuses, raw, 'statuses are a copy');
    assert.notEqual(normalized({ everySession: raw }).everySession, raw, 'everySession is a copy');
  });

  it('faults a status id list when any one id is malformed', () => {
    const rule = { source: 'status', statusIds: ['molten', 'Bad id'] };
    assert.equal(counterRuleFault(rule), 'statusIds');
  });

  it('rebuilds a parsed status rule with only its three keys', () => {
    const stray = {
      source: 'status',
      op: 'notIn',
      statusIds: ['molten'],
      counterId: 'heat',
      value: 3,
      actionIds: ['stoke'],
    };
    assert.deepEqual(normalizeCounterRule(stray), {
      source: 'status',
      op: 'notIn',
      statusIds: ['molten'],
    });
  });

  it('holds nothing for a status rule that does not parse', () => {
    const facts = {
      counters: new Map(),
      sessionCount: 0,
      previousActionId: null,
      statuses: new Map(),
    };
    for (const rest of [
      { op: 'no', statusIds: ['molten'] },
      { op: 'notIn', statusIds: [] },
    ]) {
      assert.equal(evaluateCounterRule({ source: 'status', ...rest }, facts), false);
    }
  });

  it('faults an every-session id, target or when that is not well formed', () => {
    const faults = [
      [{ ...COOL, id: 'Bad id' }, 'id'],
      [{ ...COOL, target: { kind: 'counter', counterId: 'Bad id' } }, 'target'],
      [{ ...COOL, target: null }, 'target'],
      [{ ...COOL, when: 'x' }, 'when'],
      [{ ...COOL, when: [] }, 'when'],
    ];
    for (const [raw, fault] of faults) {
      assert.equal(everySessionFault(raw), fault, JSON.stringify(raw));
    }
  });

  it('drops every check key and normalizes the rules on a faulted every-session entry', () => {
    const raw = {
      ...COOL,
      op: 'x',
      when: {
        combine: 'any',
        checkOutcomeIds: ['hit'],
        success: true,
        value: { op: '>=', value: 3 },
        rules: [{ source: 'status', statusIds: ['molten'] }],
      },
    };
    const [entry] = normalized({ everySession: [raw] }).everySession;
    assert.equal(everySessionFault(entry), 'op');
    assert.deepEqual(entry.when, {
      combine: 'any',
      rules: [{ source: 'status', op: 'in', statusIds: ['molten'] }],
    });
  });

  it('keeps a status effect whose when does not parse, faulted as when', () => {
    const raw = {
      id: 'melt',
      when: { combine: 'some' },
      target: { kind: 'status', statusId: 'molten' },
      op: 'apply',
      amount: '2',
    };
    const [kept] = normalized({
      actions: [{ id: 'quench', label: 'Quench', effects: [raw] }],
    }).actions[0].effects;
    assert.equal(iterativeEntryFault('effect', kept), 'when');
    assert.deepEqual(kept.target, raw.target);
  });

  it('carries a present non-array list into the terms as it stands, each key on its own', () => {
    const recipe = { iterative: { counters: [{ counterId: 'heat' }] } };
    const termsOf = (extra) =>
      iterativeTermsEntry(recipe, { resolutionMode: 'iterative', iterative: normalized(extra) })
        .iterative;
    assert.deepEqual(termsOf({ statuses: { molten: true } }).statuses, { molten: true });
    const only = termsOf({ everySession: [COOL] });
    assert.ok(Object.hasOwn(only, 'everySession'));
    assert.ok(!Object.hasOwn(only, 'statuses'), 'a key the library lacks is not invented');
  });
});
