/**
 * The roster reader behind the mounted-harness primitive guard: it turns a suite's compiled-tree
 * declaration (a literal array, a spread, a const path or an imported frozen roster) into the
 * component paths the suite's temp tree compiles.
 */
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const SPREAD = /\.\.\.(\w+)/g;
const LOCAL_ARRAY = /const\s+(\w+)\s*=\s*\[([^\]]*)\]/g;
const EXPORTED_ROSTER = /export\s+const\s+(\w+)\s*=\s*Object\.freeze\(\[([^\]]*)\]/g;
const NAMED_IMPORT = /import\s*\{([^}]*)\}\s*from\s*'(\.[^']+)'/g;

// Deliberately path-SHAPED rather than `'([^']+)'`. These lists are heavily commented and the
// comments contain apostrophes ("the manager's ONE chip"), which desynchronise naive quote
// pairing and make it read prose as module paths. Requiring no whitespace inside the quotes
// means a stray apostrophe pair can never match, because the text between two of them always
// spans words.
const QUOTED = /'([\w./@-]+)'/g;

export const literalsIn = (body) => [...body.matchAll(QUOTED)].map(([, value]) => value);

// A bare identifier element of a roster body: alone between `[`, `,` or a line start and `,` or the
// body's end, so `...NAME`, `NAME(…)` and `NAME.x` are not elements.
const BARE_ELEMENT = /(?:^|[,[])\s*([A-Za-z_$][\w$]*)\s*(?=,|$)/g;
const withoutComments = (text) =>
  text.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');

/** The path each bare identifier in a body names, when `text` binds it once to a path literal. */
function constPathsIn(body, text) {
  const paths = [];
  for (const [, name] of withoutComments(body).matchAll(BARE_ELEMENT)) {
    const declaration = new RegExp(
      String.raw`const\s+${name.replaceAll('$', String.raw`\$`)}\s*=\s*(?:'([\w./@-]+)'\s*;)?`,
      'g'
    );
    const declared = [...text.matchAll(declaration)];
    if (declared.length === 1 && declared[0][1]) paths.push(declared[0][1]);
  }
  return paths;
}

export const pathsOfBody = (body, text) => [...literalsIn(body), ...constPathsIn(body, text)];

/** The paths each `...NAME` in a region resolves to, plus those of NAME's own spreads. */
export function spreadPathsOf(region, arrays, suite, suitePath) {
  const textOf = (file) => (file === suitePath ? suite : readFileSync(file, 'utf8'));
  const paths = [];
  for (const [, spread] of region.matchAll(SPREAD)) {
    const array = arrays.get(spread);
    if (!array) continue;
    paths.push(...pathsOfBody(array.body, textOf(array.file)));
    const scope = array.file === suitePath ? arrays : arraysOfFile(array.file);
    for (const [, nested] of array.body.matchAll(SPREAD)) {
      const inner = scope.get(nested);
      if (inner) paths.push(...pathsOfBody(inner.body, textOf(inner.file)));
    }
  }
  return paths;
}

/** A file's arrays by local name: the frozen rosters it imports and the arrays it declares. */
export function arraysOf(source, file) {
  const declaredIn = (pattern) =>
    [...source.matchAll(pattern)].map(([, name, body]) => [name, { body, file }]);
  return new Map([
    ...importedArraysOf(source, file),
    ...declaredIn(LOCAL_ARRAY),
    ...declaredIn(EXPORTED_ROSTER),
  ]);
}

export const arraysOfFile = (file) => arraysOf(readFileSync(file, 'utf8'), file);

/** The frozen rosters a file imports, keyed by local name and resolved relative to that file. */
export function importedArraysOf(source, fromFile) {
  const pairs = [];
  for (const [, names, specifier] of source.matchAll(NAMED_IMPORT)) {
    const resolved = resolve(repoRoot, dirname(fromFile), specifier);
    if (!existsSync(resolved)) continue;
    const declared = new Map(
      [...readFileSync(resolved, 'utf8').matchAll(EXPORTED_ROSTER)].map(([, name, body]) => [
        name,
        { body, file: resolved },
      ])
    );
    for (const raw of names.split(',')) {
      const name = raw
        .trim()
        .split(/\s+as\s+/)
        .at(-1);
      if (declared.has(name)) pairs.push([name, declared.get(name)]);
    }
  }
  return pairs;
}

/** Whether a suite declares a temp tree, matched as a CALL or a key. */
export const compilesTree = (suite) =>
  /writeCompiledSvelte\(|compiled(?:Modules|Extras)/.test(suite);

export const SCOPE_HELPER = 'tests/helpers/componentScopeMountModules.js';

/** The shared compiled tier `createComponentScopeHarness` puts under every `compiledExtras` tree. */
export const scopedSharedPaths = () =>
  spreadPathsOf(
    '...SCOPED_SHARED_COMPILED_MODULES',
    arraysOfFile(resolve(repoRoot, SCOPE_HELPER)),
    '',
    SCOPE_HELPER
  );

/** The body of each listed factory (name to helper file) that `suite` calls. */
export const factoryBodiesIn = (suite, factories) =>
  Object.entries(factories)
    // ratchet-exempt(source-pin): reads the call and the factory body to name the roster it builds
    .filter(([name]) => new RegExp(String.raw`\b${name}\(`).test(suite))
    .map(([name, file]) => ({
      file,
      // ratchet-exempt(source-pin): the factory's own body is the roster being checked
      body: readFileSync(resolve(repoRoot, file), 'utf8').match(
        new RegExp(String.raw`export function ${name}\([\s\S]*?\n\}\n`)
      )[0],
    }));

/** How many multi-line rosters a helper exports, and each the reader captures short. */
export function truncatedRostersIn(sourcePath) {
  const source = readFileSync(resolve(repoRoot, sourcePath), 'utf8');
  const rosterNames = [...source.matchAll(/^export const (\w+) = Object\.freeze\(\[$/gm)].map(
    ([, name]) => name
  );

  // Ground truth is one quoted path per line inside the declaration.
  const declaredPathsOf = (name) => {
    const start = source.indexOf(`export const ${name} = Object.freeze([`);
    const end = source.indexOf('\n]);', start);
    if (end <= start) throw new Error(`${name} is not a frozen array literal closed by ']);'`);
    return [...source.slice(start, end).matchAll(/^\s*'([\w./@-]+)',?\s*$/gm)].map(([, p]) => p);
  };

  // The real reader, driven through a synthetic file beside the helper that imports every roster.
  const resolved = new Map(
    importedArraysOf(
      `import { ${rosterNames.join(', ')} } from './${basename(sourcePath)}';`,
      sourcePath
    )
  );

  const truncated = [];
  for (const name of rosterNames) {
    const declared = declaredPathsOf(name);
    const roster = resolved.get(name);
    if (roster === undefined) {
      truncated.push(`${sourcePath}: ${name} was not resolved by importedArraysOf at all`);
      continue;
    }
    const captured = literalsIn(roster.body);
    const missing = declared.filter((path) => !captured.includes(path));
    if (missing.length > 0) {
      truncated.push(
        `${sourcePath}: ${name} resolves ${captured.length} of ${declared.length} paths; ` +
          `a bracket character in its comments truncated the capture before ${missing.join(', ')}`
      );
    }
  }
  return { rosters: rosterNames.length, truncated };
}
