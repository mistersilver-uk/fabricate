import assert from 'node:assert/strict';
import test from 'node:test';

import {
  FIXTURE_MODULE,
  MODULE_COPIES_ENV,
  expectedModules,
  loadSiblingScenarios,
  moduleCopies,
  moduleCopiesFromEnv,
  parseSiblingInputs,
  scenarioPlan,
  siblingInputProblems,
  withoutSiblingPaths,
} from '../scripts/lib/foundryOperationsInputs.js';
import { createRunSummary } from '../scripts/lib/foundryOperationsSummary.js';

const SECRET_DIR = '/home/someone/private/sibling-module';
const manifests = { [SECRET_DIR]: { id: 'sibling-module', version: '2.1.0' } };
const readManifest = (dir) => manifests[dir] ?? null;
const problemsOf = (argv, exists = () => true) =>
  siblingInputProblems(parseSiblingInputs(argv).inputs, { exists, readManifest });

test('the sibling inputs are taken out of the arguments, in both spellings', () => {
  const { inputs, rest } = parseSiblingInputs([
    '--only',
    'ops.relay-two-gms',
    `--module=sibling-module=${SECRET_DIR}`,
    '--expect',
    'sibling-module@2.1.0',
    '--scenarios',
    'extra.mjs',
    '--require=ops.a, ops.b',
  ]);
  assert.deepEqual(rest, ['--only', 'ops.relay-two-gms']);
  assert.deepEqual(inputs.modules, [{ id: 'sibling-module', dir: SECRET_DIR }]);
  assert.deepEqual(inputs.expect, [{ id: 'sibling-module', version: '2.1.0' }]);
  assert.equal(inputs.scenarios, 'extra.mjs');
  assert.deepEqual(inputs.require, ['ops.a', 'ops.b']);
});

test('matching inputs have no problem, and Core passing none has none', () => {
  assert.deepEqual(problemsOf([]), []);
  assert.deepEqual(
    problemsOf(['--module', `sibling-module=${SECRET_DIR}`, '--expect', 'sibling-module@2.1.0']),
    []
  );
});

test('mismatched or missing inputs are refused, and no problem names a path', () => {
  const cases = [
    [['--module', 'sibling-module'], /malformed --module/],
    [
      ['--module', `other=${SECRET_DIR}`, '--expect', 'other@1.0.0'],
      /holds no module.json for other/,
    ],
    [['--module', `sibling-module=${SECRET_DIR}`], /--expect must name sibling-module once/],
    [['--expect', 'ghost@1.0.0'], /no --module supplies/],
    [
      ['--module', `fabricate=${SECRET_DIR}`, '--expect', 'fabricate@1'],
      /cannot replace fabricate/,
    ],
    [['--module', `Bad Id=${SECRET_DIR}`, '--expect', 'Bad Id@1'], /invalid id/],
    [
      ['--module', `sibling-module=${SECRET_DIR}`, '--expect', 'sibling-module@2.0.0'],
      /module.json is version 2.1.0, not 2.0.0/,
    ],
  ];
  for (const [argv, reason] of cases) {
    const problems = problemsOf(argv);
    assert.match(problems.join('; '), reason);
    assert.ok(
      problems.every((problem) => !problem.includes(SECRET_DIR)),
      problems.join('; ')
    );
  }
  assert.match(
    problemsOf(['--scenarios', 'gone.mjs'], () => false).join(','),
    /the --scenarios file/
  );
});

test('data preparation copies the fixture first, then each sibling module', () => {
  const { inputs } = parseSiblingInputs(['--module', `sibling-module=${SECRET_DIR}`]);
  const copies = moduleCopies(inputs);
  assert.deepEqual(
    copies.map(({ id }) => id),
    [FIXTURE_MODULE.id, 'sibling-module']
  );
  const env = { [MODULE_COPIES_ENV]: JSON.stringify([...copies, { id: '../escape', dir: '/' }]) };
  assert.deepEqual(moduleCopiesFromEnv(env), copies);
  assert.deepEqual(moduleCopiesFromEnv({ [MODULE_COPIES_ENV]: '{not json' }), []);
});

test('the summary names modules by id and version, never by path', () => {
  const modules = expectedModules({
    fabricate: { id: 'fabricate', version: '1.17.0' },
    fixtureVersion: '1.0.0',
    expect: [{ id: 'sibling-module', version: '2.1.0', dir: SECRET_DIR }],
  });
  const json = JSON.stringify(createRunSummary({ required: [], modules }).toJSON());
  assert.ok(!json.includes(SECRET_DIR));
  assert.deepEqual(
    modules.map(({ id, version }) => `${id}@${version}`),
    ['fabricate@1.17.0', `${FIXTURE_MODULE.id}@1.0.0`, 'sibling-module@2.1.0']
  );
});

const run = async () => ({ failures: [], witness: {} });
const core = [
  { id: 'ops.a', run },
  { id: 'ops.b', run },
];

test("a sibling's scenarios follow Core's, kept to --require and narrowed by --only", () => {
  const sibling = [{ id: 'sib.c', run }];
  const ids = (plan) => plan.scenarios.map((scenario) => scenario.id);
  assert.deepEqual(ids(scenarioPlan({ core, sibling })), ['ops.a', 'ops.b', 'sib.c']);
  assert.deepEqual(ids(scenarioPlan({ core, sibling, require: ['sib.c', 'ops.a'] })), [
    'ops.a',
    'sib.c',
  ]);
  const narrowed = scenarioPlan({ core, sibling, require: ['ops.a', 'sib.c'], only: ['sib.c'] });
  assert.deepEqual(ids(narrowed), ['sib.c']);
});

test('a scenario file that clashes, names an unknown scenario or exports no list is refused', () => {
  assert.match(
    scenarioPlan({ core, sibling: [{ id: 'ops.a', run }] }).problems.join(','),
    /two scenarios are named ops.a/
  );
  assert.match(scenarioPlan({ core, require: ['ops.z'] }).problems.join(','), /unknown scenario/);
  assert.match(scenarioPlan({ core, sibling: null }).problems.join(','), /must export `scenarios`/);
  assert.match(scenarioPlan({ core, sibling: [{ id: 'x' }] }).problems.join(','), /must export/);
});

test('a scenario file is loaded by URL, and none is loaded without one', async () => {
  const urls = [];
  const load = async (url) => {
    urls.push(url);
    return { scenarios: [{ id: 'sib.c', run }] };
  };
  assert.deepEqual(await loadSiblingScenarios(null, load), []);
  const loaded = await loadSiblingScenarios('extra.mjs', load);
  assert.equal(loaded[0].id, 'sib.c');
  assert.match(urls[0], /^file:.*extra\.mjs$/);
  assert.equal(await loadSiblingScenarios('extra.mjs', async () => ({})), null);
});

test('a sibling flag that is present with an empty value is malformed', () => {
  for (const flag of ['--module', '--expect', '--scenarios', '--require']) {
    assert.match(problemsOf([flag, '']).join('; '), new RegExp(`malformed ${flag}`), flag);
    assert.match(problemsOf([`${flag}=`]).join('; '), new RegExp(`malformed ${flag}`), flag);
  }
});

test('a plan with no scenario left to run is refused', () => {
  assert.match(
    scenarioPlan({ core, require: ['ops.a'], only: ['ops.b'] }).problems.join('; '),
    /no scenario is left to run/
  );
});

test("a sibling's paths are named, never printed or written", () => {
  const { inputs } = parseSiblingInputs([
    '--module',
    `sibling-module=${SECRET_DIR}`,
    '--scenarios',
    `${SECRET_DIR}/tests/operations.mjs`,
  ]);
  const text = [
    `Error: boom at ${SECRET_DIR}/dist/main.js:3`,
    `at file://${SECRET_DIR}/tests/operations.mjs:9:1`,
  ].join('\n');
  const scrubbed = withoutSiblingPaths(text, inputs);
  assert.ok(!scrubbed.includes(SECRET_DIR), scrubbed);
  assert.match(scrubbed, /sibling-module\/dist\/main\.js/);
  assert.match(scrubbed, /the scenario file:9:1/);
});
