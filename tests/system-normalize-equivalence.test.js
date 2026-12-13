/**
 * The equivalence pin for the five remaining system-normalizer clusters: a golden over
 * all 30 retained members and over the `_normalizeSystem` chokepoint, byte-frozen through their
 * extraction into `src/systems/normalize/`.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { before, test } from 'node:test';

/**
 * A seeded id counter, reset exactly once per scenario before the first pass and never before the
 * idempotence re-feed: resetting before the re-feed would let an accidental re-mint reproduce the
 * first pass's id and go invisible, which is the behaviour the re-feed exists to catch.
 */
let mintedIds = 0;
let totalMinted = 0;
const resetMintedIds = () => {
  mintedIds = 0;
};
globalThis.foundry = {
  utils: {
    randomID: () => {
      totalMinted += 1;
      return `rid-${String(++mintedIds).padStart(4, '0')}`;
    },
  },
};
globalThis.game = { user: { isGM: true }, system: { id: 'dnd5e' }, actors: [], fabricate: null };
globalThis.ui = { notifications: { warn: () => {}, error: () => {} } };

const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
const { memberScenarios, systemScenarios, clusterCounts, CORPUS_FLOORS } =
  await import('./helpers/systemNormalizeCorpus.js');

const GOLDEN_URL = new URL('./fixtures/systemNormalize.golden.json', import.meta.url);
const RECORD_ENV = 'UPDATE_SYSTEM_NORMALIZE_GOLDEN';
const REGENERATE = `${RECORD_ENV}=1 node --conditions=browser --test tests/system-normalize-equivalence.test.js`;

/** The count of retained members the five clusters leave on the manager as delegates. */
const RETAINED_MEMBER_COUNT = 30;

/**
 * JSON cannot carry `undefined`, and three normalizers emit one deliberately (`caps.item.maxUses`,
 * `caps.learn.learnsAllowed`, `component.difficulty`), so the golden encodes it explicitly. Any
 * OTHER shape JSON cannot carry — a `Set`, a `Map`, a `NaN` — survives neither leg and is caught by
 * the losslessness assertion below rather than silently dropped.
 */
const ENCODED_UNDEFINED = '__system-normalize-undefined__';

function encode(value) {
  if (value === undefined) return ENCODED_UNDEFINED;
  if (Array.isArray(value)) return value.map(encode);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, encode(inner)]));
}

function decode(value) {
  if (value === ENCODED_UNDEFINED) return undefined;
  if (Array.isArray(value)) return value.map(decode);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, decode(inner)]));
}

const roundTrip = (value) => decode(JSON.parse(JSON.stringify(encode(value))));

/** Each default name the normalizers give a nameless entity is copy, so the golden records a token. */
const DEFAULT_NAMES = {
  system: (manager) => manager._normalizeSystem({ id: 'nameless' }).name,
  component: (manager) => manager._normalizeComponent({ id: 'nameless' }).name,
  resultGroup: (manager) => manager._normalizeSalvageResultGroup({ id: 'nameless' }).name,
  recipeItem: (manager) =>
    manager._normalizeRecipeItemDefinition({ id: 'nameless' }, new Set()).name,
};
const tokenFor = (kind) => `__system-normalize-default-${kind}-name__`;
let defaultTokens;

function keyedDefaults(value) {
  if (Array.isArray(value)) return value.map(keyedDefaults);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      key,
      key === 'name' && defaultTokens.has(inner) ? defaultTokens.get(inner) : keyedDefaults(inner),
    ])
  );
}

/** A manager with no injected stores, so every Valid Id Basis is UNKNOWN unless a row passes one. */
function freshManager() {
  return new CraftingSystemManager({ getRecipes: () => [] });
}

/** The first pass, sampled by the helper itself so no caller statement can sit between the two. */
function firstPass(manager, system) {
  const pass = manager._normalizeSystem(system);
  return { pass, mintedByPass: mintedIds };
}

/**
 * The idempotence re-feed. It reads the counter first, so the discipline assertions see a reset
 * placed anywhere before this call and not only one placed after the caller's own sample.
 */
function refeed(manager, pass) {
  const mintedAtRefeed = mintedIds;
  return { mintedAtRefeed, output: manager._normalizeSystem(pass) };
}

/** Run the whole corpus once, in a fixed order, so every minted id is reproducible. */
function runCorpus() {
  const manager = freshManager();
  const members = {};
  const systems = {};
  const systemRefeed = {};
  const discipline = {};

  for (const scenario of memberScenarios()) {
    resetMintedIds();
    members[scenario.name] = manager[scenario.member](...scenario.args);
  }

  for (const scenario of systemScenarios()) {
    resetMintedIds();
    const { pass, mintedByPass } = firstPass(manager, scenario.system);
    const again = refeed(manager, pass);
    systems[scenario.name] = pass;
    systemRefeed[scenario.name] = again.output;
    discipline[scenario.name] = { mintedByPass, mintedAtRefeed: again.mintedAtRefeed };
  }

  return { members, systems, systemRefeed, discipline };
}

// Built in a hook, not at module load, so a throw is reported against the tests rather than
// aborting the file with no named failure.
let actual;
let golden;

before(() => {
  const manager = freshManager();
  defaultTokens = new Map(
    Object.entries(DEFAULT_NAMES).map(([kind, sample]) => [sample(manager), tokenFor(kind)])
  );
  actual = runCorpus();
  if (process.env[RECORD_ENV] === '1') {
    assert.deepStrictEqual(
      roundTrip(actual),
      actual,
      'a normalized value does not survive a JSON round-trip, so the golden would record a shape ' +
        'the manager never emitted; fix the corpus or the normalizer before recording'
    );
    const recorded = {
      members: encode(keyedDefaults(actual.members)),
      systems: encode(keyedDefaults(actual.systems)),
    };
    writeFileSync(GOLDEN_URL, `${JSON.stringify(recorded, null, 2)}\n`);
  }
  golden = JSON.parse(readFileSync(GOLDEN_URL, 'utf8'));
});

test('the corpus covers every retained member and is not vacuous', () => {
  const scenarios = memberScenarios();
  const names = scenarios.map((scenario) => scenario.name);
  assert.deepStrictEqual(names, [...new Set(names)], 'two scenarios share a name');
  assert.equal(
    new Set(scenarios.map((scenario) => scenario.member)).size,
    RETAINED_MEMBER_COUNT,
    'the corpus no longer names exactly the 30 members the five clusters retain as delegates'
  );
  assert.deepStrictEqual(
    Object.keys(golden.members),
    names,
    `the golden was recorded from a different corpus; re-record with ${REGENERATE}`
  );
  assert.deepStrictEqual(
    Object.keys(golden.systems),
    systemScenarios().map((scenario) => scenario.name),
    `the golden was recorded from a different system list; re-record with ${REGENERATE}`
  );
  assert.ok(totalMinted > 0, 'no id was minted, so the determinism discipline proves nothing');
});

test('every cluster still carries the scenarios the floors name', () => {
  const counts = clusterCounts();
  for (const [cluster, floor] of Object.entries(CORPUS_FLOORS)) {
    if (cluster === 'systems') continue;
    assert.ok(
      counts[cluster] >= floor,
      `the ${cluster} matrix was gutted: ${counts[cluster]} < ${floor}`
    );
  }
  assert.ok(
    systemScenarios().length >= CORPUS_FLOORS.systems,
    'the wrapped-system list was gutted'
  );
});

for (const scenario of memberScenarios()) {
  test(`${scenario.member} emits the golden shape for ${scenario.name}`, () => {
    assert.deepStrictEqual(
      keyedDefaults(actual.members[scenario.name]),
      decode(golden.members[scenario.name]),
      `${scenario.member} changed shape for ${scenario.name}`
    );
  });
}

for (const scenario of systemScenarios()) {
  test(`_normalizeSystem emits the golden shape for ${scenario.name}`, () => {
    assert.deepStrictEqual(
      keyedDefaults(actual.systems[scenario.name]),
      decode(golden.systems[scenario.name]),
      `the chokepoint's wiring of the moved normalizers changed for ${scenario.name}`
    );
  });

  test(`re-feeding _normalizeSystem's output changes nothing for ${scenario.name}`, () => {
    assert.deepStrictEqual(
      actual.systemRefeed[scenario.name],
      actual.systems[scenario.name],
      `${scenario.name} no longer re-normalizes to itself; an id was re-minted or a read alias round-trips`
    );
  });

  test(`the re-feed of ${scenario.name} runs after the first pass, on the same counter, over a fresh result`, () => {
    const { mintedByPass, mintedAtRefeed } = actual.discipline[scenario.name];
    assert.strictEqual(
      mintedAtRefeed,
      mintedByPass,
      'the id counter moved between the first pass and the re-feed, so a re-mint could reproduce the first pass'
    );
    assert.notStrictEqual(
      actual.systemRefeed[scenario.name],
      actual.systems[scenario.name],
      'the re-feed returned the first pass itself instead of normalizing it again'
    );
  });
}

test('each nameless entity is given its own non-empty default name', () => {
  const defaults = [...defaultTokens.keys()];
  assert.equal(defaults.length, Object.keys(DEFAULT_NAMES).length, 'two defaults share a name');
  for (const name of defaults) assert.ok(typeof name === 'string' && name.trim() !== '', name);
});

test('the re-feed discipline is not vacuous: some scenario mints ids on its first pass', () => {
  assert.ok(
    Object.values(actual.discipline).some(({ mintedByPass }) => mintedByPass > 0),
    'no scenario minted an id on its first pass, so a counter reset before the re-feed would go unseen'
  );
});
