/**
 * Nothing outside the resolver reads a gathering mode from a task or an economy: each system stores
 * one mode, and every reader asks `gatheringResolutionMode.js`. A read is a `resolutionMode` member
 * or destructured key, found by parsing every source file under `src/`. Anywhere, a task or economy
 * receiver is an offender; in gathering scope any receiver is, except a crafting system's own mode
 * and a component's props. Each allowlisted file says why, and fails when it no longer reads one.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { parseModule, walkWithAncestors } from './helpers/moduleAst.js';
import { sourceAstEntriesUnder } from './helpers/parsedSource.js';
import { parseComponent } from './helpers/svelteStructureContract.js';

const KEY = 'resolutionMode';

/** Every file under `src/migration/` reads the old per-task and economy modes: that is its job. */
const MIGRATION_DIR = 'src/migration/';

const ALLOWED = Object.freeze({
  'src/systems/gatheringResolutionMode.js':
    'the resolver: the slice it resolves and the stamp it writes onto a runtime task',
  'src/systems/gatheringTaskModes.js':
    "`authoredTaskMode`, the election's input and the mode of a run started before the upgrade",
  'src/systems/gatheringRunSnapshot.js':
    "a run's start mode, from its snapshot task, else the live task's stamp",
  'src/systems/gatheringTaskNormalizer.js':
    "the stamp's mode, and whether a slice stores one, so a write keeps the election's input",
  'src/ui/svelte/stores/adminGatheringModeActions.js':
    'the mode writer reads the stored slice mode it replaces',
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
  if (node.type === 'CallExpression') return receiverName(node.callee);
  if (node.type !== 'MemberExpression') return '';
  if (!node.computed) return node.property.name;
  return node.property.type === 'Literal' ? String(node.property.value) : '[]';
}

const isTaskOrEconomy = (name) => /task/i.test(name) || name === 'economy';
/** A crafting system's own mode, or a component's props, which are inputs and not storage. */
const isExempt = (name) => /system$/i.test(name) || name === 's' || name === '$props';

const keyOf = (node) =>
  node.computed ? node.property.type === 'Literal' && node.property.value : node.property.name;

function isWriteTarget(node, ancestors) {
  const parent = ancestors.at(-1);
  return parent?.type === 'AssignmentExpression' && parent.left === node;
}

/** The receivers `path`'s `ast` reads a `resolutionMode` from, as `name:line`. */
function modeReads(path, ast) {
  const scoped = inScope(path);
  const offends = (name) => isTaskOrEconomy(name) || (scoped && !isExempt(name));
  const reads = [];
  walkWithAncestors(ast, (node, ancestors) => {
    if (node.type === 'MemberExpression' && keyOf(node) === KEY) {
      const name = receiverName(node.object);
      if (!isWriteTarget(node, ancestors) && offends(name)) reads.push(name);
    }
    if (node.type === 'VariableDeclarator' && node.id?.type === 'ObjectPattern') {
      const destructures = node.id.properties.some((entry) => entry.key?.name === KEY);
      const name = receiverName(node.init);
      if (destructures && offends(name)) reads.push(name);
    }
  });
  return reads;
}

const READERS = sourceAstEntriesUnder('src')
  .filter(([path]) => !path.startsWith(MIGRATION_DIR))
  .map(([path, ast]) => [path, modeReads(path, ast)])
  .filter(([, reads]) => reads.length > 0);

test('no file outside the allowlist reads a gathering mode from a task or an economy', () => {
  const offenders = READERS.filter(([path]) => !Object.hasOwn(ALLOWED, path));
  assert.deepEqual(offenders, [], 'read the mode through gatheringResolutionMode.js');
});

test('every allowlisted file still reads a mode, so the allowlist cannot go stale', () => {
  const reading = new Set(READERS.map(([path]) => path));
  const stale = Object.keys(ALLOWED).filter((path) => !reading.has(path));
  assert.deepEqual(stale, [], 'remove allowlist entries that no longer read a mode');
  for (const [path, reason] of Object.entries(ALLOWED)) assert.ok(reason.length > 20, path);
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
    'export const a = (system) => system?.resolutionMode;',
    'export const a = (selectedSystem) => selectedSystem().resolutionMode;',
    'export function a(task, mode) { task.resolutionMode = mode; }',
  ]) {
    assert.deepEqual(modeReads(scoped, plantedModule(source)), [], source);
  }
  const outside = 'src/systems/craftPlanted.js';
  assert.deepEqual(
    modeReads(outside, plantedModule('export const a = (r) => r.resolutionMode;')),
    []
  );
});
