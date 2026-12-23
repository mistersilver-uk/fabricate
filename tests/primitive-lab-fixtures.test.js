/**
 * The Primitive Lab's fixture gate: a fixture is a call site that authors no word. Its
 * template renders the row's component with the row's props, shipped primitives and snippet wiring
 * only, with no style or class of its own; every string it hands a component comes from the row, its
 * imports are the closed list, an `act` drives no event itself and comes with its `reached`, and it
 * compiles with no warning. A shipped primitive is a component under `src/ui/svelte/components/` or
 * a composition the manifest lists under `designSystemPrimitives`. Each rule runs over the real
 * fixtures and a synthetic source breaking it.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { compile, parse } from 'svelte/compiler';

import { catalogueEntries } from '../scripts/lib/primitiveLabSmoke.js';

import {
  COMPONENT_DIRECTORY,
  FIXTURE_PROBLEM_CODES as CODES,
  describeFixtureProblem,
  fixtureProblems,
  importsOf,
  moduleExports,
  shippedPrimitiveTest,
} from './helpers/primitiveLabFixtureLint.js';
import { declaredPropNames } from './helpers/sveltePropsDeclaration.js';

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE_DIRECTORY = 'tests/view-lab/primitives/fixtures';

const MANIFEST = JSON.parse(
  readFileSync(path.join(REPO_ROOT, 'scripts/lib/designSystemPrimitives.json'), 'utf8')
);
const MANIFEST_COMPOSITIONS = new Set(
  MANIFEST.designSystemPrimitives
    .map((entry) => entry.path)
    .filter((entryPath) => entryPath.endsWith('.svelte'))
);
const isShipped = shippedPrimitiveTest(MANIFEST);

/** Component prop names, read once per path; null when the file is absent or declares none. */
const declaredCache = new Map();
function declaredFor(componentPath) {
  if (!declaredCache.has(componentPath)) {
    const absolute = path.join(REPO_ROOT, componentPath);
    let declared = null;
    try {
      if (existsSync(absolute)) declared = declaredPropNames(readFileSync(absolute, 'utf8'));
    } catch {
      declared = null;
    }
    declaredCache.set(componentPath, declared);
  }
  return declaredCache.get(componentPath);
}

const CATALOGUE = catalogueEntries(REPO_ROOT);
const FIXTURE_ROWS = CATALOGUE.map((entry) => entry.row).filter((row) => row.fixture !== undefined);
const FIXTURES = readdirSync(path.join(REPO_ROOT, FIXTURE_DIRECTORY))
  .filter((name) => name.endsWith('.svelte'))
  .map((name) => {
    const file = `${FIXTURE_DIRECTORY}/${name}`;
    const fixture = name.replace(/\.svelte$/, '');
    return {
      file,
      fixture,
      source: readFileSync(path.join(REPO_ROOT, file), 'utf8'),
      rows: FIXTURE_ROWS.filter((row) => row.fixture === fixture),
    };
  });

test('the fixture corpus is alive', () => {
  assert.ok(FIXTURES.length > 0, 'no fixture file, so every rule below has no domain');
  assert.ok(FIXTURE_ROWS.length > 0, 'no catalogue row names a fixture');
  const acting = FIXTURES.filter(({ source }) =>
    moduleExports(parse(source, { modern: true })).includes('act')
  );
  assert.ok(acting.length > 0, 'no fixture exports `act`, so the act rules have no real domain');
  const composing = FIXTURES.filter(({ file, source }) =>
    importsOf(parse(source, { modern: true }), file).some(
      ({ resolved }) =>
        MANIFEST_COMPOSITIONS.has(resolved) && !resolved.startsWith(COMPONENT_DIRECTORY)
    )
  );
  assert.ok(
    composing.map(({ fixture }) => fixture).includes('BulkEditPanelStatus'),
    'no fixture composes a manifest-listed composition, so that allowance has no real domain'
  );
});

/** The fixture files no catalogue row names. */
const orphansOf = (fixtures) =>
  fixtures.filter(({ rows }) => rows.length === 0).map(({ file }) => file);

/** A source's compiler warnings, one `code: message` each. */
function warningsOf(source, file) {
  const { warnings } = compile(source, { filename: file, generate: 'client' });
  return warnings.map((warning) => `${warning.code}: ${warning.message}`);
}

test('every fixture is named by a catalogue row', () => {
  assert.deepEqual(orphansOf(FIXTURES), [], 'a fixture no row names is code the lab never runs');
});

test('every notice row that passes an action names the fixture that gives it a handler', () => {
  const rows = CATALOGUE.map((entry) => entry.row).filter(
    (row) => row.path.endsWith('/Notice.svelte') && row.props?.action
  );
  assert.equal(
    rows.length,
    5,
    'the five notice rows that draw an action, one beside a second and one unavailable'
  );
  assert.deepEqual(
    rows.map((row) => row.fixture),
    ['NoticeAction', 'NoticeAction', 'NoticeAction', 'NoticeAction', 'NoticeAction'],
    'a row that passes a label alone draws no button, so its frame loses the control unseen'
  );
});

test('the popover-shipped TintPicker row opts in to the free-hex field its library specimen draws', () => {
  const popover = CATALOGUE.map((entry) => entry.row).filter(
    (row) =>
      row.path === 'src/ui/svelte/components/TintPicker.svelte' &&
      String(row.cap ?? '').startsWith('popover')
  );
  assert.equal(popover.length, 1, 'one popover-shipped row');
  assert.equal(
    popover[0].props?.allowCustom,
    true,
    'the Lab must draw the hex field the library popover draws'
  );
});

test('every fixture is a call site that authors no word', () => {
  for (const { file, source, rows } of FIXTURES) {
    const problems = fixtureProblems(source, { file, rows, propsOf: declaredFor, isShipped });
    assert.deepEqual(problems, [], `${file}: ${problems.map(describeFixtureProblem).join('; ')}`);
  }
});

test('every fixture compiles with no warning', () => {
  for (const { file, source } of FIXTURES) {
    assert.deepEqual(
      warningsOf(source, file),
      [],
      `${file}: \`lint:svelte:warnings\` walks src only, so this is the fixture's warning gate`
    );
  }
});

/** A synthetic fixture: the template and scripts given, standing up a removable chip. */
function synthetic({
  instance = '',
  module = '',
  declares = '',
  template = '<Specimen {...props} onRemove={remove} />',
}) {
  return (
    (module ? `<script module>\n${module}\n</script>\n` : '') +
    `<script>\n  let { component: Specimen, props = {}, children, typed = ''${declares} } = $props();\n  function remove() {}\n${instance}\n</script>\n\n${template}\n`
  );
}

const CHIP = { path: 'src/ui/svelte/components/Chip.svelte' };
const BULK_EDIT_SECTION = 'src/ui/svelte/apps/manager/BulkEditSection.svelte';
const SYNTHETIC_FILE = `${FIXTURE_DIRECTORY}/Synthetic.svelte`;

/** The records a synthetic fixture yields beside the words its own `typed = ''` default does not author. */
function problemsOf(parts, rows = [CHIP]) {
  const context = { file: SYNTHETIC_FILE, rows, propsOf: declaredFor, isShipped };
  return fixtureProblems(synthetic(parts), context);
}

test('a well-formed synthetic fixture passes, so each control below fails on its own defect', () => {
  assert.deepEqual(problemsOf({}), []);
  assert.deepEqual(
    problemsOf(
      { template: '<Specimen {...props} onRemove={remove}>{@render children?.()}</Specimen>' },
      [{ ...CHIP, content: ['Perception'] }]
    ),
    []
  );
});

test('a word in the template, an attribute or an expression is refused', () => {
  const cases = [
    '<Specimen {...props} onRemove={remove}>Remove</Specimen>',
    "<Specimen {...props} onRemove={remove}>{'Remove'}</Specimen>",
    '<Specimen {...props} onRemove={remove} aria-label="Remove" />',
    "<Specimen {...props} onRemove={remove} aria-label={'Remove'} />",
    '<Specimen {...props} onRemove={remove} aria-label={`Remove ${typed}`} />',
  ];
  for (const template of cases) {
    assert.ok(
      problemsOf({ template }).some(
        (problem) => problem.code === CODES.WORD_AUTHORED && problem.word === 'Remove'
      ),
      template
    );
  }
  assert.ok(
    problemsOf({
      template: '<Specimen {...props} onRemove={remove} tone="danger" data-hook="x" />',
    }).every((problem) => problem.code !== CODES.WORD_AUTHORED),
    'a value attribute selects rather than says'
  );
});

test('a module script may query with literals and may not type one', () => {
  const querying =
    'export function reached(root) { return Boolean(root.querySelector(\'[role="option"]\')); }';
  assert.deepEqual(problemsOf({ module: querying }), []);
  const typing = `import { type } from '../fixtureActs.js';\nexport async function act(root) { await type(root.querySelector('input'), 'smith'); }\n${querying}`;
  assert.deepEqual(problemsOf({ module: typing }), [{ code: CODES.WORD_AUTHORED, word: 'smith' }]);
});

test('an import outside the closed list is refused', () => {
  const instance = "  import { localize } from '../../../../src/ui/svelte/util/foundryBridge.js';";
  assert.deepEqual(problemsOf({ instance }), refusedImport('src/ui/svelte/util/foundryBridge.js'));
});

/** A synthetic fixture importing `local` from `src/ui/svelte/apps/<target>`. */
const importingApp = (local, target) =>
  `  import ${local} from '../../../../src/ui/svelte/apps/${target}';`;

const refusedImport = (resolved) => [{ code: CODES.IMPORT_OUTSIDE_CLOSED_LIST, resolved }];
const refusedApp = (target) => refusedImport(`src/ui/svelte/apps/${target}`);

test('a `notAPrimitive` composition is refused', () => {
  const target = 'manager/SystemOverviewView.svelte';
  assert.deepEqual(problemsOf({ instance: importingApp('Part', target) }), refusedApp(target));
});

test('a `notAPrimitive` component is refused', () => {
  const instance =
    "  import Part from '../../../../src/ui/svelte/components/RangeBarMarker.svelte';";
  assert.deepEqual(
    problemsOf({ instance }),
    refusedImport('src/ui/svelte/components/RangeBarMarker.svelte')
  );
});

test('a component the library names only in prose is refused', () => {
  const target = 'journal/RunDetail.svelte';
  assert.deepEqual(problemsOf({ instance: importingApp('Part', target) }), refusedApp(target));
});

test('a manifest-listed composition may be composed, passed only what it declares', () => {
  const instance = importingApp('BulkEditSection', 'manager/BulkEditSection.svelte');
  const composed = (attribute) =>
    problemsOf({
      instance,
      template: [
        '<Specimen {...props} onRemove={remove} />',
        `<BulkEditSection ${attribute} />`,
      ].join('\n'),
    });
  assert.deepEqual(composed('label={typed}'), []);
  assert.deepEqual(composed('x={typed}'), [
    {
      code: CODES.PRIMITIVE_PROP_UNDECLARED,
      element: 'BulkEditSection',
      name: 'x',
      path: BULK_EDIT_SECTION,
    },
  ]);
});

test('a raw element, or a context class around the alias, is refused', () => {
  const template =
    '<div class="manager-body is-rail-collapsed"><Specimen {...props} onRemove={remove} /></div>';
  assert.deepEqual(problemsOf({ template }), [
    { code: CODES.RAW_ELEMENT, element: 'div' },
    { code: CODES.PRESENTATION_AUTHORED, element: 'div', name: 'class' },
  ]);
});

test('the alias must be rendered, with the row’s props', () => {
  assert.ok(
    problemsOf({ template: '' }).some((problem) => problem.code === CODES.COMPONENT_NOT_RENDERED)
  );
  assert.deepEqual(problemsOf({ template: '<Specimen onRemove={remove} />' }), [
    { code: CODES.ALIAS_PROPS_NOT_SPREAD, element: 'Specimen' },
  ]);
});

test('an attribute the component or a composed primitive does not declare is refused', () => {
  const stageNav = { path: 'src/ui/svelte/components/StageNav.svelte' };
  assert.deepEqual(
    problemsOf({ template: '<Specimen {...props} onDelete={remove} />' }, [stageNav]),
    [{ code: CODES.ALIAS_PROP_UNDECLARED, name: 'onDelete', path: stageNav.path }]
  );
  const instance =
    "  import Medallion from '../../../../src/ui/svelte/components/Medallion.svelte';";
  const template = '<Specimen {...props} onRemove={remove} />\n<Medallion onRemove={remove} />';
  assert.deepEqual(problemsOf({ instance, template }), [
    {
      code: CODES.PRIMITIVE_PROP_UNDECLARED,
      element: 'Medallion',
      name: 'onRemove',
      path: 'src/ui/svelte/components/Medallion.svelte',
    },
  ]);
});

test('a row with `content` needs a fixture that renders `children`', () => {
  assert.deepEqual(problemsOf({}, [{ ...CHIP, content: ['Perception'] }]), [
    { code: CODES.CONTENT_NOT_RENDERED },
  ]);
});

test('`...rest` does not admit `children` a component does not declare', () => {
  const logList = { path: 'src/ui/svelte/components/LogList.svelte', content: ['Perception'] };
  const template = '<Specimen {...props} onRemove={remove}>{@render children?.()}</Specimen>';
  assert.deepEqual(problemsOf({ template }, [logList]), [
    { code: CODES.ALIAS_PROP_UNDECLARED, name: 'children', path: logList.path },
  ]);
});

test('an `act` with no `reached`, and an undeclared `data` key, are refused', () => {
  const module = 'export async function act() {}';
  assert.deepEqual(problemsOf({ module }), [{ code: CODES.ACT_WITHOUT_REACHED }]);
  assert.deepEqual(problemsOf({}, [{ ...CHIP, data: { typed: 'smith', items: [] } }]), [
    { code: CODES.DATA_KEY_UNDECLARED, key: 'items' },
  ]);
});

test('an unnamed fixture is an orphan, and a warning a source compiles with is read', () => {
  const named = { file: 'a.svelte', rows: [CHIP] };
  assert.deepEqual(orphansOf([named, { file: SYNTHETIC_FILE, rows: [] }]), [SYNTHETIC_FILE]);
  const warned = warningsOf(synthetic({ template: '<img src="x.webp" />' }), SYNTHETIC_FILE);
  assert.ok(
    warned.some((warning) => warning.startsWith('a11y_missing_attribute')),
    warned.join('\n')
  );
});

test('a <style> block, an {@html} tag, and a class or style the fixture authors are refused', () => {
  const style = '<Specimen {...props} onRemove={remove} />\n<style>\n  .x { margin: 0; }\n</style>';
  assert.deepEqual(problemsOf({ template: style }), [{ code: CODES.STYLE_BLOCK }]);
  assert.deepEqual(
    problemsOf({ template: '<Specimen {...props} onRemove={remove}>{@html typed}</Specimen>' }),
    [{ code: CODES.HTML_TAG }]
  );
  const withAttribute = (attribute) =>
    ['<Specimen {...props} onRemove={remove}', attribute, '/>'].join(' ');
  const authored = [
    ['class="is-rail-collapsed"', 'class'],
    ['class="pick {typed}"', 'class'],
    ["style={'margin: 0'}", 'style'],
    ['style:margin={typed}', 'style:margin'],
    ['class:is-open={typed}', 'class:is-open'],
    ['rowClass="is-open"', 'rowClass'],
    ["wellStyle={'margin: 0'}", 'wellStyle'],
  ];
  for (const [attribute, name] of authored) {
    const template = withAttribute(attribute);
    assert.ok(
      problemsOf({ template }).some(
        (problem) =>
          problem.code === CODES.PRESENTATION_AUTHORED &&
          problem.element === 'Specimen' &&
          problem.name === name
      ),
      template
    );
  }
  for (const attribute of [
    'class={props.class}',
    'class={typed}',
    'style={props.style}',
    'wellStyle={props.wellStyle}',
  ]) {
    const template = withAttribute(attribute);
    assert.deepEqual(problemsOf({ template }), [], `${attribute} reads the row`);
  }
});

test('an act that calls an element event method itself is refused', () => {
  for (const method of ['focus', 'blur', 'click', 'dispatchEvent']) {
    const module = `export async function act(root) { root.querySelector('input').${method}(); }\nexport function reached() { return true; }`;
    assert.deepEqual(problemsOf({ module }), [{ code: CODES.EVENT_METHOD_CALLED, method }]);
  }
});

test('a row snippet needs a fixture that declares it and passes it on', () => {
  const listRow = { path: 'src/ui/svelte/components/ListRow.svelte', snippets: { meta: [] } };
  const template = '<Specimen {...props} />';
  const refused = [{ code: CODES.ROW_SNIPPET_NOT_PASSED_ON, name: 'meta' }];
  assert.deepEqual(problemsOf({ template }, [listRow]), refused);
  assert.deepEqual(problemsOf({ declares: ', meta', template }, [listRow]), refused);
  assert.deepEqual(
    problemsOf({ declares: ', meta', template: '<Specimen {...props} {meta} />' }, [listRow]),
    []
  );
});

test('a snippet the fixture declares and never passes on is refused', () => {
  const declaring = (alias) =>
    problemsOf({ template: ['{#snippet action()}{/snippet}', alias].join('\n') });
  assert.deepEqual(declaring('<Specimen {...props} onRemove={remove} />'), [
    { code: CODES.DECLARED_SNIPPET_NOT_PASSED_ON, name: 'action' },
  ]);
  for (const handed of ['{action}', 'action={typed ? action : undefined}']) {
    assert.deepEqual(declaring(['<Specimen {...props}', handed, '/>'].join(' ')), [], handed);
  }
  assert.deepEqual(declaring('<Specimen {...props} action={action && typed} />'), [
    { code: CODES.DECLARED_SNIPPET_NOT_PASSED_ON, name: 'action' },
  ]);
});
