// Flat ESLint config for Fabricate.
//
// Goals: maintainability, testability, ease of change, and a predictable file
// structure. Rules are introduced staged-by-path.
//
// `npm run lint` (`scripts/lint.mjs`) lints the WHOLE repository with this config
// and fails on a `(file, rule)` count above the base commit's; `no-undef` and parse
// errors fail at any count. `npm run lint:svelte` runs the same comparison over
// every `.svelte` file under `src/` alone. See CONTRIBUTING.md.
//
// Block order matters in flat config: later blocks override earlier ones, and
// `eslint-config-prettier` MUST stay last so it can switch off the stylistic
// rules Prettier owns.

import js from '@eslint/js';
import globals from 'globals';
import importX, { createNodeResolver } from 'eslint-plugin-import-x';
import unicorn from 'eslint-plugin-unicorn';
import svelte from 'eslint-plugin-svelte';
import prettier from 'eslint-config-prettier';

// FoundryVTT injects these at runtime; declaring them readonly stops `no-undef`
// from flagging legitimate Foundry API access. Kept intentionally broad —
// over-declaring a readonly global is harmless, under-declaring is a false
// positive. The codebase mostly reaches Foundry via `globalThis.foundry?.…`
// (see src/ui/svelte/util/foundryBridge.js), but bare references also occur.
const foundryGlobals = {
  game: 'readonly',
  ui: 'readonly',
  Hooks: 'readonly',
  CONFIG: 'readonly',
  CONST: 'readonly',
  canvas: 'readonly',
  foundry: 'readonly',
  fromUuid: 'readonly',
  fromUuidSync: 'readonly',
  getDocumentClass: 'readonly',
  loadTemplates: 'readonly',
  renderTemplate: 'readonly',
  CanvasAnimation: 'readonly',
  Roll: 'readonly',
  Dialog: 'readonly',
  Application: 'readonly',
  FormApplication: 'readonly',
  ChatMessage: 'readonly',
  TextEditor: 'readonly',
  Color: 'readonly',
  PIXI: 'readonly',
  Handlebars: 'readonly',
  jQuery: 'readonly',
  $: 'readonly',
  socketlib: 'readonly',
  // Deprecated but still reachable, and reached under a `typeof` guard in the manager app's
  // export path. Declaring it is exactly what this map is for.
  saveDataToFile: 'readonly',
  // Document classes. Foundry puts these on the page the same way it puts `ChatMessage` there;
  // they are listed because in-page scripts construct them (`scripts/foundry/create-mythwright-dnd5e.js`).
  Actor: 'readonly',
  Item: 'readonly',
  Folder: 'readonly',
  Macro: 'readonly',
  Scene: 'readonly',
  User: 'readonly',
};

// Svelte 5 RUNES. In a `.svelte.js` module these are compiler-provided, so ESLint sees bare
// identifiers and reports `no-undef` on every one - measured, 147 of them across the fourteen
// rune modules, from TWO names (`$state` 80, `$derived` 67); the 148th report in that baseline
// is `saveDataToFile` above, not a rune. Without declaring them the whole `.svelte.js` class -
// including the 1577-line GM manager app and the base mixin of every V2 application - is
// checked by NOTHING, which is the gap `tests/main-undefined-identifiers.test.js` exists to
// close.
//
// SCOPED TO `**/*.svelte.js` ALONE, and unlike `foundryGlobals` above the scope is load-bearing
// rather than tidy. "Over-declaring a readonly global is harmless" holds for a Foundry global,
// which really is present at runtime everywhere the code runs. A rune is NOT: outside a rune
// module `$state(...)` is a genuine defect - it compiles to nothing and fails silently at
// runtime - and `no-undef` is what catches it today. Declaring these repo-wide would retire
// that check to buy a convenience.
const svelteRuneGlobals = {
  $state: 'readonly',
  $derived: 'readonly',
  $effect: 'readonly',
  $props: 'readonly',
  $bindable: 'readonly',
  $inspect: 'readonly',
  $host: 'readonly',
};

/**
 * The DOMAIN LAYER's roots (issue 1677) — the Architecture Pointers list in
 * `.agents/docs/foundry-and-architecture.md` of where domain and runtime logic lives.
 *
 * Exported because `tests/foundry-global-reads-ratchet.test.js` proves this rule over these roots,
 * and a second spelling of the roots or the names would be a second, drifting answer.
 */
export const DOMAIN_LAYER_ROOTS = Object.freeze([
  'src/config',
  'src/migration',
  'src/models',
  'src/publishing',
  'src/systems',
  'src/utils',
]);

/**
 * The Foundry runtime globals a domain module may not read BARE, with the guidance each report
 * carries.
 *
 * There is no in-scope allow-list, because every sanctioned edge already lies outside these roots:
 * `src/main.js` holds 260 bare reads and `src/ui/` (the shells and `foundryBridge.js`) 173. The
 * in-scope files that are not clean are debt, held at their base count by `npm run lint`.
 *
 * `globalThis.game?.…` is out of reach here and stays that way — see the
 * `unicorn/no-unnecessary-global-this` note below for why that form is the defensive one. Ninety-two
 * of those live in these roots, so the guarantee is "no unguarded bare read", not "no coupling".
 */
export const DOMAIN_RESTRICTED_GLOBALS = Object.freeze([
  {
    name: 'game',
    message: 'Domain modules take world state as a collaborator; read `game` at an edge instead.',
  },
  {
    name: 'ui',
    message: 'Domain modules return results; let a UI shell or the bridge notify through `ui`.',
  },
  {
    name: 'Hooks',
    message: 'Register hooks at the module entry and call into the domain from the handler.',
  },
  {
    name: 'CONFIG',
    message: 'Pass the configured value in; `CONFIG` is Foundry runtime state, not domain input.',
  },
]);

export default [
  // 1. Global ignores — build output, deps, generated docs/site, lockfile, and the untracked
  //    scratch trees that hold JavaScript.
  //
  //    The scratch entries matter because the gate is a GLOB now (issue #1660). While `lint` named
  //    every file it covered, an untracked tree was unreachable by construction; `eslint .` reaches
  //    anything on disk, and both `.worktrees/` and `.claude/worktrees/` hold entire checkouts of
  //    this repository — so without these a developer's agent worktrees are linted as if they
  //    were the project, and the gate's result depends on what happens to be lying around.
  //    `.claude/worktrees/` is the path the agent worktree lifecycle actually uses; listing only
  //    `.worktrees/` was issue #1748. `.foundry-e2e/` is the same shape for a different reason:
  //    it holds downloaded game systems and Foundry's own JavaScript.
  //
  //    These mirror `.gitignore` by hand rather than being derived from it. ESLint's `ignores` are
  //    minimatch patterns and `.gitignore` lines are not — anchoring, negation and directory rules
  //    differ — so a hand-rolled reader would be a second, subtly wrong implementation of gitignore
  //    semantics. The mirror is not left to prose either: `tests/lint-coverage.test.js` asserts
  //    that nothing ESLint would lint is a path `git check-ignore` claims, which fails if an
  //    untracked JS-bearing tree appears and is not listed here.
  {
    ignores: [
      'dist/',
      'build/',
      'node_modules/',
      'docs/',
      'coverage/',
      '.worktrees/',
      '.claude/worktrees/',
      '.foundry-e2e/',
      '.foundry-chrome/',
      '.foundry-perf/',
      '.benchmarks/',
      'test-results/',
      'tmp/',
      'ui-screenshot-artifact/',
      'content-packs/',
      '.air/',
      '**/*.min.js',
      'package-lock.json',
    ],
  },

  // 2. Correctness baseline for every JS file.
  js.configs.recommended,

  // 3. Import hygiene + modern-idiom rules, scoped to JS (the recommended sets
  //    are otherwise file-agnostic; .svelte gets its own parser/plugin below).
  //
  //    The resolver is DECLARED rather than defaulted, and that is a fix, not a preference.
  //    eslint-plugin-import-x reads `import-x/resolver-next` first; with no such setting it falls
  //    into its legacy branch, asks for a resolver named `node`, and throws
  //    `node with invalid interface loaded as resolver` — a hard abort of the whole run, not one
  //    reported finding. It surfaces only where an import-graph rule actually walks a dependency,
  //    which is why the enumerated gate never hit it and `eslint .` always did.
  { ...importX.flatConfigs.recommended, files: ['**/*.js', '**/*.mjs'] },
  { settings: { 'import-x/resolver-next': [createNodeResolver()] } },
  { ...unicorn.configs.recommended, files: ['**/*.js', '**/*.mjs'] },

  // 4. Project-wide language options + the opinionated rule layer.
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2025,
      sourceType: 'module',
    },
    rules: {
      // --- Maintainability / predictability -------------------------------
      'no-var': 'error',
      'prefer-const': 'error',
      'object-shorthand': ['error', 'always'],
      eqeqeq: ['error', 'smart'],
      'no-param-reassign': 'error',
      'no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'all',
          caughtErrorsIgnorePattern: '^_',
          // Allow the destructure-to-omit idiom: `const { drop, ...rest } = obj`
          // pulls `drop` out solely to strip it from `rest`. Renaming it would
          // change which key is stripped, so the extracted sibling is exempt.
          ignoreRestSiblings: true,
        },
      ],

      // --- Import structure (ease of change + predictable layout) ---------
      'import-x/no-cycle': 'error',
      'import-x/no-duplicates': 'error',
      'import-x/newline-after-import': 'error',
      'import-x/order': [
        'error',
        {
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
        },
      ],
      // Explicit `.js` extensions are required for native ESM resolution.
      'import-x/extensions': ['error', 'ignorePackages'],

      // --- Curated unicorn: disable the high-churn / poor-fit rules -------
      // Renaming every abbreviation (opts, args, doc, btn, …) is unjustified churn.
      'unicorn/prevent-abbreviations': 'off',
      // The codebase and the Foundry API use `null` deliberately.
      'unicorn/no-null': 'off',
      // `reduce` is idiomatic here; banning it hurts more than it helps.
      'unicorn/no-array-reduce': 'off',
      // Foundry binds `this` in hook/wrapper callbacks outside any class — this
      // rule would force breaking those bindings.
      'unicorn/no-this-outside-of-class': 'off',
      // `.toSorted()` is a non-mutating copy; auto-swapping `.sort()` for it
      // silently changes in-place-sort semantics.
      'unicorn/no-array-sort': 'off',
      // structuredClone throws on functions/DOM nodes; the codebase uses
      // `JSON.parse(JSON.stringify())` as a deliberate forgiving fallback.
      'unicorn/prefer-structured-clone': 'off',
      // Stylistic import-shape and micro-optimisation rules with low value /
      // high manual churn for this codebase.
      'unicorn/import-style': 'off',
      'unicorn/no-array-callback-reference': 'off',
      'unicorn/no-await-expression-member': 'off',
      'unicorn/prefer-set-has': 'off',
      'unicorn/consistent-function-scoping': 'off',

      // --- Curated unicorn (v67): disable rules that would rewrite deliberate
      //     patterns, restructure control flow, or change semantics -----------
      // The `_`-prefix convention for "private" members is intentional and
      // pervasive; converting to true `#` fields breaks test/sibling access and
      // changes instance enumeration/serialisation (models persist to Foundry flags).
      'unicorn/prefer-private-class-fields': 'off',
      // Renaming predicates/booleans (including exported functions) is high-churn,
      // and the autofix only rewrites in-file references — risking cross-module breakage.
      'unicorn/consistent-boolean-name': 'off',
      // Flags common `for (const … of Object.entries(…))` / chained-iterable headers;
      // non-autofixable stylistic churn against an idiomatic pattern used throughout.
      'unicorn/no-unreadable-for-of-expression': 'off',
      // Would force extracting nested loops into functions purely to avoid
      // `break`/`continue`; a behaviour-restructuring refactor, not a fix.
      'unicorn/no-break-in-nested-loop': 'off',
      // Mechanical class-member reordering with no correctness value.
      'unicorn/consistent-class-member-order': 'off',
      // The `key in obj` operator is used deliberately for plain-object map
      // membership; auto-swapping to `Object.hasOwn` changes prototype-chain semantics.
      'unicorn/no-computed-property-existence-check': 'off',
      // `[...iterator]` is clearer than `Iterator#toArray()` here; stylistic,
      // non-autofixable, and `toArray()` is not universally available at runtime.
      'unicorn/prefer-iterator-to-array': 'off',
      // Stylistic ternary reshaping the plugin declines to autofix; hand-rewrites
      // risk changing meaning for low value.
      'unicorn/prefer-minimal-ternary': 'off',
      // Declaration-ordering churn with no correctness value.
      'unicorn/no-declarations-before-early-exit': 'off',
      // `Number.isSafeInteger()` narrows the accepted range vs `Number.isInteger()`;
      // swapping would change validation semantics.
      'unicorn/prefer-number-is-safe-integer': 'off',
      // `Number()` differs from `Number.parseInt/parseFloat` on trailing
      // non-numeric characters; swapping would change parsing semantics.
      'unicorn/prefer-number-coercion': 'off',
      // Rewriting recursion into loops is a behaviour-restructuring refactor the
      // plugin cannot verify equivalent; keep the readable recursive form.
      'unicorn/no-useless-recursion': 'off',
      // Replacement values here are trusted numeric context values, not
      // user-authored patterns; the `$&`/`$1` special-pattern risk does not apply.
      'unicorn/no-unsafe-string-replacement': 'off',
      // `!(x > 0)` is deliberately NaN-safe (true for NaN) in numeric early-exit
      // guards; the opposite comparison `x <= 0` is false for NaN — not equivalent.
      'unicorn/no-negated-comparison': 'off',
      // A `.catch(() => fallback)` returning a fallback value is an idiomatic,
      // readable pattern; forcing `try`/`await` only adds nesting.
      'unicorn/prefer-await': 'off',
      // Call-nesting depth is a subjective style limit; extracting temporaries
      // purely to satisfy it adds noise without clarifying the expression.
      'unicorn/max-nested-calls': 'off',
      // `globalThis`-qualified Foundry globals (`Hooks`, `game`, `canvas`, …) are a
      // deliberate defensive access: an unguarded bare reference throws a
      // `ReferenceError` when the global is absent (e.g. a default param evaluated
      // under the `node --test` harness, which has no Foundry globals), whereas the
      // `globalThis.`-qualified form evaluates to `undefined`.
      'unicorn/no-unnecessary-global-this': 'off',
      // The plugin declines to autofix these (multi-line branches); an explicit
      // if/else reads better than a long ternary here.
      'unicorn/prefer-ternary': 'off',
      // Adjacent guards over a discriminant (mode/type) are intentionally flat;
      // chaining them into else-if restructures large blocks for no behaviour gain.
      'unicorn/prefer-else-if': 'off',
      // Explicit class/base references in static methods are clearer here, and
      // swapping to `this`/`super` changes subclass-dispatch semantics for classes
      // not designed for it (including Foundry `RegionBehaviorType` extension).
      'unicorn/class-reference-in-static-methods': 'off',
      // The comparator sorts strings by codepoint (`<`/`>`); the plugin's "simple"
      // alternative (`localeCompare`) changes ordering and would alter generated
      // signature keys (persisted data).
      'unicorn/prefer-simple-sort-comparator': 'off',
      // A deliberate module-scoped fallback sequence counter for id generation.
      'unicorn/no-top-level-assignment-in-function': 'off',
      // Source files are camelCase (foundryBridge.js), PascalCase (Recipe.js,
      // CraftingEngine.js), and kebab-case (test/spec files) by design.
      'unicorn/filename-case': [
        'error',
        { cases: { camelCase: true, pascalCase: true, kebabCase: true } },
      ],
    },
  },

  // 4b. Svelte 5 rune globals, for rune modules ONLY. A separate block rather than a wider
  //     spread because ESLint MERGES `globals` across every block whose `files` match, so a
  //     `.svelte.js` file gets browser + Foundry + runes while a plain `.js` file keeps
  //     `no-undef` on a rune used where no compiler will process it.
  {
    files: ['**/*.svelte.js'],
    languageOptions: {
      globals: { ...svelteRuneGlobals },
    },
  },

  // 5. Browser + Foundry runtime globals for shipped module code.
  {
    files: ['src/**/*.js', 'main.js'],
    languageOptions: {
      globals: { ...globals.browser, ...foundryGlobals },
    },
  },

  // 5a. BUILD-TIME DEFINES for shipped module code (issue 1565).
  //
  //     `__FABRICATE_BUILD_VERSION__` is substituted by Vite's `define` at build time, so it is
  //     not a runtime global and does NOT belong in `foundryGlobals`, whose documented contract
  //     is "globals FoundryVTT injects at runtime". Its own block keeps that contract honest and
  //     keeps the declaration next to the reason it exists.
  //
  //     IT MUST BE DECLARED SOMEWHERE, and a `typeof` guard is not enough on its own:
  //     `no-undef` exempts the operand of `typeof` but not the READ that follows it, and
  //     `tests/main-undefined-identifiers.test.js` asserts zero `no-undef` reports across every
  //     `src/**/*.js` file CI's lint glob does not reach — `src/main.js` above all, which is the
  //     only file that reads this identifier.
  //
  //     `readonly` because nothing may assign it: the value is baked into the bundle, and an
  //     assignment would be a syntax-level lie about where it comes from. Note also that the
  //     define is ABSENT in the View Lab (served from its own config, which declares no
  //     `define`) and under `node --test`, which is why every read in the source sits inside a
  //     `typeof` guard — declaring the global here makes that guard invisible to lint, so the
  //     guard is a correctness rule the source must keep rather than a lint requirement.
  {
    files: ['src/**/*.js'],
    languageOptions: {
      globals: { __FABRICATE_BUILD_VERSION__: 'readonly' },
    },
  },

  // 5b. The Scoped Entity Definitions dependency boundary (issue 1358).
  //
  //     `scopedDefinitions.js` is the generic three-layer primitive; `componentScope.js`,
  //     `essenceScope.js` and `toolScope.js` CONFIGURE it with their own section names and
  //     field-level rules. The dependency runs one way only — the three scope modules import the
  //     primitive, never the reverse — because the primitive is what the store, the migration, the
  //     export upcast and the GM screens all have to agree with, and a primitive that reached back
  //     into one entity's rules would make the other two entities' answers depend on it.
  //
  //     A cycle here would also be invisible to `import-x/no-cycle` for as long as the reverse edge
  //     is the only one: an edge that no module completes is not a cycle yet, it is a cycle waiting
  //     for the next caller. So the boundary is stated rather than inferred.
  //
  //     Belt AND braces: `tests/scoped-definitions.test.js` pins the same boundary by PARSING the
  //     file's real import specifiers, because a lint rule is only enforced where lint is run and
  //     the glob patterns below cannot see an indirection through a barrel re-export.
  //
  //     TWO SPELLINGS ARE LISTED PER MODULE, with and without the `.js` extension. Node's ESM
  //     resolver rejects an extensionless relative specifier, but the bundler and the editor do
  //     not, and `no-restricted-imports` matches the SPECIFIER TEXT rather than a resolved path —
  //     so `'./componentScope'` slips a single-spelling pattern entirely.
  //
  //     THIS RULE DOES NOT SEE `import()` AT ALL — not a string-literal one, and not a
  //     template-literal one. That is a limitation of the rule, not of the patterns, so the
  //     DYNAMIC half of this boundary is enforced only by the parsing test, which extracts both
  //     literal forms and additionally fails a computed specifier it cannot read.
  {
    files: ['src/systems/scopedDefinitions.js'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/componentScope.js',
                '**/essenceScope.js',
                '**/toolScope.js',
                '**/componentScope',
                '**/essenceScope',
                '**/toolScope',
              ],
              message:
                'scopedDefinitions.js is the generic primitive: the three scope modules import it, never the reverse.',
            },
          ],
        },
      ],
    },
  },

  // 5c. The domain layer's Foundry boundary (issue 1677). Until this block the only statement of
  //     it was one line of agent prose — `.agents/skills/fabricate-implementer/SKILL.md`, "do not
  //     import Foundry runtime globals such as `game`, `ui`, `Hooks`, or `CONFIG`" — which no gate
  //     read and no reviewer could check without grepping.
  //
  //     Block 5 DECLARES these four as readonly globals across `src/**`, which is what keeps
  //     `no-undef` quiet at the edges that legitimately use them; restricting them per path is a
  //     different question and this is the rule that answers it. Dropping them from
  //     `foundryGlobals` instead would report `no-undef` at `src/main.js`, where the reads are
  //     correct, and that file has already shipped one real `ReferenceError` past every gate.
  {
    files: DOMAIN_LAYER_ROOTS.map((root) => `${root}/**/*.js`),
    rules: { 'no-restricted-globals': ['error', ...DOMAIN_RESTRICTED_GLOBALS] },
  },

  // 5d. The Foundry-free view models under `src/ui/model/` and the presenters under
  //     `src/ui/presenters/` (issues 1664 and 1665). A separate block, not a fifth
  //     `DOMAIN_LAYER_ROOTS` entry: `tests/foundry-global-reads-ratchet.test.js` derives each
  //     root from its first two path segments, so a three-segment root fails it.
  {
    files: ['src/ui/model/**/*.js', 'src/ui/presenters/**/*.js'],
    rules: { 'no-restricted-globals': ['error', ...DOMAIN_RESTRICTED_GLOBALS] },
  },

  // 5d-bis. `src/publishing/` builds a publication in the browser, so it imports no Node built-in
  //     (`node:crypto`, `node:zlib`, `node:fs`): Node tests would pass and the browser build would
  //     fail at run time. A dynamic `import()` is not seen by this rule.
  {
    files: ['src/publishing/**/*.js'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:*', 'crypto', 'fs', 'path', 'zlib', 'buffer', 'stream', 'util'],
              message: 'src/publishing runs in the browser: import no Node built-in.',
            },
          ],
        },
      ],
    },
  },

  // 5e. Fabricate's OWN macro global (issue 2153). `src/main.js` assigns `globalThis.fabricate`
  //     for macros, and module code must not read it back: it carries only the macro API, so a
  //     service read through it is always undefined. Module code reads `game.fabricate`. The bare
  //     spelling is `no-undef` here, since only block 6c declares it.
  {
    files: ['src/**/*.js', 'src/**/*.svelte'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "MemberExpression[object.name='globalThis'][property.name='fabricate']" +
            ':not(AssignmentExpression > MemberExpression.left)',
          message:
            '`globalThis.fabricate` is the macro API, not the module; read `game.fabricate`.',
        },
      ],
    },
  },

  // 5f. The secure-context-only id API (issue 3032): a remote `http://<ip>` client lacks it, so
  //     module code mints through `src/utils/randomId.js`. `no-restricted-properties` leaves 5e's
  //     `no-restricted-syntax` untouched; `tests/random-uuid-lint.test.js` pins both.
  {
    files: ['src/**/*.js', 'src/**/*.svelte'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          property: 'randomUUID',
          message: 'randomUUID needs a secure context; use src/utils/randomId.js',
        },
      ],
    },
  },

  // 6. Node tooling (build/release scripts and root config files). These are
  //    CLI entry points, so process control and console output are expected.
  //
  //    `npm run lint` covers the repository, so a file landing here is linted the
  //    moment it lands. The `files` glob below and the `LINTED_EXTENSIONS` of
  //    `tests/scripts-lint-gate-coverage.test.js` must name the same extensions, which
  //    that test checks by PARSING this glob. `cjs` is listed because this repository
  //    is `"type": "module"`, so `.cjs` is how CommonJS gets written here, and without
  //    this block's Node globals it would fail `no-undef` on `require`.
  {
    files: ['scripts/**/*.{js,mjs,cjs}', '*.config.js', 'eslint.config.js'],
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      'unicorn/no-process-exit': 'off',
      'no-console': 'off',
    },
  },

  // 6a. The repo-root Foundry entry shim, whose unresolved import is the point of the file.
  //
  //     `main.js` dynamically imports `./dist/main.js` inside a try/catch whose catch says "Run
  //     `npm run build`". The target is BUILD OUTPUT: absent in a fresh checkout, absent on the
  //     `lint` CI runner, present on any machine that has built. `import-x/no-unresolved` resolves
  //     against the filesystem, so leaving it armed here makes the gate's verdict depend on
  //     whether the person running it happens to have a `dist/` — green locally, red in CI, for
  //     the same commit. That is exactly how this surfaced: the glob gate passed on a built tree
  //     and failed on the runner (issue #1660).
  //
  //     Scoped to this one file and this one rule rather than left as debt: there is nothing
  //     here to fix. `main.js` is the only
  //     file in the repository that imports build output — asserted by nothing, because the rule
  //     stays armed everywhere else and would report the next one.
  {
    files: ['main.js'],
    rules: { 'import-x/no-unresolved': 'off' },
  },

  // 6b. Harness scripts that ship code INTO a browser page.
  //
  //     A Playwright `page.evaluate(fn)` serialises `fn` and runs it inside Foundry's page, so the
  //     body legitimately references `document`, `HTMLElement`, `game` and friends — none of which
  //     exist in the Node process that wrote them. Without these globals `no-undef` fires on
  //     perfectly correct in-page code, and the only ways to silence it are worse than declaring
  //     them: a file-level disable, or `globalThis.`-qualifying every DOM reference (which changes
  //     what a `page.evaluate` body reads like for no benefit inside a page that always has a DOM).
  //
  //     Scoped to the files that actually do this rather than to `scripts/**`: over-declaring
  //     browser globals across the whole harness would hide a real `document` typo in Node code.
  //     That scoping is why this list must GROW when a new in-page script lands — a missing entry
  //     is a false `no-undef`, and the tempting fix for one is to baseline the rule away.
  {
    files: [
      'scripts/lib/foundryBrowserBoot.js',
      'scripts/lib/foundryReadyWorld.js',
      'scripts/foundry-version-assert.mjs',
      // The Roll terms recorder (issue 2007): one `page.evaluate` body reading `foundry.dice`.
      'scripts/foundry-roll-terms-record.mjs',
      // The Checks Studio parity extractor (issue 1096): its whole measurement pass is one
      // `page.evaluate` body reading `getComputedStyle` inside the prototype's page.
      'scripts/checks-studio-parity-extract.mjs',
      // The Foundry perf profile (issue 1073): its scenarios and its seeding are almost entirely
      // `page.evaluate` bodies driving `game`, `Actor` and the rendered DOM.
      'scripts/lib/foundryPerfScenarios.js',
      'scripts/foundry-perf-run.mjs',
      // The Primitive Lab smoke and parity oracle (issue 1487): readiness waits and DOM reads.
      'scripts/primitive-lab-smoke.mjs',
      'scripts/primitive-lab-parity.mjs',
      // Their shared page reads, and the library capture's element resolution (issue 2413).
      'scripts/lib/primitiveLabBrowser.js',
      'scripts/lib/primitiveLabCapture.js',
      // The smoke walk's page primitives and its scenario modules (issue #1692), which is where
      // those bodies now live. The rest of `scripts/foundry-smoke/` — the profile, the context, the
      // registry, the loop and the cleanup — is deliberately excluded: it holds no in-page body.
      'scripts/foundry-smoke/pageOps/*.mjs',
      'scripts/foundry-smoke/scenarios/*.mjs',
      // The world lifecycle (issue 2720): Setup, world creation and join are driven by page bodies.
      'scripts/foundry-smoke/worldLifecycle.mjs',
      // The parity capture (issue 3187): its seed and row drivers are `page.evaluate` bodies.
      'scripts/foundry-smoke/parity/*.mjs',
      // Not a `page.evaluate` user: a GM world script, pasted into Foundry and run there, so the
      // whole file is in-page code rather than a body inside it. Same globals, same reason.
      'scripts/foundry/create-mythwright-dnd5e.js',
      // The operations check's page bodies: sessions, world preparation, server reads, scenarios.
      'scripts/lib/foundrySessions.js',
      'scripts/foundry-operations/serverReads.mjs',
      'scripts/foundry-operations/harness.mjs',
      'scripts/foundry-operations/worldModules.mjs',
      'scripts/foundry-operations/scenarios/*.mjs',
      'tests/foundry-operations/fixture-module/*.mjs',
    ],
    languageOptions: {
      globals: { ...globals.browser, ...foundryGlobals },
    },
  },

  // 6c. Documentation macros. `examples/macros/*.js` are pasted into Foundry's macro editor and
  //     run inside its page, so they legitimately reach `game`, `ui` and the DOM — 94 `no-undef`
  //     reports before this block, from nothing but Foundry and browser names. They are shipped
  //     documentation rather than module source, so they get the globals and nothing else.
  {
    files: ['examples/**/*.js'],
    languageOptions: {
      // Fabricate's own macro global, assigned at `src/main.js`, which a macro calls bare.
      globals: { ...globals.browser, ...foundryGlobals, fabricate: 'readonly' },
    },
  },

  // 7. Tests run under `node --test` with a happy-dom DOM, and dynamically
  //    import shipped code — so they see both Node and browser globals. Relax
  //    the rules that punish test ergonomics.
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser, ...foundryGlobals },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'unicorn/no-useless-undefined': 'off',
      'unicorn/consistent-function-scoping': 'off',
      // Test fixtures build DOM imperatively and invoke handlers directly (e.g.
      // `el.oninput = fn; …; el.oninput(evt)`). The unicorn DOM-modernisation
      // rules rewrite these into forms that change fixture behaviour (handlers
      // no longer directly callable, `CSS.escape` which happy-dom lacks, etc.),
      // so they are off for tests — they carry no value in throwaway fixtures.
      'unicorn/prefer-add-event-listener': 'off',
      'unicorn/no-incorrect-query-selector': 'off',
      'unicorn/better-dom-traversing': 'off',
      'unicorn/prefer-dom-node-append': 'off',
      'unicorn/dom-node-dataset': 'off',
      'unicorn/require-css-escape': 'off',
      'unicorn/no-this-assignment': 'off',
      'unicorn/no-object-as-default-parameter': 'off',
      // Test mocks are often static-only classes passed where production code
      // expects a constructor (`typeof X === 'function'`); converting them to
      // plain objects breaks those `typeof`/`new` call sites.
      'unicorn/no-static-only-class': 'off',
      // `node:assert` serialises a failing DOM node to build its diff, and a mounted element's
      // circular tree exhausts the heap. Compare focus by identity: `assert.ok(a === b, why)`.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.object.name='assert']" +
            '[callee.property.name=/^(equal|strictEqual|deepEqual|deepStrictEqual|notEqual|notStrictEqual)$/]' +
            " > MemberExpression.arguments[property.name='activeElement']",
          message:
            'Do not hand a DOM node to an equality assertion: a failure walks the element tree ' +
            'until the heap dies. Use `assert.ok(document.activeElement === node, why)`.',
        },
        // happy-dom: a failing `assert.equal(el, null)` never returns (the diff walks a ~117k
        // character inspect string), so a regression surfaces as `# cancelled`, not `# fail`.
        // No sites remain; the base-count lint gate keeps the count at zero.
        {
          selector:
            "CallExpression[callee.object.name='assert']" +
            '[callee.property.name=/^(equal|strictEqual|notEqual|notStrictEqual)$/]' +
            ":has(> Literal.arguments[raw='null'])" +
            ':has(> :matches(CallExpression[callee.property.name=/^(querySelector|getElementById|closest)$/],' +
            ' ChainExpression[expression.callee.property.name=/^(querySelector|getElementById|closest)$/]).arguments)',
          message:
            'Do not compare a DOM query result to null with `assert.equal`: a failure hangs ' +
            'instead of failing. Use `assert.ok(el === null, why)` or `assert.ok(el !== null, why)`.',
        },
      ],
    },
  },

  // 8. Svelte components (Svelte 5 runes). This block IS gated, twice over as of
  //    issue 1660: `npm run lint` lints `.`, and `**/*.svelte` below is what
  //    makes ESLint SELECT that extension at all during directory expansion — a
  //    `.js`/`.mjs`/`.cjs` file is selected by default, a `.svelte` one only
  //    because some block names it here. Remove this `files` pattern and 329
  //    components leave the gate in silence, which is why
  //    `tests/lint-coverage.test.js` probes a real component directory for it.
  //
  //    `npm run lint:svelte` runs the same rules over `src/**/*.svelte` as its own
  //    step of the required `lint` CI job. It is a strict subset of `lint` now and
  //    therefore duplicated work; it is kept because it is the focused command to
  //    run while working on a component, and because its findings are attributable
  //    to one step rather than to a repository-wide sweep. The base comparison
  //    counts warnings too, which matters because `svelte.configs.recommended`
  //    ships two WARN-level rules (`svelte/no-at-debug-tags`, `svelte/no-inspect`):
  //    a new `{@debug}` tag or `$inspect()` call fails rather than printing.
  //
  //    `svelte/no-unused-svelte-ignore` (from the recommended set) makes the
  //    gate bidirectional: a `svelte-ignore` comment that no longer suppresses
  //    anything is itself a failure, so suppressions must be removed once they
  //    stop being needed.
  //
  //    A finding has three legitimate dispositions — fix the code, tune the
  //    config here, or suppress with a stated rationale. Suppressions use
  //    `eslint-disable-next-line` only (never a file-level disable) and carry a
  //    one-line rationale; markup sites need the HTML-comment form
  //    `<!-- eslint-disable-next-line <rule> -->`, since a `//` in markup
  //    renders as literal on-screen text.
  //
  //    Note this gate covers the script and markup of a component only. Prettier
  //    now formats `.svelte` too — `prettier-plugin-svelte` is registered in
  //    `.prettierrc.json` and `format:check` covers `src/**/*.svelte`. Svelte
  //    COMPILER warnings are gated separately as of issue 924 — `onwarn` in
  //    `svelte.config.js` fails `npm run build`, and `npm run lint:svelte:warnings`
  //    sweeps every component graph-independently as its own step of this same CI
  //    job — so a11y and `css_unused_selector` findings are ESLint's business no
  //    more than they were, but they no longer pass unnoticed either. Stylelint
  //    (scoped `<style>` blocks) still excludes `.svelte`.
  ...svelte.configs.recommended.map((config) => ({
    ...config,
    files: ['**/*.svelte'],
  })),

  {
    files: ['**/*.svelte'],
    // LOAD-BEARING, and pinned rather than left to ESLint's default. The ~42
    // `eslint-disable-next-line` directives in these components are position-
    // sensitive: they sit on the line above the code they suppress, and a
    // reformat (Prettier now owns `.svelte` layout) moves lines. That is safe
    // only because BOTH failure shapes are caught. If a directive slips off its
    // violation, the violation resurfaces as an unsuppressed error. If it lands
    // somewhere suppressing nothing, this option reports it AS AN ERROR and the
    // job exits 1 on its own — at `'error'` the reporting does not go through
    // `--max-warnings=0`, unlike ESLint's `'warn'` default. Leaving the second
    // half to that implicit default would let an unrelated config change silently
    // drop it with no test announcing the loss.
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    languageOptions: {
      globals: { ...globals.browser, ...foundryGlobals },
    },
    rules: {
      'no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'all',
          caughtErrorsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
    },
  },

  // 9. Prettier compatibility — disables formatting rules Prettier owns. LAST.
  prettier,
];
