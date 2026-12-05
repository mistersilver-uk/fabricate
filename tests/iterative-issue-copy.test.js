/** The Validation tab's words for the iterative readiness codes (issue 3009). */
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

import { FIELD_GOLDEN, NAME_GOLDEN } from './helpers/faultCopyGolden.js';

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
    // E6 (#3018): Action Adjustments and Recipe Values list under the shared `statusesAdjustmentsAndValues` group.
    [{ kind: 'system', entityKind: 'actionAdjustment' }, 'statusesAdjustmentsAndValues'],
    [{ kind: 'system', entityKind: 'recipeValue' }, 'statusesAdjustmentsAndValues'],
    [{ kind: 'system', entityKind: 'componentRule' }, 'system'],
    [{ kind: 'recipe', entityKind: 'actionAdjustment' }, 'recipe'],
    // E4 (#3016): statuses list under the shared `statusesAdjustmentsAndValues` group, every-session effects under Sessions.
    [{ kind: 'system', entityKind: 'status' }, 'statusesAdjustmentsAndValues'],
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
const nameFields = (code, name) => {
  if (code === 'iterativeActionCheckUnavailable') return { kind: 'system', entityName: name };
  const isAction = code.endsWith('Action') || code === 'iterativeCheckUnavailable';
  return isAction ? { actionName: name } : { counterName: name };
};
const named = (code, name) => ({ code, message: 'headless', ...nameFields(code, name) });

test('a named issue reads its counter or action in each of the eight sentences', () => {
  const sentence = (code, name) => iterativeIssueSentence(named(code, name), english);
  assert.equal(
    sentence('iterativeUnknownCounter', 'Rust'),
    'Rust is not a counter this recipe can use.'
  );
  assert.equal(
    sentence('iterativeInvalidNumber', 'Heat'),
    'Heat has a start, start formula, bound or target that cannot be read.'
  );
  assert.equal(
    sentence('iterativeBoundsInverted', 'Heat'),
    'The minimum of Heat is above its maximum.'
  );
  assert.equal(
    sentence('iterativeStartOutOfBounds', 'Heat'),
    'Heat starts outside its minimum or maximum.'
  );
  assert.equal(
    sentence('iterativeExpressionBoundUnset', 'Heat'),
    'An expression reads the minimum, maximum or target of Heat that is not set.'
  );
  assert.equal(
    sentence('iterativeUnknownAction', 'anneal'),
    'anneal is not a crafting action in this system.'
  );
  assert.equal(
    sentence('iterativeCheckUnavailable', 'Stoke'),
    'Stoke rolls a check, but the routed crafting check has no roll formula.'
  );
  assert.equal(
    sentence('iterativeActionCheckUnavailable', 'Stoke'),
    'Stoke rolls a check, but the routed crafting check has no roll formula.'
  );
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
  assert.equal(sentence, 'The minimum of Cost $& $1 $$ is above its maximum.');
  const action = iterativeIssueSentence(named('iterativeUnknownAction', '$`x'), english);
  assert.equal(action, '$`x is not a crafting action in this system.');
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

test('each material mark reads its lang sentence, its place and its subject (issue 3070)', () => {
  const { faultSentence } = faultCopy;
  const shipped = (key, fallback) => {
    assert.equal(lookup(key), fallback, `${key} reads differently in lang/en.json`);
    return lookup(key);
  };
  const MARKS = [
    [{ code: 'iterativeInvalidEntry', reason: 'componentId' }, 'Material 2: choose a component.'],
    [{ code: 'iterativeInvalidEntry', reason: 'unit' }, 'Material 2: choose a currency.'],
    [
      { code: 'iterativeUnknownMaterial', reason: 'component', name: 'iw-gone' },
      'Material 2: “iw-gone” isn’t in the component catalogue.',
    ],
    [
      { code: 'iterativeUnknownMaterial', reason: 'currency', name: 'zz' },
      'Material 2: “zz” isn’t one of this system’s currencies.',
    ],
    [
      { code: 'iterativeMaterialCurrencyOff' },
      'Material 2: currency is turned off for this system.',
    ],
  ];
  for (const [mark, sentence] of MARKS) {
    assert.equal(faultSentence({ ...mark, material: 2 }, shipped), sentence);
  }
  assert.equal(
    faultSentence({ code: 'iterativeInvalidEntry', reason: 'componentId' }, shipped),
    'This setting cannot be read. Choose it again.',
    'a mark on no material keeps the shared sentence'
  );
});

test('overviewIssueGroup reads only its own table, so an inherited name is a plain system issue (#3016 QE)', () => {
  for (const entityKind of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert.equal(overviewIssueGroup({ kind: 'system', entityKind }), 'system', entityKind);
  }
});

const UNREADABLE = 'This setting cannot be read. Choose it again.';
const read = (fault) => faultCopy.faultSentence(fault, (_key, fallback) => fallback);

test('the field faults module re-exports no fault copy', () => {
  assert.ok(!Object.hasOwn(fieldFaults, 'faultSentence'));
});

const UNREADABLE_CODES = new Set(['iterativeInvalidEntry', 'iterativeNoCounters', 'nonsense']);

test('every field code words its own golden sentence, never the unreadable fallback', () => {
  for (const { fault, output } of FIELD_GOLDEN) {
    assert.equal(read(fault), output, JSON.stringify(fault));
    const unreadable = UNREADABLE_CODES.has(fault.code) && fault.material === undefined;
    assert.equal(output === UNREADABLE, unreadable, JSON.stringify(fault));
  }
});

test('every issue code words a non-empty sentence in the issue register', () => {
  for (const code of Object.keys(ITERATIVE_ISSUE_KEYS)) {
    const sentence = iterativeIssueSentence({ code, message: `headless ${code}` }, english);
    assert.notEqual(sentence, '', code);
  }
});

test('an issue-only code reads as unreadable in the field register, a code outside the issue table as empty in the issue register', () => {
  assert.equal(read({ code: 'iterativeNoCounters' }), UNREADABLE);
  const fieldOnly = FIELD_GOLDEN.map(({ fault }) => fault.code).filter(
    (code) => !Object.hasOwn(ITERATIVE_ISSUE_KEYS, code)
  );
  assert.deepEqual(fieldOnly, ['nonsense'], 'every real field code is also an issue code');
  for (const code of fieldOnly) assert.equal(iterativeIssueSentence({ code }, english), '', code);
});

test('the two registers keep their own wording for one code', () => {
  const issue = iterativeIssueSentence({ code: 'iterativeUnknownCounter' }, english);
  assert.notEqual(issue, read({ code: 'iterativeUnknownCounter' }));
});

test('each library-name fault words its golden sentence, and none words nothing', () => {
  const names = { systemName: 'Ironworks', label: 'Heat' };
  for (const { kind, fault, key, fallback, output } of NAME_GOLDEN) {
    let asked = null;
    const sentence = faultCopy.libraryNameFaultSentence(kind, fault, names, (askedKey, askedFb) => {
      asked = { key: askedKey, fallback: askedFb };
      return askedFb;
    });
    assert.deepEqual(asked, { key, fallback }, `${kind} ${fault}`);
    assert.equal(typeof lookup(key), 'string', `${key} is missing from lang/en.json`);
    assert.equal(sentence, output, `${kind} ${fault}`);
  }
  assert.equal(faultCopy.libraryNameFaultSentence('counter', null, names, english), '');
  assert.equal(faultCopy.libraryNameFaultSentence('mystery', 'empty', names, english), '');
});

test('the step-scope sentence names the counter', () => {
  assert.equal(
    faultCopy.untrackedCounterSentence('Heat', english),
    "Heat isn't tracked in this step."
  );
});
