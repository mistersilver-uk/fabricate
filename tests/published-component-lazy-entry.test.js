/**
 * The published seam's lazy entries: which entries state `lazy`, and how the adapter imports and
 * binds each eager and each lazy path. Moved whole from `published-component-manifest.test.js`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PUBLISHED_COMPONENT_MANIFEST } from '../src/ui/publishedComponentManifest.js';

import {
  calledName,
  importedModules,
  lazilyImportedModules,
  walkNodes,
} from './helpers/moduleAst.js';
import { moduleAstOf } from './helpers/parsedSource.js';

/** The adapter, and its specifier for a manifest path, which is relative to `src/ui/`. */
const ADAPTER = 'src/ui/publishedComponents.svelte.js';
const adapterSpecifierOf = (path) => `./${path.slice('src/ui/'.length)}`;

/** The initialiser of the adapter's exported `const name`. */
function adapterConstant(name) {
  const { ast } = moduleAstOf(ADAPTER);
  const exported = ast.body.flatMap((node) =>
    node.type === 'ExportNamedDeclaration' && node.declaration?.kind === 'const'
      ? node.declaration.declarations
      : []
  );
  const declarator = exported.find((candidate) => candidate.id.name === name);
  assert.ok(declarator, `the adapter exports const ${name}`);
  return declarator.init;
}

/** Is `loader` `() => import(…).then((module) => module.default)`? */
function resolvesDefault(loader) {
  const call = loader.type === 'ArrowFunctionExpression' ? loader.body : null;
  const then = call?.type === 'CallExpression' ? call.callee : null;
  const pick = call?.arguments?.[0];
  const parameter = pick?.params?.[0]?.name;
  return (
    then?.type === 'MemberExpression' &&
    then.object.type === 'ImportExpression' &&
    then.property.name === 'then' &&
    call.arguments.length === 1 &&
    pick.type === 'ArrowFunctionExpression' &&
    pick.body.type === 'MemberExpression' &&
    parameter !== undefined &&
    pick.body.object.name === parameter &&
    pick.body.property.name === 'default'
  );
}

describe('a lazy entry, whose code load fetches', () => {
  it('is stated by no entry before Kicker, the first published with load', () => {
    const first = PUBLISHED_COMPONENT_MANIFEST.findIndex((entry) => entry.name === 'Kicker');
    assert.ok(first > 0, 'Kicker is published after TierTrack');
    const early = PUBLISHED_COMPONENT_MANIFEST.slice(0, first);
    assert.deepEqual(
      early.filter((entry) => Object.hasOwn(entry, 'lazy')),
      []
    );
  });

  it('is Rail alone, pinned by name', () => {
    const lazy = PUBLISHED_COMPONENT_MANIFEST.filter((entry) => entry.lazy === true);
    assert.deepEqual(
      lazy.map((entry) => entry.name),
      ['Rail']
    );
  });

  it('is imported by the adapter through import() alone, and an eager entry statically alone', () => {
    const { ast } = moduleAstOf(ADAPTER);
    const statically = importedModules(ast);
    const lazily = lazilyImportedModules(ast);
    for (const entry of PUBLISHED_COMPONENT_MANIFEST) {
      const specifier = adapterSpecifierOf(entry.path);
      const lazy = entry.lazy === true;
      assert.equal(statically.includes(specifier), !lazy, `${entry.name}: a static import`);
      assert.equal(lazily.includes(specifier), lazy, `${entry.name}: an import()`);
    }
  });

  it('binds each lazy path a loader that imports that path alone and resolves its default', () => {
    const loaders = adapterConstant('LOADERS');
    assert.equal(calledName(loaders), 'freeze');
    const properties = loaders.arguments[0].properties;
    const lazyPaths = PUBLISHED_COMPONENT_MANIFEST.filter((entry) => entry.lazy === true).map(
      (entry) => entry.path
    );
    assert.deepEqual(
      properties.map((property) => property.key.value),
      lazyPaths
    );
    for (const { key, value } of properties) {
      assert.deepEqual(lazilyImportedModules(value), [adapterSpecifierOf(key.value)], key.value);
      assert.ok(resolvesDefault(value), `${key.value}'s loader resolves the module's default`);
    }
  });

  it('is registered by the adapter as the exported REGISTRATION', () => {
    const { ast } = moduleAstOf(ADAPTER);
    const registers = [...walkNodes(ast)].filter((node) => calledName(node) === 'register');
    assert.equal(registers.length, 1);
    assert.deepEqual(
      registers[0].arguments.map((argument) => argument.name),
      ['REGISTRATION']
    );
    assert.equal(adapterConstant('REGISTRATION').type, 'CallExpression');
  });
});
