/** Coverage for `worldClockLabel`, the Journal clock chip's "Day N · HH:MM" value. */

import assert from 'node:assert/strict';
import test from 'node:test';

import { worldClockLabel } from '../../src/ui/presenters/worldTimeLabel.js';

const localize = (key, data) => (data ? `${key}|${JSON.stringify(data)}` : key);
const KEY = 'FABRICATE.App.Journal.Time.ClockHeader';

test('names the 1-based day and the 24-hour clock', () => {
  assert.equal(
    worldClockLabel({ day: 13, hour: 16, minute: 0 }, { localize }),
    `${KEY}|{"day":14,"time":"16:00"}`
  );
});

test('returns an empty label with no components or a non-finite day', () => {
  assert.equal(worldClockLabel(null, { localize }), '');
  assert.equal(worldClockLabel({ day: NaN, hour: 1 }, { localize }), '');
  assert.equal(worldClockLabel({ hour: 1 }, { localize }), '');
});

test('reads a missing hour or minute as zero', () => {
  assert.equal(
    worldClockLabel({ day: 0, minute: 7 }, { localize }),
    `${KEY}|{"day":1,"time":"00:07"}`
  );
  assert.equal(
    worldClockLabel({ day: 0, hour: 5 }, { localize }),
    `${KEY}|{"day":1,"time":"05:00"}`
  );
});

test('composes year * daysPerYear with the 0-based day', () => {
  assert.equal(
    worldClockLabel({ year: 2, daysPerYear: 365, day: 4, hour: 8, minute: 30 }, { localize }),
    `${KEY}|{"day":735,"time":"08:30"}`
  );
});

test('a hand-built daysPerYear of zero falls back to the within-year day', () => {
  assert.equal(
    worldClockLabel({ year: 3, daysPerYear: 0, day: 4, hour: 8, minute: 0 }, { localize }),
    `${KEY}|{"day":5,"time":"08:00"}`
  );
});

test('a negative daysPerYear falls back to the within-year day', () => {
  assert.equal(
    worldClockLabel({ year: 3, daysPerYear: -365, day: 4, hour: 8, minute: 0 }, { localize }),
    `${KEY}|{"day":5,"time":"08:00"}`
  );
});

test('a day-only calendar reads 00:00', () => {
  assert.equal(worldClockLabel({ day: 9 }, { localize }), `${KEY}|{"day":10,"time":"00:00"}`);
});

test('the shipped copy resolves, and the clock header carries its placeholders', async () => {
  const { default: lang } = await import('../../lang/en.json', { with: { type: 'json' } });
  const journal = lang.FABRICATE.App.Journal;
  assert.equal(typeof journal.WorldClock.Label, 'string');
  assert.ok(journal.Time.ClockHeader.includes('{day}'));
  assert.ok(journal.Time.ClockHeader.includes('{time}'));
});
