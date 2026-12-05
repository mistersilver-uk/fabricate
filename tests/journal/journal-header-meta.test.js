/** Coverage for `journalHeaderMeta`, the ordered facts under a Journal detail's name. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { journalHeaderMeta } from '../../src/ui/svelte/apps/journal/journalHeaderMeta.js';

const localize = (key, data) => (data ? `${key}|${data.system}|${data.mode}` : key);
const KEY = 'FABRICATE.App.Journal.Iterative.Meta.SystemMode';
const iterative = { meta: { step: 'Step 1 of 2', session: 'Session 4 next' } };

test('an iterative run joins system and mode, then names the step and session', () => {
  const run = { names: { subtitle: 'Forgecraft' }, iterative };
  assert.deepEqual(journalHeaderMeta(run, { modeLabel: 'Iterative', localize }), [
    `${KEY}|Forgecraft|Iterative`,
    'Step 1 of 2',
    'Session 4 next',
  ]);
});

test('an iterative run with only one of system and mode shows it bare', () => {
  const opts = { localize };
  assert.deepEqual(
    journalHeaderMeta({ names: { subtitle: 'Forgecraft' }, iterative }, opts)[0],
    'Forgecraft'
  );
  assert.deepEqual(
    journalHeaderMeta({ names: {}, iterative }, { ...opts, modeLabel: 'Iterative' })[0],
    'Iterative'
  );
});

test('a redacted iterative run with neither draws neither', () => {
  const run = { names: { subtitle: '' }, iterative: { meta: {} } };
  assert.deepEqual(journalHeaderMeta(run, { localize }), []);
});

test('the finished label ends the facts of a terminal run only', () => {
  const run = { names: { subtitle: 'Forgecraft' }, iterative };
  const opts = { modeLabel: 'Iterative', finishedLabel: 'Day 4 09:30', localize };
  assert.equal(journalHeaderMeta(run, { ...opts, terminal: true }).at(-1), 'Day 4 09:30');
  assert.ok(!journalHeaderMeta(run, opts).includes('Day 4 09:30'));
});

test('a run that is not iterative keeps the system, then the mode, unjoined', () => {
  const run = { names: { subtitle: 'Wilds' } };
  assert.deepEqual(
    journalHeaderMeta(run, { modeLabel: 'Check', terminal: true, finishedLabel: 'D', localize }),
    ['Wilds', 'Check', 'D']
  );
});

test('a long system name stays one fact', () => {
  const system = 'The Grand Imperial Forgecraft Guild of the Seven Burning Mountains';
  const run = { names: { subtitle: system }, iterative };
  assert.equal(
    journalHeaderMeta(run, { modeLabel: 'Iterative', localize })[0],
    `${KEY}|${system}|Iterative`
  );
});
