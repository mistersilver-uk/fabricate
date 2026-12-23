/**
 * The published `EditorValidationSurface` on Fabricate's real Svelte runtime, through a fresh seam
 * registered with the adapter's own table, with no localizer: the verdict, the tiles its `counts`
 * report, each group's rows ranked by status, the members the seam drops from a group and a row,
 * the View button whose press calls `onSelectIssue` with the row's route and address, the names
 * that button takes, the companion's copy drawn in place of Fabricate's English, and the Fabricate
 * window root it requires. Fabricate's English is read from its own lang file, never spelled here.
 * Limit: happy-dom lays out nothing and presses no button on a synthetic Enter or Space, so a press
 * is a `click`; the surface's look is the View Lab's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { englishOf } from '../helpers/manager/managerLocalization.js';
import { recorder } from '../helpers/publishedComponentFakes.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  companionTarget,
  fabricateTarget,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { shownText } from '../helpers/validationSurfaceReadings.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const VALIDATION = 'FABRICATE.Admin.Manager.Validation.';
/** Fabricate's English for a validation key, filled from `data`. */
const english = (name, data = {}) => englishOf(`${VALIDATION}${name}`, data);
const REFUSAL = 'Fabricate | published components: ';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-published-validation-surface-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let escaped;
let targets;
let stopRecording;

const ui = () =>
  shippedSeam({
    ...seamParts,
    report: (...args) => {
      reports.push(args);
    },
  });

before(async () => {
  await harness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components };
  stopRecording = recordEscapes((error) => {
    escaped.push(error);
  });
});

after(() => {
  stopRecording();
  return harness.teardown();
});

beforeEach(() => {
  reports = [];
  escaped = [];
  targets = [];
});

afterEach(() => {
  for (const shell of targets) shell.remove();
  assert.deepEqual(reports, [], 'the seam reported nothing');
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
});

const PASS = Object.freeze({ status: 'pass', subject: 'Every input resolves' });
const WARN = Object.freeze({
  status: 'warn',
  subject: 'Slag has no use',
  text: 'Nothing consumes it.',
  target: 'outputs',
});
const BLOCK = Object.freeze({
  status: 'block',
  subject: 'Iron has no source',
  text: 'No region gathers it.',
  target: 'inputs',
  address: 'iron',
});

/** One group over `rows`, in the order given. */
const group = (rows, id = 'reagents') => ({ id, icon: 'fas fa-flask', label: 'Reagents', rows });

/** A surface mounted with `props` over one group, its selections recorded. */
function mountSurface(props = {}, target = fabricateTarget(targets)) {
  const select = recorder();
  const all = {
    summary: { status: 'block', title: 'Blocked', sub: 'One input has no source.' },
    counts: { passing: 1, warnings: 1, blocking: 1 },
    groups: [group([PASS, WARN, BLOCK])],
    onSelectIssue: select.record,
    ...props,
  };
  const handle = ui().mount('EditorValidationSurface', { target, props: all });
  return { target, handle, props: all, calls: select.calls };
}

const rowsOf = (target) => [...target.querySelectorAll('.manager-recipe-val-row')];
const subjectsOf = (target) =>
  rowsOf(target).map((row) => row.querySelector('.manager-recipe-val-title').textContent);
const viewsOf = (target) => [...target.querySelectorAll('.manager-recipe-val-view')];

describe('the published EditorValidationSurface', () => {
  it('describes the ten keys its manifest entry publishes, at the fabricate root', () => {
    const described = ui().describe('EditorValidationSurface');
    assert.deepEqual(Object.keys(described.props), [
      'title',
      'intro',
      'summary',
      'counts',
      'countLabels',
      'groups',
      'statusLabels',
      'verbLabels',
      'issuesFirst',
      'onSelectIssue',
    ]);
    assert.deepEqual(described.props.onSelectIssue, { kind: 'callback', required: false });
    assert.equal(described.root, 'fabricate');
    assert.equal(described.overlays, false);
  });

  it('draws the verdict, one tile for each count reported, and each group’s rows', async () => {
    const { target, handle } = mountSurface({ counts: { warnings: 2, blocking: 0 } });
    await settle();
    const verdict = target.querySelector('.manager-recipe-rail-summary');
    assert.ok(verdict.classList.contains('is-block'));
    assert.equal(
      verdict.querySelector('.manager-recipe-rail-summary-title').textContent,
      'Blocked'
    );
    const tiles = [...target.querySelectorAll('[data-editor-validation-count]')];
    assert.deepEqual(
      tiles.map((tile) => [tile.dataset.editorValidationCount, tile.textContent]),
      [
        ['warnings', '2'],
        ['blocking', '0'],
      ],
      'only the counts reported, in their order, a falsy one as 0'
    );
    assert.equal(target.querySelectorAll('[data-validation-group="reagents"]').length, 1);
    handle.destroy();
  });

  it('ranks blocking rows first and keeps the rest in the order passed, warnings above passes under issuesFirst', async () => {
    const plain = mountSurface();
    await settle();
    assert.deepEqual(
      subjectsOf(plain.target),
      [BLOCK, PASS, WARN].map(({ subject }) => subject)
    );
    plain.handle.destroy();
    const ranked = mountSurface({ issuesFirst: true });
    await settle();
    assert.deepEqual(
      subjectsOf(ranked.target),
      [BLOCK, WARN, PASS].map(({ subject }) => subject)
    );
    ranked.handle.destroy();
  });

  it('draws a row’s text beneath its subject only where it has some, and a View only where it routes', async () => {
    const { target, handle } = mountSurface();
    await settle();
    const [block, pass, warn] = rowsOf(target);
    assert.equal(block.querySelector('.manager-recipe-val-detail').textContent, BLOCK.text);
    assert.ok(pass.querySelector('.manager-recipe-val-detail') === null, 'none drawn');
    assert.ok(block.querySelector('.manager-recipe-val-view'), 'a target and an address');
    assert.ok(warn.querySelector('.manager-recipe-val-view'), 'a target alone');
    assert.ok(pass.querySelector('.manager-recipe-val-view') === null, 'neither');
    handle.destroy();
  });

  it('drops a group’s and a row’s dataAttrs and every member it does not publish, leaving the companion’s objects unchanged', async () => {
    const row = {
      ...BLOCK,
      id: 'row-id',
      dataAttrs: { 'data-acme-row': 'x', class: 'loud' },
      action: { labelKey: 'ACME.Fix', descriptionKey: 'ACME.FixWhy' },
      title: 'An aliased subject',
      detail: 'An aliased text',
      focusTarget: 'aliased-address',
      recordId: 'aliased-record',
    };
    const owned = { ...group([row]), dataAttrs: { 'data-acme-group': 'y' } };
    const before = structuredClone(owned);
    const { target, handle, calls } = mountSurface({ groups: [owned] });
    await settle();
    assert.ok(
      target.querySelector('[data-acme-row], [data-acme-group], .loud') === null,
      'none drawn'
    );
    assert.ok(target.querySelector('[data-check="row-id"]') === null, 'no row id hook');
    assert.ok(target.querySelector('[data-validation-row-action]') === null, 'no row action');
    assert.deepEqual(subjectsOf(target), [BLOCK.subject]);
    viewsOf(target)[0].click();
    await settle();
    assert.deepEqual(calls, [[BLOCK.target, BLOCK.address]], 'the published address alone');
    assert.deepEqual(owned, before, 'the companion’s objects are unchanged');
    handle.destroy();
  });
});

describe('the published EditorValidationSurface callbacks', () => {
  it('calls onSelectIssue once with the row’s target and address on a press of its View', async () => {
    const { target, handle, calls } = mountSurface();
    await settle();
    const [block] = viewsOf(target);
    assert.equal(block.tagName, 'BUTTON');
    assert.equal(block.getAttribute('type'), 'button');
    block.click();
    await settle();
    assert.deepEqual(calls, [[BLOCK.target, BLOCK.address]]);
    assert.equal(calls[0].length, 2, 'two arguments');
    handle.destroy();
  });

  it('hands back undefined for the address of a row that holds none, and an address alone', async () => {
    const lone = { status: 'warn', subject: 'An address alone', address: 'coal' };
    const { target, handle, calls } = mountSurface({ groups: [group([WARN, lone])] });
    await settle();
    for (const view of viewsOf(target)) view.click();
    await settle();
    assert.deepEqual(calls, [
      [WARN.target, undefined],
      [undefined, lone.address],
    ]);
    handle.destroy();
  });

  it('calls nothing on mount, update or destroy, and nothing past destroy', async () => {
    const { target, handle, props, calls } = mountSurface();
    await settle();
    const [view] = viewsOf(target);
    assert.equal(handle.update({ ...props, issuesFirst: true }), true);
    await settle();
    handle.destroy();
    view.click();
    await settle();
    assert.deepEqual(calls, []);
  });

  it('draws the View and does nothing on a press without onSelectIssue', async () => {
    const { target, handle } = mountSurface({ onSelectIssue: undefined });
    await settle();
    viewsOf(target)[0].click();
    await settle();
    assert.equal(viewsOf(target).length, 2);
    handle.destroy();
  });

  it('leaves every key to the platform: the View takes no keydown of its own', async () => {
    const { target, handle, calls } = mountSurface();
    await settle();
    const [view] = viewsOf(target);
    view.focus();
    for (const key of ['Enter', ' ', 'Escape', 'ArrowDown']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      view.dispatchEvent(event);
      assert.ok(!event.defaultPrevented, key);
    }
    assert.deepEqual(calls, []);
    handle.destroy();
  });
});

describe('the published EditorValidationSurface names', () => {
  it('names each View by Fabricate’s English verb and template, its visible text the verb alone', async () => {
    const { target, handle } = mountSurface();
    await settle();
    const [view] = viewsOf(target);
    const verb = english('View');
    assert.equal(shownText(view), verb);
    assert.equal(
      view.getAttribute('aria-label'),
      english('ViewNamed', { action: verb, subject: BLOCK.subject })
    );
    assert.ok(view.getAttribute('aria-label').includes(shownText(view)), 'the name holds the verb');
    handle.destroy();
  });

  it('draws the companion’s verbLabels, a row’s own viewLabel, and the template filled with both', async () => {
    const verbLabels = { view: 'Voir', viewNamed: '{action} — {subject}' };
    const own = { ...WARN, viewLabel: 'Corriger' };
    const { target, handle } = mountSurface({ verbLabels, groups: [group([BLOCK, own])] });
    await settle();
    const [block, warn] = viewsOf(target);
    assert.equal(shownText(block), 'Voir');
    assert.equal(block.getAttribute('aria-label'), `Voir — ${BLOCK.subject}`);
    assert.equal(shownText(warn), 'Corriger');
    assert.equal(warn.getAttribute('aria-label'), `Corriger — ${WARN.subject}`);
    handle.destroy();
  });

  it('reads a row status that is not one of the three as a pass, writing no class of its own', async () => {
    const odd = { ...WARN, status: 'warn is-invalid acme-x' };
    const proto = { ...BLOCK, status: 'constructor' };
    const { target, handle } = mountSurface({ groups: [group([odd, proto])] });
    await settle();
    for (const row of rowsOf(target)) {
      assert.ok(row.classList.contains('is-pass'), row.className);
      assert.ok(!row.classList.contains('acme-x') && !row.classList.contains('is-invalid'));
      const pill = row.querySelector('.manager-recipe-val-pill');
      assert.ok(pill.classList.contains('is-pass') && !pill.classList.contains('acme-x'));
      assert.equal(pill.textContent.trim(), english('StatusPass'));
    }
    handle.destroy();
  });

  it('draws the verb for a row whose own viewLabel is empty', async () => {
    const empty = { ...WARN, viewLabel: '' };
    const { target, handle } = mountSurface({
      verbLabels: { view: 'Voir' },
      groups: [group([empty])],
    });
    await settle();
    const [view] = viewsOf(target);
    assert.equal(shownText(view), 'Voir');
    handle.destroy();
  });

  it('falls back to Fabricate’s English for a member that is absent, not a string or empty', async () => {
    const { target, handle } = mountSurface({
      verbLabels: { view: '', viewNamed: 7 },
      countLabels: { passing: '', warnings: null },
      statusLabels: { pass: 3 },
    });
    await settle();
    const [view] = viewsOf(target);
    assert.equal(shownText(view), english('View'));
    const captions = [...target.querySelectorAll('.manager-recipe-rail-count-label')];
    assert.deepEqual(
      captions.map((caption) => caption.textContent),
      [english('CountPassing'), english('CountWarnings'), english('CountBlocking')]
    );
    const pills = [...target.querySelectorAll('.manager-recipe-val-pill')];
    assert.deepEqual(
      pills.map((pill) => pill.textContent.trim()),
      [english('StatusBlock'), english('StatusPass'), english('StatusWarn')]
    );
    handle.destroy();
  });

  it('draws the companion’s countLabels and statusLabels in place of Fabricate’s English', async () => {
    const { target, handle } = mountSurface({
      countLabels: { passing: 'Prêts', warnings: 'Alertes', blocking: 'Bloquants' },
      statusLabels: { pass: 'OK', warn: 'Alerte', block: 'Bloque' },
    });
    await settle();
    const captions = [...target.querySelectorAll('.manager-recipe-rail-count-label')];
    assert.deepEqual(
      captions.map((caption) => caption.textContent),
      ['Prêts', 'Alertes', 'Bloquants']
    );
    const pills = [...target.querySelectorAll('.manager-recipe-val-pill')];
    assert.deepEqual(
      pills.map((pill) => pill.textContent.trim()),
      ['Bloque', 'OK', 'Alerte']
    );
    handle.destroy();
  });

  it('draws title and intro as the head block, and none for empty ones', async () => {
    const { target, handle } = mountSurface({ title: 'Checks', intro: 'What the sheet needs.' });
    await settle();
    assert.equal(target.querySelector('h2').textContent, 'Checks');
    assert.equal(
      target.querySelector('.fabricate-validation-muted').textContent,
      'What the sheet needs.'
    );
    handle.destroy();
    const bare = mountSurface({ title: '', intro: '' });
    await settle();
    assert.ok(bare.target.querySelector('.fabricate-validation-head') === null, 'none drawn');
    bare.handle.destroy();
  });

  it('draws no global visually-hidden utility and no manager-muted class', async () => {
    const { target, handle } = mountSurface({ intro: 'Why.' });
    await settle();
    assert.ok(target.querySelector('.visually-hidden, .manager-muted') === null, 'none drawn');
    handle.destroy();
  });
});

describe('what the published EditorValidationSurface refuses', () => {
  for (const [claim, props, tail] of [
    [
      'a rest data attribute (M8)',
      { 'data-acme': 'x' },
      '"data-acme" is not a prop of EditorValidationSurface',
    ],
    [
      'its own viewLabel (M8)',
      { viewLabel: 'ACME.View' },
      '"viewLabel" is not a prop of EditorValidationSurface',
    ],
    ['hookAttrs (M8)', { hookAttrs: {} }, '"hookAttrs" is not a prop of EditorValidationSurface'],
    [
      'countAttrs (M8)',
      { countAttrs: {} },
      '"countAttrs" is not a prop of EditorValidationSurface',
    ],
    ['a class (M8)', { class: 'x' }, '"class" is not a prop of EditorValidationSurface'],
    [
      'a function in a row (M10)',
      { groups: [group([{ ...BLOCK, onAction: () => {} }])] },
      '"groups" must not hold a function',
    ],
    [
      'a string for onSelectIssue (M17)',
      { onSelectIssue: 'go' },
      '"onSelectIssue" must be a function',
    ],
  ]) {
    it(`refuses ${claim}, and renders nothing`, () => {
      const target = fabricateTarget(targets);
      assert.throws(() => mountSurface(props, target), {
        name: 'TypeError',
        message: REFUSAL + tail,
      });
      assert.equal(target.childNodes.length, 0);
    });
  }

  it('refuses a target with no Fabricate window ancestor (M16)', () => {
    const target = companionTarget(targets);
    assert.throws(() => mountSurface({}, target), {
      name: 'TypeError',
      message: `${REFUSAL}EditorValidationSurface needs a Fabricate window ancestor`,
    });
    assert.equal(target.childNodes.length, 0);
  });
});
