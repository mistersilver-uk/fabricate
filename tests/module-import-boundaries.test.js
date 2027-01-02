/**
 * Which modules may import which: the Foundry-free `src/ui/model/`
 * layer, the two single-importer pipeline continuations, and the normalize modules private to
 * `CraftingSystemManager`. The graph is measured by `scripts/lib/componentImporters.js`, so no
 * `src/` text is pinned here.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import test from 'node:test';

import { ESLint } from 'eslint';

import { DOMAIN_RESTRICTED_GLOBALS } from '../eslint.config.js';
import { importGraph, measureImporters } from '../scripts/lib/componentImporters.js';

import { byCodePoint } from './helpers/codePointOrder.js';
import { repoRoot } from './helpers/sourceScan.js';

const MODEL_DIR = 'src/ui/model';
const MANAGER = 'src/systems/CraftingSystemManager.js';
const DOMAIN_MODELS_DIR = 'src/models';
const ITERATIVE_TREE = 'src/systems/iterative/';
const NORMALIZE_DIR = 'src/systems/normalize';
const SVELTE_TREE = 'src/ui/svelte/';
const APPS_TREE = 'src/ui/svelte/apps/';
const PRESENTERS_DIR = 'src/ui/presenters';
const GROUP_CHECK_TREE = 'src/systems/groupCheck/';
/** The module minting trusted group contexts; only the group operations may reach it. */
const TRUSTED_GROUP_CONTEXT = `${GROUP_CHECK_TREE}trustedGroupContext.js`;

/**
 * Each continuation module and the modules allowed to import it: its one engine, and for gathering
 * the GM's sandbox, which drives the same pipeline and ends it before any write.
 */
const PRIVATE_CONTINUATIONS = Object.freeze({
  'src/systems/craftPipeline.js': ['src/systems/CraftingEngine.js'],
  'src/systems/gatheringAttemptResolution.js': [
    'src/systems/GatheringEngine.js',
    'src/systems/gatheringSandboxAttempt.js',
  ],
});

/** Normalize modules only the manager and the normalize directory itself may import. */
const NORMALIZE_PRIVATE = Object.freeze([
  'components',
  'craftingCheck',
  'essences',
  'gatheringCheckSlots',
  'gatheringTriggers',
  'recipeItems',
  'salvage',
  'system',
  'systemFields',
  'tools',
]);

/** Normalize modules other layers import on purpose; listed so a new module must be classified. */
const NORMALIZE_SHARED = Object.freeze([
  'checkAdvantage',
  'checkEvaluation',
  'checkName',
  'everySessionEffects',
  'gatheringConditionOptions',
  'iterativeAdjustments',
  'iterativeCheck',
  'iterativeCircumstances',
  'iterativeCounterRule',
  'iterativeLibrary',
  'iterativeRecord',
  'iterativeRuleLists',
  'iterativeSessionSupply',
  'iterativeStartRules',
  'routedTierIds',
  'workpieceStatuses',
]);

/** Presenters outside `iterative/` that must also stay clear of the Svelte tree. */
const SVELTE_FREE_PRESENTERS = Object.freeze([
  `${PRESENTERS_DIR}/additionalDicePrompt.js`,
  `${PRESENTERS_DIR}/journalRunReasons.js`,
  `${PRESENTERS_DIR}/worldTimeLabel.js`,
  `${PRESENTERS_DIR}/recipeCurrency.js`,
]);

/** Stores whose id, name and status rules live in `src/ui/model/`, not the manager app tree. */
const APP_FREE_STORES = Object.freeze(
  [
    'adminIterativeLibrarySection',
    'adminCircumstancesSection',
    'adminActionAdjustmentsSection',
    'adminWorkpieceStatusesSection',
    'recipeIterativeStatus',
  ].map((name) => `src/ui/svelte/stores/${name}.js`)
);

const CRAFTING_FACE = `${PRESENTERS_DIR}/iterative/iterativeCraftingFace.js`;
/** Reads the face receives from `CraftingListingBuilder` instead of taking them itself. */
const FACE_FORBIDDEN_READS = Object.freeze([
  'src/systems/characterLibraries.js',
  'src/systems/scopedEntityReads.js',
]);

/** Below these the walk or the model layer was truncated rather than measured. */
const WALK_FLOOR = 100;
const MODEL_EDGE_FLOOR = 60;

const normalizePath = (name) => `${NORMALIZE_DIR}/${name}.js`;

function listJsFiles(directory) {
  return readdirSync(`${repoRoot}/${directory}`, { recursive: true })
    .filter((entry) => entry.endsWith('.js'))
    .map((entry) => `${directory}/${entry.replaceAll('\\', '/')}`)
    .sort(byCodePoint);
}

/** Importers of any model file that sit outside `src/ui/`. */
function modelImportersOutsideUi(graph, modelFiles) {
  return modelFiles.flatMap((model) =>
    graph
      .importersOf(model)
      .filter((importer) => !importer.startsWith('src/ui/'))
      .map((importer) => `${importer} -> ${model}`)
  );
}

/** Continuation modules whose importer set differs from the table. */
function continuationDrift(graph, table) {
  return Object.entries(table)
    .filter(([file, allowed]) => graph.importersOf(file).join('|') !== [...allowed].join('|'))
    .map(
      ([file, allowed]) => `${file}: ${graph.importersOf(file).join(', ')} (allowed ${allowed})`
    );
}

/** Private normalize modules imported from outside the manager and the normalize directory. */
function normalizeLeaks(graph, privateFiles) {
  return privateFiles.flatMap((file) =>
    graph
      .importersOf(file)
      .filter((importer) => importer !== MANAGER && !importer.startsWith(`${NORMALIZE_DIR}/`))
      .map((importer) => `${importer} -> ${file}`)
  );
}

/** Normalize modules that import the manager back. */
function normalizeImportingManager(graph, normalizeFiles) {
  return normalizeFiles.filter((file) => graph.importsOf(file).includes(MANAGER));
}

/** `file -> import` edges from `files` into any path starting with `prefix`. */
function importsUnder(graph, files, prefix) {
  return files.flatMap((file) =>
    graph
      .importsOf(file)
      .filter((target) => target.startsWith(prefix))
      .map((target) => `${file} -> ${target}`)
  );
}

/** Importers of `file` that sit outside the `prefix` tree. */
function importersOutside(graph, file, prefix) {
  return graph.importersOf(file).filter((importer) => !importer.startsWith(prefix));
}

const live = measureImporters(repoRoot, 'src');
const modelFiles = listJsFiles(MODEL_DIR);

test('the walk reached the tree and every model file is seen as imported', () => {
  assert.ok(live.fileCount > WALK_FLOOR, `walked only ${live.fileCount} files`);
  assert.ok(modelFiles.length > 0, `${MODEL_DIR} lists no module`);
  const orphans = modelFiles.filter((file) => live.importersOf(file).length === 0);
  assert.deepEqual(orphans, [], 'a model file with no importer means the edges were not read');
  const edges = modelFiles.reduce((sum, file) => sum + live.importersOf(file).length, 0);
  assert.ok(edges >= MODEL_EDGE_FLOOR, `only ${edges} edges into ${MODEL_DIR}`);
  for (const file of [
    ...Object.keys(PRIVATE_CONTINUATIONS),
    ...Object.values(PRIVATE_CONTINUATIONS).flat(),
    MANAGER,
  ]) {
    assert.ok(existsSync(`${repoRoot}/${file}`), `${file} no longer exists`);
  }
});

test('no-restricted-globals is an error on every src/ui/model module and covers each domain global', async () => {
  const eslint = new ESLint();
  const probe = `${MODEL_DIR}/__probe.js`;
  for (const file of [...modelFiles, probe]) {
    const entry = (await eslint.calculateConfigForFile(file)).rules['no-restricted-globals'];
    assert.ok(Array.isArray(entry) && entry[0] === 2, `${file}: rule is not an error`);
    const covered = entry.slice(1).map((option) => option.name);
    for (const { name } of DOMAIN_RESTRICTED_GLOBALS) {
      assert.ok(covered.includes(name), `${file}: ${name} is not restricted`);
    }
  }
});

test('every importer of src/ui/model starts with src/ui/', () => {
  assert.deepEqual(modelImportersOutsideUi(live, modelFiles), []);
});

test('the pipeline continuations are imported only by the modules allowed to drive them', () => {
  for (const [file, allowed] of Object.entries(PRIVATE_CONTINUATIONS)) {
    assert.deepEqual(live.importersOf(file), allowed, file);
  }
  assert.deepEqual(continuationDrift(live, PRIVATE_CONTINUATIONS), []);
});

test('only src/systems/groupCheck imports the trusted group context', () => {
  assert.ok(existsSync(`${repoRoot}/${TRUSTED_GROUP_CONTEXT}`), `${TRUSTED_GROUP_CONTEXT} is gone`);
  assert.ok(live.importersOf(TRUSTED_GROUP_CONTEXT).length > 0, 'the walk sees no importer');
  assert.deepEqual(importersOutside(live, TRUSTED_GROUP_CONTEXT, GROUP_CHECK_TREE), []);
});

test('NORMALIZE_PRIVATE and NORMALIZE_SHARED classify every normalize module', () => {
  const listed = listJsFiles(NORMALIZE_DIR);
  const classified = [...NORMALIZE_PRIVATE, ...NORMALIZE_SHARED]
    .map(normalizePath)
    .sort(byCodePoint);
  assert.deepEqual(classified, listed, 'a normalize module is unclassified or gone');
});

test('private normalize modules are imported only by the manager and the normalize directory', () => {
  const privateFiles = NORMALIZE_PRIVATE.map(normalizePath);
  assert.deepEqual(normalizeLeaks(live, privateFiles), []);
  assert.deepEqual(normalizeImportingManager(live, listJsFiles(NORMALIZE_DIR)), []);
});

test('iterative presenters and the run-reason, time and currency presenters import nothing under src/ui/svelte', () => {
  const iterative = listJsFiles(`${PRESENTERS_DIR}/iterative`);
  for (const file of SVELTE_FREE_PRESENTERS) {
    assert.ok(existsSync(`${repoRoot}/${file}`), `${file} does not exist`);
  }
  assert.deepEqual(importsUnder(live, [...iterative, ...SVELTE_FREE_PRESENTERS], SVELTE_TREE), []);
});

test('the iterative stores import nothing under src/ui/svelte/apps', () => {
  for (const file of APP_FREE_STORES) {
    assert.ok(existsSync(`${repoRoot}/${file}`), `${file} does not exist`);
  }
  assert.deepEqual(importsUnder(live, APP_FREE_STORES, APPS_TREE), []);
});

test('the iterative crafting face reads neither the character libraries nor the scoped entity reads', () => {
  assert.ok(existsSync(`${repoRoot}/${CRAFTING_FACE}`), `${CRAFTING_FACE} does not exist`);
  for (const target of FACE_FORBIDDEN_READS) {
    assert.deepEqual(importsUnder(live, [CRAFTING_FACE], target), []);
  }
});

test('no src/models module imports src/systems/iterative', () => {
  const models = listJsFiles(DOMAIN_MODELS_DIR);
  assert.ok(models.length > 0, 'the models directory lists no files');
  assert.ok(
    live.importsOf('src/models/iterativeStepConfig.js').length > 0,
    'the walk sees no imports'
  );
  assert.deepEqual(importsUnder(live, models, ITERATIVE_TREE), []);
});

test('the one normalize edge into src/systems/iterative is the action category key', () => {
  assert.deepEqual(importsUnder(live, listJsFiles(NORMALIZE_DIR), ITERATIVE_TREE), [
    'src/systems/normalize/iterativeAdjustments.js -> src/systems/iterative/actionCategory.js',
  ]);
});

test('counterRule.js exposes evaluation only, and each dropped re-export stays with its owner', async () => {
  const iterative = (name) => import(`../src/systems/iterative/${name}.js`);
  const normalize = (name) => import(`../src/systems/normalize/${name}.js`);
  const counterRule = await iterative('counterRule');
  assert.deepEqual(Object.keys(counterRule).sort(byCodePoint), [
    'COMPARISONS',
    'comparisonHolds',
    'evaluateCounterRule',
  ]);
  const [counterShape, preflight, advance, resolve, readiness, library] = await Promise.all([
    normalize('iterativeCounterRule'),
    iterative('preflightAttempt'),
    iterative('circumstanceAdvance'),
    iterative('resolveAttempt'),
    iterative('circumstanceReadiness'),
    normalize('iterativeLibrary'),
  ]);
  const owned = [
    [counterShape, 'RULE_COMBINES'],
    [preflight, 'preflightAttempt'],
    [preflight, 'ITERATIVE_STEP_STATE_VERSION'],
    [advance, 'circumstanceRollAnalyses'],
    [advance, 'circumstancesOn'],
  ];
  for (const [owner, name] of owned) assert.ok(name in owner, `${name} is missing from its owner`);
  const dropped = [
    [resolve, 'ITERATIVE_STEP_STATE_VERSION'],
    [resolve, 'preflightAttempt'],
    [readiness, 'circumstanceRollAnalyses'],
    [readiness, 'circumstancesOn'],
    [library, 'RULE_COMBINES'],
  ];
  for (const [module, name] of dropped)
    assert.ok(!(name in module), `${name} is re-exported again`);
});

test('the session mode constants live in iterativeSessionSupply.js alone', async () => {
  assert.ok(!existsSync(`${repoRoot}/src/ui/model/iterativeSessionModes.js`));
  const supply = await import('../src/systems/normalize/iterativeSessionSupply.js');
  assert.ok(Object.isFrozen(supply.GRANTED_SESSION_MODES));
  assert.ok(Object.isFrozen(supply.TIMED_SESSION_MODES));
  assert.deepEqual([...supply.GRANTED_SESSION_MODES], ['gm', 'both']);
  assert.deepEqual([...supply.TIMED_SESSION_MODES], ['time', 'both']);
});

/** A graph over `{ file: importLines }` with one import line per listed target. */
function syntheticGraph(sources) {
  const text = (file) =>
    (sources[file] ?? []).map((target) => `import '${relativeTo(file, target)}';`).join('\n');
  return importGraph(Object.keys(sources), text);
}

function relativeTo(from, target) {
  const fromParts = from.split('/').slice(0, -1);
  const targetParts = target.split('/');
  while (fromParts.length > 0 && fromParts[0] === targetParts[0]) {
    fromParts.shift();
    targetParts.shift();
  }
  return `${'../'.repeat(fromParts.length) || './'}${targetParts.join('/')}`;
}

test('each predicate flags one injected forbidden edge and passes the clean graph', () => {
  const model = `${MODEL_DIR}/a.js`;
  const pipeline = 'src/systems/craftPipeline.js';
  const engine = 'src/systems/CraftingEngine.js';
  const components = normalizePath('components');
  const files = (extra) => ({
    [model]: [],
    [pipeline]: [],
    [engine]: [pipeline],
    [MANAGER]: [components],
    [components]: [],
    ...extra,
  });
  const table = { [pipeline]: [engine] };

  const clean = syntheticGraph(files({ 'src/ui/x.js': [model] }));
  assert.deepEqual(modelImportersOutsideUi(clean, [model]), []);
  assert.deepEqual(continuationDrift(clean, table), []);
  assert.deepEqual(normalizeLeaks(clean, [components]), []);
  assert.deepEqual(normalizeImportingManager(clean, [components]), []);

  const modelLeak = syntheticGraph(files({ 'src/systems/x.js': [model] }));
  assert.deepEqual(modelImportersOutsideUi(modelLeak, [model]), [`src/systems/x.js -> ${model}`]);

  const extraImporter = syntheticGraph(files({ 'src/systems/x.js': [pipeline] }));
  assert.equal(continuationDrift(extraImporter, table).length, 1);

  const normalizeLeak = syntheticGraph(files({ 'src/ui/x.js': [components] }));
  assert.deepEqual(normalizeLeaks(normalizeLeak, [components]), [`src/ui/x.js -> ${components}`]);

  const backEdge = syntheticGraph(files({ [components]: [MANAGER] }));
  assert.deepEqual(normalizeImportingManager(backEdge, [components]), [components]);

  const presenter = `${PRESENTERS_DIR}/iterative/a.js`;
  const store = APP_FREE_STORES[0];
  const cleanUi = syntheticGraph({
    [presenter]: ['src/ui/model/a.js'],
    [store]: [model],
    [model]: [],
  });
  assert.deepEqual(importsUnder(cleanUi, [presenter], SVELTE_TREE), []);
  assert.deepEqual(importsUnder(cleanUi, [store], APPS_TREE), []);

  const svelteLeak = syntheticGraph({
    [presenter]: ['src/ui/svelte/util/b.js'],
    'src/ui/svelte/util/b.js': [],
  });
  assert.deepEqual(importsUnder(svelteLeak, [presenter], SVELTE_TREE), [
    `${presenter} -> src/ui/svelte/util/b.js`,
  ]);

  const appsLeak = syntheticGraph({
    [store]: ['src/ui/svelte/apps/m/c.js'],
    'src/ui/svelte/apps/m/c.js': [],
  });
  assert.deepEqual(importsUnder(appsLeak, [store], APPS_TREE), [
    `${store} -> src/ui/svelte/apps/m/c.js`,
  ]);

  const cleanFace = syntheticGraph({ [CRAFTING_FACE]: [model], [model]: [] });
  for (const target of FACE_FORBIDDEN_READS) {
    assert.deepEqual(importsUnder(cleanFace, [CRAFTING_FACE], target), []);
    const faceLeak = syntheticGraph({ [CRAFTING_FACE]: [target], [target]: [] });
    assert.deepEqual(importsUnder(faceLeak, [CRAFTING_FACE], target), [
      `${CRAFTING_FACE} -> ${target}`,
    ]);
  }

  const modelFile = `${DOMAIN_MODELS_DIR}/b.js`;
  const iterativeFile = `${ITERATIVE_TREE}routing.js`;
  const cleanLayers = syntheticGraph({
    [modelFile]: [components],
    [components]: [],
    [iterativeFile]: [],
  });
  assert.deepEqual(importsUnder(cleanLayers, [modelFile], ITERATIVE_TREE), []);
  assert.deepEqual(importsUnder(cleanLayers, [components], ITERATIVE_TREE), []);

  const modelIterative = syntheticGraph({ [modelFile]: [iterativeFile], [iterativeFile]: [] });
  assert.deepEqual(importsUnder(modelIterative, [modelFile], ITERATIVE_TREE), [
    `${modelFile} -> ${iterativeFile}`,
  ]);

  const groupSettings = `${GROUP_CHECK_TREE}groupSettings.js`;
  const trustLeak = syntheticGraph({
    [TRUSTED_GROUP_CONTEXT]: [],
    [groupSettings]: [TRUSTED_GROUP_CONTEXT],
    [engine]: [TRUSTED_GROUP_CONTEXT],
  });
  assert.deepEqual(importersOutside(trustLeak, TRUSTED_GROUP_CONTEXT, GROUP_CHECK_TREE), [engine]);

  const normalizeIterative = syntheticGraph({ [components]: [iterativeFile], [iterativeFile]: [] });
  assert.deepEqual(importsUnder(normalizeIterative, [components], ITERATIVE_TREE), [
    `${components} -> ${iterativeFile}`,
  ]);
});
