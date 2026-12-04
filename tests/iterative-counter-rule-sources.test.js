/** The source model behind `CounterRuleList`: choices, pickers, context and source switches. */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  RULE_GLYPHS,
  freshRule,
  labelled,
  listSources,
  ruleContext,
  ruleCounterLabel,
  ruleFromSource,
  ruleJoinerWord,
  ruleList,
  ruleSourceKey,
  ruleSourceName,
  ruleSourceOptions,
} from '../src/ui/svelte/apps/manager/iterative/counterRuleSources.js';
import {
  everySessionFaults,
  expressionFaults,
} from '../src/ui/svelte/apps/manager/iterative/iterativeFieldFaults.js';

const text = (_key, fallback) => fallback;
const COUNTERS = [
  { id: 'heat', label: 'Heat' },
  { id: 'wear', label: 'Wear' },
];
const NAMES = [{ id: 'gone', label: 'Gone' }];
const STATUSES = [{ id: 'roaring', label: 'Roaring' }];
const CIRCUMSTANCES = [{ id: 'calm', label: 'Calm' }];

const ctx = (extra = {}) => ({
  counterSources: COUNTERS,
  counterNames: NAMES,
  statuses: STATUSES,
  circumstances: CIRCUMSTANCES,
  circumstancesOn: true,
  sourceScope: 'library',
  ...extra,
});
const optionsOf = (rule, extra = {}) => {
  const held = ctx(extra);
  const context = ruleContext({
    counterSources: held.counterSources,
    actions: [],
    statuses: held.statuses,
    circumstances: held.circumstances,
    circumstancesOn: held.circumstancesOn,
  });
  return ruleSourceOptions(rule, { ...held, context }, text);
};
const values = (list) => list.map((option) => option.value);

test('ruleList reads a rule that is not an object as an empty one', () => {
  const rule = { source: 'sessionCount' };
  assert.deepEqual(ruleList([rule, null, 7, 'x']), [rule, {}, {}, {}]);
  assert.deepEqual(ruleList(undefined), []);
});

test('RULE_GLYPHS has one glyph per source kind', () => {
  assert.deepEqual(
    Object.keys(RULE_GLYPHS).sort((a, b) => a.localeCompare(b)),
    ['circumstance', 'counter', 'previousAction', 'sessionCount', 'status']
  );
});

test('ruleContext judges no status or circumstance for a null list, and every one for an empty list', () => {
  const base = { counterSources: COUNTERS, actions: [{ id: 'hit' }], circumstancesOn: false };
  const unset = ruleContext({ ...base, statuses: null, circumstances: null });
  assert.equal(unset.statusIds, undefined);
  assert.equal(unset.circumstanceIds, undefined);
  const empty = ruleContext({ ...base, statuses: [], circumstances: [] });
  assert.deepEqual([...empty.statusIds], []);
  assert.ok(empty.statusIds instanceof Set && empty.circumstanceIds instanceof Set);
  assert.deepEqual([...unset.counterIds], ['heat', 'wear']);
  assert.deepEqual([...unset.actionIds], ['hit']);
});

test('listSources names each membership source with its ids, choices and hook', () => {
  const sources = listSources(
    { actions: [{ id: 'hit', label: 'Hit' }], statuses: null, circumstances: null },
    text
  );
  assert.deepEqual(Object.keys(sources), ['previousAction', 'status', 'circumstance']);
  assert.equal(sources.previousAction.ids, 'actionIds');
  assert.equal(sources.previousAction.polarity, undefined);
  assert.deepEqual(sources.status.choices, []);
  assert.deepEqual(values(sources.status.polarity), ['in', 'notIn']);
  assert.equal(sources.circumstance.hook, 'data-counter-rule-circumstances');
  assert.equal(sources.circumstance.polarity[1].label, 'is not');
});

test('ruleJoinerWord reads the joiner only while the All/Any control is hidden', () => {
  assert.equal(ruleJoinerWord({ combineControl: true, joiner: 'and' }, text), '');
  assert.equal(ruleJoinerWord({ combineControl: false, joiner: 'and' }, text), 'and');
  assert.equal(ruleJoinerWord({ combineControl: false, joiner: 'or' }, text), 'or');
  assert.equal(ruleJoinerWord({ combineControl: false, joiner: '' }, text), '');
});

test('ruleCounterLabel reads the sources, then the names, else the stored id', () => {
  assert.equal(ruleCounterLabel('heat', COUNTERS, NAMES), 'Heat');
  assert.equal(ruleCounterLabel('gone', COUNTERS, NAMES), 'Gone');
  assert.equal(ruleCounterLabel('lost', COUNTERS, NAMES), 'lost');
  assert.equal(ruleCounterLabel(undefined, COUNTERS, NAMES), '');
});

test('every offered source round-trips through ruleFromSource to its own key', () => {
  const rules = [
    { source: 'counter', counterId: 'heat', op: '>=', value: 1 },
    { source: 'sessionCount', op: '<', value: 2 },
    { source: 'previousAction', actionIds: ['hit'] },
    { source: 'status', op: 'notIn', statusIds: ['roaring'] },
    { source: 'circumstance', op: 'in', circumstanceIds: ['calm'] },
  ];
  for (const rule of rules) {
    for (const value of values(optionsOf(rule))) {
      assert.equal(ruleSourceKey(ruleFromSource(rule, value)), value, `${rule.source} -> ${value}`);
    }
  }
});

test('ruleFromSource keeps the lists and the comparison a switch can carry', () => {
  const rule = { source: 'counter', counterId: 'heat', op: '<=', value: '4', actionIds: ['x'] };
  assert.deepEqual(ruleFromSource(rule, 'counter:wear'), {
    source: 'counter',
    counterId: 'wear',
    op: '<=',
    value: 4,
  });
  assert.deepEqual(ruleFromSource({}, 'sessionCount'), {
    source: 'sessionCount',
    op: '>=',
    value: 0,
  });
  assert.deepEqual(ruleFromSource(rule, 'previousAction'), {
    source: 'previousAction',
    actionIds: ['x'],
  });
  assert.deepEqual(ruleFromSource({}, 'status'), { source: 'status', op: 'in', statusIds: [] });
  assert.deepEqual(ruleFromSource({}, 'circumstance'), {
    source: 'circumstance',
    op: 'in',
    circumstanceIds: [],
  });
});

test('a missing counter is listed under its stored name, worded as untracked in step scope only', () => {
  const rule = { source: 'counter', counterId: 'gone', op: '>=', value: 0 };
  const library = optionsOf(rule).find((option) => option.value === 'counter:gone');
  assert.equal(library.label, 'Gone');
  const step = optionsOf(rule, { sourceScope: 'step' }).find((o) => o.value === 'counter:gone');
  assert.equal(step.label, 'Gone (not tracked)');
  assert.equal(optionsOf({ source: 'counter', counterId: 'heat' }).length, 6);
  assert.ok(!values(optionsOf({ source: 'sessionCount' })).includes('counter:gone'));
});

test('status and circumstance are offered by their lists, or by the rule that reads them', () => {
  const bare = { statuses: [], circumstances: [], circumstancesOn: true };
  const plain = { source: 'sessionCount' };
  assert.deepEqual(values(optionsOf(plain, bare)).slice(-2), ['sessionCount', 'previousAction']);
  assert.ok(values(optionsOf({ source: 'status' }, bare)).includes('status'));
  assert.ok(values(optionsOf({ source: 'circumstance' }, bare)).includes('circumstance'));
  assert.ok(!values(optionsOf({ source: 'status' }, bare)).includes('circumstance'));
  const off = optionsOf(plain, { circumstancesOn: false });
  assert.ok(!values(off).includes('circumstance'), 'circumstances off offers no circumstance');
  assert.ok(values(off).includes('status'));
  assert.ok(!values(optionsOf(plain, { statuses: null })).includes('status'));
});

test('freshRule starts from the first counter, else Session number', () => {
  assert.deepEqual(freshRule(COUNTERS), {
    source: 'counter',
    counterId: 'heat',
    op: '>=',
    value: 0,
  });
  assert.deepEqual(freshRule([]), { source: 'sessionCount', op: '>=', value: 1 });
});

test('ruleSourceName words each source, a counter by its label', () => {
  const held = { counterSources: COUNTERS, counterNames: NAMES };
  const name = (rule) => ruleSourceName(rule, held, text);
  assert.equal(name({ source: 'sessionCount' }), 'Session number');
  assert.equal(name({ source: 'previousAction' }), 'Previous action');
  assert.equal(name({ source: 'status' }), 'Active status');
  assert.equal(name({ source: 'circumstance' }), 'Circumstance');
  assert.equal(name({ source: 'counter', counterId: 'gone' }), 'Gone');
});

test('ruleSourceKey keys a counter by id and any other source by itself', () => {
  assert.equal(ruleSourceKey({ source: 'counter', counterId: 'heat' }), 'counter:heat');
  assert.equal(ruleSourceKey({ source: 'status' }), 'status');
  assert.equal(ruleSourceKey({}), '');
});

test('labelled names an unlabelled entry by its id, as the inline copies it replaced did', () => {
  const list = [
    { id: 'heat', label: 'Heat' },
    { id: 'wear', label: '' },
    { id: 'slag' },
    { id: 'ash', label: null },
  ];
  const inline = list.map(({ id, label }) => ({ id, label: label || id }));
  assert.deepEqual(labelled(list), inline);
  assert.deepEqual(labelled(list), [
    { id: 'heat', label: 'Heat' },
    { id: 'wear', label: 'wear' },
    { id: 'slag', label: 'slag' },
    { id: 'ash', label: 'ash' },
  ]);
});

test('labelled reads anything but a list as none, where the inline copies threw', () => {
  for (const value of [undefined, null, {}, 'heat']) assert.deepEqual(labelled(value), []);
});

test('ruleContext equals each inline context the editors built', () => {
  const actions = [{ id: 'hit' }];
  const set = (list) => new Set(list.map((entry) => entry.id));
  const lists = { counterSources: COUNTERS, actions, circumstancesOn: true };
  // The action editor and Every session: every list judged.
  assert.deepEqual(ruleContext({ ...lists, statuses: STATUSES, circumstances: CIRCUMSTANCES }), {
    counterIds: set(COUNTERS),
    actionIds: set(actions),
    statusIds: set(STATUSES),
    circumstanceIds: set(CIRCUMSTANCES),
    circumstancesOn: true,
  });
  // A Modifier's amount: no statuses, and circumstances only when listed.
  const modifier = ruleContext({ ...lists, statuses: null, circumstances: null });
  assert.equal(modifier.statusIds, undefined);
  assert.equal(modifier.circumstanceIds, undefined);
  assert.deepEqual(modifier.counterIds, set(COUNTERS));
});

test('the extra keys ruleContext adds change no expression or every-session fault', () => {
  const full = ruleContext({
    counterSources: COUNTERS,
    actions: [{ id: 'hit' }],
    statuses: null,
    circumstances: CIRCUMSTANCES,
    circumstancesOn: false,
  });
  const narrow = {
    counterIds: full.counterIds,
    circumstanceIds: full.circumstanceIds,
    circumstancesOn: false,
  };
  for (const amount of [
    '2',
    '@counter.heat',
    '@counter.gone',
    '@circumstance.calm',
    '1d6',
    '2 +',
  ]) {
    for (const profile of ['cost', 'actionAdjustment']) {
      assert.deepEqual(
        expressionFaults(amount, profile, full),
        expressionFaults(amount, profile, narrow)
      );
    }
    const entry = { target: { counterId: 'heat' }, amount, when: { rules: [] } };
    assert.deepEqual(everySessionFaults(entry, full), everySessionFaults(entry, narrow));
  }
});
