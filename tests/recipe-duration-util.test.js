/**
 * The shared duration formatter, which the step accordion and DurationField both draw through:
 * its Foundry-bound form, and the pure form a caller hands its own `translate`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

const UNIT_LABELS = {
  'FABRICATE.Admin.Manager.Economy.Unit.minutes': 'Minute',
  'FABRICATE.Admin.Manager.Economy.Unit.hours': 'Hour',
  'FABRICATE.Admin.Manager.Economy.Unit.days': 'Day',
  'FABRICATE.Admin.Manager.Economy.Unit.months': 'Month',
  'FABRICATE.Admin.Manager.Economy.Unit.years': 'Year',
  'FABRICATE.Admin.Manager.Recipe.DurationUnitPlural.minutes': 'Minutes',
  'FABRICATE.Admin.Manager.Recipe.DurationUnitPlural.hours': 'Hours',
  'FABRICATE.Admin.Manager.Recipe.DurationUnitPlural.days': 'Days',
  'FABRICATE.Admin.Manager.Recipe.DurationUnitPlural.months': 'Months',
  'FABRICATE.Admin.Manager.Recipe.DurationUnitPlural.years': 'Years',
};

globalThis.game = {
  i18n: {
    localize: (key) => UNIT_LABELS[key] ?? key,
    format: (key) => key,
  },
};

const { formatTimeRequirement, TIME_UNITS } =
  await import('../src/ui/svelte/util/localizedRecipeDuration.js');
const pure = await import('../src/ui/svelte/util/recipeDuration.js');

test('TIME_UNITS are ordered descending by magnitude', () => {
  assert.deepEqual(TIME_UNITS, ['years', 'months', 'days', 'hours', 'minutes']);
});

test('formatTimeRequirement joins non-zero units in descending order', () => {
  const label = formatTimeRequirement({ minutes: 30, hours: 2, days: 0, months: 0, years: 0 });
  assert.equal(label, '2 Hours, 30 Minutes');
});

test('formatTimeRequirement omits zero units', () => {
  assert.equal(formatTimeRequirement({ days: 3, minutes: 0 }), '3 Days');
});

test('formatTimeRequirement uses singular labels for a value of exactly 1', () => {
  assert.equal(formatTimeRequirement({ hours: 1, minutes: 1 }), '1 Hour, 1 Minute');
});

test('formatTimeRequirement mixes singular and plural by per-unit count', () => {
  assert.equal(formatTimeRequirement({ hours: 1, minutes: 2 }), '1 Hour, 2 Minutes');
});

test('formatTimeRequirement returns an empty string for null / all-zero', () => {
  assert.equal(formatTimeRequirement(null), '');
  assert.equal(formatTimeRequirement({ minutes: 0, hours: 0 }), '');
});

test('formatTimeRequirement falls back to the raw unit name without i18n', async () => {
  const previous = globalThis.game;
  globalThis.game = {};
  try {
    // Re-import with a cache-busting query so the stub-less branch is exercised.
    const mod = await import(
      new URL('../src/ui/svelte/util/localizedRecipeDuration.js?nogame', import.meta.url)
    );
    assert.equal(mod.formatTimeRequirement({ hours: 1 }), '1 hour');
    assert.equal(mod.formatTimeRequirement({ hours: 2 }), '2 hours');
  } finally {
    globalThis.game = previous;
  }
});

const keyed = (key) => `[${key}]`;
const PLURAL = 'FABRICATE.Admin.Manager.Recipe.DurationUnitPlural';
const SINGULAR = 'FABRICATE.Admin.Manager.Economy.Unit';
const ABBREV = 'FABRICATE.Admin.Manager.Recipe.DurationUnitAbbrev';

test('the pure formatters read only the translate they are handed', () => {
  assert.equal(
    pure.formatTimeRequirement({ hours: 2 }, (key, fallback) => UNIT_LABELS[key] ?? fallback),
    formatTimeRequirement({ hours: 2 })
  );
  assert.equal(pure.formatTimeRequirement({ hours: 2 }, keyed), `2 ${keyed(`${PLURAL}.hours`)}`);
});

test('weeks is a unit every formatter knows, and core’s unit set leaves it out', () => {
  assert.deepEqual(pure.DURATION_UNITS, ['years', 'months', 'weeks', 'days', 'hours', 'minutes']);
  assert.ok(!TIME_UNITS.includes('weeks'));
  assert.equal(
    pure.formatTimeRequirement({ weeks: 2, days: 1 }, keyed),
    `2 ${keyed(`${PLURAL}.weeks`)}, 1 ${keyed(`${SINGULAR}.days`)}`
  );
  assert.equal(
    pure.formatTimeRequirementCompact({ weeks: 1 }, keyed),
    `1 ${keyed(`${ABBREV}.weeks`)}`
  );
});

test('the compact form pluralises days, which have no short form', () => {
  assert.equal(pure.formatTimeRequirementCompact({ days: 1 }), '1 day');
  assert.equal(pure.formatTimeRequirementCompact({ days: 3, hours: 2 }), '3 days 2 hr');
});

test('with no localizer, every unit reads its English word, weeks included', () => {
  assert.equal(pure.durationUnitLabelSingular('weeks'), 'week');
  assert.equal(pure.durationUnitLabel('weeks', 1), 'week');
  assert.equal(pure.durationUnitLabel('weeks', 2), 'weeks');
  assert.equal(pure.durationUnitAbbrev('weeks'), 'wk');
  assert.equal(pure.formatTimeRequirement({ weeks: 1, hours: 2 }), '1 week, 2 hours');
  assert.equal(pure.formatTimeRequirementCompact({ weeks: 3, hours: 2 }), '3 wk 2 hr');
});

test('only a count of exactly one takes the singular word', () => {
  assert.equal(pure.durationUnitLabel('hours', 0), 'hours');
  assert.equal(pure.durationUnitLabel('hours', 1), 'hour');
});
