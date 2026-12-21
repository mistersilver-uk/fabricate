/**
 * Every name `src/utils/scalars.js` owns is declared only there, no retired name anywhere, and each
 * merged iterative helper keeps its single home with no same-named redeclaration.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { byCodePoint } from './helpers/codePointOrder.js';
import { parseModule, walkNodes } from './helpers/moduleAst.js';
import { sourceAstEntriesUnder } from './helpers/parsedSource.js';
import { parseComponent } from './helpers/svelteStructureContract.js';

const CANONICAL = 'src/utils/scalars.js';

/** The names `src/utils/scalars.js` owns. Declaring one of these anywhere else is the failure. */
const CONSOLIDATED = {
  arrayOrEmpty: [CANONICAL],
  arrayOrWrapped: [CANONICAL],
  cloneJson: [CANONICAL],
  isPlainObject: [CANONICAL],
  iterableToArray: [CANONICAL],
  laxNumberOrNull: [CANONICAL],
  normalizeConditionId: [CANONICAL],
  normalizeIdList: [CANONICAL],
  normalizeTag: [CANONICAL],
  normalizeTagList: [CANONICAL],
  numberOrNull: [CANONICAL],
  stringOnlyIdList: [CANONICAL],
  stringOrEmpty: [CANONICAL],
  stringOrNull: [CANONICAL],
  trimString: [CANONICAL],
  trimStringOrNull: [CANONICAL],
  untrimmedStringOrEmpty: [CANONICAL],
  untrimmedStringOrNull: [CANONICAL],
};

/** Names no longer declared under `src/`: a hub re-publishes some as aliases, and a private copy like `_isPlainObject` is imported from its shared equivalent instead. */
const RETIRED = ['_isPlainObject', 'normalizeList', 'numberOrNullStrict', 'trimmed'];

const RUN_LIFECYCLE = 'src/systems/runLifecycleState.js';
const RECIPE_PATCH = 'src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipePatch.js';
const EXPRESSION = 'src/systems/iterative/expression.js';
const REST = 'src/ui/presenters/iterative/iterativeRest.js';

/** The iterative helpers merged to one home; a second name is a different rule. */
const SINGLE_HOMES = {
  normalizeRevision: [RUN_LIFECYCLE],
  isTerminalRunStatus: [RUN_LIFECYCLE],
  refusingRollDie: [EXPRESSION],
  iterativePatch: [RECIPE_PATCH],
  combineOptions: ['src/ui/svelte/apps/manager/iterative/iterativeEffectCopy.js'],
  restReading: [REST],
  // formatDuration's `plural(count, unit)` is a different function.
  plural: [REST, 'src/ui/svelte/util/formatDuration.js'],
  // stepTerms's local `labelled` keeps a missing label unfilled.
  labelled: [
    'src/ui/svelte/apps/manager/iterative/counterRuleSources.js',
    'src/systems/iterative/stepTerms.js',
  ],
};

const REPOSITORY_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const walked = new WeakMap();
/** Every node of `ast` in `walkNodes` order, walked once per parse. */
function nodesOf(ast) {
  if (!walked.has(ast)) walked.set(ast, [...walkNodes(ast)]);
  return walked.get(ast);
}

/** Every function declaration in `ast`, the parse of `file`, as `{ name, site: 'file:line' }`. */
function declarationsIn(ast, file) {
  const found = [];
  for (const node of nodesOf(ast)) {
    let name = null;
    if (node.type === 'FunctionDeclaration' && node.id?.name) name = node.id.name;
    if (
      node.type === 'VariableDeclarator' &&
      node.id?.type === 'Identifier' &&
      (node.init?.type === 'ArrowFunctionExpression' || node.init?.type === 'FunctionExpression')
    ) {
      name = node.id.name;
    }
    if (name) found.push({ name, site: `${file}:${node.loc?.start?.line ?? 0}` });
  }
  return found;
}

/**
 * Over `declarations` (`name -> sites`), each site `allowed` does not list as `name: site`, and each
 * allowed file that declares nothing as `name: file not declared at all`.
 */
function offendersOf(declarations, allowed) {
  const offenders = [];
  for (const [name, homes] of Object.entries(allowed)) {
    const sites = [...(declarations.get(name) ?? [])].sort(byCodePoint);
    const files = new Set(sites.map((site) => site.slice(0, site.lastIndexOf(':'))));
    for (const site of sites) {
      if (homes.every((file) => !site.startsWith(`${file}:`))) offenders.push(`${name}: ${site}`);
    }
    for (const file of homes) {
      if (!files.has(file)) offenders.push(`${name}: ${file} not declared at all`);
    }
  }
  return offenders;
}

/** Every `src/` file as `[file, ast]`; `.svelte` is in scope, since a component copy is a copy. */
const sourceAsts = () => sourceAstEntriesUnder('src');

/** Every function declaration of `names` under `src/`, as `name -> ['file:line', …]`. */
function declarationsOf(names) {
  const wanted = new Set(names);
  const found = new Map();
  for (const [file, ast] of sourceAsts()) {
    for (const { name, site } of declarationsIn(ast, file)) {
      if (!wanted.has(name)) continue;
      if (!found.has(name)) found.set(name, []);
      found.get(name).push(site);
    }
  }
  return found;
}

/** The `file:line` of every node in `ast`, the parse of `file`, that `matches`. */
const sitesIn = (ast, file, matches) =>
  nodesOf(ast)
    .filter(matches)
    .map((node) => `${file}:${node.loc?.start?.line ?? 0}`);

/** The `file:line` of every node under `src/` that `matches`, outside the `allowed` files. */
function sitesWhere(matches, allowed, within = 'src/') {
  const sites = [];
  for (const [file, ast] of sourceAsts()) {
    if (!file.startsWith(within) || allowed.includes(file)) continue;
    sites.push(...sitesIn(ast, file, matches));
  }
  return sites.sort(byCodePoint);
}

const stringsOf = (node) =>
  node?.type === 'ArrayExpression' ? node.elements.map((element) => element?.value) : [];

const TERMINAL_STATUSES = ['cancelled', 'failed', 'succeeded'].join(',');

/** A string literal's text, a template literal with no expression included; else `undefined`. */
const literalText = (node) =>
  node?.type === 'TemplateLiteral' && node.expressions.length === 0
    ? node.quasis[0].value.cooked
    : node?.value;

/**
 * An array literal of exactly the terminal run statuses in any order, bare or in `new Set([…])`.
 * Spread, hole and duplicate shapes are out of scope.
 */
const isTerminalList = (node) =>
  node.type === 'ArrayExpression' &&
  node.elements.every((element) => typeof literalText(element) === 'string') &&
  node.elements.map(literalText).sort(byCodePoint).join(',') === TERMINAL_STATUSES;

/** `… ?? { counters: [] }`, the absent recipe iterative block. */
const isCountersFallback = (node) =>
  node.type === 'LogicalExpression' &&
  node.operator === '??' &&
  node.right?.type === 'ObjectExpression' &&
  node.right.properties.length === 1 &&
  (node.right.properties[0].key?.name ?? node.right.properties[0].key?.value) === 'counters' &&
  stringsOf(node.right.properties[0].value).length === 0 &&
  node.right.properties[0].value?.type === 'ArrayExpression';

/** `rollDie: <identifier>` naming any die but the shared refusing one. */
const isIdentifierDie = (node) =>
  node.type === 'Property' &&
  !node.shorthand &&
  node.key?.name === 'rollDie' &&
  node.value?.type === 'Identifier' &&
  node.value.name !== 'refusingRollDie';

/** `rollDie: () => { throw … }`, a refusing die written out inline rather than shared. */
const isRefusingInlineDie = (node) =>
  node.type === 'Property' &&
  node.key?.name === 'rollDie' &&
  (node.value?.type === 'ArrowFunctionExpression' || node.value?.type === 'FunctionExpression') &&
  [...walkNodes(node.value.body)].some((child) => child.type === 'ThrowStatement');

/** Either private die; the inline form is judged only under `src/ui/` (see the test below). */
const isPrivateDie = (node) => isIdentifierDie(node) || isRefusingInlineDie(node);

const isRestReadingCall = (node) =>
  node.type === 'CallExpression' && node.callee?.name === 'restReading';
const importsFrom = (suffix) => (node) =>
  node.type === 'ImportDeclaration' && String(node.source?.value).endsWith(suffix);

test('the scan sees a real corpus', () => {
  // A throwing parse or a walk that stopped recursing passes every assertion over nothing.
  const scanned = sourceAsts().map(([file]) => file);
  const modules = scanned.filter((file) => file.endsWith('.js'));
  assert.ok(modules.length > 350, `expected the whole src/ tree, found ${modules.length} modules`);
  assert.ok(modules.includes(CANONICAL), `${CANONICAL} must be in the scanned corpus`);

  const components = scanned.filter((file) => file.endsWith('.svelte'));
  assert.ok(
    components.length > 300,
    `expected the component tree, found ${components.length} files`
  );

  const probe = parseComponent('<script>\nfunction trimmed(value) { return value; }\n</script>\n');
  const declared = [...walkNodes(probe)]
    .filter((node) => node.type === 'FunctionDeclaration')
    .map((node) => node.id?.name);
  assert.deepEqual(declared, ['trimmed'], 'a component declaration must be visible to the walk');
});

test('each consolidated helper is declared only where it is allowed to be', () => {
  const declarations = declarationsOf(Object.keys(CONSOLIDATED));
  const offenders = [];
  const stale = [];
  for (const [name, allowed] of Object.entries(CONSOLIDATED)) {
    const sites = (declarations.get(name) ?? []).sort(byCodePoint);
    const files = new Set(sites.map((site) => site.slice(0, site.lastIndexOf(':'))));
    for (const site of sites) {
      if (!allowed.some((file) => site.startsWith(`${file}:`))) offenders.push(`${name}: ${site}`);
    }
    assert.ok(
      files.has(CANONICAL),
      `${name} is not declared in ${CANONICAL} at all, so this gate guards a name nothing owns`
    );
    // A recorded exception the file no longer uses is a licence the next author can reach for.
    for (const file of allowed) {
      if (!files.has(file)) stale.push(`${name}: ${file}`);
    }
  }
  assert.deepEqual(
    offenders,
    [],
    `these helpers are declared somewhere CONSOLIDATED does not allow. Import them from ` +
      `${CANONICAL} instead — the copies were compared body-for-body before they were merged, so ` +
      'a new local one is a divergence nobody has checked.'
  );
  assert.deepEqual(
    stale,
    [],
    'these CONSOLIDATED exceptions name a file that no longer declares the helper'
  );
});

test('the retired helper names have no declaration left', () => {
  const declarations = declarationsOf(RETIRED);
  assert.deepEqual(
    Object.fromEntries([...declarations].map(([name, sites]) => [name, sites.sort(byCodePoint)])),
    {},
    'a retired name was declared again. Import the export whose body it has from ' +
      `${CANONICAL}, or alias it at the import, rather than writing the function out.`
  );
});

test('deprecate is declared in exactly one bootstrap module', () => {
  // The ten deprecated public names latch on one module-scope `Set`. A second
  // declaration partitions them across two latches, which the boot contract's shared-latch probe
  // can only see for a name reachable through both surfaces.
  const sites = declarationsOf(['deprecate']).get('deprecate') ?? [];
  assert.deepEqual(
    sites.map((site) => site.split(':')[0]),
    ['src/bootstrap/gatheringRuntime.js'],
    'a second `deprecate` splits the warned-name latch; import the one in gatheringRuntime.js'
  );
});

test('no retired name is also owned by scalars.js', () => {
  // Overlapping lists would let a name be consolidated and retired at once, failing neither test.
  const overlap = Object.keys(CONSOLIDATED).filter((name) => RETIRED.includes(name));
  assert.deepEqual(overlap, []);

  const canonical = parseModule(readFileSync(path.join(REPOSITORY_ROOT, CANONICAL), 'utf8'));
  const exported = new Set();
  for (const node of walkNodes(canonical)) {
    if (node.type === 'FunctionDeclaration' && node.id?.name) exported.add(node.id.name);
  }
  assert.deepEqual(
    [...exported].sort(byCodePoint),
    Object.keys(CONSOLIDATED).sort(byCodePoint),
    `${CANONICAL} declares a different set of helpers than this gate enforces`
  );
  assert.deepEqual(
    RETIRED.filter((name) => exported.has(name)),
    [],
    `${CANONICAL} exports a helper this file records as retired, which cannot both be true`
  );
});

test('the gate can actually fail', () => {
  // The parser must report a declaration it is handed, or "no copies" is a sentence about nothing.
  const probe = parseModule('export function isPlainObject(value) { return !!value; }\n');
  const names = [...walkNodes(probe)]
    .filter((node) => node.type === 'FunctionDeclaration')
    .map((node) => node.id?.name);
  assert.deepEqual(names, ['isPlainObject']);

  const arrow = parseModule('const cloneJson = (value) => value;\n');
  const arrows = [...walkNodes(arrow)].filter(
    (node) => node.type === 'VariableDeclarator' && node.init?.type === 'ArrowFunctionExpression'
  );
  assert.equal(arrows.length, 1, 'an arrow-function copy must be seen too, not only a declaration');
});

test('each merged iterative helper keeps its one home, with no same-named redeclaration', () => {
  assert.deepEqual(
    offendersOf(declarationsOf(Object.keys(SINGLE_HOMES)), SINGLE_HOMES),
    [],
    'import the merged helper from its home rather than declaring it again'
  );
});

test('the terminal run statuses, the absent iterative block and the refusing die have no copy', () => {
  assert.deepEqual(sitesWhere(isTerminalList, [RUN_LIFECYCLE]), [], 'use isTerminalRunStatus');
  assert.deepEqual(
    sitesWhere(isCountersFallback, [RECIPE_PATCH], 'src/ui/'),
    [],
    'stage the write with iterativePatch'
  );
  assert.deepEqual(sitesWhere(isIdentifierDie, [EXPRESSION]), [], 'pass refusingRollDie');
  assert.deepEqual(
    sitesWhere(isPrivateDie, [EXPRESSION], 'src/ui/'),
    [],
    'pass refusingRollDie, not an inline die that throws, in the UI'
  );
});

test('the journal reads the rest once, in WorkpieceView, and passes it down', () => {
  const view = 'src/ui/svelte/apps/journal/iterative/WorkpieceView.svelte';
  const files = (sites) => sites.map((site) => site.split(':', 1)[0]);
  assert.deepEqual(files(sitesWhere(isRestReadingCall, [], 'src/ui/svelte/')), [view]);
  const viewCalls = sitesWhere(isRestReadingCall, [], view);
  assert.equal(viewCalls.length, 1, `WorkpieceView reads the rest once, found ${viewCalls.length}`);
  const leaves = ['WorkpieceStep', 'ActionCard', 'CircumstanceBanner'].map(
    (name) => `src/ui/svelte/apps/journal/iterative/${name}.svelte`
  );
  for (const suffix of ['/iterativeRest.js', '/worldTimeLabel.js']) {
    const leaked = files(sitesWhere(importsFrom(suffix), [])).filter((file) =>
      leaves.includes(file)
    );
    assert.deepEqual(leaked, [], `a leaf imports ${suffix} and reads the rest itself`);
  }
});

test('the single-home gate and its structural checks can fail', () => {
  const homes = { plural: [REST] };
  const copy = declarationsIn(parseModule('export const plural = (c, one) => one;\n'), 'src/x.js');
  const declarations = new Map([['plural', [`${REST}:4`, ...copy.map(({ site }) => site)]]]);
  assert.deepEqual(offendersOf(declarations, homes), ['plural: src/x.js:1']);
  assert.deepEqual(offendersOf(new Map(), homes), [`plural: ${REST} not declared at all`]);

  const nodes = (source) => [...walkNodes(parseModule(source))];
  const terminal = (source) => sitesIn(parseModule(source), 'src/x.js', isTerminalList);
  assert.deepEqual(terminal("const t = [`failed`, 'cancelled', `succeeded`];"), ['src/x.js:1']);
  assert.deepEqual(terminal("const t = [`failed${x}`, 'cancelled', 'succeeded'];"), []);
  assert.deepEqual(terminal("const T = new Set(['succeeded', 'failed', 'cancelled']);"), [
    'src/x.js:1',
  ]);
  assert.deepEqual(terminal("if (['cancelled', 'succeeded', 'failed'].includes(s)) f();"), [
    'src/x.js:1',
  ]);
  assert.deepEqual(terminal("const t = ['failed', 'cancelled', 'succeeded'].some(is);"), [
    'src/x.js:1',
  ]);
  assert.deepEqual(terminal("const t = ['succeeded', 'failed', 'done'];"), []);
  assert.deepEqual(terminal("const t = ['succeeded', 'failed', 'cancelled', 'archived'];"), []);
  assert.ok(nodes('const i = recipe?.iterative ?? { counters: [] };').some(isCountersFallback));
  assert.ok(nodes("const i = recipe?.iterative ?? { 'counters': [] };").some(isCountersFallback));
  assert.ok(!nodes('const i = recipe?.iterative ?? { counters: [1] };').some(isCountersFallback));
  assert.ok(nodes('run({ rollDie: refuseRoll });').some(isPrivateDie));
  assert.ok(!nodes('run({ rollDie: refusingRollDie, other: rollDie });').some(isPrivateDie));
  assert.ok(
    !nodes('run({ rollDie });').some(isPrivateDie),
    'a shorthand forwards a die it was given'
  );
  assert.ok(nodes("run({ rollDie: () => { throw new Error('x'); } });").some(isPrivateDie));
  assert.ok(nodes("run({ rollDie: function () { throw new Error('x'); } });").some(isPrivateDie));
  assert.ok(
    !nodes('run({ rollDie: () => 4 });').some(isPrivateDie),
    'a die that returns is not refusing'
  );
  assert.ok(nodes('const r = restReading(rest, {});').some(isRestReadingCall));
  const importer = "import { restReading } from '../x/iterativeRest.js';";
  assert.ok(nodes(importer).some(importsFrom('/iterativeRest.js')));
});
