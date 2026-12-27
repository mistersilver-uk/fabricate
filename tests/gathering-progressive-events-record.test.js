/**
 * What turning Progressive events on changes in a run's record, through the real engine: the
 * events the attempt rolled, the event rule it read, the character modifiers that rule read, and
 * the Journal's event count with the write it takes. The award, its report and the rest of the
 * record are the same, so the award golden, recorded with events off, pins events on too.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const UUID = 'Compendium.fixture.materials.Item.ore';
const SOURCES = {
  [UUID]: compendiumSourceItem({ uuid: UUID, name: 'ore', img: 'icons/ore.webp' }),
};
const STORM = { id: 'event-storm', name: 'Storm', dropRate: 100, enabled: true };

/** The record and items of one Progressive attempt totalling 6, its rules `rules`. */
async function attempt(rules) {
  const fixture = gatheringFixture({
    mode: 'progressive',
    components: [{ id: 'ore', name: 'ore', registeredItemUuid: UUID, difficulty: 2 }],
    resultGroups: [
      {
        id: 'steps',
        name: 'Steps',
        results: [{ id: 'step-ore', componentId: 'ore', quantity: 1 }],
      },
    ],
  });
  fixture.system.gatheringCraftingCheck.progressive = { rollFormula: '1d20' };
  fixture.environment.events = [STORM];
  Object.assign(fixture.environment.rules, rules);
  const result = await runRealGatheringAttempt({
    ...fixture,
    sources: SOURCES,
    versioned: true,
    resolvedCheckResult: {
      success: true,
      status: 'success',
      outcome: null,
      value: 6,
      data: { total: 6, formula: '1d20' },
    },
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  return { record: result.record, items: result.actor.items.map((item) => item.name) };
}

/** The paths at which `a` and `b` differ, each as its keys. */
function differences(a, b, path = []) {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return [path];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].flatMap((key) => differences(a[key], b[key], [...path, key]));
}

/**
 * The fields turning events on may change, wherever the record or its Journal keeps them: the
 * events and their rule and modifiers, the Journal's event count, and the revision its one more
 * write takes.
 */
const EVENT_FIELDS = new Set([
  'events',
  'eventPolicy',
  'characterModifierSnapshot',
  'eventCount',
  'runRevision',
]);

test('events on changes only the events, their rule, its modifiers and their write', async () => {
  const off = await attempt({ progressiveEvents: false });
  const on = await attempt({});
  assert.deepEqual(off.record.checkResult.events ?? [], []);
  assert.deepEqual(
    on.record.checkResult.events.map((event) => event.id),
    [STORM.id]
  );
  assert.deepEqual(on.items, off.items, 'the same award');
  const changed = differences(off.record, on.record);
  assert.ok(changed.length > 0);
  assert.deepEqual(
    changed.filter((path) => !EVENT_FIELDS.has(path.at(-1))),
    [],
    'nothing else changes'
  );
});
