/**
 * The d100 attempt as it stood before the failure rule: every face from 1 to 100, through the real
 * engine, over fixtures with several drop rows, a limited award, both modifier modes, a condition
 * and a character modifier, an event, and a prompted face with a situational bonus. Each face pins
 * the dice drawn in order, the status, the awards, the Journal's preview and history entry and a
 * digest of the whole run record; four faces keep the whole record. The listed chances are pinned
 * once per fixture.
 *
 * Generated from the code before the rule existed and committed first, so a system with no rule
 * must keep every byte of it. Regenerate only for an intended change, with
 * `UPDATE_GATHERING_D100_GOLDEN=1`, and say why in the commit.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';

import { d100PreviewEntries } from '../src/ui/presenters/runJournalD100Preview.js';

import {
  withoutGatheringFactProjectionKeys,
  withoutGatheringFactRecordKeys,
} from './helpers/gatheringFactKeys.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const GOLDEN_URL = new URL('fixtures/gatheringD100Golden.json', import.meta.url);
// The new fact keys, removed by name before each digest, and counted as they go (ruling 16).
const REMOVED = {};
const RECORD_ENV = 'UPDATE_GATHERING_D100_GOLDEN';
const FULL_RECORD_FACES = new Set([1, 2, 50, 100]);

const ITEMS = ['herb', 'moss', 'ore'];
const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const SOURCES = Object.fromEntries(
  ITEMS.map((id) => [
    uuidOf(id),
    compendiumSourceItem({ uuid: uuidOf(id), name: id, img: `icons/${id}.webp` }),
  ])
);
const COMPONENTS = ITEMS.map((id) => ({
  id,
  name: id,
  img: `icons/${id}.webp`,
  registeredItemUuid: uuidOf(id),
  difficulty: 1,
}));
const STRENGTH = { id: 'strength', label: 'Strength', expression: '@abilities.str.mod' };

/** Three rows: one with a weather modifier, one with a character modifier, one plain. */
const DROP_ROWS = [
  {
    id: 'row-herb',
    componentId: 'herb',
    quantity: 2,
    dropRate: 20,
    enabled: true,
    conditionModifiers: { weather: [{ id: 'wet', conditionId: 'rain', value: 10 }] },
  },
  {
    id: 'row-moss',
    componentId: 'moss',
    quantity: 1,
    dropRate: 50,
    enabled: true,
    characterModifiers: [{ id: 'mod-str', modifierId: 'strength', operator: '+' }],
  },
  { id: 'row-ore', componentId: 'ore', quantity: 1, dropRate: 90, enabled: true },
];

const FIXTURES = {
  'rows-additive': {
    rules: {
      rewardSelectionMode: 'allDrops',
      dropModifierMode: 'additive',
      eventSelectionMode: 'allDrops',
      eventPolicy: 'successWithEvent',
    },
    event: { id: 'event-wolves', name: 'Wolves', dropRate: 40, enabled: true },
    gatheringModifier: 5,
  },
  'limited-multiplicative': {
    rules: {
      rewardSelectionMode: 'limitedDrops',
      rewardLimit: 1,
      dropModifierMode: 'multiplicative',
      eventSelectionMode: 'allDrops',
      eventPolicy: 'failureWithEvent',
    },
    event: { id: 'event-rockfall', name: 'Rockfall', dropRate: 70, enabled: true },
    gatheringModifier: 0,
  },
  'prompted-bonus': {
    rules: {
      rewardSelectionMode: 'allDrops',
      dropModifierMode: 'additive',
      eventSelectionMode: 'allDrops',
      eventPolicy: 'successWithEvent',
    },
    event: { id: 'event-wolves', name: 'Wolves', dropRate: 40, enabled: true },
    gatheringModifier: 0,
    situationalBonus: 10,
  },
};

/** The fixture's world: its rows, rules, event, rain and the Strength modifier library. */
function fixtureWorld(spec) {
  const world = gatheringFixture({
    components: COMPONENTS,
    dropRows: structuredClone(DROP_ROWS),
  });
  world.task.gatheringModifier = spec.gatheringModifier;
  Object.assign(world.environment, {
    rules: { rewardLimit: 99, eventLimit: 99, ...spec.rules },
    events: [structuredClone(spec.event)],
    conditions: { weather: 'rain', timeOfDay: 'day' },
  });
  Object.defineProperty(world.environment, '__libraryCharacterModifiers', {
    value: new Map([[STRENGTH.id, STRENGTH]]),
    enumerable: false,
  });
  return world;
}

const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** A prompted attempt's recorded answer: the face rolled, and the bonus the player added. */
const promptedAnswer = (roll, situationalBonus) => ({
  success: true,
  outcome: null,
  value: roll,
  data: { d100: { roll, situationalBonus } },
  engineEvaluated: true,
});

/** One face's attempt through the real engine, and everything the golden pins of it. */
async function attemptAt(spec, face) {
  const world = fixtureWorld(spec);
  const prompted = Number.isFinite(spec.situationalBonus);
  const dice = [];
  // The event's throw falls as the face rises, so each fixture's event fires on some faces only.
  const queue = prompted ? [101 - face] : [face, 101 - face];
  const result = await runRealGatheringAttempt({
    ...world,
    sources: SOURCES,
    versioned: prompted,
    resolvedCheckResult: prompted ? promptedAnswer(face, spec.situationalBonus) : null,
    richStateOptions: {
      evaluateExpression: async () => 4,
      // Every face the engine draws, in the order it draws them.
      rollD100: () => {
        const drawn = queue.shift() ?? 1;
        dice.push(drawn);
        return drawn;
      },
    },
  });
  assert.equal(result.error, null, `${face}: ${JSON.stringify(result.error)}`);
  const { record } = result;
  const run = { checkResult: record?.checkResult };
  return {
    dice,
    face: record?.checkResult?.roll ?? null,
    status: record?.status ?? null,
    awarded: result.actor.items.map((item) => [item.name, item.system.quantity]),
    dropped: (record?.checkResult?.itemRows ?? []).map((row) => [row.id, row.dropped]),
    events: (record?.checkResult?.events ?? []).map((event) => event.id),
    journalPreview: d100PreviewEntries({
      task: world.task,
      run,
      entryFor: (row) => ({ id: row.id }),
    }),
    history: digest(withoutGatheringFactProjectionKeys(result.project(), REMOVED)),
    record: digest(withoutGatheringFactRecordKeys(record, REMOVED)),
    ...(FULL_RECORD_FACES.has(face) && { wholeRecord: withoutGatheringFactRecordKeys(record) }),
  };
}

/** The chances the listing and the drop breakdown show for the fixture, with no roll. */
async function listedChances(spec) {
  const world = fixtureWorld(spec);
  const result = await runRealGatheringAttempt({
    ...world,
    sources: SOURCES,
    richStateOptions: { evaluateExpression: async () => 4 },
    richStateMethods: ['previewDropBreakdown', 'taskSuccessChance'],
  });
  const rich = result.engine.richState;
  const breakdown = await rich.previewDropBreakdown({
    environment: world.environment,
    task: world.task,
    actor: result.actor,
    system: world.system,
  });
  return {
    breakdown: {
      successChance: breakdown.successChance,
      drops: breakdown.drops.map((drop) => [drop.id, drop.finalChance, drop.threshold]),
    },
    taskSuccessChance: rich.taskSuccessChance(world.task, world.environment, world.system),
  };
}

async function buildGolden() {
  const golden = {};
  for (const [name, spec] of Object.entries(FIXTURES)) {
    const faces = [];
    for (let face = 1; face <= 100; face += 1) faces.push(await attemptAt(spec, face));
    golden[name] = { chances: await listedChances(spec), faces };
  }
  return golden;
}

/** The golden as written: one face per line, so a change to one face diffs as one line. */
function goldenText(golden) {
  const fixtures = Object.entries(golden).map(([name, { chances, faces }]) => {
    const rows = faces.map((face) => `      ${JSON.stringify(face)}`).join(',\n');
    const head = `    "chances": ${JSON.stringify(chances)},\n    "faces": [\n${rows}\n    ]`;
    return `  ${JSON.stringify(name)}: {\n${head}\n  }`;
  });
  return `{\n${fixtures.join(',\n')}\n}\n`;
}

test('a d100 system with no failure rule settles every face as it did before the rule', async () => {
  const actual = JSON.parse(JSON.stringify(await buildGolden()));
  if (process.env[RECORD_ENV] === '1') {
    writeFileSync(GOLDEN_URL, goldenText(actual));
  }
  const expected = JSON.parse(readFileSync(GOLDEN_URL, 'utf8'));
  for (const name of Object.keys(FIXTURES)) {
    assert.deepEqual(actual[name].chances, expected[name].chances, `${name}: listed chances`);
    for (const [index, face] of actual[name].faces.entries()) {
      assert.deepEqual(face, expected[name].faces[index], `${name}: face ${index + 1}`);
    }
  }
  assert.deepEqual(Object.keys(actual), Object.keys(expected));
  // Break: strip nothing new, and the count stays zero: the key was there to strip. These
  // attempts are immediate and keep no start, so no record here holds a `startNode`.
  assert.ok(
    REMOVED.gatheringFacts > 0,
    `gatheringFacts on the projection: ${JSON.stringify(REMOVED)}`
  );
});
