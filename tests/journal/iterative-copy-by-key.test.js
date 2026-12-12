/**
 * The Workpiece presenters' choices between keys and slots, read under the keyed `game.i18n`:
 * which outcome label, delta chips, changed words, header words and circumstance follow text a
 * reading draws, and how a rule reads, asserted by key and data rather than by wording.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import {
  checkReading,
  deltaChips,
  outcomeLabel,
} from '../../src/ui/presenters/iterative/iterativeAttempts.js';
import { circumstanceBanner } from '../../src/ui/presenters/iterative/iterativeCircumstance.js';
import {
  listText,
  ruleText,
  thresholdText,
} from '../../src/ui/presenters/iterative/iterativeRuleText.js';
import {
  installWorkpieceEnv,
  workpieceKeyedLocalize as localize,
  workpieceModel,
} from '../helpers/iterativeJournalListing.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';

const ITERATIVE = 'FABRICATE.App.Journal.Iterative';
const L = (key, data = null) => localized(`${ITERATIVE}.${key}`, data);
let restore;
before(() => {
  installWorkpieceEnv();
  restore = installKeyedI18n();
});
after(() => restore());

const modelOf = (state) => workpieceModel(state, { localize });

describe('the check reading', () => {
  const NAMES = { counter: (id) => ({ heat: 'Heat', shape: 'Shape' })[id] ?? '' };

  test('names a tier by its authored name, else the shipped success or failure', () => {
    const tiers = new Map([['fine', 'Fine Edge']]);
    assert.equal(outcomeLabel({ outcomeId: 'fine', success: true }, tiers, localize), 'Fine Edge');
    assert.equal(
      outcomeLabel({ success: true }, new Map(), localize),
      localized('FABRICATE.Check.Evidence.Success')
    );
    assert.equal(
      outcomeLabel({ success: false }, new Map(), localize),
      localized('FABRICATE.Check.Evidence.Failure')
    );
  });

  test('states a penalty by its size and a bonus by its size, each under its own key', () => {
    const context = {
      rolls: true,
      outcomes: new Map(),
      localize,
      evaluation: { product: 'sum', direction: 'over' },
    };
    const check = { success: true, value: 14 };
    const ledgerOf = (checkBonus) =>
      checkReading(check, { ...context, circumstance: { label: 'Tide', checkBonus } }).ledgerText;
    const outcome = localized('FABRICATE.Check.Evidence.Success');
    assert.equal(
      ledgerOf(-3),
      L('Ledger.CheckPenalty', { outcome, raw: 17, bonus: 3, circumstance: 'Tide', value: 14 })
    );
    assert.equal(
      ledgerOf(3),
      L('Ledger.CheckBonus', { outcome, raw: 11, bonus: 3, circumstance: 'Tide', value: 14 })
    );
  });

  test('leaves out a delta of zero and a counter the viewer may not see, keeping the order', () => {
    const deltas = [
      { counterId: 'heat', delta: 0 },
      { counterId: 'shape', delta: 4 },
      { counterId: 'hidden', delta: 9 },
      { counterId: 'heat', delta: -2 },
    ];
    const chips = deltaChips(deltas, { labels: NAMES, localize });
    assert.deepEqual(
      chips.map(({ counterId, label }) => [counterId, label]),
      [
        ['shape', L('Chip.Add', { amount: 4, counter: 'Shape' })],
        ['heat', L('Chip.Subtract', { amount: 2, counter: 'Heat' })],
      ]
    );
  });
});

describe('the attempt rows', () => {
  test('reads one changed counter as itself, many in order, and none as nothing', () => {
    const one = modelOf('iterative-result').iterative.attempts[0];
    assert.equal(one.changed.length, 1);
    assert.equal(one.changedText, one.changed[0].label);
    assert.ok(!mentions(one.changedText, `${ITERATIVE}.Attempts.Nothing`));
    const many = modelOf('iterative-cards').iterative.attempts[0];
    assert.equal(
      many.changedText,
      L('List.Comma', { first: many.changed[0].label, next: many.changed[1].label })
    );
    const none = modelOf('iterative-list').iterative.attempts[0];
    assert.equal(none.changed.length, 0);
    assert.equal(none.changedText, L('Attempts.Nothing'));
  });
});

describe('the header words', () => {
  test('reads one session apart from many, and names a step only past the first', () => {
    assert.equal(
      modelOf('iterative-record').iterative.meta.session,
      L('Meta.SessionsOne', { count: 1 })
    );
    assert.equal(
      modelOf('iterative-history').iterative.meta.session,
      L('Meta.SessionsMany', { count: 2 })
    );
    assert.equal(modelOf('iterative-single').iterative.meta.step, '');
    assert.equal(
      modelOf('iterative-list').iterative.meta.step,
      L('Meta.StepOf', { count: 2, index: 1 })
    );
  });
});

describe('the started-with words', () => {
  test('lists the starting counters in their order, the last after "and"', () => {
    const named = (counter, value) => L('Counter.Named', { counter, formula: null, value });
    assert.equal(
      modelOf('iterative-list').iterative.meta.startedWith,
      L('Meta.StartedWith', {
        counters: L('List.And', {
          first: L('List.Comma', { first: named('Shape', 0), next: named('Integrity', 12) }),
          last: named('Heat', 60),
        }),
      })
    );
  });
});

describe('the circumstance follow text', () => {
  const followOf = (follow) =>
    circumstanceBanner(
      {
        circumstance: {
          ended: false,
          current: { id: 'good', label: 'Good', tint: 'sage' },
          follow,
        },
      },
      null,
      localize
    ).follow;
  const rolled = { kind: 'rolled', label: 'Poor', roll: '1d100' };

  test('words a bounded range, a one-sided range and no range each under its own key', () => {
    const base = { label: 'Poor', roll: '1d100' };
    assert.equal(
      followOf({ ...rolled, range: { min: 31, max: 60 } }),
      L('Circumstance.ThenOnRange', {
        ...base,
        range: L('Circumstance.Range', { min: 31, max: 60 }),
      })
    );
    assert.equal(
      followOf({ ...rolled, range: { min: 31, max: null } }),
      L('Circumstance.ThenOnRange', { ...base, range: L('Threshold.AtLeast', { value: 31 }) })
    );
    assert.equal(
      followOf({ ...rolled, range: { min: null, max: 60 } }),
      L('Circumstance.ThenOnRange', { ...base, range: L('Threshold.AtMost', { value: 60 }) })
    );
    assert.equal(
      followOf({ ...rolled, range: null }),
      L('Circumstance.ThenOn', { ...base, range: '' })
    );
    assert.equal(
      followOf({ ...rolled, range: { min: 1, max: 100 } }),
      L('Circumstance.ThenOn', { ...base, range: '' })
    );
  });

  test('words an always follow by its label and a skipped one as rolled', () => {
    assert.equal(
      followOf({ kind: 'always', label: 'Normal' }),
      L('Circumstance.Then', { label: 'Normal' })
    );
    assert.equal(followOf({ kind: 'roll' }), L('Circumstance.Rolled'));
  });
});

describe('rule text', () => {
  const labels = {
    counter: (id) => ({ heat: 'Heat' })[id] ?? null,
    action: (id) => ({ stoke: 'Stoke' })[id] ?? null,
  };
  const names = { roaring: 'Roaring', sealed: 'Sealed', chilled: 'Chilled' };
  const withStatuses = { ...labels, status: (id) => names[id] };
  const status = (op, statusIds) => ({ source: 'status', op, statusIds });
  const heat = (op, value) => L('Rule.Counter', { counter: labels.counter('heat'), op, value });
  const three = () =>
    L('List.Or', {
      first: L('List.Comma', { first: names.roaring, next: names.sealed }),
      last: names.chilled,
    });
  const two = { first: names.roaring, second: names.sealed };

  test('each source and threshold reads in words', () => {
    assert.equal(
      ruleText({ source: 'counter', counterId: 'heat', op: '<', value: 4 }, labels, localize),
      heat('<', 4)
    );
    assert.equal(
      ruleText({ source: 'sessionCount', op: '=', value: 3 }, labels, localize),
      L('Rule.Sessions', { threshold: L('Threshold.Exactly', { value: 3 }) })
    );
    assert.equal(
      ruleText({ source: 'previousAction', actionIds: ['stoke'] }, labels, localize),
      L('Rule.Previous', { actions: labels.action('stoke') })
    );
    assert.equal(
      ruleText({ source: 'counter', counterId: 'gone', op: '<', value: 4 }, labels, localize),
      null
    );
    assert.deepEqual(
      ['>=', '<=', '>', '<', '='].map((op) => thresholdText(op, 2, localize)),
      ['AtLeast', 'AtMost', 'Above', 'Below', 'Exactly'].map((key) =>
        L(`Threshold.${key}`, { value: 2 })
      )
    );
    const first = L('List.Comma', { first: 'a', next: 'b' });
    assert.equal(listText(['a', 'b', 'c'], 'any', localize), L('List.Or', { first, last: 'c' }));
  });

  test('a status rule reads which statuses are or aren’t active', () => {
    const read = (op, ids, readers = withStatuses) => ruleText(status(op, ids), readers, localize);
    assert.equal(read('in', ['roaring']), L('Rule.StatusIn', { statuses: names.roaring }));
    assert.equal(
      read('in', ['roaring', 'sealed']),
      L('Rule.StatusIn', { statuses: L('List.Or', { first: names.roaring, last: names.sealed }) })
    );
    assert.equal(read('notIn', ['roaring']), L('Rule.StatusNotIn', { statuses: names.roaring }));
    assert.equal(read('notIn', ['roaring', 'sealed']), L('Rule.StatusNeither', two));
    assert.equal(
      read('notIn', ['roaring', 'sealed', 'chilled']),
      L('Rule.StatusNoneOf', { statuses: three() })
    );
    assert.equal(read('in', ['ghost']), null, 'an unknown status');
    assert.equal(read('in', ['roaring'], labels), null, 'a reader naming none');
  });

  test('an inline status rule reads mid-sentence, and the standalone forms stay capitalised', () => {
    const both = (op, statusIds) =>
      [{}, { inline: true }].map((options) =>
        ruleText(status(op, statusIds), withStatuses, localize, options)
      );
    const pair = (key, data) => [L(`Rule.${key}`, data), L(`Rule.${key}Inline`, data)];
    const one = { statuses: names.roaring };
    assert.deepEqual(both('in', ['roaring']), pair('StatusIn', one));
    assert.deepEqual(both('notIn', ['roaring']), pair('StatusNotIn', one));
    assert.deepEqual(both('notIn', ['roaring', 'sealed']), pair('StatusNeither', two));
    assert.deepEqual(
      both('notIn', ['roaring', 'sealed', 'chilled']),
      pair('StatusNoneOf', { statuses: three() })
    );
    const counter = { source: 'counter', counterId: 'heat', op: '>=', value: 3 };
    const anyOf = (options) =>
      listText(
        [status('notIn', ['roaring', 'sealed']), counter].map((entry) =>
          ruleText(entry, withStatuses, localize, options)
        ),
        'any',
        localize
      );
    const [standalone, inline] = pair('StatusNeither', two);
    assert.equal(anyOf({}), L('List.Or', { first: standalone, last: heat('≥', 3) }));
    assert.equal(anyOf({ inline: true }), L('List.Or', { first: inline, last: heat('≥', 3) }));
  });
});
