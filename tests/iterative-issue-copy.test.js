/** The Validation tab's words for the iterative readiness codes. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import {
  ITERATIVE_READINESS_CODES,
  ITERATIVE_READINESS_MESSAGES,
} from '../src/systems/iterative/iterativeReadiness.js';
import * as faultCopy from '../src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js';
import * as fieldFaults from '../src/ui/svelte/apps/manager/iterative/iterativeFieldFaults.js';
import { overviewIssueGroup } from '../src/ui/svelte/apps/manager/systemOverviewDeepLinks.js';

import { FIELD_GOLDEN, NAME_GOLDEN, materialSlots, slotNames } from './helpers/faultCopyGolden.js';
import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const { ITERATIVE_ISSUE_KEYS, ITERATIVE_ISSUE_NAMED_KEYS, iterativeIssueSentence } = faultCopy;
const LANG = JSON.parse(readFileSync(resolve(import.meta.dirname, '../lang/en.json'), 'utf8'));

const lookup = (key) => key.split('.').reduce((node, part) => node?.[part], LANG);

test('the map names every iterative readiness code and no other', () => {
  const byName = (left, right) => left.localeCompare(right);
  assert.deepEqual(
    Object.keys(ITERATIVE_ISSUE_KEYS).sort(byName),
    [...ITERATIVE_READINESS_CODES].sort(byName)
  );
});

test('each code has its own key, and its English is the headless sentence', () => {
  const keys = Object.values(ITERATIVE_ISSUE_KEYS);
  assert.equal(new Set(keys).size, keys.length, 'no two codes share a key');
  const sentences = [];
  for (const [code, key] of Object.entries(ITERATIVE_ISSUE_KEYS)) {
    const sentence = lookup(key);
    assert.equal(typeof sentence, 'string', `${key} is missing from lang/en.json`);
    assert.equal(sentence, ITERATIVE_READINESS_MESSAGES[code], `${code} reads differently`);
    sentences.push(sentence);
  }
  assert.equal(new Set(sentences).size, sentences.length, 'no two codes read alike');
});

test('each key sits in the SystemOverview namespace, named after its code', () => {
  for (const [code, key] of Object.entries(ITERATIVE_ISSUE_KEYS)) {
    const pascal = `${code[0].toUpperCase()}${code.slice(1)}`;
    assert.equal(key, `FABRICATE.Admin.Manager.SystemOverview.Issue${pascal}`);
  }
});

test('the Validation group and link labels for the library exist', () => {
  for (const name of ['GroupCounter', 'GroupAction', 'LinkCounter', 'LinkAction']) {
    assert.equal(typeof lookup(`FABRICATE.Admin.Manager.SystemOverview.${name}`), 'string', name);
  }
});

test('overviewIssueGroup lists an issue under its library entity, else its kind', () => {
  const table = [
    [{ kind: 'system', entityKind: 'counter' }, 'counter'],
    [{ kind: 'system', entityKind: 'action' }, 'action'],
    // Action Adjustments list under the shared `statusesAndAdjustments` group.
    [{ kind: 'system', entityKind: 'actionAdjustment' }, 'statusesAndAdjustments'],
    [{ kind: 'system', entityKind: 'componentRule' }, 'system'],
    [{ kind: 'recipe', entityKind: 'actionAdjustment' }, 'recipe'],
    // Statuses list under the shared `statusesAndAdjustments` group, every-session effects under
    // Sessions.
    [{ kind: 'system', entityKind: 'status' }, 'statusesAndAdjustments'],
    [{ kind: 'system', entityKind: 'everySession' }, 'sessions'],
    [{ kind: 'recipe', entityKind: 'status' }, 'recipe'],
    // A circumstance is a Sessions setting, so its issues list under Sessions.
    [{ kind: 'system', entityKind: 'circumstance' }, 'sessions'],
    [
      { kind: 'system', entityKind: 'circumstance', code: 'iterativeCircumstancesEmpty' },
      'sessions',
    ],
    [{ kind: 'recipe', entityKind: 'circumstance' }, 'recipe'],
    [{ kind: 'system', entityKind: 'toString' }, 'system'],
    [{ kind: 'system', entityKind: 'system' }, 'system'],
    [{ kind: 'system' }, 'system'],
    [{ kind: 'recipe', entityKind: 'recipe' }, 'recipe'],
    // Only a `system` issue is regrouped; a recipe issue never reads as a counter or an action.
    [{ kind: 'recipe', entityKind: 'counter' }, 'recipe'],
    [{ kind: 'task', entityKind: 'action' }, 'task'],
    [{ kind: 'salvage' }, 'salvage'],
    [{}, undefined],
    [null, undefined],
  ];
  for (const [issue, group] of table) {
    assert.equal(overviewIssueGroup(issue), group, JSON.stringify(issue));
  }
});

test('iterativeIssueSentence localizes an iterative code and falls back to the issue message', () => {
  const asked = [];
  const text = (key, fallback) => {
    asked.push(key);
    return `${fallback}!`;
  };
  assert.equal(
    iterativeIssueSentence({ code: 'iterativeNoCounters', message: 'headless' }, text),
    'headless!'
  );
  assert.deepEqual(asked, [ITERATIVE_ISSUE_KEYS.iterativeNoCounters]);
  assert.equal(iterativeIssueSentence({ code: 'noName', message: 'x' }, text), '');
  assert.equal(iterativeIssueSentence({ code: 'toString' }, text), '');
  assert.equal(iterativeIssueSentence(null, text), '');
  assert.equal(asked.length, 1, 'a code that is not iterative never reaches the localizer');
});

/** A localizer that reads `en.json`, as the shell's does, and gives `fallback` for an unknown key. */
const english = (key, fallback) => lookup(key) ?? fallback;
const SLOTTED = createKeyedI18n({ fillSlots: true });
const slotted = (key) => SLOTTED.localize(key);
const nameFields = (code, name) => {
  if (code === 'iterativeActionCheckUnavailable') return { kind: 'system', entityName: name };
  const isAction = code.endsWith('Action') || code === 'iterativeCheckUnavailable';
  return isAction ? { actionName: name } : { counterName: name };
};
const named = (code, name) => ({ code, message: 'headless', ...nameFields(code, name) });

test('a named issue reads its counter or action in each of the eight sentences', () => {
  const sentence = (code, name) => iterativeIssueSentence(named(code, name), slotted);
  const namedCopy = (suffix, slot, name) =>
    rendered(`FABRICATE.Admin.Manager.SystemOverview.IssueIterative${suffix}Named`, {
      [slot]: name,
    });
  const cases = [
    ['iterativeUnknownCounter', 'UnknownCounter', 'counter', 'Rust'],
    ['iterativeInvalidNumber', 'InvalidNumber', 'counter', 'Heat'],
    ['iterativeBoundsInverted', 'BoundsInverted', 'counter', 'Heat'],
    ['iterativeStartOutOfBounds', 'StartOutOfBounds', 'counter', 'Heat'],
    ['iterativeExpressionBoundUnset', 'ExpressionBoundUnset', 'counter', 'Heat'],
    ['iterativeUnknownAction', 'UnknownAction', 'action', 'anneal'],
    ['iterativeCheckUnavailable', 'CheckUnavailable', 'action', 'Stoke'],
    ['iterativeActionCheckUnavailable', 'ActionCheckUnavailable', 'action', 'Stoke'],
  ];
  for (const [code, suffix, slot, name] of cases) {
    assert.equal(sentence(code, name), namedCopy(suffix, slot, name), code);
  }
});

test('an unnamed issue, or a named code with no name, reads the unnamed sentence', () => {
  for (const code of Object.keys(ITERATIVE_ISSUE_NAMED_KEYS)) {
    const unnamed = lookup(ITERATIVE_ISSUE_KEYS[code]);
    assert.equal(iterativeIssueSentence({ code, message: 'headless' }, english), unnamed, code);
    assert.equal(iterativeIssueSentence(named(code, ''), english), unnamed, code);
    assert.equal(iterativeIssueSentence({ code, counterName: 7, actionName: 7 }, english), unnamed);
  }
});

test('a name never changes a code with no named sentence', () => {
  const issue = { code: 'iterativeNoSuccessRule', message: 'headless', counterName: 'Heat' };
  assert.equal(
    iterativeIssueSentence(issue, english),
    lookup(ITERATIVE_ISSUE_KEYS.iterativeNoSuccessRule)
  );
});

test('an unresolved named key reads the unnamed message and never a literal placeholder', () => {
  const unnamedOnly = (key, fallback) => (key.endsWith('Named') ? fallback : `${fallback}!`);
  const sentence = iterativeIssueSentence(named('iterativeUnknownCounter', 'Rust'), unnamedOnly);
  assert.equal(sentence, 'headless!');
  const blank = (key, fallback) => (key.endsWith('Named') ? '' : fallback);
  assert.equal(iterativeIssueSentence(named('iterativeUnknownAction', 'x'), blank), 'headless');
});

test('a name is filled verbatim, whatever replacement pattern it contains', () => {
  const sentence = iterativeIssueSentence(
    named('iterativeBoundsInverted', 'Cost $& $1 $$'),
    english
  );
  assert.ok(sentence.includes('Cost $& $1 $$'), 'the name is spliced in unexpanded');
  const action = iterativeIssueSentence(named('iterativeUnknownAction', '$`x'), english);
  assert.ok(action.includes('$`x'), 'the name is spliced in unexpanded');
});

test('each named key is a code of the unnamed map, in its namespace, with its own placeholder', () => {
  const actionCodes = new Set([
    'iterativeUnknownAction',
    'iterativeCheckUnavailable',
    'iterativeActionCheckUnavailable',
  ]);
  assert.equal(Object.keys(ITERATIVE_ISSUE_NAMED_KEYS).length, 8);
  for (const [code, key] of Object.entries(ITERATIVE_ISSUE_NAMED_KEYS)) {
    assert.ok(Object.hasOwn(ITERATIVE_ISSUE_KEYS, code), `${code} is not an iterative code`);
    const pascal = `${code[0].toUpperCase()}${code.slice(1)}`;
    assert.equal(key, `FABRICATE.Admin.Manager.SystemOverview.Issue${pascal}Named`);
    const sentence = lookup(key);
    assert.equal(typeof sentence, 'string', `${key} is missing from lang/en.json`);
    const [wanted, other] = actionCodes.has(code)
      ? ['{action}', '{counter}']
      : ['{counter}', '{action}'];
    assert.equal(sentence.split(wanted).length, 2, `${key} names ${wanted} once`);
    assert.ok(!sentence.includes(other), `${key} must not name ${other}`);
  }
});

test('a named key that resolves to a non-string reads the unnamed message', () => {
  const nonString = (key, fallback) => (key.endsWith('Named') ? 7 : fallback);
  assert.equal(
    iterativeIssueSentence(named('iterativeUnknownCounter', 'Rust'), nonString),
    'headless'
  );
});

/** The shell's localizer in slots mode; each fallback must carry the slots its lang sentence has. */
const fieldText = (key, fallback) => {
  assert.deepEqual(slotNames(fallback), slotNames(slotted(key)), `${key} fallback slots`);
  return slotted(key);
};
const UNREADABLE_KEY = 'FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry';
const MATERIAL_KEY = 'FABRICATE.Admin.Manager.Iterative.FaultMaterial';

test('each material mark reads its lang sentence, its place and its subject', () => {
  const MARKS = [
    [{ code: 'iterativeInvalidEntry', reason: 'componentId' }, `${MATERIAL_KEY}ChooseComponent`],
    [{ code: 'iterativeInvalidEntry', reason: 'unit' }, `${MATERIAL_KEY}ChooseCurrency`],
    [
      { code: 'iterativeUnknownMaterial', reason: 'component', name: 'iw-gone' },
      `${MATERIAL_KEY}UnknownComponent`,
    ],
    [
      { code: 'iterativeUnknownMaterial', reason: 'currency', name: 'zz' },
      `${MATERIAL_KEY}UnknownCurrency`,
    ],
    [{ code: 'iterativeMaterialCurrencyOff' }, `${MATERIAL_KEY}CurrencyOff`],
  ];
  for (const [mark, key] of MARKS) {
    const sentence = faultCopy.faultSentence({ ...mark, material: 2 }, fieldText);
    assert.equal(sentence, rendered(key, { n: '2', name: mark.name }), key);
  }
  assert.equal(
    faultCopy.faultSentence({ code: 'iterativeInvalidEntry', reason: 'componentId' }, fieldText),
    rendered(UNREADABLE_KEY),
    'a mark on no material keeps the shared sentence'
  );
});

test('overviewIssueGroup reads only its own table, so an inherited name is a plain system issue', () => {
  for (const entityKind of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert.equal(overviewIssueGroup({ kind: 'system', entityKind }), 'system', entityKind);
  }
});

const read = (fault) => faultCopy.faultSentence(fault, fieldText);

test('the field faults module re-exports no fault copy', () => {
  assert.ok(!Object.hasOwn(fieldFaults, 'faultSentence'));
});

const UNREADABLE_CODES = new Set(['iterativeInvalidEntry', 'iterativeNoCounters', 'nonsense']);

test('every field code words its own golden sentence, never the unreadable fallback', () => {
  for (const { fault, key } of FIELD_GOLDEN) {
    assert.equal(read(fault), rendered(key, materialSlots(fault)), JSON.stringify(fault));
    const unreadable = UNREADABLE_CODES.has(fault.code) && fault.material === undefined;
    assert.equal(key === UNREADABLE_KEY, unreadable, JSON.stringify(fault));
  }
});

test('every issue code words a non-empty sentence in the issue register', () => {
  for (const code of Object.keys(ITERATIVE_ISSUE_KEYS)) {
    const sentence = iterativeIssueSentence({ code, message: `headless ${code}` }, english);
    assert.notEqual(sentence, '', code);
  }
});

test('an issue-only code reads as unreadable in the field register, a code outside the issue table as empty in the issue register', () => {
  assert.equal(read({ code: 'iterativeNoCounters' }), rendered(UNREADABLE_KEY));
  const fieldOnly = FIELD_GOLDEN.map(({ fault }) => fault.code).filter(
    (code) => !Object.hasOwn(ITERATIVE_ISSUE_KEYS, code)
  );
  assert.deepEqual(fieldOnly, ['nonsense'], 'every real field code is also an issue code');
  for (const code of fieldOnly) assert.equal(iterativeIssueSentence({ code }, english), '', code);
});

test('the two registers keep their own wording for one code', () => {
  const issue = iterativeIssueSentence({ code: 'iterativeUnknownCounter' }, slotted);
  assert.equal(issue, rendered(ITERATIVE_ISSUE_KEYS.iterativeUnknownCounter));
  assert.notEqual(issue, read({ code: 'iterativeUnknownCounter' }));
});

test('each library-name fault words its golden sentence, and none words nothing', () => {
  const names = { systemName: 'Ironworks', label: 'Heat' };
  for (const { kind, fault, key } of NAME_GOLDEN) {
    let asked = null;
    const sentence = faultCopy.libraryNameFaultSentence(kind, fault, names, (askedKey, askedFb) => {
      asked = askedKey;
      return fieldText(askedKey, askedFb);
    });
    assert.equal(asked, key, `${kind} ${fault}`);
    assert.equal(sentence, rendered(key, { system: names.systemName, label: names.label }));
  }
  assert.equal(faultCopy.libraryNameFaultSentence('counter', null, names, english), '');
  assert.equal(faultCopy.libraryNameFaultSentence('mystery', 'empty', names, english), '');
});

test('the step-scope sentence names the counter', () => {
  assert.equal(
    faultCopy.untrackedCounterSentence('Heat', slotted),
    rendered('FABRICATE.Admin.Manager.Iterative.RuleCounterUntracked', { counter: 'Heat' })
  );
});
