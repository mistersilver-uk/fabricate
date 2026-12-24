/**
 * Nothing outside the resolver reads a gathering mode from a task or an economy: each system stores
 * one mode, and every reader asks `gatheringResolutionMode.js`. A read is a `resolutionMode` member,
 * a destructured key, or, in a gathering-named file, a destructured function parameter, found by
 * parsing every source file under `src/`. A call names its receiver by what it reads an entry of,
 * so `tasks.find(…).resolutionMode` is a read from `tasks`. Anywhere, a task or economy receiver is
 * an offender; in gathering scope any receiver is, except a crafting system's own mode and a
 * component's props. Each allowed read names its file, function and receiver, says why, and fails
 * when it is no longer made.
 *
 * Not caught without noise: a parameter outside gathering-named files, because the Checks route
 * and the manager pass the recipe and salvage modes under the same key; and a mode read through a
 * variable bound to a computed key (`task[key]`), which no receiver name can tell apart.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { parseModule, walkWithAncestors } from './helpers/moduleAst.js';
import { sourceAstEntriesUnder } from './helpers/parsedSource.js';
import { parseComponent } from './helpers/svelteStructureContract.js';

const KEY = 'resolutionMode';

/** Every file under `src/migration/` reads the old per-task and economy modes: that is its job. */
const MIGRATION_DIR = 'src/migration/';

/** Each allowed read, as `function:receiver`, with why it may read a mode. */
const ALLOWED = Object.freeze({
  'src/systems/gatheringResolutionMode.js': {
    'resolveGatheringResolution:slice': 'the resolver reads the mode its slice stores',
    'withResolvedTaskModes:runtimeResolutionStamp': 'each listed task takes the stamped mode',
    'runtimeTaskMode:task': 'the one accessor for a runtime task: its stamp',
    'withStoredSliceMode:raw': 'an allowlist that carries a stored slice mode through',
  },
  'src/systems/gatheringRunSnapshot.js': {
    'runResolutionMode:task': "a run's start mode, from its snapshot task",
    'runResolutionMode:liveTask': "else the live task's stamp",
  },
  'src/systems/gatheringTaskModes.js': {
    'authoredTaskMode:task':
      "the election's input, and the mode of a run started before the upgrade",
  },
  'src/systems/gatheringTaskNormalizer.js': {
    'keepsLegacyModes:slice':
      "whether a slice stores a mode, so a write keeps the election's input",
    'projectRuntimeTask:stamp': 'the runtime projection writes the stamp it is given',
  },
  'src/ui/svelte/stores/adminGatheringModeActions.js': {
    'writeMode:slice': 'the mode writer reads the stored slice mode it replaces',
    'stored:[]': 'and reads it back from the setting as it stands',
  },
});

const GATHERING_SCOPE = [
  /gather/i,
  /^src\/bootstrap\/companionFacade\.js$/,
  /^src\/ui\/svelte\/apps\/manager\/checks\//,
  /^src\/ui\/SvelteCraftingSystemManagerApp\.svelte\.js$/,
];

const inScope = (path) => GATHERING_SCOPE.some((pattern) => pattern.test(path));

/** The name a read's receiver goes by: an identifier, a member's property, a call's callee. */
function receiverName(node) {
  if (!node) return '';
  if (node.type === 'ChainExpression') return receiverName(node.expression);
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'CallExpression') return callReceiverName(node.callee);
  if (node.type !== 'MemberExpression') return '';
  if (!node.computed) return node.property.name;
  // An index, `tasks[0]`, reads an entry of its object, as `tasks.at(0)` does.
  if (typeof node.property.value === 'number') return receiverName(node.object);
  return node.property.type === 'Literal' ? String(node.property.value) : '[]';
}

/** Array and map reads that hand back one of their receiver's entries. */
const ENTRY_READS = new Set(['find', 'findLast', 'at', 'get', 'filter', 'map', 'flatMap']);

/** A call's receiver: `tasks.find(…)` and `tasks.at(-1)` read an entry of `tasks`, so they are
 * named by `tasks`; any other call by its callee, as `selectedSystem()` is. */
function callReceiverName(callee) {
  const unwrapped = callee?.type === 'ChainExpression' ? callee.expression : callee;
  const entryRead =
    unwrapped?.type === 'MemberExpression' && ENTRY_READS.has(unwrapped.property?.name);
  return receiverName(entryRead ? unwrapped.object : unwrapped);
}

const isTaskOrEconomy = (name) => /task/i.test(name) || name === 'economy';
/** A crafting system's own mode, or a component's props, which are inputs and not storage. */
const isExempt = (name) => /system$/i.test(name) || name === 's' || name === '$props';

const keyOf = (node) =>
  node.computed ? node.property.type === 'Literal' && node.property.value : node.property.name;

/** The name of the function a node sits in, innermost named one first, or `(module)`. */
function enclosingFunction(ancestors) {
  for (const node of ancestors.toReversed()) {
    if (node.type === 'FunctionDeclaration' && node.id) return node.id.name;
    const method = node.type === 'MethodDefinition' || node.type === 'Property';
    if (method && FUNCTIONS.has(node.value?.type)) return node.key?.name ?? '[]';
    if (node.type === 'VariableDeclarator' && FUNCTIONS.has(node.init?.type)) return node.id?.name;
  }
  return '(module)';
}

function isWriteTarget(node, ancestors) {
  const parent = ancestors.at(-1);
  return parent?.type === 'AssignmentExpression' && parent.left === node;
}

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const destructuresKey = (pattern) => pattern.properties.some((entry) => entry.key?.name === KEY);

/** Each `resolutionMode` read in `path`'s `ast`, as `function:receiver`. */
function modeReads(path, ast) {
  const scoped = inScope(path);
  const offends = (name) => isTaskOrEconomy(name) || (scoped && !isExempt(name));
  const found = [];
  walkWithAncestors(ast, (node, ancestors) => {
    const reads = {
      push: (name) => {
        found.push(`${enclosingFunction([...ancestors, node])}:${name}`);
      },
    };
    if (node.type === 'MemberExpression' && keyOf(node) === KEY) {
      const name = receiverName(node.object);
      if (!isWriteTarget(node, ancestors) && offends(name)) reads.push(name);
    }
    if (node.type === 'VariableDeclarator' && node.id?.type === 'ObjectPattern') {
      const name = receiverName(node.init);
      if (destructuresKey(node.id) && offends(name)) reads.push(name);
    }
    // A parameter pattern has no receiver to name, so only a gathering-named file's counts.
    if (/gather/i.test(path) && FUNCTIONS.has(node.type)) {
      for (const param of node.params) {
        const pattern = param.type === 'AssignmentPattern' ? param.left : param;
        if (pattern.type === 'ObjectPattern' && destructuresKey(pattern)) reads.push('(param)');
      }
    }
  });
  return found;
}

const READERS = sourceAstEntriesUnder('src')
  .filter(([path]) => !path.startsWith(MIGRATION_DIR))
  .map(([path, ast]) => [path, modeReads(path, ast)])
  .filter(([, reads]) => reads.length > 0);

test('no read outside the allowlist takes a gathering mode from a task or an economy', () => {
  const offenders = READERS.map(([path, reads]) => [
    path,
    reads.filter((read) => !Object.hasOwn(ALLOWED[path] ?? {}, read)),
  ]).filter(([, reads]) => reads.length > 0);
  assert.deepEqual(offenders, [], 'read the mode through gatheringResolutionMode.js');
});

test('every allowlisted read is still made, so the allowlist cannot go stale', () => {
  const reading = new Set(
    READERS.flatMap(([path, reads]) => reads.map((read) => `${path} ${read}`))
  );
  const allowed = Object.entries(ALLOWED).flatMap(([path, reads]) =>
    Object.entries(reads).map(([read, reason]) => [`${path} ${read}`, reason])
  );
  assert.deepEqual(
    allowed.filter(([entry]) => !reading.has(entry)).map(([entry]) => entry),
    [],
    'remove allowlist entries that no longer read a mode'
  );
  for (const [entry, reason] of allowed) assert.ok(reason.length > 20, entry);
});

test('the scan saw the migrations it exempts and the resolver it allows', () => {
  const paths = sourceAstEntriesUnder('src').map(([path]) => path);
  assert.ok(
    paths.some((path) => path.startsWith(MIGRATION_DIR)),
    'the migrations are scanned'
  );
  assert.ok(paths.includes('src/systems/gatheringResolutionMode.js'));
});

const plantedModule = (source) => parseModule(source).ast;

test('planted offenders: each read form of a task or economy mode is caught anywhere', () => {
  const anywhere = 'src/ui/presenters/Planted.js';
  for (const source of [
    'export const a = (task) => task.resolutionMode;',
    'export const a = (task) => task?.resolutionMode;',
    "export const a = (libraryTask) => libraryTask['resolutionMode'];",
    'export const a = (slice) => slice.economy.resolutionMode;',
    'export const a = (snapshot) => snapshot?.task?.resolutionMode;',
    'export function a(task) { const { resolutionMode } = task; return resolutionMode; }',
  ]) {
    assert.equal(modeReads(anywhere, plantedModule(source)).length, 1, source);
  }
  for (const source of [
    'export const a = (tasks, id) => tasks.find((t) => t.id === id).resolutionMode;',
    'export const a = (tasks) => tasks.at(-1)?.resolutionMode;',
    'export const a = (slice) => slice.tasks.filter(Boolean)[0].resolutionMode;',
  ]) {
    assert.equal(modeReads(anywhere, plantedModule(source)).length, 1, source);
  }
  const template = parseComponent('<script>let { task } = $props();</script>{task.resolutionMode}');
  assert.equal(modeReads('src/ui/svelte/Planted.svelte', template).length, 1, 'a template read');
});

test('planted offenders: in gathering scope any receiver is caught, but not a crafting system', () => {
  const scoped = 'src/ui/svelte/apps/manager/gatheringPlanted.js';
  assert.equal(
    modeReads(scoped, plantedModule('export const a = (r) => r.mode.resolutionMode;')).length,
    1
  );
  for (const source of [
    'export function a({ resolutionMode }) { return resolutionMode; }',
    'export const a = ({ task, resolutionMode = null }) => resolutionMode ?? task;',
    'export const a = { b({ resolutionMode }) { return resolutionMode; } };',
  ]) {
    assert.equal(modeReads(scoped, plantedModule(source)).length, 1, source);
  }
  for (const source of [
    'export const a = (system) => system?.resolutionMode;',
    'export const a = (selectedSystem) => selectedSystem().resolutionMode;',
    'export function a(task, mode) { task.resolutionMode = mode; }',
  ]) {
    assert.deepEqual(modeReads(scoped, plantedModule(source)), [], source);
  }
  const checks = 'src/ui/svelte/apps/manager/checks/planted.js';
  const parameter = 'export function a({ resolutionMode }) { return resolutionMode; }';
  assert.deepEqual(modeReads(checks, plantedModule(parameter)), [], 'a recipe mode parameter');
  const outside = 'src/systems/craftPlanted.js';
  assert.deepEqual(
    modeReads(outside, plantedModule('export const a = (r) => r.resolutionMode;')),
    []
  );
});
