/**
 * The published `EditorTabs`' marks and descriptions on Fabricate's real Svelte runtime, through a
 * fresh seam registered with the adapter's own table, under a Fabricate window root: the `badges`
 * marks and the names they give, the `validation` tab's fallback tone and severity words, `danger`'s
 * tint class, `annotated`'s name and description, its grace and its Escape. What the strip draws
 * otherwise is `published-editor-tabs-mounted.test.js`'s.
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
  fabricateTarget,
  harnessLoaders,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const STEM = 'acme-reagents';
const TABS = Object.freeze([
  { id: 'inputs', label: 'Inputs', icon: 'fas fa-flask' },
  { id: 'outputs', label: 'Outputs', icon: 'fas fa-box-open' },
  { id: 'notes', label: 'Notes' },
]);

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-published-editor-tabs-marks-',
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
  seamParts = { createPublishedComponents, runtime, components, loaders: harnessLoaders(harness) };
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
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
});

/** The strip's required props over `TABS`, with `onSelect` given or recorded, and `overrides`. */
const stripProps = (onSelect, overrides = {}) => ({
  tabs: TABS,
  activeTab: 'inputs',
  ariaLabel: 'Reagent sections',
  idStem: STEM,
  onSelect,
  ...overrides,
});

/** A strip mounted under a Fabricate window: its target, handle, recorded calls and its parts. */
function mountStrip(overrides = {}, onSelect = undefined) {
  const select = recorder();
  const target = fabricateTarget(targets);
  const props = stripProps(onSelect ?? select.record, overrides);
  const handle = ui().mount('EditorTabs', { target, props });
  return {
    target,
    handle,
    props,
    calls: select.calls,
    tablist: () => target.querySelector('[role="tablist"]'),
    tab: (id) => target.querySelector(`#${STEM}-tab-${id}`),
    tabs: () => [...target.querySelectorAll('[role="tab"]')],
  };
}

const press = (node, key, held = {}) => {
  const event = new KeyboardEvent('keydown', { key, ...held, bubbles: true, cancelable: true });
  node.dispatchEvent(event);
  return event;
};

describe('the marks on the published EditorTabs', () => {
  const MARKED = Object.freeze([
    { id: 'contents', label: 'Contents' },
    { id: 'validation', label: 'Validation' },
    { id: 'notes', label: 'Notes' },
  ]);
  const BADGES = Object.freeze({
    contents: { vehicle: 'count', label: 3, name: '3 linked recipes' },
    validation: [{ label: 2 }, { label: 1, tone: 'warning' }],
    notes: [{ vehicle: 'dot', name: 'Unsaved' }, { vehicle: 'dot' }, { label: 0 }],
  });
  const marked = (overrides = {}) =>
    mountStrip({ tabs: MARKED, activeTab: 'validation', badges: BADGES, ...overrides });
  const chips = (node) => [...node.querySelectorAll('.manager-editor-tab-badge')];

  it('draws each vehicle after the label, a nameless dot and a suppressed zero not at all', async () => {
    const { handle, tab } = marked();
    await settle();
    const count = tab('contents').querySelector('.manager-editor-tab-count');
    assert.equal(count.textContent, '3', 'the count vehicle draws its label as a bare numeral');
    assert.equal(chips(tab('validation')).length, 2, 'two issue chips');
    const dots = tab('notes').querySelectorAll('.manager-editor-tab-dot');
    assert.equal(dots.length, 1, 'the named dot alone: a dot with no name is dropped');
    assert.equal(dots[0].getAttribute('role'), 'img');
    assert.equal(dots[0].getAttribute('aria-label'), 'Unsaved');
    assert.equal(chips(tab('notes')).length, 0, 'a zero label is suppressed by default');
    handle.destroy();
  });

  it('draws a zero whose suppressZero is false, and a plain value as an issue chip', async () => {
    const badges = { contents: { label: 0, suppressZero: false }, notes: 'new' };
    const { handle, tab } = marked({ badges });
    await settle();
    assert.equal(chips(tab('contents'))[0]?.textContent.trim(), '0');
    assert.equal(chips(tab('notes'))[0]?.textContent.trim(), 'new');
    handle.destroy();
  });

  it('tones a mark with no tone danger on the validation tab and neutral elsewhere', async () => {
    const { handle, tab } = marked({ badges: { validation: 2, contents: 4 } });
    await settle();
    const [validation] = chips(tab('validation'));
    const [contents] = chips(tab('contents'));
    assert.ok(validation.className.includes('danger'), 'the validation tab’s fallback tone');
    assert.ok(!contents.className.includes('danger'), 'any other tab’s fallback tone');
    handle.destroy();
  });

  it('names a tab by its named count, and the validation tab by its severity words', async () => {
    const { handle, tab } = marked();
    await settle();
    assert.equal(
      tab('contents').getAttribute('aria-label'),
      englishOf('FABRICATE.Admin.Manager.TabCounts.TabNameWithCounts', {
        label: 'Contents',
        counts: '3 linked recipes',
      })
    );
    const issues = [
      englishOf('FABRICATE.Admin.Manager.Validation.TabBlockingOther', { count: 2 }),
      englishOf('FABRICATE.Admin.Manager.Validation.TabWarningOne', { count: 1 }),
    ].join(', ');
    assert.equal(
      tab('validation').getAttribute('aria-label'),
      englishOf('FABRICATE.Admin.Manager.Validation.TabNameWithIssues', {
        label: 'Validation',
        issues,
      })
    );
    assert.equal(tab('notes').getAttribute('aria-label'), null, 'named by its content');
    handle.destroy();
  });

  it('leaves the severity words to a mark the companion names, which its chip speaks', async () => {
    const badges = { validation: { label: 2, name: '2 bloquants' } };
    const { handle, tab } = marked({ badges });
    await settle();
    assert.equal(tab('validation').getAttribute('aria-label'), null);
    const [chip] = chips(tab('validation'));
    assert.equal(chip.getAttribute('aria-label'), null, 'no aria-label on a generic span');
    assert.equal(chip.querySelector('.manager-chip-name')?.textContent, '2 bloquants');
    const hidden = [...chip.querySelectorAll('[aria-hidden="true"]')];
    assert.ok(
      hidden.some((node) => node.textContent.trim() === '2'),
      'the visible label is hidden behind the spoken name'
    );
    handle.destroy();
  });

  it('names a validation tab mark by mark when only some marks are named', async () => {
    const badges = { validation: [{ label: 2 }, { label: 1, tone: 'warning', name: '1 avis' }] };
    const { handle, tab } = marked({ badges });
    await settle();
    const issues = [
      englishOf('FABRICATE.Admin.Manager.Validation.TabBlockingOther', { count: 2 }),
      '1 avis',
    ].join(', ');
    assert.equal(
      tab('validation').getAttribute('aria-label'),
      englishOf('FABRICATE.Admin.Manager.Validation.TabNameWithIssues', {
        label: 'Validation',
        issues,
      })
    );
    handle.destroy();
  });

  it('leaves a validation tab to its content when an unnamed mark has no severity words', async () => {
    const badges = { validation: [{ label: 2 }, { label: 'new', tone: 'neutral' }] };
    const { handle, tab } = marked({ badges });
    await settle();
    assert.equal(tab('validation').getAttribute('aria-label'), null);
    handle.destroy();
  });

  it('names a tab with its own count by every mark: a name, severity words or a label', async () => {
    const tabs = [{ id: 'contents', label: 'Contents', count: 2 }];
    const badges = {
      contents: [{ label: 1, tone: 'danger' }, { label: 'new' }, { label: 4, name: '4 drafts' }],
    };
    const { handle, tab } = mountStrip({ tabs, activeTab: 'contents', badges });
    await settle();
    const counts = [
      englishOf('FABRICATE.Admin.Manager.Validation.TabBlockingOne', { count: 1 }),
      'new',
      '4 drafts',
    ].join(', ');
    assert.equal(
      tab('contents').getAttribute('aria-label'),
      englishOf('FABRICATE.Admin.Manager.TabCounts.TabNameWithCounts', {
        label: 'Contents, 2',
        counts,
      })
    );
    handle.destroy();
  });

  it('names a tab with its own count and one danger mark by both', async () => {
    const tabs = [{ id: 'contents', label: 'Contents', count: 2 }];
    const { handle, tab } = mountStrip({
      tabs,
      activeTab: 'contents',
      badges: { contents: { label: 1, tone: 'danger' } },
    });
    await settle();
    assert.equal(
      tab('contents').getAttribute('aria-label'),
      englishOf('FABRICATE.Admin.Manager.TabCounts.TabNameWithCounts', {
        label: 'Contents, 2',
        counts: englishOf('FABRICATE.Admin.Manager.Validation.TabBlockingOne', { count: 1 }),
      })
    );
    handle.destroy();
  });

  it('writes is-danger on a tab with a danger issue mark only under danger', async () => {
    const danger = (node) => node.classList.contains('is-danger');
    const plain = marked();
    await settle();
    assert.deepEqual(plain.tabs().map(danger), [false, false, false]);
    plain.handle.destroy();
    const warned = { ...BADGES, notes: { label: 1, tone: 'warning' } };
    const tinted = marked({ danger: true, badges: warned });
    await settle();
    assert.deepEqual(
      tinted.tabs().map(danger),
      [false, true, false],
      'a warning mark is not danger'
    );
    tinted.handle.destroy();
  });

  it('moves focus and selects across marked tabs as across plain ones', async () => {
    const { handle, calls, tab } = marked();
    await settle();
    tab('validation').focus();
    press(tab('validation'), 'ArrowRight');
    assert.ok(document.activeElement === tab('notes'));
    assert.deepEqual(calls, [['notes']]);
    handle.destroy();
  });
});

describe('the annotated published EditorTabs', () => {
  const ANNOTATED = Object.freeze([
    { id: 'inputs', label: 'Inputs', ariaLabel: 'Inputs, the reagents', tierGated: true },
    { id: 'outputs', label: 'Outputs', tooltip: 'What the reagents make' },
    { id: 'notes', label: 'Notes' },
  ]);
  const annotated = (overrides = {}) =>
    mountStrip({ tabs: ANNOTATED, annotated: true, ...overrides });
  const tooltip = () => document.querySelector('[role="tooltip"]');

  it('names a tab by its ariaLabel, describes one by its tooltip, and draws no padlock', async () => {
    const { target, handle, tab, tablist } = annotated();
    await settle();
    assert.equal(tab('inputs').getAttribute('aria-label'), ANNOTATED[0].ariaLabel);
    assert.equal(target.querySelectorAll('.manager-editor-tab-lock').length, 0, 'no padlock');
    const described = tab('outputs').getAttribute('aria-describedby');
    assert.ok(described, 'the described tab names its description');
    const node = tooltip();
    assert.equal(node.id, described);
    assert.equal(node.textContent, ANNOTATED[1].tooltip);
    assert.ok(target.contains(node) && !tablist().contains(node), 'in target, past the tablist');
    assert.equal(tab('notes').getAttribute('aria-describedby'), null);
    handle.destroy();
  });

  it('draws neither ariaLabel nor tooltip with annotated off', async () => {
    const { handle, tab } = annotated({ annotated: false });
    await settle();
    assert.equal(tab('inputs').getAttribute('aria-label'), null);
    assert.equal(tooltip(), null);
    handle.destroy();
  });

  it('shows the description on hover and on focus, and hides it on Escape from the tab, which still bubbles', async () => {
    const { handle, tab } = annotated();
    await settle();
    tab('outputs').dispatchEvent(new Event('mouseenter'));
    await settle();
    assert.ok(tooltip().classList.contains('is-described'), 'shown on hover');
    tab('outputs').dispatchEvent(new Event('mouseleave'));
    await new Promise((done) => setTimeout(done, 50));
    await settle();
    assert.ok(tooltip().classList.contains('is-described'), 'still shown inside the grace');
    await new Promise((done) => setTimeout(done, 150));
    await settle();
    assert.ok(!tooltip().classList.contains('is-described'), 'hidden past the grace');
    tab('outputs').focus();
    await settle();
    assert.ok(tooltip().classList.contains('is-described'), 'shown on focus');
    const heard = [];
    targets.at(-1).addEventListener('keydown', (event) => {
      heard.push(event.key);
    });
    press(tab('outputs'), 'Escape');
    await settle();
    assert.ok(!tooltip().classList.contains('is-described'), 'Escape hides it');
    assert.deepEqual(heard, ['Escape'], 'and the key still bubbles');
    handle.destroy();
  });

  it('takes an Escape at the document while a hovered description shows with focus outside, and only then', async () => {
    const { handle, tab } = annotated();
    await settle();
    const heard = [];
    const onPage = (event) => {
      heard.push(event.key);
    };
    document.addEventListener('keydown', onPage);
    try {
      document.body.focus();
      press(document.body, 'Escape');
      assert.deepEqual(heard, ['Escape'], 'no description shown: the key reaches the page');
      tab('outputs').dispatchEvent(new Event('mouseenter'));
      await settle();
      press(document.body, 'Escape');
      await settle();
      assert.deepEqual(heard, ['Escape'], 'the strip stopped it');
      assert.ok(!tooltip().classList.contains('is-described'), 'and hid the description');
      press(document.body, 'Escape');
      assert.deepEqual(heard, ['Escape', 'Escape'], 'with none shown it listens no more');
    } finally {
      document.removeEventListener('keydown', onPage);
    }
    handle.destroy();
  });
});
