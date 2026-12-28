/**
 * Progressive gathering as it stood before "highest step only": attempts through the real engine
 * over every award mode, a range of rolled values, a failed check, an invalid step cost and
 * complications switched off. Each case pins the status, the items awarded, the award report, the
 * complications that fired with their buckets, and digests of the run record and its Journal entry.
 *
 * Generated from the code before `awardStages` existed and committed first, so a system that
 * stores no `awardStages` must keep every line. Regenerate only for an intended change, with
 * `UPDATE_GATHERING_PROGRESSIVE_GOLDEN=1`, and say why in the commit. One case per line.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';

import { authoredComplication } from './helpers/complicationFixtures.js';
import {
  withoutGatheringFactProjectionKeys,
  withoutGatheringFactRecordKeys,
  withoutStepsKey,
} from './helpers/gatheringFactKeys.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const GOLDEN_URL = new URL('fixtures/gatheringProgressiveAwardGolden.json', import.meta.url);
const RECORD_ENV = 'UPDATE_GATHERING_PROGRESSIVE_GOLDEN';
// The new fact keys, removed by name before each digest, and counted as they go (ruling 16).
const REMOVED = {};

const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
/** One complication per stage clause, so every bucket a stage lands in fires its own. */
const CLAUSES = ['stageAwarded', 'stagePartial', 'stageMissed'];
const component = (id, difficulty) => ({
  id,
  name: id,
  img: `icons/${id}.webp`,
  registeredItemUuid: uuidOf(id),
  difficulty,
  complications: CLAUSES.map((clause) =>
    authoredComplication({
      id: `${id}-${clause}`,
      when: { [clause]: true },
      activity: 'gathering',
      effectRoll: { enabled: false, expr: '', label: '' },
      macroUuid: null,
    })
  ),
});
const COSTS = { ore: 2, coal: 3, copper: 3, ingot: 5 };
const SOURCES = Object.fromEntries(
  Object.keys(COSTS).map((id) => [
    uuidOf(id),
    compendiumSourceItem({ uuid: uuidOf(id), name: id, img: `icons/${id}.webp` }),
  ])
);
const VALUES = [0, 1, 2, 3, 5, 6, 8, 12, 13, 20];
const MODES = [undefined, 'equal', 'exceed', 'partial', 'unknown'];

function world({ awardMode, costs = COSTS, complicationsOff = false }) {
  const fixture = gatheringFixture({
    mode: 'progressive',
    components: Object.entries(costs).map(([id, cost]) => component(id, cost)),
    resultGroups: [
      {
        id: 'group-steps',
        name: 'Steps',
        results: Object.keys(costs).map((id) => ({
          id: `step-${id}`,
          componentId: id,
          quantity: 1,
        })),
      },
    ],
  });
  fixture.system.gatheringCraftingCheck.progressive = {
    rollFormula: '1d20',
    ...(awardMode !== undefined && { awardMode }),
  };
  // Events off, as every Progressive system stood before it rolled them, so each line holds.
  fixture.environment.rules.progressiveEvents = false;
  if (complicationsOff) fixture.environment.rules.progressiveComplications = false;
  return fixture;
}

/** Each component's difficulty set to `costs`', as a GM editing them would. */
function setCosts(system, costs) {
  for (const entry of system.components) entry.difficulty = costs[entry.id];
}

const digest = (value) =>
  value === undefined ? null : createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function attempt(spec, value, success = true, removed = REMOVED) {
  const fixture = world({ ...spec, costs: spec.startCosts ?? spec.costs });
  const result = await runRealGatheringAttempt({
    ...fixture,
    sources: SOURCES,
    versioned: true,
    // The start refuses a step it cannot spend, so a cost made invalid after start reaches the award.
    beforeExecute: spec.startCosts ? () => setCosts(fixture.system, spec.costs) : null,
    resolvedCheckResult: {
      success,
      status: success ? 'success' : 'failure',
      outcome: null,
      value,
      data: { total: value, formula: '1d20' },
    },
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  const { record } = result;
  return {
    status: record?.status ?? null,
    awarded: result.actor.items.map((item) => [item.name, item.system.quantity]),
    meta: withoutStepsKey(record?.checkResult?.resolutionMeta, removed),
    fired: (result.response?.complications ?? []).map((entry) => [
      entry.resultId,
      entry.buckets?.[0] ?? null,
      entry.complicationId,
    ]),
    record: digest(withoutGatheringFactRecordKeys(record, removed)),
    history: digest(withoutGatheringFactProjectionKeys(result.project(), removed)),
    blocked: (result.response?.blockedReasons ?? []).map(
      (reason) => reason.data?.code ?? reason.code
    ),
  };
}

async function buildGolden() {
  const golden = {};
  for (const awardMode of MODES) {
    for (const value of VALUES) {
      golden[`${awardMode ?? 'absent'}-${value}`] = await attempt({ awardMode }, value);
    }
  }
  golden['equal-8-failed-check'] = await attempt({ awardMode: 'equal' }, 8, false);
  golden['partial-6-complications-off'] = await attempt(
    { awardMode: 'partial', complicationsOff: true },
    6
  );
  golden['equal-8-invalid-cost'] = await attempt(
    { awardMode: 'equal', startCosts: COSTS, costs: { ore: 2, coal: 0, copper: 3, ingot: 5 } },
    8
  );
  return golden;
}

/** One case per line, so a change to one case diffs as one line. */
function serialize(golden) {
  const lines = Object.entries(golden).map(
    ([name, value]) => `  ${JSON.stringify(name)}: ${JSON.stringify(value)}`
  );
  return `{\n${lines.join(',\n')}\n}\n`;
}

test('a progressive system with no awardStages awards and fires as it did before the rule', async () => {
  const actual = JSON.parse(JSON.stringify(await buildGolden()));
  if (process.env[RECORD_ENV] === '1') writeFileSync(GOLDEN_URL, serialize(actual));
  const expected = JSON.parse(readFileSync(GOLDEN_URL, 'utf8'));
  for (const [name, value] of Object.entries(actual)) {
    assert.deepEqual(value, expected[name], name);
  }
  assert.deepEqual(Object.keys(actual), Object.keys(expected));
});

test('the keys the golden removes are present before it removes them', async () => {
  const removed = {};
  await attempt({ awardMode: 'equal' }, 8, true, removed);
  // The award report's steps on the record and in its journal, and the Journal's facts.
  assert.ok(removed.steps >= 1, 'resolutionMeta.steps was on the record');
  assert.equal(removed.gatheringFacts, 1, 'gatheringFacts was on the projection');
});
