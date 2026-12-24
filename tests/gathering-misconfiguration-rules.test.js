/**
 * The GM's task inspector names each failing rule of a misconfigured task in a localized sentence
 * of its own: every rule the engine's start-path validation words is read into one, and a task
 * needing both "at least one" and "exactly one" result set is told the second alone.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { validateTaskConfiguration } from '../src/systems/GatheringEngine.js';
import {
  misconfigurationRules,
  reportRefusal,
} from '../src/ui/svelte/apps/gathering/gatheringBlockedReasons.js';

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

describe('misconfigurationRules', () => {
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

  it('reads every rule the engine words for a broken task into a shipped sentence', () => {
    const tasks = [
      {
        id: 'a',
        resolutionMode: 'progressive',
        resultGroups: [{ id: 'g', name: 'G', results: [] }],
      },
      {
        id: 'b',
        resolutionMode: 'straight',
        resultGroups: [
          { id: 'g', name: 'Failure', results: [{ id: 'r', componentId: 'c1', quantity: -1 }] },
          { id: 'h', name: '', results: [] },
        ],
        failureOutcome: { mode: 'text', text: '' },
      },
      { id: 'c', resolutionMode: 'd100', dropRows: [] },
      {
        id: 'd',
        resolutionMode: 'd100',
        dropRows: [{ id: 'r', dropRate: 140, quantity: 0 }],
        failureOutcome: { mode: 'macro' },
      },
      {
        id: 'e',
        resolutionMode: 'straight',
        resultGroups: [
          { id: 'g', name: 'Ore', results: [step('1')] },
          { id: 'h', name: 'ore', results: [] },
        ],
      },
    ];
    for (const task of tasks) {
      const errors = validateTaskConfiguration(task);
      assert.ok(errors.length > 0, `task ${task.id} is refused`);
      const rules = misconfigurationRules(refused(task), localize);
      assert.equal(rules.length, new Set(rules).size, 'each rule once');
      for (const rule of rules) {
        assert.ok(rule.startsWith(PREFIX), `task ${task.id}: "${rule}" is a shipped rule key`);
      }
    }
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
