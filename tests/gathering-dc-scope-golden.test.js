/**
 * The gathering check's DC as it stood before "one DC for every attempt": Routed and Simple
 * attempts through the real engine, a roll-high, a roll-under, a character-value and a count
 * check, a Routed fixed-band check, each with and without the task's own override. Each case pins
 * the status, the routed tier, the recorded target, the items awarded, the versioned prompt's
 * target, the Journal's outcome bands, and digests of the run record and its Journal entry.
 *
 * Generated from the code before `dcScope` existed and committed first, so a system that stores
 * no `dcScope` must keep every line. A check that stores named difficulty tiers no task picks
 * must match it too, as it did before tiers were read. Regenerate only for an intended change,
 * with `UPDATE_GATHERING_DC_SCOPE_GOLDEN=1`, and say why in the commit. One case per line.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';

import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { routedOutcomeBand, taskCountRequired } from '../src/systems/runJournalOutcomeBands.js';

import { installCountDice } from './helpers/countEngineDice.js';
import { countEvaluation } from './helpers/countFixtures.js';
import {
  withoutGatheringFactProjectionKeys,
  withoutGatheringFactRecordKeys,
} from './helpers/gatheringFactKeys.js';
import {
  compendiumSourceItem,
  GatheringDocumentActor,
  gatheringFixture,
  relistRoutedTiers,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const GOLDEN_URL = new URL('fixtures/gatheringDcScopeGolden.json', import.meta.url);
// The new fact keys, removed by name before each digest, and counted as they go (ruling 16).
const REMOVED = {};
const RECORD_ENV = 'UPDATE_GATHERING_DC_SCOPE_GOLDEN';

const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const COMPONENTS = ['yield', 'ruined'].map((id) => ({
  id,
  name: id,
  img: `icons/${id}.webp`,
  registeredItemUuid: uuidOf(id),
}));
const SOURCES = Object.fromEntries(
  COMPONENTS.map(({ id }) => [
    uuidOf(id),
    compendiumSourceItem({ uuid: uuidOf(id), name: id, img: `icons/${id}.webp` }),
  ])
);
const resultSet = (id, name, role = null) => ({
  id: `set-${id}`,
  name,
  ...(role && { role }),
  results: [{ id: `result-${id}`, componentId: id, quantity: 1 }],
});
const ROLL = 16;
const COUNT_FACES = [9, 3];

/** Each check variant's evaluation and slot fields; the roll of 16 passes one target, not both. */
const VARIANTS = {
  over: {},
  under: { evaluation: { product: 'sum', direction: 'under' } },
  attribute: {
    evaluation: {
      product: 'sum',
      direction: 'over',
      target: { source: 'attribute', expression: '@skill', adjustmentKind: 'add' },
    },
  },
  count: { rollFormula: '', evaluation: countEvaluation() },
};
const OVERRIDES = { dcOverride: 19, adjustmentOverride: 3, successesOverride: 2 };
const TIERS = [
  { id: 'tier-easy', name: 'Easy', dc: 10, adjustment: -2, successes: 1 },
  { id: 'tier-hard', name: 'Hard', dc: 19, adjustment: 3, successes: 2 },
];

function world({
  mode,
  variant,
  withOverrides,
  type = 'relative',
  dcScope = null,
  tiers = false,
  tierId = null,
}) {
  const routed = mode === 'routed';
  const fixture = gatheringFixture({
    mode,
    components: COMPONENTS,
    failureResultPolicy: 'always',
    resultGroups: routed
      ? [resultSet('yield', 'Yield'), resultSet('ruined', 'Ruined')]
      : [resultSet('yield', 'Success'), resultSet('ruined', 'Failure', 'failure')],
  });
  const check = fixture.system.gatheringCraftingCheck;
  if (routed) {
    Object.assign(check.routed, VARIANTS[variant]);
    if (type === 'fixed') {
      check.routed.type = 'fixed';
      check.routed.fixedOutcomes = [
        { id: 'band-ruined', name: 'Ruined', success: false, start: 1, end: 10 },
        { id: 'band-yield', name: 'Yield', success: true, start: 11, end: 20 },
      ];
      relistRoutedTiers(fixture);
    }
  } else {
    check.simple = { rollFormula: '1d20', dc: 15, thresholdMode: 'meet', ...VARIANTS[variant] };
    fixture.task.checkEnabled = true;
  }
  if (withOverrides) Object.assign(fixture.task, OVERRIDES);
  if (dcScope) check[mode].dcScope = dcScope;
  if (tiers) check[mode].tiers = structuredClone(TIERS);
  if (tierId) fixture.task.checkTierId = tierId;
  return fixture;
}

const digest = (value) =>
  value === undefined ? null : createHash('sha256').update(JSON.stringify(value)).digest('hex');

function newActor() {
  const actor = new GatheringDocumentActor('Gatherer', { ownerIds: ['user-gathering'] });
  actor.getRollData = () => ({ skill: 14 });
  return actor;
}

/** The versioned prompt's shown target and the private decision policy's target fields. */
function descriptor(fixture, mode) {
  const engine = new GatheringEngine({ localize: (key) => key });
  const shape = engine._versionedCheckDescriptor({
    actor: Object.assign(newActor(), { uuid: 'Actor.g' }),
    run: { taskId: fixture.task.id },
    system: fixture.system,
    environment: fixture.environment,
    task: fixture.task,
  });
  const { dc, target, targetSource, count } = shape.privateEvaluation.decisionPolicy;
  return [mode, shape.publicPrompt.target, dc, target, targetSource, count?.required ?? null];
}

function bands(fixture) {
  const routed = fixture.system.gatheringCraftingCheck.routed;
  const tiers = routed.type === 'fixed' ? routed.fixedOutcomes : routed.relativeOutcomes;
  return {
    bands: tiers.map((tier) => routedOutcomeBand(tier, routed, fixture.task)),
    required: taskCountRequired(routed, fixture.task),
  };
}

async function attempt(spec) {
  const { mode, variant } = spec;
  const fixture = world(spec);
  const prompt = descriptor(fixture, mode);
  let dice = null;
  try {
    const result = await runRealGatheringAttempt({
      ...fixture,
      sources: SOURCES,
      actor: newActor(),
      rollTotal: ROLL,
      beforeStart: () => {
        if (variant === 'count') dice = installCountDice({ faces: COUNT_FACES, chat: false });
      },
    });
    assert.equal(result.error, null, JSON.stringify(result.error));
    const { record } = result;
    const data = record?.checkResult?.data ?? {};
    return {
      status: record?.status ?? null,
      outcome: record?.checkResult?.outcome ?? null,
      recorded: [data.dc ?? null, data.target ?? null],
      awarded: result.actor.items.map((item) => item.name),
      prompt,
      ...(mode === 'routed' && bands(fixture)),
      record: digest(withoutGatheringFactRecordKeys(record, REMOVED)),
      history: digest(withoutGatheringFactProjectionKeys(result.project(), REMOVED)),
    };
  } finally {
    dice?.restore();
  }
}

async function buildGolden(tiers = false) {
  const golden = {};
  for (const mode of ['routed', 'simple']) {
    for (const variant of Object.keys(VARIANTS)) {
      for (const withOverrides of [false, true]) {
        const name = `${mode}-${variant}-${withOverrides ? 'override' : 'none'}`;
        golden[name] = await attempt({ mode, variant, withOverrides, tiers });
      }
    }
  }
  for (const withOverrides of [false, true]) {
    const name = `routed-fixed-${withOverrides ? 'override' : 'none'}`;
    const spec = { mode: 'routed', variant: 'over', withOverrides, type: 'fixed', tiers };
    golden[name] = await attempt(spec);
  }
  return golden;
}

/** One case per line, so a change to one case diffs as one line. */
function serialize(golden) {
  const lines = Object.entries(golden).map(
    ([name, value]) => `  ${JSON.stringify(name)}: ${JSON.stringify(value)}`
  );
  return `{\n${lines.join(',\n')}\n}\n`;
}

async function assertGolden(tiers) {
  const actual = JSON.parse(JSON.stringify(await buildGolden(tiers)));
  if (!tiers && process.env[RECORD_ENV] === '1') writeFileSync(GOLDEN_URL, serialize(actual));
  const expected = JSON.parse(readFileSync(GOLDEN_URL, 'utf8'));
  for (const [name, value] of Object.entries(actual)) {
    assert.deepEqual(value, expected[name], name);
  }
  assert.deepEqual(Object.keys(actual), Object.keys(expected));
  // Break: strip nothing new, and the count stays zero: the key was there to strip. These
  // attempts are immediate and keep no start, so no record here holds a `startNode`.
  assert.ok(
    REMOVED.gatheringFacts > 0,
    `gatheringFacts on the projection: ${JSON.stringify(REMOVED)}`
  );
}

test('a gathering check that stores no dcScope reads each task’s own difficulty as before', () =>
  assertGolden(false));

test('a check whose tiers no task picks reads each task’s own difficulty as before', () =>
  assertGolden(true));

test('one DC for every attempt rolls each variant as a task with no override does', async () => {
  const expected = JSON.parse(readFileSync(GOLDEN_URL, 'utf8'));
  const cases = [
    ...['routed', 'simple'].flatMap((mode) =>
      Object.keys(VARIANTS).map((variant) => [`${mode}-${variant}`, { mode, variant }])
    ),
    ['routed-fixed', { mode: 'routed', variant: 'over', type: 'fixed' }],
  ];
  for (const [name, spec] of cases) {
    for (const withOverrides of [false, true]) {
      const actual = await attempt({ ...spec, withOverrides, dcScope: 'system' });
      // The run's record and history also carry the stored scope and the kept overrides.
      const { record: _record, history: _history, ...read } = JSON.parse(JSON.stringify(actual));
      const { record: _r, history: _h, ...none } = expected[`${name}-none`];
      assert.deepEqual(read, none, `${name} ${withOverrides ? 'with' : 'without'} overrides`);
    }
  }
});

test('a task picking a tier rolls each variant as one overriding with the tier’s own numbers', async () => {
  const expected = JSON.parse(readFileSync(GOLDEN_URL, 'utf8'));
  for (const mode of ['routed', 'simple']) {
    for (const variant of Object.keys(VARIANTS)) {
      const spec = { mode, variant, withOverrides: false, tiers: true, tierId: 'tier-hard' };
      // The record and history also carry the task's `checkTierId` in place of its overrides.
      const {
        record: _record,
        history: _history,
        ...read
      } = JSON.parse(JSON.stringify(await attempt(spec)));
      const { record: _r, history: _h, ...overridden } = expected[`${mode}-${variant}-override`];
      assert.deepEqual(read, overridden, `${mode}-${variant}`);
    }
  }
});
