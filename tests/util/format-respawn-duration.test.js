/**
 * Coverage for the calendar-aware respawn-ETA duration formatter
 * (`src/ui/svelte/util/formatDuration.js`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatAuthoredDuration,
  formatRespawnDuration,
  formatDurationHMS,
  formatRelativeWorldTime
} from '../../src/ui/svelte/util/formatDuration.js';
import { createKeyedI18n, localized } from '../helpers/localizedCopy.js';

const HOUR = 3600;
const DAY = 86400;
const WEEK = 604800;

const DURATION = 'FABRICATE.App.Journal.Duration';
const { format: localize } = createKeyedI18n();
const unitWords = (...parts) =>
  parts.map(([key, count]) => localized(`${DURATION}.${key}`, { count })).join(' ');
const authored = (seconds) => formatAuthoredDuration(seconds, { localize });

test('formats minutes / hours / days / weeks against the default (Earth) calendar', () => {
  assert.equal(formatRespawnDuration(90, null), '2 minutes', 'rounds to the nearest minute');
  assert.equal(formatRespawnDuration(60, null), '1 minute', 'singular');
  assert.equal(formatRespawnDuration(2 * HOUR, null), '2 hours');
  assert.equal(formatRespawnDuration(HOUR, null), '1 hour');
  assert.equal(formatRespawnDuration(3 * DAY, null), '3 days');
  assert.equal(formatRespawnDuration(DAY, null), '1 day');
  assert.equal(formatRespawnDuration(2 * WEEK, null), '2 weeks');
});

test('returns empty string for non-positive / non-finite input (caller hides the line)', () => {
  assert.equal(formatRespawnDuration(0, null), '');
  assert.equal(formatRespawnDuration(-5, null), '');
  assert.equal(formatRespawnDuration(NaN, null), '');
  assert.equal(formatRespawnDuration(null, null), '');
});

test('sub-minute durations floor to seconds (at least 1)', () => {
  assert.equal(formatRespawnDuration(30, null), '30 seconds');
  assert.equal(formatRespawnDuration(1, null), '1 second');
});

test('day/week thresholds follow a CUSTOM calendar (10-hour days)', () => {
  // A calendar with 10h days, 60m/h, 60s/m → one day = 36000s; week = 5 days.
  const calendar = {
    days: {
      hoursPerDay: 10,
      minutesPerHour: 60,
      secondsPerMinute: 60,
      values: [{}, {}, {}, {}, {}] // 5-day week
    }
  };
  const customDay = 10 * 60 * 60; // 36000
  assert.equal(formatRespawnDuration(2 * customDay, calendar), '2 days');
  // 36000s is one custom day, not "10 hours".
  assert.equal(formatRespawnDuration(customDay, calendar), '1 day');
  // 5 custom days == one custom week.
  assert.equal(formatRespawnDuration(5 * customDay, calendar), '1 week');
});

test('formatDurationHMS renders a compact countdown, dropping leading zero units', () => {
  assert.equal(formatDurationHMS(HOUR + 27 * 60 + 42), '1h 27m 42s');
  assert.equal(formatDurationHMS(27 * 60 + 42), '27m 42s');
  assert.equal(formatDurationHMS(42), '42s');
  assert.equal(formatDurationHMS(2 * HOUR), '2h 0m 0s');
});

test('formatDurationHMS floors non-positive / non-finite input to 0s', () => {
  assert.equal(formatDurationHMS(0), '0s');
  assert.equal(formatDurationHMS(-5), '0s');
  assert.equal(formatDurationHMS(NaN), '0s');
});

// A TIME card's AUTHORED requirement follows the prototype, whose own helper
// renders `2 hours` — never the `2h 0m 0s` countdown form the live "Left" row keeps.
test('formatAuthoredDuration words an authored requirement, pluralizing by key', () => {
  const hours = 2;
  const seconds = 45;
  assert.equal(authored(hours * HOUR), unitWords(['HourMany', hours]));
  assert.equal(authored(HOUR), unitWords(['HourOne', HOUR / HOUR]));
  assert.equal(authored(60), unitWords(['MinuteOne', 60 / 60]));
  assert.equal(authored(seconds), unitWords(['SecondMany', seconds]));
  assert.equal(authored(1), unitWords(['SecondOne', 1]));
  assert.notEqual(authored(hours * HOUR), formatDurationHMS(hours * HOUR));
});

test('formatAuthoredDuration states every non-zero unit rather than rounding a requirement away', () => {
  assert.equal(
    authored(HOUR + 27 * 60 + 42),
    unitWords(['HourOne', 1], ['MinuteMany', 27], ['SecondMany', 42])
  );
  assert.equal(
    authored(3 * HOUR + 30 * 60),
    unitWords(['HourMany', 3], ['MinuteMany', 30])
  );
  assert.equal(authored(90), unitWords(['MinuteOne', 1], ['SecondMany', 30]));
  assert.equal(authored(2 * HOUR + 1), unitWords(['HourMany', 2], ['SecondOne', 1]));
  assert.equal(authored(DAY), unitWords(['HourMany', 24]), 'no day unit: the prototype helper has none');
});

test('formatAuthoredDuration localizes each unit word through the injected localize', () => {
  const calls = [];
  const spy = (key, data) => {
    calls.push([key, data]);
    return localize(key, data);
  };
  assert.equal(
    formatAuthoredDuration(HOUR + 90, { localize: spy }),
    unitWords(['HourOne', 1], ['MinuteOne', 1], ['SecondMany', 30])
  );
  assert.deepEqual(calls, [
    [`${DURATION}.HourOne`, { count: 1 }],
    [`${DURATION}.MinuteOne`, { count: 1 }],
    [`${DURATION}.SecondMany`, { count: 30 }],
  ]);
});

test('formatAuthoredDuration with no localizer still words every unit, never a key or a countdown', () => {
  const cases = [
    [2 * HOUR, [2]],
    [HOUR, [1]],
    [60, [1]],
    [45, [45]],
    [DAY, [24]],
    [HOUR + 27 * 60 + 42, [1, 27, 42]],
  ];
  for (const [seconds, counts] of cases) {
    const words = formatAuthoredDuration(seconds);
    assert.equal(typeof words, 'string');
    assert.notEqual(words, '', `${seconds}s is worded`);
    assert.equal(words.includes('FABRICATE.'), false, `${seconds}s names no key`);
    assert.equal(words.includes('⟦'), false, `${seconds}s is not a keyed token`);
    assert.notEqual(words, formatDurationHMS(seconds), `${seconds}s is not the countdown`);
    const numbers = words.split(' ').filter((word) => Number.isInteger(Number(word)));
    assert.deepEqual(numbers, counts.map(String), `${seconds}s states one count per unit`);
  }
});

test('formatAuthoredDuration with no localizer falls back to the unit word, singular only at one', () => {
  // The no-localizer path's only copy is its unit word, read here as what is left of the count.
  const unit = (seconds) => formatAuthoredDuration(seconds).replaceAll(/\d+/g, '').trim();
  assert.notEqual(unit(HOUR), unit(2 * HOUR), 'one hour is singular, two plural');
  assert.equal(unit(2 * HOUR), unit(3 * HOUR), 'and every count past one shares the plural');
  assert.notEqual(unit(HOUR), unit(60), 'an hour and a minute are different units');
  assert.notEqual(unit(60), unit(45), 'as are a minute and seconds');
});

test('formatAuthoredDuration asks for a day as 24 hours through the injected localize', () => {
  const calls = [];
  formatAuthoredDuration(DAY, {
    localize: (key, data) => {
      calls.push([key, data]);
      return localize(key, data);
    },
  });
  assert.deepEqual(calls, [[`${DURATION}.HourMany`, { count: DAY / HOUR }]]);
});

test('formatAuthoredDuration renders nothing for a non-requirement so callers own the empty copy', () => {
  assert.equal(formatAuthoredDuration(0), '');
  assert.equal(formatAuthoredDuration(-5), '');
  assert.equal(formatAuthoredDuration(NaN), '');
  assert.equal(formatAuthoredDuration(null), '');
});

// A POSITIVE requirement is never rendered as no requirement.
test('formatAuthoredDuration floors a positive sub-second requirement up rather than away', () => {
  const oneSecond = unitWords(['SecondOne', 1]);
  assert.equal(authored(0.5), oneSecond);
  assert.equal(authored(0.01), oneSecond);
  assert.equal(authored(1.9), oneSecond, 'and nothing else changed its truncation');
});

test('formatRelativeWorldTime labels today / yesterday / N days ago', () => {
  const now = 10 * DAY;
  const labels = { today: 'today', yesterday: 'yesterday', daysAgo: (n) => `ago:${n}` };
  const relative = (finishedAt) => formatRelativeWorldTime(finishedAt, now, { labels });
  assert.equal(relative(now), labels.today);
  assert.equal(relative(now - 3600), labels.today, 'same day');
  assert.equal(relative(now - DAY), labels.yesterday);
  assert.equal(relative(now - 4 * DAY), 'ago:4');
  assert.match(formatRelativeWorldTime(now - 4 * DAY, now), /\b4\b/, 'the fallback counts days');
});

test('formatRelativeWorldTime honors injected labels + calendar day length', () => {
  const labels = { today: 'Hoy', yesterday: 'Ayer', daysAgo: (n) => `hace ${n} dias` };
  const customDay = 36000;
  assert.equal(
    formatRelativeWorldTime(0, 3 * customDay, { secondsPerDay: customDay, labels }),
    'hace 3 dias'
  );
  assert.equal(formatRelativeWorldTime(5, 5, { labels }), 'Hoy');
  assert.equal(formatRelativeWorldTime(NaN, 5), '', 'non-finite input → empty');
});

test('formatRespawnDuration resolves each unit through its keyed one/many form', () => {
  assert.equal(
    formatRespawnDuration(2 * WEEK, null, localize),
    localized(`${DURATION}.WeekMany`, { count: 2 })
  );
  assert.equal(
    formatRespawnDuration(WEEK, null, localize),
    localized(`${DURATION}.WeekOne`, { count: 1 })
  );
  assert.equal(
    formatRespawnDuration(3 * DAY, null, localize),
    localized(`${DURATION}.DayMany`, { count: 3 })
  );
  assert.equal(
    formatRespawnDuration(DAY, null, localize),
    localized(`${DURATION}.DayOne`, { count: 1 })
  );
  assert.equal(
    formatRespawnDuration(2 * HOUR, null, localize),
    localized(`${DURATION}.HourMany`, { count: 2 })
  );
  assert.equal(
    formatRespawnDuration(HOUR, null, localize),
    localized(`${DURATION}.HourOne`, { count: 1 })
  );
  assert.equal(
    formatRespawnDuration(90, null, localize),
    localized(`${DURATION}.MinuteMany`, { count: 2 })
  );
  assert.equal(
    formatRespawnDuration(60, null, localize),
    localized(`${DURATION}.MinuteOne`, { count: 1 })
  );
  assert.equal(
    formatRespawnDuration(30, null, localize),
    localized(`${DURATION}.SecondMany`, { count: 30 })
  );
  assert.equal(
    formatRespawnDuration(1, null, localize),
    localized(`${DURATION}.SecondOne`, { count: 1 })
  );
  assert.equal(formatRespawnDuration(0, null, localize), '');
});

test('formatDurationHMS keys each compact unit and keeps the keyed 0s elapsed form', () => {
  const unit = (name, count) => localized(`${DURATION}.Compact${name}`, { count });
  assert.equal(
    formatDurationHMS(HOUR + 27 * 60 + 42, localize),
    [unit('Hour', 1), unit('Minute', 27), unit('Second', 42)].join(' ')
  );
  assert.equal(
    formatDurationHMS(2 * HOUR, localize),
    [unit('Hour', 2), unit('Minute', 0), unit('Second', 0)].join(' ')
  );
  assert.equal(formatDurationHMS(42, localize), unit('Second', 42));
  assert.equal(formatDurationHMS(0, localize), unit('Second', 0));
  assert.equal(formatDurationHMS(NaN, localize), unit('Second', 0));
});
