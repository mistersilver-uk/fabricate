/** What a trigger says about itself. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { interpolate } from '../src/ui/svelte/apps/manager/checks/checksCopy.js';
import {
  TIER_LIST_JOIN,
  summariseCondition,
  summariseEffect,
  summariseRule,
} from '../src/ui/svelte/apps/manager/checks/checkTriggerSummary.js';

import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const GROUPS = [
  { groupId: 0, label: '2d6', sides: 6 },
  { groupId: 1, label: '1d20', sides: 20 },
];
const TIER_NAMES = { 'tier-a': 'Masterwork', 'tier-b': 'Ruined' };

const NS = 'FABRICATE.Admin.Manager.Checks.Breakage.';
const COUNT_NS = 'FABRICATE.Admin.Manager.Checks.Count.Triggers.';
const i18n = createKeyedI18n({ fillSlots: true });
const say = (name, data = null) => rendered(`${NS}${name}`, data);
const OPERATORS = {
  '==': 'OpExactly',
  '<=': 'OpAtMost',
  '>=': 'OpAtLeast',
  '<': 'OpUnder',
  '>': 'OpOver',
};
const op = (operator) => say(OPERATORS[operator]);

/** Resolve a fragment the way the component does, by its key, its nested fragments first. */
function render(fragment) {
  const data = Object.fromEntries(
    Object.entries(fragment.data ?? {}).map(([key, entry]) => [
      key,
      entry && typeof entry === 'object' ? render(entry) : entry,
    ])
  );
  return i18n.format(fragment.key, data);
}

/** A fragment through its code fallbacks, for the casing of mid-sentence copy. */
function renderFallback(fragment) {
  const data = Object.fromEntries(
    Object.entries(fragment.data ?? {}).map(([key, entry]) => [
      key,
      entry && typeof entry === 'object' ? entry.fallback : entry,
    ])
  );
  return interpolate(fragment.fallback, data);
}

test('a dice-group condition names the die, the aggregate and the comparison', () => {
  const summary = summariseCondition(
    { type: 'diceGroup', groupId: 1, aggregate: 'total', operator: '==', value: 20 },
    { diceGroups: GROUPS }
  );
  assert.equal(
    render(summary),
    say('SummaryDiceGroup', {
      aggregate: say('SummaryGroupTotal'),
      die: '1d20',
      comparison: op('=='),
      value: 20,
    })
  );
});

test('it names the group it actually watches, not the first one', () => {
  const summary = summariseCondition(
    { type: 'diceGroup', groupId: 0, aggregate: 'anyDie', operator: '>=', value: 5 },
    { diceGroups: GROUPS }
  );
  assert.equal(
    render(summary),
    say('SummaryDiceGroup', {
      aggregate: say('SummaryAnyDie'),
      die: '2d6',
      comparison: op('>='),
      value: 5,
    })
  );
});

test('every operator has a WORD, never the raw symbol', () => {
  for (const operator of Object.keys(OPERATORS)) {
    const summary = summariseCondition({ type: 'rollTotal', operator, value: 15 });
    assert.equal(render(summary), say('SummaryRollTotal', { comparison: op(operator), value: 15 }));
  }
  assert.equal(
    render(summariseCondition({ type: 'rollTotal', operator: 'nonsense', value: 15 })),
    say('SummaryRollTotal', { comparison: op('=='), value: 15 }),
    'an unknown operator reads as a sentence rather than leaking the token'
  );
});

test('a progressive-value condition says VALUE, not total', () => {
  assert.equal(
    render(summariseCondition({ type: 'progressiveValue', operator: '>=', value: 12 })),
    say('SummaryProgressiveValue', { comparison: op('>='), value: 12 })
  );
});

test('an outcome-tier condition names its tiers, and says so when it names none', () => {
  assert.equal(
    render(
      summariseCondition({ type: 'outcomeTier', tierIds: ['tier-a', 'tier-b'] }, { tierNames: TIER_NAMES })
    ),
    say('SummaryOutcomeTier', {
      tiers: ['Masterwork', 'Ruined'].join(TIER_LIST_JOIN.fallback),
    })
  );
  assert.equal(
    render(summariseCondition({ type: 'outcomeTier', tierIds: [] }, { tierNames: TIER_NAMES })),
    say('SummaryOutcomeTierNone'),
    'an empty tier list matches nothing, and the readiness pass raises the same state'
  );
});

test('the effect sentence collects EVERY effect in force, not the first', () => {
  const clauses = summariseEffect(
    {
      outcome: 'failure',
      breakTools: true,
      tierStep: { mode: 'down', steps: 2, tierId: null },
    },
    { showBreakTools: true }
  );
  assert.deepEqual(clauses.map(render), [
    say('SummaryForceFailure'),
    say('SummaryStepDown', { steps: 2 }),
    say('SummaryBreakTools'),
  ]);
});

test('a one-tier step is said in the singular', () => {
  const step = (mode, steps) =>
    summariseEffect({ outcome: 'none', tierStep: { mode, steps, tierId: null } }).map(render);
  assert.deepEqual(step('up', 1), [say('SummaryStepUpOne', { steps: 1 })]);
  assert.deepEqual(step('down', 1), [say('SummaryStepDownOne', { steps: 1 })]);
  assert.deepEqual(step('up', 3), [say('SummaryStepUp', { steps: 3 })]);
});

test('tool breakage is stated only where the AUTHORITY lets it run', () => {
  const trigger = { outcome: 'none', breakTools: true, tierStep: { mode: 'none' } };
  assert.deepEqual(summariseEffect(trigger, { showBreakTools: false }).map(render), [
    say('SummaryNoEffect'),
  ]);
  assert.deepEqual(summariseEffect(trigger, { showBreakTools: true }).map(render), [
    say('SummaryBreakTools'),
  ]);
});

test('a progressive check awards rather than passing, and the sentence says so', () => {
  assert.deepEqual(
    summariseEffect({ outcome: 'success', tierStep: { mode: 'none' } }, { progressive: true }).map(
      render
    ),
    [say('SummaryAwardAll')]
  );
  assert.deepEqual(
    summariseEffect({ outcome: 'failure', tierStep: { mode: 'none' } }, { progressive: true }).map(
      render
    ),
    [say('SummaryAwardNone')]
  );
});

test('a targeted step names the tier, and says when the target is not set', () => {
  assert.deepEqual(
    summariseEffect(
      { outcome: 'none', tierStep: { mode: 'target', tierId: 'tier-a' } },
      { tierNames: TIER_NAMES }
    ).map(render),
    [say('SummaryStepTarget', { tier: 'Masterwork' })]
  );
  assert.deepEqual(
    summariseEffect(
      { outcome: 'none', tierStep: { mode: 'target', tierId: 'gone' } },
      { tierNames: TIER_NAMES }
    ).map(render),
    [say('SummaryStepTarget', { tier: say('SummaryStepTargetUnset') })]
  );
});

test('a trigger that does nothing SAYS it does nothing', () => {
  assert.deepEqual(
    summariseEffect({ outcome: 'none', breakTools: false, tierStep: { mode: 'none' } }).map(render),
    [say('SummaryNoEffect')]
  );
});

test('a counting check names its total net successes, and a summing one keeps the roll total', () => {
  const condition = { type: 'rollTotal', operator: '<', value: 0 };
  const total = say('SummaryRollTotal', { comparison: op('<'), value: 0 });
  assert.equal(
    render(summariseCondition(condition, { counting: true })),
    rendered(`${COUNT_NS}SummaryNetSuccesses`, { comparison: op('<'), value: 0 })
  );
  assert.equal(render(summariseCondition(condition, { counting: false })), total);
  assert.equal(render(summariseCondition(condition)), total);
  assert.equal(
    render(
      summariseCondition(
        { type: 'diceGroup', groupId: 0, aggregate: 'allDice', operator: '==', value: 1 },
        { counting: true, diceGroups: [{ groupId: 0, label: 'd10', sides: 10 }] }
      )
    ),
    say('SummaryDiceGroup', {
      aggregate: say('SummaryAllDice'),
      die: 'd10',
      comparison: op('=='),
      value: 1,
    }),
    'only the total changes its subject'
  );
});

const EN = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
const lookup = (key) => key.split('.').reduce((node, part) => node?.[part], EN);

/** Every condition shape, so each in-sentence key the summary can name is reached. */
const CONDITIONS = [
  ...['total', 'anyDie', 'allDice', 'lowestDie', 'highestDie'].map((aggregate) => [
    { type: 'diceGroup', groupId: 1, aggregate, operator: '==', value: 1 },
    {},
  ]),
  [{ type: 'progressiveValue', operator: '>=', value: 3 }, {}],
  [{ type: 'outcomeTier', tierIds: ['tier-a'] }, {}],
  [{ type: 'outcomeTier', tierIds: [] }, {}],
  [{ type: 'rollTotal', operator: '<', value: 0 }, { counting: true }],
  [{ type: 'rollTotal', operator: '<', value: 0 }, {}],
];

test('mid-sentence casing is its own key, translated lower case, never a lowered string', () => {
  for (const [condition, context] of CONDITIONS) {
    const summary = summariseCondition(condition, {
      diceGroups: GROUPS,
      tierNames: TIER_NAMES,
      ...context,
      inSentence: true,
    });
    assert.equal(lookup(summary.key), summary.fallback, `${summary.key} is in lang/en.json`);
    for (const entry of Object.values(summary.data)) {
      if (!entry?.key) continue;
      assert.equal(lookup(entry.key), entry.fallback, `${entry.key} is in lang/en.json`);
    }
    assert.ok(summary.key.endsWith('InSentence'), `${summary.key} is the in-sentence key`);
    const opening = renderFallback(summary);
    assert.match(opening, /^[^A-Z]/u, `${summary.key} opens lower case mid-sentence`);
  }
});

test('the rule sentence names its frame, its join and one clause key per effect in force', () => {
  const rule = summariseRule(
    {
      condition: { type: 'outcomeTier', tierIds: ['tier-a'] },
      outcome: 'none',
      breakTools: true,
      tierStep: { mode: 'target', tierId: 'tier-b' },
    },
    { tierNames: TIER_NAMES, showBreakTools: true }
  );
  const namespace = NS;
  assert.equal(rule.frameKey, `${namespace}SummarySentence`);
  assert.equal(rule.joinKey, `${namespace}SummaryJoin`);
  assert.deepEqual(rule.clauseKeys, [`${namespace}SummaryStepTarget`, `${namespace}SummaryBreakTools`]);
  assert.deepEqual(rule.params[rule.frameKey], {
    condition: {
      key: `${namespace}SummaryOutcomeTierInSentence`,
      params: { tiers: 'Masterwork' },
    },
  });
  assert.deepEqual(rule.params[`${namespace}SummaryStepTarget`], { tier: 'Ruined' });
  assert.match(lookup(rule.frameKey), /\{effect\}/u, 'the frame takes the joined clauses as its effect');
});

test('the tier list joins on a translator key, so a locale chooses its own separator', () => {
  assert.equal(lookup(TIER_LIST_JOIN.key), TIER_LIST_JOIN.fallback, `${TIER_LIST_JOIN.key} is in lang/en.json`);
  const condition = { type: 'outcomeTier', tierIds: ['tier-a', 'tier-b'] };
  assert.equal(
    render(summariseCondition(condition, { tierNames: TIER_NAMES, tierJoin: ' / ' })),
    say('SummaryOutcomeTier', { tiers: 'Masterwork / Ruined' })
  );
});

test('an unset step target is a translated fragment, not English pinned in the summary', () => {
  const rule = summariseRule({ condition: {}, tierStep: { mode: 'target', tierId: 'gone' } });
  const { tier } = rule.params['FABRICATE.Admin.Manager.Checks.Breakage.SummaryStepTarget'];
  assert.deepEqual(tier, {
    key: 'FABRICATE.Admin.Manager.Checks.Breakage.SummaryStepTargetUnset',
    params: {},
  });
});
