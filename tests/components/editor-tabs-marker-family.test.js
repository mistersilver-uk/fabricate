/** The Rail Marker Family, as a capability of the manager's ONE editor tab strip. */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { APP_LOCALIZER_RAW_MODULES } from '../helpers/foundryBridgeModules.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-editor-tabs-family-',
  rawModules: APP_LOCALIZER_RAW_MODULES,
  compiledModules: [
    // The manager's ONE chip.
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/EditorTabs.svelte',
  ],
  componentPath: 'src/ui/svelte/components/EditorTabs.svelte',
});

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

const TABS = [
  { id: 'roll', icon: 'fas fa-dice-d20', label: 'The roll' },
  { id: 'outcomes', icon: 'fas fa-list', label: 'Outcomes' },
];

/** The classes the strip authors on an element, in order, without Svelte's scoping class. */
function authoredClasses(element) {
  return [...element.classList].filter((name) => !name.startsWith('svelte-')).join(' ');
}

function tabButtons(root) {
  return [...root.querySelectorAll('[role="tab"]')];
}

function buttonFor(root, id) {
  return tabButtons(root).find((button) => button.id.endsWith(`-${id}`));
}

/** Every mark a tab button renders, in document order, as `{vehicle, text, name}`. */
function marksOn(button) {
  return [
    ...button.querySelectorAll('.manager-chip, .manager-editor-tab-count, .manager-editor-tab-dot'),
  ].map((node) => ({
    chip: node.classList.contains('manager-chip'),
    count: node.classList.contains('manager-editor-tab-count'),
    dot: node.classList.contains('manager-editor-tab-dot'),
    // A named chip speaks its name from a hidden span beside its label, which it hides.
    text: (node.querySelector(':scope > [aria-hidden="true"]') ?? node).textContent.trim(),
    name:
      node.getAttribute('aria-label') ??
      node.querySelector('.manager-chip-name')?.textContent ??
      null,
    role: node.getAttribute('role'),
  }));
}

describe('EditorTabs emits the namespace root its rules are anchored on', () => {
  /* THE ONE ASSERTION IN THIS REPOSITORY THAT READS THE RENDERED ROOT. */
  it('writes `fabricate-tabs` on the tablist, ahead of the caller`s container class', async () => {
    const root = await harness.mount({ tabs: TABS, activeTab: 'roll' });
    const tablist = root.querySelector('[role="tablist"]');
    assert.ok(Boolean(tablist), 'the component must render a tablist at all');
    assert.equal(
      authoredClasses(tablist),
      'fabricate-tabs manager-editor-tabs',
      'the default render must carry the primitive`s own root and the family`s container class, ' +
        'in that order — the root FIRST, because every re-rooted rule in `styles/fabricate.css` ' +
        'names it as the leading compound'
    );
  });

  it('keeps the root when a caller supplies its own container class', async () => {
    // THE CALLER VOCABULARY IS THE POINT.
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      containerClass: 'manager-environment-tabs manager-checks-sections',
    });
    assert.equal(
      authoredClasses(root.querySelector('[role="tablist"]')),
      'fabricate-tabs manager-environment-tabs manager-checks-sections',
      'a caller`s container class replaces the family default and never the root'
    );
  });

  it('writes the root on the TABLIST and not on the tab buttons', async () => {
    // THE MUTATION CONTROL'S TARGET, stated as an assertion so the control has something to
    // flip. Moving the `fabricate-tabs` literal from the container template onto the button
    // template leaves it in the markup, leaves it in `written`, and leaves the area-scope gate`s
    // `rootless` and `gated` clauses green — only this pair of assertions can see it, because
    // only these read WHICH element carries it.
    const root = await harness.mount({ tabs: TABS, activeTab: 'roll' });
    for (const button of tabButtons(root)) {
      assert.ok(
        !button.classList.contains('fabricate-tabs'),
        `${button.id} carries the family root, which belongs on the tablist: every rule in the ` +
          'sheet roots at it as an ANCESTOR of the button, so a root on the button matches the ' +
          'button`s own rules and nothing else'
      );
    }
  });
});

describe('EditorTabs draws the Rail Marker Family', () => {
  it('draws a record count as a bare numeral and NOT as a chip', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: { outcomes: { vehicle: 'count', label: 3 } },
    });
    const marks = marksOn(buttonFor(root, 'outcomes'));
    assert.deepEqual(
      marks.map((mark) => [mark.count, mark.chip, mark.text]),
      [[true, false, '3']],
      'a record count is a bare mono numeral with no fill and no border, which in this tree ' +
        'means it must not be the chip'
    );
  });

  it('draws an issue summary as the chip, and treats an unnamed mark as one', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: {
        roll: { vehicle: 'issue', label: 2, tone: 'warning' },
        // No vehicle named at all: every shipped caller predates the family and passes a
        // bare value or `{label, tone}`, so the unnamed case must keep drawing the chip.
        outcomes: 4,
      },
    });
    const issue = marksOn(buttonFor(root, 'roll'));
    assert.deepEqual(
      issue.map((mark) => [mark.chip, mark.text]),
      [[true, '2']]
    );
    assert.ok(
      buttonFor(root, 'roll').querySelector('.manager-chip').classList.contains('is-warning'),
      'the issue vehicle carries its tone'
    );
    assert.deepEqual(
      marksOn(buttonFor(root, 'outcomes')).map((mark) => [mark.chip, mark.text]),
      [[true, '4']],
      'an unnamed vehicle stays the chip, so no shipped caller changes what it renders'
    );
  });

  it('draws a dot with a text accessible name and no text of its own', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: { roll: { vehicle: 'dot', name: '1 issue' } },
    });
    const marks = marksOn(buttonFor(root, 'roll'));
    assert.deepEqual(
      marks.map((mark) => [mark.dot, mark.text, mark.name, mark.role]),
      [[true, '', '1 issue', 'img']]
    );
  });

  it('drops a dot that has no accessible name rather than drawing a colour-only mark', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: { roll: { vehicle: 'dot' } },
    });
    assert.deepEqual(marksOn(buttonFor(root, 'roll')), []);
  });

  it('renders more than one mark on a tab, in the order the caller listed them', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: {
        outcomes: [
          { vehicle: 'count', label: 3 },
          { vehicle: 'dot', name: '1 issue' },
        ],
      },
    });
    assert.deepEqual(
      marksOn(buttonFor(root, 'outcomes')).map((mark) => [mark.count, mark.dot]),
      [
        [true, false],
        [false, true],
      ],
      'a section may wear a count AND a dot at once'
    );
  });

  it('drops a zero count by default and keeps it when the caller says so', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: {
        roll: { vehicle: 'count', label: 0 },
        outcomes: { vehicle: 'count', label: 0, suppressZero: false },
      },
    });
    assert.deepEqual(marksOn(buttonFor(root, 'roll')), [], 'a zero is suppressed by default');
    assert.deepEqual(
      marksOn(buttonFor(root, 'outcomes')).map((mark) => [mark.count, mark.text]),
      [[true, '0']],
      'a caller whose surface states the count unconditionally keeps its zero'
    );
  });

  it('names each vehicle its own data hook', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      countDataAttr: 'data-x-count',
      dotDataAttr: 'data-x-dot',
      badgeDataAttr: 'data-x-badge',
      badges: {
        roll: [
          { vehicle: 'count', label: 2 },
          { vehicle: 'dot', name: '1 issue' },
        ],
        outcomes: { label: 9, tone: 'danger' },
      },
    });
    assert.equal(root.querySelector('[data-x-count="roll"]').textContent.trim(), '2');
    assert.equal(root.querySelector('[data-x-dot="roll"]').getAttribute('aria-label'), '1 issue');
    assert.equal(
      root.querySelector('[data-x-badge="outcomes"]').getAttribute('data-badge-tone'),
      'danger'
    );
  });

  it('emits aria-controls for every tab by default and only for the selected tab in single-panel mode', async () => {
    const every = await harness.mount({ tabs: TABS, activeTab: 'roll', idStem: 'x' });
    assert.deepEqual(
      tabButtons(every).map((button) => [button.id, button.getAttribute('aria-controls')]),
      [
        ['x-tab-roll', 'x-panel-roll'],
        ['x-tab-outcomes', 'x-panel-outcomes'],
      ],
      'one `idStem` still yields BOTH halves of the shipped id pair, which is what every ' +
        'caller predating the split passes'
    );
    harness.remount();
    const one = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      idStem: 'x',
      activePanelOnly: true,
    });
    assert.deepEqual(
      tabButtons(one).map((button) => button.getAttribute('aria-controls')),
      ['x-panel-roll', null],
      'a strip that renders one panel at a time must not point the others at an IDREF that ' +
        'resolves to nothing'
    );
  });

  it('lets a caller keep a button id stem that is not the panel stem', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      buttonIdStem: 'checks-section',
      panelIdStem: 'checks-panel',
    });
    assert.deepEqual(
      tabButtons(root).map((button) => [button.id, button.getAttribute('aria-controls')]),
      [
        ['checks-section-roll', 'checks-panel-roll'],
        ['checks-section-outcomes', 'checks-panel-outcomes'],
      ]
    );
  });

  it('carries the container hook its caller names', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      'data-checks-sections': '',
    });
    assert.ok(
      Boolean(root.querySelector('[role="tablist"][data-checks-sections]')),
      'the strip container keeps the hook the harness and the View Lab select on'
    );
  });

  it('moves focus with Home and End as well as the arrows', async () => {
    const selected = [];
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'outcomes',
      onSelect: (id) => selected.push(id),
    });
    const end = buttonFor(root, 'roll');
    end.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    assert.deepEqual(selected, ['outcomes']);
    buttonFor(root, 'outcomes').dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'Home', bubbles: true })
    );
    assert.deepEqual(selected, ['outcomes', 'roll']);
  });
});

/** The pass mark is a label. */
describe('EditorTabs takes no glyph from a caller', () => {
  it('draws a tick as the ISSUE chip label, in the same box a count uses', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: { outcomes: { label: '✓', tone: 'neutral', name: 'Everything passes' } },
    });
    const button = buttonFor(root, 'outcomes');
    assert.deepEqual(
      marksOn(button).map((mark) => [mark.chip, mark.text, mark.name]),
      [[true, '✓', 'Everything passes']],
      'the pass state is the issue chip carrying a tick character and an accessible name'
    );
    assert.ok(
      !button.querySelector('.manager-chip > i'),
      'and it draws no glyph, because the primitive emits none for any mark'
    );
  });

  it('ignores an `icon` on every vehicle, so no caller can choose a shape', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: {
        roll: { vehicle: 'count', label: 7, icon: 'fas fa-check' },
        outcomes: { label: '2', tone: 'danger', icon: 'fas fa-check' },
      },
    });
    assert.ok(
      Boolean(buttonFor(root, 'outcomes').querySelector('.manager-chip')),
      'NON-VACUITY: the issue chip is drawn, so its glyph-free rendering is a measurement'
    );
    for (const tab of ['roll', 'outcomes']) {
      assert.ok(
        !buttonFor(root, tab).querySelector('i.fa-check'),
        `${tab}: the mark's class is its drawing, and a caller cannot add to it`
      );
    }
  });

  it('ignores a `class` on an issue mark, so no caller can add to its drawing', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: { outcomes: { label: 2, tone: 'warning', class: 'is-x' } },
    });
    assert.equal(
      authoredClasses(buttonFor(root, 'outcomes').querySelector('.manager-chip')),
      'manager-chip is-warning is-mono is-inspector manager-editor-tab-badge'
    );
  });

  it('still suppresses a chip that carries no label', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: { outcomes: { label: '', tone: 'success' } },
    });
    assert.deepEqual(
      marksOn(buttonFor(root, 'outcomes')),
      [],
      'an empty mark is dropped rather than drawn as an empty box'
    );
  });

  it('draws the premium padlock from `tierGated` alone, never as a mark', async () => {
    const root = await harness.mount({
      tabs: [{ ...TABS[0], tierGated: true }, TABS[1]],
      annotated: true,
      activeTab: 'roll',
      badges: { outcomes: { vehicle: 'premium', label: 'PREMIUM' } },
    });
    assert.equal(buttonFor(root, 'roll').querySelectorAll('.manager-editor-tab-lock').length, 1);
    assert.deepEqual(
      marksOn(buttonFor(root, 'roll')),
      [],
      'the padlock is a tab state, not a mark'
    );
    const outcomes = buttonFor(root, 'outcomes');
    assert.ok(!outcomes.querySelector('.manager-editor-tab-lock'), 'no vehicle draws the padlock');
    assert.deepEqual(
      marksOn(outcomes).map((mark) => [mark.chip, mark.text]),
      [[true, 'PREMIUM']],
      'an unknown vehicle stays the issue chip, so the family keeps its closed set'
    );
  });

  it('keeps the dot judged on its NAME, which is the only thing it renders', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: { outcomes: { vehicle: 'dot', name: '1 issue' } },
    });
    assert.deepEqual(
      marksOn(buttonFor(root, 'outcomes')).map((mark) => mark.name),
      ['1 issue'],
      'a named dot draws; a nameless one is dropped by the rule above it'
    );
  });
});

describe('EditorTabs names the Validation tab`s toned counts', () => {
  const VALIDATION = [
    ...TABS,
    {
      id: 'validation',
      icon: 'fas fa-clipboard-check',
      label: 'Validation',
    },
  ];
  const nameFor = async (badges, tabs = VALIDATION) => {
    const root = await harness.mount({ tabs, activeTab: 'roll', badges });
    return buttonFor(root, 'validation').getAttribute('aria-label');
  };

  it('states severity and counts, with singular and plural forms', async () => {
    assert.equal(
      await nameFor({
        validation: [
          { label: '2', tone: 'danger' },
          { label: '1', tone: 'warning' },
        ],
      }),
      'Validation, 2 blocking, 1 warning'
    );
    assert.equal(
      await nameFor({ validation: { label: '3', tone: 'warning' } }),
      'Validation, 3 warnings'
    );
  });

  it('localizes the names through the app localizer, and calls no game.i18n without one', async () => {
    const blocking = { validation: { label: '1', tone: 'danger' } };
    const asked = [];
    const shipped = globalThis.game.i18n.localize;
    globalThis.game.i18n.localize = (key) => {
      asked.push(key);
      return key;
    };
    try {
      assert.equal(
        await nameFor(blocking),
        'Validation, 1 blocking',
        'the English, with no localizer'
      );
      assert.deepEqual(asked, [], 'and no game.i18n call');
    } finally {
      globalThis.game.i18n.localize = shipped;
    }
    harness.remount();
    const { APP_LOCALIZER } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
    const copy = {
      'FABRICATE.Admin.Manager.Validation.TabBlockingOne': '{count} bloquant',
      'FABRICATE.Admin.Manager.Validation.TabNameWithIssues': '{label} : {issues}',
    };
    const context = new Map([[APP_LOCALIZER, (key) => copy[key] ?? key]]);
    const root = await harness.mount(
      { tabs: VALIDATION, activeTab: 'roll', badges: blocking },
      { context }
    );
    assert.equal(
      buttonFor(root, 'validation').getAttribute('aria-label'),
      'Validation : 1 bloquant'
    );
  });

  it('leaves a clean tab, another tab and a self-naming mark as they were', async () => {
    assert.equal(await nameFor({}), null, 'no marks, no name');
    const root = await harness.mount({
      tabs: VALIDATION,
      activeTab: 'roll',
      badges: {
        outcomes: { label: '2', tone: 'danger' },
        validation: { label: '2', tone: 'danger', name: 'Two issues' },
      },
    });
    assert.equal(buttonFor(root, 'outcomes').getAttribute('aria-label'), null);
    assert.equal(buttonFor(root, 'validation').getAttribute('aria-label'), null);
  });
});

describe('EditorTabs names what a record count counts', () => {
  const nameOf = async (badges, tabs = TABS) => {
    const root = await harness.mount({ tabs, activeTab: 'roll', badges });
    return buttonFor(root, 'outcomes').getAttribute('aria-label');
  };

  it('composes the tab name from its label and the count mark`s unit', async () => {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'roll',
      badges: { outcomes: { vehicle: 'count', label: 3, name: '3 outcomes' } },
    });
    const button = buttonFor(root, 'outcomes');
    assert.equal(button.getAttribute('aria-label'), 'Outcomes, 3 outcomes');
    assert.deepEqual(
      marksOn(button).map((mark) => [mark.count, mark.text, mark.name]),
      [[true, '3', null]],
      'the numeral stays the bare visible mark and takes no label of its own'
    );
  });

  it('keeps a named dot beside the named count in the one tab name', async () => {
    assert.equal(
      await nameOf({
        outcomes: [
          { vehicle: 'count', label: 3, name: '3 outcomes' },
          { vehicle: 'dot', name: '1 issue' },
        ],
      }),
      'Outcomes, 3 outcomes, 1 issue'
    );
  });

  it('joins the label and the unit through a localizable template', async () => {
    const { APP_LOCALIZER } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
    const copy = { 'FABRICATE.Admin.Manager.TabCounts.TabNameWithCounts': '{label} : {counts}' };
    const context = new Map([[APP_LOCALIZER, (key) => copy[key] ?? key]]);
    const root = await harness.mount(
      {
        tabs: TABS,
        activeTab: 'roll',
        badges: { outcomes: { vehicle: 'count', label: 3, name: '3 outcomes' } },
      },
      { context }
    );
    assert.equal(buttonFor(root, 'outcomes').getAttribute('aria-label'), 'Outcomes : 3 outcomes');
  });

  it('keeps a named issue chip beside the named count in the one tab name', async () => {
    assert.equal(
      await nameOf({
        outcomes: [
          { vehicle: 'count', label: 3, name: '3 outcomes' },
          { label: '2', tone: 'warning', name: '2 warnings' },
        ],
      }),
      'Outcomes, 3 outcomes, 2 warnings'
    );
  });

  it('leaves an unnamed count, an undrawn zero and a tab`s own name as they were', async () => {
    assert.equal(await nameOf({ outcomes: { vehicle: 'count', label: 3 } }), null);
    assert.equal(
      await nameOf({ outcomes: { vehicle: 'count', label: 0, name: '0 outcomes' } }),
      null,
      'a suppressed zero draws nothing, so it names nothing'
    );
    assert.equal(
      await nameOf({
        outcomes: { vehicle: 'count', label: 0, name: '0 outcomes', suppressZero: false },
      }),
      'Outcomes, 0 outcomes'
    );
    const root = await harness.mount({
      tabs: [{ ...TABS[1], ariaLabel: 'Outcomes tab' }],
      activeTab: 'outcomes',
      annotated: true,
      badges: { outcomes: { vehicle: 'count', label: 3, name: '3 outcomes' } },
    });
    assert.equal(buttonFor(root, 'outcomes').getAttribute('aria-label'), 'Outcomes tab');
  });
});

describe('EditorTabs names a tab by its own count', () => {
  const COUNTED = [TABS[0], { ...TABS[1], count: 2 }];
  const localized = async () => {
    const { APP_LOCALIZER } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
    const copy = { 'FABRICATE.Admin.Manager.TabCounts.TabNameWithCounts': '{label} : {counts}' };
    return new Map([[APP_LOCALIZER, (key) => copy[key] ?? key]]);
  };

  it('joins the label and its own count through no lang key, under a localizer that rewrites the template', async () => {
    const root = await harness.mount(
      { tabs: COUNTED, activeTab: 'roll' },
      { context: await localized() }
    );
    assert.equal(buttonFor(root, 'outcomes').getAttribute('aria-label'), 'Outcomes, 2');
  });

  it('joins a named mark after the own count, through the localizable template', async () => {
    const badges = { outcomes: { vehicle: 'dot', name: '1 issue' } };
    let root = await harness.mount({ tabs: COUNTED, activeTab: 'roll', badges });
    assert.equal(buttonFor(root, 'outcomes').getAttribute('aria-label'), 'Outcomes, 2, 1 issue');
    harness.remount();
    root = await harness.mount(
      { tabs: COUNTED, activeTab: 'roll', badges },
      { context: await localized() }
    );
    assert.equal(buttonFor(root, 'outcomes').getAttribute('aria-label'), 'Outcomes, 2 : 1 issue');
  });

  it('yields to an annotated tab’s own name, which leaves the hidden numeral out of it', async () => {
    const root = await harness.mount({
      tabs: [TABS[0], { ...COUNTED[1], ariaLabel: 'Outcomes tab' }],
      activeTab: 'roll',
      annotated: true,
    });
    const button = buttonFor(root, 'outcomes');
    assert.equal(button.getAttribute('aria-label'), 'Outcomes tab');
    assert.equal(
      button.querySelector('.manager-editor-tab-count').getAttribute('aria-hidden'),
      'true'
    );
  });
});
