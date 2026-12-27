/** The GM notice built from the `1.39.0` routed tier ids report. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { migrateGatheringRoutedTierIds } from '../src/migration/migrateGatheringRoutedTierIds.js';
import {
  ROUTED_TIER_NOTICE_NAME_CAP,
  buildGatheringRoutedTierNotice,
} from '../src/systems/gatheringRoutedTierNotice.js';

import { createLangBackedI18n } from './helpers/langBackedI18n.js';
import { localized } from './helpers/localizedCopy.js';

const PREFIX = 'FABRICATE.Migration.GatheringRoutedTiers';
const noLocalizer = () => undefined;
const owner = { systemId: 's', systemName: 'Herbalism', taskId: 't', taskName: 'Forage' };
const unmatched = (index) => ({ ...owner, setId: `set-${index}`, setName: `Bountiful ${index}` });
const shared = { ...owner, tierId: 'rich', tierName: 'Rich', setNames: ['Rich', 'RICH'] };

/** A world of one Routed system whose sets are named for its tiers, and some for none. */
function report() {
  const set = (id, name) => ({ id, name, results: [] });
  const routed = {
    type: 'relative',
    relativeOutcomes: [
      { id: 'rich', name: 'Rich', success: true },
      { id: 'poor', name: 'Poor', success: false },
    ],
  };
  return migrateGatheringRoutedTierIds({
    systems: [{ id: 's', name: 'Herbalism', gatheringCraftingCheck: { routed } }],
    gatheringConfig: {
      systems: {
        s: {
          resolutionMode: 'routed',
          tasks: [
            { id: 't', name: 'Forage', resultGroups: [set('a', 'Rich'), set('b', 'rich ')] },
            { id: 'u', name: 'Dig', resultGroups: [set('c', 'Poor'), set('d', 'Other')] },
          ],
        },
      },
    },
  })._gatheringRoutedTierReport;
}

test('the notice is silent when every set lists one outcome, and total on junk', () => {
  for (const input of [{ unmatchedSets: [], sharedTiers: [] }, null, {}, { unmatchedSets: 7 }]) {
    const notice = buildGatheringRoutedTierNotice(input, noLocalizer);
    assert.deepEqual([notice.message, notice.detail], ['', ''], JSON.stringify(input));
  }
});

test('an outcome on several sets warns; unlisted sets alone inform', () => {
  const cases = [
    [{ unmatchedSets: [unmatched(1)], sharedTiers: [] }, 'info'],
    [{ unmatchedSets: [], sharedTiers: [shared] }, 'warn'],
    [{ unmatchedSets: [unmatched(1)], sharedTiers: [shared] }, 'warn'],
  ];
  for (const [input, severity] of cases) {
    const notice = buildGatheringRoutedTierNotice(input, localized);
    assert.equal(notice.severity, severity, JSON.stringify(input));
    assert.ok(notice.message.startsWith(localized(`${PREFIX}.Lead`)));
  }
  const both = buildGatheringRoutedTierNotice(
    { unmatchedSets: [unmatched(1), unmatched(2)], sharedTiers: [shared] },
    localized
  );
  assert.ok(both.message.includes(localized(`${PREFIX}.SharedOne`, { count: 1 })));
  assert.ok(both.message.includes(localized(`${PREFIX}.UnmatchedMany`, { count: 2 })));
  assert.ok(both.detail.includes('Bountiful 2'), 'the detail names each set');
  assert.ok(both.detail.includes('Forage') && both.detail.includes('Herbalism'));
});

test('each toast sentence fits the toast ceiling beside the lead', () => {
  const { format, lookup } = createLangBackedI18n(fileURLToPath(new URL('..', import.meta.url)));
  for (const form of ['UnmatchedOne', 'UnmatchedMany', 'SharedOne', 'SharedMany']) {
    const sentence = `${lookup(`${PREFIX}.Lead`)} ${format(`${PREFIX}.${form}`, { count: 999 })}`;
    assert.ok(sentence.length <= 160, `${form}: ${sentence.length}`);
  }
});

test('a long list names its first entries and counts the rest', () => {
  const extra = 3;
  const entries = Array.from({ length: ROUTED_TIER_NOTICE_NAME_CAP + extra }, (_, i) =>
    unmatched(i)
  );
  const calls = new Map();
  const recording = (key, data) => {
    calls.set(key, data);
    return localized(key, data);
  };
  buildGatheringRoutedTierNotice({ unmatchedSets: entries, sharedTiers: [] }, recording);
  const { names } = calls.get(`${PREFIX}.UnmatchedManyDetail`);
  assert.ok(names.endsWith(localized(`${PREFIX}.Overflow`, { count: extra })));
  assert.equal(names.split(`${PREFIX}.SetEntry`).length - 1, ROUTED_TIER_NOTICE_NAME_CAP);
});

test('every key exists in lang/en.json and composes the same notice as the fallbacks', () => {
  const { format, lookup } = createLangBackedI18n(fileURLToPath(new URL('..', import.meta.url)));
  const requested = new Set();
  const recording = (key, data) => {
    requested.add(key);
    return typeof lookup(key) === 'string' ? format(key, data) : undefined;
  };
  const migrated = report();
  assert.deepEqual(
    [migrated.unmatchedSets.length, migrated.sharedTiers.length],
    [1, 1],
    'the pass reports the set named for no outcome and the outcome naming two sets'
  );
  const input = { ...migrated, unmatchedSets: [...migrated.unmatchedSets, unmatched(9)] };
  for (const shown of [input, migrated, { unmatchedSets: [], sharedTiers: [shared, shared] }]) {
    const shipped = buildGatheringRoutedTierNotice(shown, recording);
    assert.deepEqual(shipped, buildGatheringRoutedTierNotice(shown, noLocalizer));
  }
  for (const key of requested) assert.equal(typeof lookup(key), 'string', key);
  for (const form of ['UnmatchedOne', 'UnmatchedMany', 'SharedOne', 'SharedMany']) {
    assert.ok(requested.has(`${PREFIX}.${form}`), form);
    assert.ok(requested.has(`${PREFIX}.${form}Detail`), form);
  }
});
