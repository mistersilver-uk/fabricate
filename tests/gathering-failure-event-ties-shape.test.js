/**
 * A d100 task's `failureEvents` as stored, thrown and shown: one tie per event in a known mode,
 * absent when empty so an older task is unchanged; a chance tie counts in its event's chance but
 * not among its character modifiers; a player's response, hook and listing never carry a tie;
 * an import reports a tie, and a d100 trigger's `forceEventId`, naming no library event.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { rollDropRow } from '../src/systems/gatheringDropRoll.js';
import { withoutForcedMarks } from '../src/systems/gatheringEventVisibility.js';
import { normalizeLibraryTask } from '../src/systems/gatheringTaskNormalizer.js';
import {
  REFERENCE_KINDS,
  resolveImportReferences,
} from '../src/systems/importReferenceResolver.js';
import { normalizeFailureEvents } from '../src/utils/gatheringFailureEvents.js';

import {
  keyPaths,
  plainTask,
  playerPayload,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';

test('ties keep one per event in a known mode, a chance tie a whole signed value', () => {
  assert.deepEqual(
    normalizeFailureEvents([
      { eventId: ' wolves ', mode: 'forced', value: 40 },
      { eventId: 'wolves', mode: 'chance', value: 10 },
      { id: 'tie-storm', eventId: 'storm', mode: 'chance', value: '-12.7' },
      { eventId: 'quake', mode: 'chance', value: 'lots' },
      { eventId: 'fog', mode: 'sometimes' },
      { mode: 'forced' },
      null,
    ]),
    [
      { id: 'failure-wolves', eventId: 'wolves', mode: 'forced' },
      { id: 'tie-storm', eventId: 'storm', mode: 'chance', value: -12 },
      { id: 'failure-quake', eventId: 'quake', mode: 'chance', value: 0 },
    ]
  );
  assert.deepEqual(normalizeFailureEvents('wolves'), []);
});

const HELPERS = {
  text: (value, fallback) => (typeof value === 'string' && value ? value : fallback),
  tagList: () => [],
  conditionIdList: () => [],
  arrayOrEmpty: (value) => (Array.isArray(value) ? value : []),
  itemDrop: (row) => row,
  modifierReferences: () => [],
  modifierProvider: () => null,
  plainObjectOrNull: () => null,
};

test('a task keeps its ties through a library read, and a task with none gains no field', () => {
  const tied = normalizeLibraryTask(
    {
      id: 'moss',
      failureEvents: [
        { eventId: 'wolves', mode: 'forced' },
        { eventId: 'storm', mode: 'chance', value: -101 },
      ],
    },
    HELPERS
  );
  // A shift past the slider's floor is clamped on the way in, as the save path stores it.
  assert.deepEqual(tied.failureEvents, [
    { id: 'failure-wolves', eventId: 'wolves', mode: 'forced' },
    { id: 'failure-storm', eventId: 'storm', mode: 'chance', value: -100 },
  ]);
  for (const failureEvents of [undefined, [], [{ mode: 'forced' }]]) {
    const plain = normalizeLibraryTask({ id: 'moss', failureEvents }, HELPERS);
    assert.equal(Object.hasOwn(plain, 'failureEvents'), false);
  }
});

test("a chance tie counts in its event's chance and is recorded apart from character modifiers", () => {
  const thrown = rollDropRow({
    row: { id: 'storm', dropRate: 20 },
    index: 0,
    roll: 50,
    modifier: 0,
    characterModifierContributions: [
      { mode: 'additive', operator: '+', value: 5, contribution: 5 },
      { source: 'failure', mode: 'additive', operator: '+', value: 30, contribution: 30 },
    ],
  });
  assert.equal(thrown.finalDropRate, 55);
  assert.equal(thrown.characterModifierTotal, 5);
  assert.equal(thrown.failureChance, 30);
  const untied = rollDropRow({ row: { id: 'storm', dropRate: 20 }, index: 0, roll: 50 });
  assert.equal(Object.hasOwn(untied, 'failureChance'), false);
});

test("a player's check result loses every tie's marks and keeps the events in place", () => {
  const forced = { id: 'wolves', forced: true, forcedBy: 'failure', roll: null, dropped: true };
  const chance = {
    id: 'storm',
    dropRate: 20,
    roll: 50,
    effectiveRoll: 50,
    finalDropRate: 50,
    threshold: 51,
    failureChance: 30,
    dropped: true,
  };
  const own = { id: 'fog', roll: 12, dropped: true };
  const shown = withoutForcedMarks({ success: false, events: [forced, chance, own] });
  assert.deepEqual(shown.events, [
    { id: 'wolves', dropped: true },
    { id: 'storm', dropRate: 20, dropped: true },
    own,
  ]);
  const untouched = { success: true, events: [own] };
  assert.equal(withoutForcedMarks(untouched), untouched);
});

test("a player's listing and breakdowns carry no trace of a task's ties", async () => {
  const ties = [
    { eventId: 'event-a', mode: 'forced' },
    { eventId: 'event-b', mode: 'chance', value: 37 },
  ];
  const plain = await playerPayload(await playerWorld({ tier: 'full' }));
  const tasks = [sentinelTask({ failureEvents: ties }), plainTask('plain-task')];
  const tied = await playerPayload(await playerWorld({ tier: 'full', tasks }));
  assert.equal(JSON.stringify(tied).includes('failureEvents'), false);
  assert.deepEqual(keyPaths(tied), keyPaths(plain));
});

test('an import reports a tie and a d100 trigger naming an event the library lacks', async () => {
  const payload = {
    system: {
      id: 'sys',
      gatheringCraftingCheck: {
        d100: { checkBreakage: { triggers: [{ id: 'd100-gone', forceEventId: 'event-gone' }] } },
      },
    },
    gatheringConfig: {
      system: {
        events: [{ id: 'event-quake', name: 'Quake' }],
        tasks: [
          {
            id: 'moss',
            name: 'Moss',
            failureEvents: [
              { eventId: 'event-quake', mode: 'forced' },
              { eventId: 'event-lost', mode: 'chance', value: 10 },
            ],
          },
        ],
      },
    },
  };
  const { resolved, unresolvedReferences } = await resolveImportReferences(payload);
  const links = unresolvedReferences
    .filter((entry) => entry.kind === REFERENCE_KINDS.EVENT_LINK)
    .map(({ ownerType, ownerId, referenceValue }) => [ownerType, ownerId, referenceValue]);
  assert.deepEqual(links, [
    ['trigger', 'd100-gone', 'event-gone'],
    ['task', 'moss', 'event-lost'],
  ]);
  assert.equal(resolved.gatheringConfig.system.tasks[0].failureEvents[1].eventId, 'event-lost');
});
