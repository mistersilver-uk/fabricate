/**
 * The published `EditorTabs` on Fabricate's real Svelte runtime, through a fresh seam
 * registered with the adapter's own table, under a Fabricate window root and the standalone style
 * root it is drawn under in a companion's own shell: the tablist and its native tab
 * buttons, the ids built from `idStem` that a companion's panels answer, each tab named by its
 * `label`, a press and the four keys its group names with the one `id` its `onSelect` takes, focus
 * moved first and the selection drawn only on the companion's `update`, `activePanelOnly`, every
 * refusal the entry adds, what a tab member it does not publish draws (nothing), no listener on
 * the document but while a description the pointer called up is shown, and the docs section's
 * worked strip run as written. The `badges` marks, `danger` and `annotated` are
 * `published-editor-tabs-marks-mounted.test.js`'s.
 * Limit: happy-dom presses no button on a synthetic Enter or Space keydown, so a press is a
 * `click`, and those keys are asserted unhandled by the strip's own listener.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import { runInNewContext } from 'node:vm';

import { getCaseById } from '../../scripts/lib/viewLabCases.js';
import { fixtureLiteral } from '../helpers/labFixtureLiterals.js';
import { recorder } from '../helpers/publishedComponentFakes.js';
import {
  CALLBACK_REPORT,
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  companionTarget,
  fabricateTarget,
  harnessLoaders,
  recordEscapes,
  settle,
  shippedSeam,
  standaloneRootIn,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const REFUSAL = 'Fabricate | published components: ';
const STEM = 'acme-reagents';
const TABS = Object.freeze([
  { id: 'inputs', label: 'Inputs', icon: 'fas fa-flask' },
  { id: 'outputs', label: 'Outputs', icon: 'fas fa-box-open' },
  { id: 'notes', label: 'Notes' },
]);

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-published-editor-tabs-',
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

/** The docs' focus return: the strip's one tab stop. */
const FOCUS_RETURN = '[role="tab"][tabindex="0"]';

const attributeOf = (nodes, name) => nodes.map((node) => node.getAttribute(name));

const authoredClasses = (node) => [...node.classList].filter((name) => !name.startsWith('svelte-'));

/** The refusal `mount` throws for the strip's props with `overrides`, with nothing rendered. */
function assertRefused(overrides, tail) {
  const target = fabricateTarget(targets);
  assert.throws(
    () => ui().mount('EditorTabs', { target, props: stripProps(() => {}, overrides) }),
    {
      name: 'TypeError',
      message: REFUSAL + tail,
    }
  );
  assert.equal(target.childNodes.length, 0, 'nothing is rendered');
}

describe('the published EditorTabs', () => {
  it('describes the ten keys its manifest entry publishes, at the fabricate root', () => {
    const described = ui().describe('EditorTabs');
    assert.deepEqual(Object.keys(described.props), [
      'tabs',
      'activeTab',
      'onSelect',
      'ariaLabel',
      'idStem',
      'activePanelOnly',
      'badges',
      'annotated',
      'danger',
      'fill',
    ]);
    for (const key of ['badges', 'annotated', 'danger', 'fill']) {
      assert.deepEqual(described.props[key], { kind: 'data', required: false }, key);
    }
    assert.deepEqual(described.props.onSelect, { kind: 'callback', required: true });
    assert.equal(described.root, 'any');
    assert.equal(described.overlays, false);
  });

  it('draws one tablist named by ariaLabel, holding one typed tab button for each item, marked for keyboard focus', async () => {
    const { target, handle, tablist, tabs, props } = mountStrip();
    await settle();
    assert.equal(target.children.length, 1, 'the tablist is the only element in target');
    assert.ok(target.firstElementChild === tablist());
    assert.equal(tablist().getAttribute('aria-label'), props.ariaLabel);
    assert.deepEqual(
      tabs().map((node) => [node.localName, node.getAttribute('type'), node.dataset.keyboardFocus]),
      TABS.map(() => ['button', 'button', 'true'])
    );
    assert.ok(
      tabs().every((node) => node.parentElement === tablist()),
      'each tab is the tablist’s'
    );
    handle.destroy();
    assert.equal(target.childNodes.length, 0, 'destroy leaves target empty');
    await settle();
    assert.deepEqual(reports, []);
  });

  it('builds each tab’s id and aria-controls from idStem, and a companion’s panel answers them', async () => {
    const { handle, tabs } = mountStrip();
    await settle();
    assert.deepEqual(
      attributeOf(tabs(), 'id'),
      TABS.map(({ id }) => `${STEM}-tab-${id}`)
    );
    assert.deepEqual(
      attributeOf(tabs(), 'aria-controls'),
      TABS.map(({ id }) => `${STEM}-panel-${id}`)
    );
    const panel = document.createElement('div');
    panel.id = `${STEM}-panel-inputs`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `${STEM}-tab-inputs`);
    targets.at(-1).append(panel);
    const first = tabs()[0];
    const byId = (id) => document.querySelector(`[id="${id}"]`);
    assert.ok(byId(first.getAttribute('aria-controls')) === panel);
    assert.ok(byId(panel.getAttribute('aria-labelledby')) === first);
    handle.destroy();
  });

  it('writes aria-controls on the selected tab alone under activePanelOnly, and on every tab without it', async () => {
    const { handle, props, tabs } = mountStrip({ activePanelOnly: true });
    await settle();
    assert.deepEqual(attributeOf(tabs(), 'aria-controls'), [`${STEM}-panel-inputs`, null, null]);
    handle.update({ ...props, activePanelOnly: false });
    await settle();
    assert.equal(attributeOf(tabs(), 'aria-controls').filter(Boolean).length, TABS.length);
    handle.destroy();
  });

  it('draws the activeTab item selected and the tab stop, and the first tab the stop when it names none', async () => {
    const { handle, props, tabs } = mountStrip({ activeTab: 'outputs' });
    await settle();
    assert.deepEqual(attributeOf(tabs(), 'aria-selected'), ['false', 'true', 'false']);
    assert.deepEqual(attributeOf(tabs(), 'tabindex'), ['-1', '0', '-1']);
    handle.update({ ...props, activeTab: undefined });
    await settle();
    assert.deepEqual(attributeOf(tabs(), 'aria-selected'), ['false', 'false', 'false']);
    assert.deepEqual(attributeOf(tabs(), 'tabindex'), ['0', '-1', '-1']);
    handle.destroy();
  });

  it('lands a rest data attribute on the tablist, never on a tab', async () => {
    const { handle, tablist, tabs } = mountStrip({ 'data-acme-sheet': 'reagents' });
    await settle();
    assert.equal(tablist().getAttribute('data-acme-sheet'), 'reagents');
    assert.ok(tabs().every((node) => !node.hasAttribute('data-acme-sheet')));
    handle.destroy();
  });

  it('runs the docs section’s worked strip as written', async () => {
    const docs = readFileSync(resolve(repoRoot, 'docs/api/index.md'), 'utf8');
    const start = docs.indexOf('\n### EditorTabs\n');
    const section = docs.slice(start, docs.indexOf('\n### ', start + 1));
    const code = /```javascript\n([\s\S]*?)```/u.exec(section)?.[1];
    assert.ok(code, 'the section carries one worked example');
    const target = fabricateTarget(targets);
    const shown = [];
    const game = { fabricate: { api: { ui: ui() } } };
    const acmeReagents = {
      showPanel: (id) => {
        shown.push(id);
      },
    };
    runInNewContext(`(() => {\n${code}\n})()`, { game, target, acmeReagents });
    await settle();
    const tab = (id) => target.querySelector(`#acme-reagents-tab-${id}`);
    assert.equal(tab('inputs').getAttribute('aria-selected'), 'true');
    assert.deepEqual(attributeOf([tab('inputs'), tab('outputs')], 'aria-controls'), [
      'acme-reagents-panel-inputs',
      null,
    ]);
    tab('inputs').focus();
    press(tab('inputs'), 'ArrowRight');
    await settle();
    assert.deepEqual(shown, ['outputs']);
    assert.ok(document.activeElement === tab('outputs'), 'focus moved to the next tab');
    assert.equal(tab('outputs').getAttribute('aria-selected'), 'true', 'its own update drew it');
    assert.deepEqual(reports, []);
  });
});

describe('the published EditorTabs names', () => {
  it('names each tab by its label alone, its glyph hidden, with no aria-label of its own', async () => {
    const { handle, tabs } = mountStrip();
    await settle();
    assert.deepEqual(
      tabs().map((node) => node.textContent.trim()),
      TABS.map(({ label }) => label)
    );
    assert.deepEqual(attributeOf(tabs(), 'aria-label'), [null, null, null]);
    const glyphs = tabs().flatMap((node) => [...node.querySelectorAll('i')]);
    assert.deepEqual(
      glyphs.map((glyph) => [authoredClasses(glyph), glyph.getAttribute('aria-hidden')]),
      [
        [['fas', 'fa-flask'], 'true'],
        [['fas', 'fa-box-open'], 'true'],
      ],
      'an item with no icon draws no glyph'
    );
    handle.destroy();
  });

  it('draws a label of markup as text, and renames a tab in place on an update', async () => {
    const { target, handle, props, tab } = mountStrip({
      tabs: [{ id: 'inputs', label: 'Inputs <b>now</b>' }],
    });
    await settle();
    const node = tab('inputs');
    assert.equal(node.textContent.trim(), props.tabs[0].label);
    assert.ok(!target.querySelector('b'), 'never parsed as markup');
    const renamed = { id: 'inputs', label: 'Reagents in' };
    handle.update({ ...props, tabs: [renamed] });
    await settle();
    assert.ok(tab('inputs') === node, 'the same tab');
    assert.equal(node.textContent.trim(), renamed.label);
    handle.destroy();
  });

  it('draws no padlock, description or name of a tab’s own from a member it does not publish', async () => {
    const member = {
      tierGated: true,
      tooltip: 'About the inputs',
      tooltipKey: 'ACME.Tip',
      ariaLabel: 'Open the inputs',
      ariaLabelKey: 'ACME.Name',
      labelKey: 'ACME.Label',
    };
    const { target, handle, tab } = mountStrip({ tabs: [{ ...TABS[0], ...member }, TABS[1]] });
    await settle();
    const node = tab('inputs');
    node.dispatchEvent(new Event('mouseenter'));
    node.focus();
    await settle();
    assert.equal(node.textContent.trim(), TABS[0].label, 'the label alone');
    assert.ok(!node.hasAttribute('aria-label'), 'no name of its own');
    assert.ok(!node.hasAttribute('aria-describedby'), 'no description');
    assert.equal(target.querySelectorAll('i').length, 2, 'the two glyphs, and no padlock');
    assert.ok(!document.querySelector('[role="tooltip"]'), 'no description drawn anywhere');
    handle.destroy();
  });
});

describe('a tab’s count on the published EditorTabs', () => {
  /** Each tab's visible numeral, or null, its name, and whether the mark is hidden. */
  const countsOf = (tabs) =>
    tabs.map((node) => {
      const mark = node.querySelector('.manager-editor-tab-count');
      return [
        mark?.textContent ?? null,
        node.getAttribute('aria-label'),
        mark?.getAttribute('aria-hidden') ?? null,
      ];
    });
  const withCounts = (...counts) => TABS.map((tab, index) => ({ ...tab, count: counts[index] }));

  it('draws a whole count after the label, hidden from assistive technology, and names the tab "<label>, <count>"', async () => {
    const { handle, tab, tabs } = mountStrip({ tabs: withCounts(2, 0, 1250) });
    await settle();
    assert.deepEqual(countsOf(tabs()), [
      ['2', 'Inputs, 2', 'true'],
      ['0', 'Outputs, 0', 'true'],
      ['1250', 'Notes, 1250', 'true'],
    ]);
    const parts = [...tab('inputs').children].map((node) => node.tagName.toLowerCase());
    assert.deepEqual(parts, ['i', 'span', 'span'], 'glyph, label, then the count');
    assert.deepEqual(
      [attributeOf(tabs(), 'role'), attributeOf(tabs(), 'aria-selected')],
      [
        ['tab', 'tab', 'tab'],
        ['true', 'false', 'false'],
      ]
    );
    assert.deepEqual(attributeOf(tabs(), 'tabindex'), ['0', '-1', '-1']);
    handle.destroy();
  });

  for (const [claim, value] of [
    ['a numeric string', '2'],
    ['a negative', -1],
    ['a fraction', 1.5],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['null', null],
    ['a boolean', true],
    ['a count above Number.MAX_SAFE_INTEGER', 1e21],
  ]) {
    it(`draws no count and adds nothing to the name for ${claim}, and refuses nothing`, async () => {
      const { handle, tabs } = mountStrip({ tabs: withCounts(value) });
      await settle();
      assert.deepEqual(countsOf(tabs()).at(0), [null, null, null]);
      assert.equal(tabs()[0].textContent.trim(), TABS[0].label);
      handle.destroy();
    });
  }

  it('adds, changes and removes a count on an update, keeping the tab and the selection', async () => {
    const { handle, props, tab, tabs } = mountStrip();
    await settle();
    const node = tab('outputs');
    assert.deepEqual(countsOf(tabs()).at(1), [null, null, null]);
    handle.update({ ...props, tabs: withCounts(undefined, 3) });
    await settle();
    assert.deepEqual(countsOf(tabs()).at(1), ['3', 'Outputs, 3', 'true']);
    handle.update({ ...props, tabs: withCounts(undefined, 4) });
    await settle();
    assert.deepEqual(countsOf(tabs()).at(1), ['4', 'Outputs, 4', 'true']);
    handle.update({ ...props, tabs: TABS });
    await settle();
    assert.deepEqual(countsOf(tabs()).at(1), [null, null, null]);
    assert.ok(tab('outputs') === node, 'the same tab throughout');
    assert.equal(tab('inputs').getAttribute('aria-selected'), 'true');
    handle.destroy();
  });
});

describe('the keyboard on the published EditorTabs', () => {
  for (const [key, from, to] of [
    ['ArrowRight', 'inputs', 'outputs'],
    ['ArrowRight', 'notes', 'inputs'],
    ['ArrowLeft', 'outputs', 'inputs'],
    ['ArrowLeft', 'inputs', 'notes'],
    ['Home', 'notes', 'inputs'],
    ['End', 'inputs', 'notes'],
  ]) {
    it(`moves focus from ${from} to ${to} on ${key}, then calls onSelect with that id, its default prevented`, async () => {
      const focused = [];
      const select = recorder();
      const onSelect = (...args) => {
        focused.push(document.activeElement?.id);
        select.record(...args);
      };
      const { handle, tab } = mountStrip({ activeTab: from }, onSelect);
      await settle();
      const heard = [];
      targets.at(-1).addEventListener('keydown', (event) => {
        heard.push(event.key);
      });
      tab(from).focus();
      const event = press(tab(from), key);
      assert.ok(event.defaultPrevented, 'the key’s default is prevented');
      assert.deepEqual(heard, [key], 'and it bubbles to a listener above target');
      assert.deepEqual(select.calls, [[to]], 'onSelect once, with the reached tab’s id');
      assert.deepEqual(focused, [`${STEM}-tab-${to}`], 'focus had moved when onSelect ran');
      handle.destroy();
    });
  }

  for (const key of ['ArrowUp', 'ArrowDown', 'Enter', ' ', 'Tab', 'Escape', 'a']) {
    it(`leaves ${JSON.stringify(key)} to the platform: no default prevented, no focus moved, no onSelect`, async () => {
      const { handle, calls, tab } = mountStrip();
      await settle();
      tab('inputs').focus();
      const event = press(tab('inputs'), key);
      assert.ok(!event.defaultPrevented);
      assert.ok(document.activeElement === tab('inputs'));
      assert.deepEqual(calls, []);
      handle.destroy();
    });
  }
});

describe('the keys a modifier holds on the published EditorTabs', () => {
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
    it(`leaves each of its four keys pressed with ${modifier} held to the platform`, async () => {
      const { handle, calls, tab } = mountStrip({ activeTab: 'outputs' });
      await settle();
      tab('outputs').focus();
      for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) {
        assert.ok(!press(tab('outputs'), key, { [modifier]: true }).defaultPrevented, key);
      }
      assert.ok(document.activeElement === tab('outputs'), 'no focus moved');
      assert.deepEqual(calls, [], 'no onSelect');
      handle.destroy();
    });
  }
});

describe('a selection on the published EditorTabs', () => {
  it('draws the named tablist with no tab for an empty tabs, then the first tab as the tab stop once an update gives some', async () => {
    const { handle, props, tablist, tabs } = mountStrip({ tabs: [], activeTab: '' });
    await settle();
    assert.equal(tablist().getAttribute('aria-label'), props.ariaLabel);
    assert.equal(tabs().length, 0, 'no tab');
    assert.equal(handle.update({ ...props, tabs: TABS }), true);
    await settle();
    assert.deepEqual(
      attributeOf(tabs(), 'tabindex'),
      ['0', '-1', '-1'],
      'the first tab is the stop'
    );
    handle.destroy();
  });

  it('calls onSelect once with the pressed tab’s id, and again for the tab already selected, and focuses the pressed tab', async () => {
    const focused = [];
    const select = recorder();
    const { handle, tab } = mountStrip({}, (...args) => {
      focused.push(document.activeElement?.id);
      select.record(...args);
    });
    await settle();
    tab('inputs').focus();
    tab('outputs').click();
    assert.deepEqual(select.calls, [['outputs']]);
    assert.deepEqual(focused, [`${STEM}-tab-outputs`], 'focus had moved when onSelect ran');
    assert.ok(document.activeElement === tab('outputs'), 'the pressed tab holds focus');
    tab('inputs').click();
    assert.deepEqual(
      select.calls,
      [['outputs'], ['inputs']],
      'the selected tab’s press is reported too'
    );
    handle.destroy();
    assert.deepEqual(reports, []);
  });

  it('draws the reached tab selected only once an update passes it, and keeps focus on it across that update', async () => {
    const { target, handle, props, calls, tab, tabs } = mountStrip();
    await settle();
    tab('inputs').focus();
    press(tab('inputs'), 'ArrowRight');
    await settle();
    const reached = tab('outputs');
    assert.ok(document.activeElement === reached, 'focus moved');
    assert.deepEqual(attributeOf(tabs(), 'aria-selected'), ['true', 'false', 'false']);
    assert.deepEqual(attributeOf(tabs(), 'tabindex'), ['0', '-1', '-1'], 'no update, no change');
    assert.equal(handle.update({ ...props, activeTab: calls[0][0] }), true);
    await settle();
    assert.ok(tab('outputs') === reached, 'the same tab node');
    assert.ok(document.activeElement === reached, 'focus stays on it');
    assert.deepEqual(attributeOf(tabs(), 'aria-selected'), ['false', 'true', 'false']);
    assert.deepEqual(attributeOf(tabs(), 'tabindex'), ['-1', '0', '-1']);
    assert.ok(target.querySelector(FOCUS_RETURN) === reached, 'the focus return');
    handle.destroy();
  });

  it('returns focus to the first tab, the tab stop, when activeTab names none', async () => {
    const { target, handle, tab } = mountStrip({ activeTab: 'missing' });
    await settle();
    assert.ok(!target.querySelector('[aria-selected="true"]'), 'no tab is selected');
    assert.ok(target.querySelector(FOCUS_RETURN) === tab('inputs'), 'the first tab');
    handle.destroy();
  });

  it('draws the selection a companion passes from inside onSelect, before any await', async () => {
    const companion = {};
    const onSelect = (id) => {
      companion.handle.update(stripProps(onSelect, { activeTab: id }));
    };
    const mounted = mountStrip({}, onSelect);
    companion.handle = mounted.handle;
    await settle();
    mounted.tab('inputs').focus();
    press(mounted.tab('inputs'), 'End');
    await settle();
    assert.equal(mounted.tab('notes').getAttribute('aria-selected'), 'true');
    assert.ok(document.activeElement === mounted.tab('notes'));
    mounted.handle.destroy();
  });

  const failure = new Error('the companion write failed');
  for (const [what, onSelect] of [
    [
      'throws',
      () => {
        throw failure;
      },
    ],
    ['rejects', () => Promise.reject(failure)],
  ]) {
    it(`reports an onSelect that ${what} once, and stays drawn and live`, async () => {
      const { handle, props, tab } = mountStrip({}, onSelect);
      await settle();
      tab('outputs').click();
      await settle();
      assert.deepEqual(reports, [[CALLBACK_REPORT, 'EditorTabs', 'onSelect', failure]]);
      assert.equal(tab('outputs').textContent.trim(), TABS[1].label, 'the strip is still drawn');
      assert.equal(handle.update({ ...props, onSelect() {} }), true);
      handle.destroy();
    });
  }
});

describe('the published EditorTabs and the document', () => {
  it('adds no capturing listener of its own to the document, on mount, hover or focus', async () => {
    const captured = [];
    const original = document.addEventListener;
    document.addEventListener = function (type, listener, options) {
      if (options === true || options?.capture === true) captured.push(type);
      return original.call(this, type, listener, options);
    };
    try {
      const { handle, tab } = mountStrip();
      await settle();
      tab('inputs').dispatchEvent(new Event('mouseenter'));
      tab('inputs').focus();
      await settle();
      assert.deepEqual(captured, [], 'Svelte’s own delegation binds in the bubble phase alone');
      handle.destroy();
    } finally {
      document.addEventListener = original;
    }
  });

  it('lets Escape reach a keydown listener on the document with the pointer over a tab and focus outside the strip', async () => {
    const { handle, tab } = mountStrip();
    await settle();
    const heard = [];
    const onPage = (event) => {
      heard.push(event.key);
    };
    document.addEventListener('keydown', onPage);
    try {
      tab('outputs').dispatchEvent(new Event('mouseenter'));
      await settle();
      document.body.focus();
      press(document.body, 'Escape');
      assert.deepEqual(heard, ['Escape']);
    } finally {
      document.removeEventListener('keydown', onPage);
    }
    handle.destroy();
  });
});

describe('what the published EditorTabs refuses', () => {
  for (const key of [
    'buttonIdStem',
    'panelIdStem',
    'tooltipIdStem',
    'tabDataAttr',
    'tooltipDataAttr',
    'badgeDataAttr',
    'countDataAttr',
    'dotDataAttr',
    'containerClass',
    'buttonClass',
    'badgeClass',
    'class',
    'aria-label',
  ]) {
    it(`refuses ${key}, which it does not publish (M13)`, () => {
      assertRefused({ [key]: 'x' }, `"${key}" is not a data attribute`);
    });
  }

  for (const [claim, overrides, tail] of [
    ['an absent tabs (M9)', { tabs: undefined }, 'EditorTabs requires a non-empty "tabs"'],
    [
      'an absent ariaLabel (M9)',
      { ariaLabel: undefined },
      'EditorTabs requires a non-empty "ariaLabel"',
    ],
    ['an empty ariaLabel (M9)', { ariaLabel: '' }, 'EditorTabs requires a non-empty "ariaLabel"'],
    ['an absent idStem (M9)', { idStem: undefined }, 'EditorTabs requires a non-empty "idStem"'],
    ['an empty idStem (M9)', { idStem: '' }, 'EditorTabs requires a non-empty "idStem"'],
    [
      'an absent onSelect (M9)',
      { onSelect: undefined },
      'EditorTabs requires a non-empty "onSelect"',
    ],
    ['a string for onSelect (M17)', { onSelect: 'select' }, '"onSelect" must be a function'],
    [
      'a function in a tab (M10)',
      { tabs: [{ id: 'inputs', label: () => 'Inputs' }] },
      '"tabs" must not hold a function',
    ],
    [
      'a function in a tab’s count (M10)',
      { tabs: [{ id: 'inputs', label: 'Inputs', count: () => 2 }] },
      '"tabs" must not hold a function',
    ],
  ]) {
    it(`refuses ${claim}, and renders nothing`, () => {
      assertRefused(overrides, tail);
    });
  }
});

describe('the published EditorTabs in a companion’s own shell', () => {
  it('draws its tablist inside one standalone style root, its tab stop is reached, and destroy leaves the shell empty', async () => {
    const target = companionTarget(targets);
    const handle = ui().mount('EditorTabs', { target, props: stripProps(() => {}) });
    await settle();
    const strip = standaloneRootIn(target).firstElementChild;
    assert.equal(strip.getAttribute('role'), 'tablist');
    const stop = target.querySelector('[role="tab"][tabindex="0"]');
    assert.ok(strip.contains(stop), 'target’s tab stop is the strip’s');
    handle.destroy();
    assert.equal(target.childNodes.length, 0);
  });
});

describe('the tabs View Lab specimen case against the DOM the fixture draws', () => {
  const FIXTURE = 'tests/view-lab/fixtures/PublishedTabs.svelte';
  const viewCase = getCaseById('manager-published-tabs-specimen');
  const count = (selector) => document.querySelectorAll(selector).length;

  /**
   * The fixture's ground: its strip mounted into the target, and the one panel its selection
   * shows; `update` false is a companion whose `onSelect` passes no `activeTab` back.
   */
  function drawFixture({ update = true } = {}) {
    const stem = fixtureLiteral(FIXTURE, 'STEM');
    const panels = fixtureLiteral(FIXTURE, 'PANELS');
    const ground = document.createElement('div');
    ground.setAttribute('data-lab-tabs', '');
    const slot = document.createElement('div');
    slot.setAttribute('data-lab-tabs-target', '');
    const panel = document.createElement('div');
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('tabindex', '0');
    panel.setAttribute('data-lab-tabs-panel', '');
    const show = (id) => {
      panel.id = `${stem}-panel-${id}`;
      panel.setAttribute('aria-labelledby', `${stem}-tab-${id}`);
      panel.textContent = panels[id];
    };
    show('inputs');
    ground.append(slot, panel);
    fabricateTarget(targets).append(ground);
    let active = 'inputs';
    const props = () => ({
      tabs: fixtureLiteral(FIXTURE, 'TABS'),
      activeTab: active,
      ariaLabel: 'Reagent sections',
      idStem: stem,
      activePanelOnly: true,
      onSelect: (id) => {
        if (update) {
          active = id;
          handle.update(props());
        }
        show(id);
      },
    });
    const handle = ui().mount('EditorTabs', { target: slot, props: props() });
    return { handle, outputs: () => document.querySelector(`#${stem}-tab-outputs`) };
  }

  /** Focuses and presses the case's one step on the one element it names. */
  function runStep() {
    const [step] = viewCase.steps;
    assert.equal(count(step.selector), 1, 'the step names one tab');
    const node = document.querySelector(step.selector);
    node.focus();
    press(node, step.press);
  }

  it('waits on exactly one element, the reached tab, once the step and the update have run', async () => {
    const { handle, outputs } = drawFixture();
    await settle();
    assert.equal(count(viewCase.expectSelector), 0, 'not before the step');
    runStep();
    await settle();
    assert.equal(count(viewCase.expectSelector), 1, 'one element after it');
    assert.ok(document.querySelector(viewCase.expectSelector) === outputs(), 'the Outputs tab');
    for (const selector of [
      viewCase.expectCenterHit,
      ...viewCase.expectLayout.controls.map((control) => control.selector),
    ]) {
      assert.equal(count(selector), 1, `${selector} names one element`);
    }
    handle.destroy();
  });

  it('waits on nothing when the companion’s onSelect passes no update', async () => {
    const { handle, outputs } = drawFixture({ update: false });
    await settle();
    runStep();
    await settle();
    assert.ok(document.activeElement === outputs(), 'focus moved to Outputs');
    assert.equal(count(viewCase.expectSelector), 0, 'its selection was never drawn');
    handle.destroy();
  });
});
