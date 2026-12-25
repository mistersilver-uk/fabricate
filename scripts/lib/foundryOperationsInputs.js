/**
 * The operations check's module inputs: the public fixture module Core's own run enables, and the
 * inputs a sibling module may pass to reuse the check — module directories (`--module id=dir`),
 * expected versions (`--expect id@version`), a scenario file (`--scenarios file`) and required
 * scenario names (`--require ids`). Summaries name modules by id and version only.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The public fixture module, enabled in the world by every run of the check. */
export const FIXTURE_MODULE = Object.freeze({
  id: 'fabricate-operations-fixture',
  dir: join(ROOT, 'tests', 'foundry-operations', 'fixture-module'),
});

/** The environment variable that hands module directories to data preparation. */
export const MODULE_COPIES_ENV = 'FOUNDRY_OPERATIONS_MODULES';

const MODULE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const FLAGS = ['--module', '--expect', '--scenarios', '--require'];

const listOf = (value) =>
  String(value ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id.length > 0);

/** The flag and its value at `argv[i]`, in `--flag value` or `--flag=value` form, or `null`. */
function flagAt(argv, i) {
  const arg = argv[i];
  for (const flag of FLAGS) {
    if (arg === flag) return { flag, value: argv[i + 1] ?? '', width: 2 };
    if (arg.startsWith(`${flag}=`)) return { flag, value: arg.slice(flag.length + 1), width: 1 };
  }
  return null;
}

/** Take the sibling inputs out of `argv`; answers them and the arguments left for the check. */
export function parseSiblingInputs(argv) {
  const inputs = { modules: [], expect: [], scenarios: null, require: null, malformed: [] };
  const rest = [];
  for (let i = 0; i < argv.length; ) {
    const found = flagAt(argv, i);
    if (!found) {
      rest.push(argv[i]);
      i += 1;
      continue;
    }
    readFlag(inputs, found);
    i += found.width;
  }
  return { inputs, rest };
}

function readFlag(inputs, { flag, value }) {
  // A flag that is present needs a value; an empty one is never taken as "none".
  if (value.trim() === '') {
    inputs.malformed.push(flag);
    return;
  }
  if (flag === '--scenarios') inputs.scenarios = value;
  if (flag === '--require') inputs.require = listOf(value);
  if (flag === '--module') {
    const at = value.indexOf('=');
    if (at > 0) inputs.modules.push({ id: value.slice(0, at), dir: resolve(value.slice(at + 1)) });
    else inputs.malformed.push(`--module ${value}`);
  }
  if (flag === '--expect') {
    const at = value.lastIndexOf('@');
    if (at > 0) inputs.expect.push({ id: value.slice(0, at), version: value.slice(at + 1) });
    else inputs.malformed.push(`--expect ${value}`);
  }
}

/** The id and version a module directory's manifest declares, or `null`. */
export function manifestOf(dir) {
  try {
    const manifest = JSON.parse(readFileSync(join(dir, 'module.json'), 'utf8'));
    return { id: manifest.id ?? null, version: manifest.version ?? null };
  } catch {
    return null;
  }
}

/** Why the sibling inputs cannot run, one line each; problems never name a path. */
export function siblingInputProblems(
  inputs,
  { exists = existsSync, readManifest = manifestOf } = {}
) {
  const problems = inputs.malformed.map((arg) => `malformed ${arg.split(' ', 1)[0]}`);
  const ids = inputs.modules.map((module) => module.id);
  for (const { id, dir } of inputs.modules) {
    if (!MODULE_ID.test(id)) problems.push(`--module names an invalid id ${JSON.stringify(id)}`);
    else if (id === 'fabricate' || id === FIXTURE_MODULE.id)
      problems.push(`--module cannot replace ${id}`);
    else if (ids.indexOf(id) !== ids.lastIndexOf(id)) problems.push(`--module names ${id} twice`);
    const manifest = readManifest(dir);
    if (manifest?.id !== id)
      problems.push(`the directory for ${id} holds no module.json for ${id}`);
    const expected = inputs.expect.filter((entry) => entry.id === id);
    if (expected.length !== 1) problems.push(`--expect must name ${id} once`);
    else if (manifest?.id === id && manifest.version !== expected[0].version) {
      problems.push(
        `${id}'s module.json is version ${manifest.version}, not ${expected[0].version}`
      );
    }
  }
  for (const { id } of inputs.expect) {
    if (!ids.includes(id)) problems.push(`--expect names ${id}, which no --module supplies`);
  }
  if (inputs.scenarios !== null && !exists(inputs.scenarios)) {
    problems.push('the --scenarios file does not exist');
  }
  if (inputs.require?.length === 0) problems.push('--require names no scenario');
  return problems;
}

/**
 * `text` with each sibling module directory named by its module id, and the scenario file by
 * that name, so nothing printed or written carries a path the sibling passed.
 */
export function withoutSiblingPaths(text, inputs) {
  const named = [
    ...inputs.modules.map(({ id, dir }) => [dir, id]),
    ...(inputs.scenarios ? [[resolve(inputs.scenarios), 'the scenario file']] : []),
    ...(inputs.scenarios ? [[inputs.scenarios, 'the scenario file']] : []),
  ].sort(([left], [right]) => right.length - left.length);
  let out = String(text);
  for (const [path, name] of named) {
    out = out.replaceAll(path, name);
    out = out.replaceAll(pathToFileURL(path).href, name);
  }
  return out;
}

/** The modules data preparation copies: the fixture, then each sibling's. */
export function moduleCopies(inputs) {
  return [FIXTURE_MODULE, ...inputs.modules].map(({ id, dir }) => ({ id, dir }));
}

/** The module copies `env` hands to data preparation; a missing or unreadable value is none. */
export function moduleCopiesFromEnv(env = process.env) {
  try {
    const copies = JSON.parse(env[MODULE_COPIES_ENV] ?? '[]');
    return Array.isArray(copies)
      ? copies.filter((copy) => MODULE_ID.test(copy?.id) && typeof copy?.dir === 'string')
      : [];
  } catch {
    return [];
  }
}

/** The modules a run expects active, by id and version: Fabricate, the fixture, each sibling's. */
export function expectedModules({ fabricate, fixtureVersion, expect }) {
  return [
    { id: fabricate.id, version: fabricate.version },
    { id: FIXTURE_MODULE.id, version: fixtureVersion },
    ...expect.map(({ id, version }) => ({ id, version })),
  ];
}

const isScenario = (value) =>
  typeof value?.id === 'string' && value.id.length > 0 && typeof value.run === 'function';

/**
 * The scenarios a run walks and requires: Core's, then a sibling's, kept to `--require` when it is
 * given and narrowed by `--only`. Answers `{ problems, scenarios }`; any problem stops the run.
 */
export function scenarioPlan({ core, sibling = [], require = null, only = null }) {
  const problems = [];
  if (!Array.isArray(sibling) || sibling.some((scenario) => !isScenario(scenario))) {
    problems.push('the --scenarios file must export `scenarios`, a list of { id, run }');
    return { problems, scenarios: [] };
  }
  const all = [...core, ...sibling];
  const ids = all.map((scenario) => scenario.id);
  for (const id of new Set(ids)) {
    if (ids.indexOf(id) !== ids.lastIndexOf(id)) problems.push(`two scenarios are named ${id}`);
  }
  for (const id of [...(require ?? []), ...(only ?? [])]) {
    if (!ids.includes(id)) problems.push(`unknown scenario ${id}`);
  }
  const kept = require ? all.filter((scenario) => require.includes(scenario.id)) : all;
  const scenarios = only ? kept.filter((scenario) => only.includes(scenario.id)) : kept;
  // A run with nothing to walk would pass with nothing proved.
  if (scenarios.length === 0) problems.push('no scenario is left to run');
  return { problems: [...new Set(problems)], scenarios };
}

/** The `scenarios` a sibling's scenario file exports, or `null` when it names none. */
export async function loadSiblingScenarios(file, load = (url) => import(url)) {
  if (file === null) return [];
  const loaded = await load(pathToFileURL(resolve(file)).href);
  return loaded?.scenarios ?? null;
}
