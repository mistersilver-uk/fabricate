/**
 * The summary line and rows a result states for an executed count check, read from
 * its projection's `count` alone, in the approved copy.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { executedCheckDisplay } from '../src/ui/presenters/checkDisplay.js';
import {
  countBotched,
  countEvidenceRows,
  countSummaryText,
  statesCountEvidence,
} from '../src/ui/presenters/countEvidenceRows.js';

import { NOT_PUBLIC } from './helpers/checkEvidenceFixtures.js';
import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const PUBLIC = { rollMode: 'publicroll', secret: false };
const keyedLocalize = createKeyedI18n({ fillSlots: true }).localize;
/** The text the card renders for a `FABRICATE.Check.*` key once its slots are filled. */
const K = (name, data = null) => rendered(`FABRICATE.Check.${name}`, data);
const BOUGHT_LINE = { pool: 3, die: 20, unbought: 2, bought: 1, symbol: '≤', threshold: 14 };
const NET = (data) => rendered('FABRICATE.Admin.Manager.Checks.Simulator.CountNet', data);
const summary = (pool, die, symbol, threshold) =>
  K('CountEvidence.Summary', { pool, die, symbol, threshold });

/** A count projection: a d10 pool of 6 at 8 or above, two dice rolled; `count` overrides it. */
function counted({ direction = 'over', comparison = 'meet', preRolls, count = {} } = {}) {
  const { pool, threshold, ...rest } = count;
  return executedCheckDisplay({
    data: {
      product: 'count',
      direction,
      comparison,
      total: rest.net ?? 1,
      target: 8,
      ...(preRolls && { preRolls }),
    },
    visibility: PUBLIC,
    countDisplay: {
      die: 10,
      results: [
        { index: 0, face: 9, active: true, qualified: true },
        { index: 1, face: 1, active: true, cancelled: true },
      ],
      qualified: 1,
      cancelled: 1,
      net: 0,
      required: 2,
      margin: -2,
      zeroPool: false,
      pool: { base: 6, terms: [], rolled: 6, ...pool },
      threshold: { anchor: 8, source: 'fixed', terms: [], effective: 8, ...threshold },
      ...rest,
    },
  });
}

const rows = (display) =>
  countEvidenceRows(display, keyedLocalize).map(({ id, text, tone }) => [id, text, tone]);

test('a fixed, unmoved threshold states Count and Needed, with the margin signed', () => {
  const display = counted({ count: { net: 3, margin: 1, qualified: 3, cancelled: 0 } });
  assert.equal(countSummaryText(display, keyedLocalize), summary(6, 10, '≥', 8));
  assert.deepEqual(rows(display), [
    ['count', NET({ qualified: 3, cancelled: 0, net: 3 }), undefined],
    ['needed', K('CountEvidence.NeededMargin', { required: 2, margin: '+1' }), undefined],
  ]);
  assert.equal(countBotched(display), false);
});

test('a botch reads its net with the true minus in the danger tone, and Needed names the botch', () => {
  const display = counted({ count: { net: -1, margin: -3, qualified: 1, cancelled: 2 } });
  assert.deepEqual(rows(display), [
    ['count', NET({ qualified: 1, cancelled: 2, net: '−1' }), 'danger'],
    ['needed', K('CountEvidence.NeededBotch', { required: 2 }), undefined],
  ]);
  assert.equal(countBotched(display), true);
});

test('a pool grown by modifiers says so, and a character threshold moved by one states both', () => {
  const display = counted({
    direction: 'under',
    count: {
      net: 2,
      margin: 0,
      pool: { base: 2, rolled: 3, terms: [{ source: 'library', value: 1 }] },
      threshold: {
        anchor: 13,
        source: 'character',
        effective: 14,
        terms: [{ source: 'situational', value: 1 }],
      },
    },
  });
  assert.equal(
    countSummaryText(display, keyedLocalize),
    K('CountEvidence.SummaryGrown', { pool: 3, die: 10, symbol: '≤', threshold: 14, grown: '+1' })
  );
  const rule = K('CountEvidence.SuccessOnCharacter', { symbol: '≤', threshold: 14, value: 13 });
  assert.deepEqual(rows(display)[0], [
    'successOn',
    K('CountEvidence.SuccessOnMoved', { rule, moved: '+1' }),
    undefined,
  ]);
});

test('a moved threshold reads signed by its benefit, as the prompt signs it, in either direction', () => {
  const moved = (direction, comparison, effective) =>
    rows(counted({ direction, comparison, count: { threshold: { effective } } }))[0][1];
  const read = (symbol, threshold, step) =>
    K('CountEvidence.SuccessOnMoved', {
      rule: K('CountEvidence.SuccessOnFixed', { symbol, threshold }),
      moved: step,
    });
  assert.equal(moved('over', 'meet', 7), read('≥', 7, '+1'), 'a +1 Tool bonus');
  assert.equal(moved('over', 'exceed', 7), read('>', 7, '+1'));
  assert.equal(moved('over', 'meet', 9), read('≥', 9, '−1'), 'a penalty');
  assert.equal(moved('under', 'meet', 9), read('≤', 9, '+1'));
  assert.equal(moved('under', 'meet', 7), read('≤', 7, '−1'));
});

test('Pre-rolled states the dice a rolled bonus added and the threshold it moved', () => {
  const preRolls = [
    { source: 'situational', label: '', expression: '(1d4)', total: 3, destination: 'pool' },
    { source: 'library', label: 'Knack', expression: '1d2', total: 2, destination: 'threshold' },
  ];
  const over = rows(counted({ preRolls })).find(([id]) => id === 'preRolled');
  const situational = K('Evidence.SituationalLabel');
  const dice = K('CountEvidence.PreRollDice', { label: situational, formula: '1d4', total: 3 });
  const knack = (moved) =>
    K('CountEvidence.PreRollThreshold', { label: 'Knack', formula: '1d2', total: 2, moved });
  assert.equal(over[1], `${dice}; ${knack('+2')}`);
  const under = rows(counted({ direction: 'under', preRolls })).find(([id]) => id === 'preRolled');
  assert.equal(under[1], `${dice}; ${knack('+2')}`, 'signed by the benefit either way');
  const penalty = [{ ...preRolls[1], total: -2 }];
  const lowered = rows(counted({ preRolls: penalty })).find(([id]) => id === 'preRolled');
  const penalized = { label: 'Knack', formula: '1d2', total: '−2', moved: '−2' };
  const negative = K('CountEvidence.PreRollThreshold', penalized);
  assert.equal(lowered[1], negative, 'a rolled penalty reads negative');
});

test('Pre-rolled names one die in the singular and a negative roll as dice removed', () => {
  const preRolled = (total) =>
    rows(
      counted({
        preRolls: [
          { source: 'situational', label: '', expression: '1d4', total, destination: 'pool' },
        ],
      })
    ).find(([id]) => id === 'preRolled')[1];
  const label = K('Evidence.SituationalLabel');
  const facts = (total, removed = 0) => ({ label, formula: '1d4', total, removed });
  assert.equal(preRolled(1), K('CountEvidence.PreRollDiceOne', facts(1)));
  assert.equal(preRolled(-2), K('CountEvidence.PreRollDiceRemoved', facts('−2', 2)));
  assert.equal(preRolled(-1), K('CountEvidence.PreRollDiceRemovedOne', facts('−1', 1)));
});

test('a check with no required count, progressive or fixed-range, states no Needed row', () => {
  const display = counted({ count: { required: null, margin: null, net: 2 } });
  assert.deepEqual(
    rows(display).map(([id]) => id),
    ['count']
  );
});

test('a zero pool states why it rolled nothing, naming one source or several', () => {
  const zero = (terms) =>
    counted({
      count: {
        net: null,
        qualified: null,
        cancelled: null,
        results: [],
        zeroPool: true,
        required: 1,
        pool: { base: 6, rolled: 0, terms },
      },
    });
  const one = zero([{ source: 'situational', value: -6 }]);
  const situational = K('CountEvidence.SourceSituational');
  const zeroed = { base: 6, die: 10, change: '− 6', source: situational };
  assert.equal(countSummaryText(one, keyedLocalize), K('CountEvidence.SummaryZero', zeroed));
  assert.deepEqual(rows(one), [
    ['pool', K('CountEvidence.PoolReduced', { source: situational, change: '−6' }), undefined],
    ['result', K('CountEvidence.ZeroPoolResult'), undefined],
  ]);
  assert.deepEqual(one.count.tiles, { tiles: [], more: 0 });

  const several = zero([
    { source: 'tool', value: -2 },
    { source: 'library', value: -4 },
  ]);
  const modifiers = { ...zeroed, source: K('CountEvidence.SourceModifiers') };
  assert.equal(countSummaryText(several, keyedLocalize), K('CountEvidence.SummaryZero', modifiers));
  assert.equal(rows(several)[0][1], K('CountEvidence.PoolReducedSeveral', { change: '−6' }));

  const bare = zero([]);
  assert.equal(
    countSummaryText(bare, keyedLocalize),
    K('CountEvidence.SummaryZeroBare', { base: 6, die: 10 })
  );
  assert.deepEqual(
    rows(bare).map(([id]) => id),
    ['result']
  );
});

test('a summed check or a count without executed dice states no count evidence', () => {
  const summed = executedCheckDisplay({
    data: { product: 'sum', direction: 'under', comparison: 'meet', total: 9, target: 12 },
    visibility: PUBLIC,
  });
  const undiced = executedCheckDisplay({
    data: { product: 'count', direction: 'over', comparison: 'meet', total: 1, target: 8 },
    visibility: PUBLIC,
  });
  for (const display of [summed, undiced, null]) {
    assert.equal(statesCountEvidence(display), false);
    assert.equal(countSummaryText(display, keyedLocalize), '');
    assert.deepEqual(countEvidenceRows(display, keyedLocalize), []);
  }
});

/** Frame 39: three d20s under 14, the last of them bought with a point of Momentum. */
function bought({ visibility = PUBLIC, resourceLabel = 'Momentum', pool, terms = [] } = {}) {
  return executedCheckDisplay({
    data: {
      product: 'count',
      direction: 'under',
      comparison: 'meet',
      total: 1,
      target: 14,
      boughtDice: { count: 1, source: 'macro' },
    },
    visibility,
    countDisplay: {
      die: 20,
      bought: 1,
      resourceLabel,
      results: [
        { index: 0, face: 1, active: true, qualified: true },
        { index: 1, face: 20, active: true, cancelled: true },
        { index: 2, face: 11, active: true, qualified: true },
      ],
      qualified: 2,
      cancelled: 1,
      net: 1,
      required: 1,
      margin: 0,
      zeroPool: false,
      pool: { base: 2, terms, rolled: 3, ...pool },
      threshold: { anchor: 14, source: 'fixed', terms: [], effective: 14 },
    },
  });
}

test('a count that bought dice states them in its summary and its Additional dice row', () => {
  const display = bought();
  assert.equal(countSummaryText(display, keyedLocalize), K('BoughtDice.Summary', BOUGHT_LINE));
  assert.deepEqual(rows(display), [
    ['count', NET({ qualified: 2, cancelled: 1, net: 1 }), undefined],
    ['needed', K('CountEvidence.NeededMargin', { required: 1, margin: '+0' }), undefined],
    [
      'additionalDice',
      K('BoughtDice.SpentResource', { count: 1, resource: 'Momentum' }),
      undefined,
    ],
  ]);
  assert.equal(
    countEvidenceRows(display, keyedLocalize).at(-1).label,
    K('BoughtDice.Row'),
    'the row is labelled'
  );
});

test('an unlabelled resource drops its noun, and a grown pool keeps its modifier suffix', () => {
  assert.deepEqual(rows(bought({ resourceLabel: '' })).at(-1), [
    'additionalDice',
    K('BoughtDice.Spent', { count: 1 }),
    undefined,
  ]);
  const grown = bought({ pool: { rolled: 4 }, terms: [{ source: 'library', value: 1 }] });
  assert.equal(
    countSummaryText(grown, keyedLocalize),
    K('BoughtDice.SummaryGrown', { ...BOUGHT_LINE, pool: 4, unbought: 3, grown: '+1' })
  );
});

test('a secret or non-public count states no bought dice in its summary or rows', () => {
  for (const visibility of NOT_PUBLIC) {
    const display = bought({ visibility });
    assert.equal(
      countSummaryText(display, keyedLocalize),
      summary(3, 20, '≤', 14),
      JSON.stringify(visibility)
    );
    assert.ok(
      rows(display).every(([id]) => id !== 'additionalDice'),
      JSON.stringify(visibility)
    );
  }
});
