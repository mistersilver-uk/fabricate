/**
 * `<ListRow>`. The dense read-only form is pinned first, as markup over a fixture
 * matrix and as the sheet's dense rules, so the selectable form provably leaves it unchanged.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import postcssScss from 'postcss-scss';

import { createRawSnippet } from '../../node_modules/svelte/src/index-client.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { NON_PHRASING_CONTENT } from '../helpers/listRowContract.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const component = (name) => `src/ui/svelte/components/${name}.svelte`;

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-list-row-form-',
  compiledModules: ['Medallion', 'ListRow'].map(component),
  componentPath: component('ListRow'),
  rootClass: 'fabricate fabricate-app',
});

const snippet = (html) => createRawSnippet(() => ({ render: () => html }));

/**
 * Rendered markup: elements, attributes in emitted order and text. Svelte's comment anchors and
 * whitespace-only text runs are dropped (neither renders inside the flex root), as is a scoping
 * hash, which belongs to the Medallion's stylesheet rather than to this row.
 */
function serialize(node) {
  if (node.nodeType === 3) return node.textContent.trim() === '' ? '' : node.textContent;
  if (node.nodeType !== 1) return '';
  const attributes = [...node.attributes]
    .map(({ name, value }) => {
      const kept = name === 'class' ? value.replaceAll(/\s*svelte-[a-z0-9]+/g, '').trim() : value;
      return ` ${name}="${kept}"`;
    })
    .join('');
  const tag = node.tagName.toLowerCase();
  return `<${tag}${attributes}>${[...node.childNodes].map(serialize).join('')}</${tag}>`;
}

const GLYPH =
  '<span class="fab-medallion is-corner-6" data-medallion="glyph" style="width: 22px; height: 22px;">';
const BOX = `${GLYPH}<i aria-hidden="true" class="fas fa-box"></i></span>`;
const NAME = (name) => `<span class="fabricate-list-row-name" title="${name}">${name}</span>`;

/** The dense matrix: every read-only prop the shipped form takes, and no prop the form adds. */
const DENSE_MATRIX = Object.freeze([
  [
    'name only',
    { name: 'Iron Ingot' },
    `<div class="fabricate-list-row" data-list-row="dense">${BOX}${NAME('Iron Ingot')}</div>`,
  ],
  [
    'art, quantity, detail and trailing',
    {
      name: 'Steel Ingot',
      art: 'icons/svg/item-bag.svg',
      quantity: '×2',
      detail: 'Stage 1',
      trailing: snippet('<span class="probe-trailing">42%</span>'),
    },
    '<div class="fabricate-list-row" data-list-row="dense">' +
      '<span class="fab-medallion is-corner-6" data-medallion="image" style="width: 22px; height: 22px;">' +
      '<img class="fab-medallion-img" src="icons/svg/item-bag.svg" alt=""></img></span>' +
      NAME('Steel Ingot') +
      '<span class="fabricate-list-row-detail">Stage 1</span>' +
      '<span class="fabricate-list-row-quantity">×2</span>' +
      '<span class="probe-trailing">42%</span></div>',
  ],
  [
    'a tinted glyph',
    { name: 'Ironwort', icon: 'fas fa-leaf', tint: 'sage', quantity: 3 },
    '<div class="fabricate-list-row" data-list-row="dense">' +
      '<span class="fab-medallion is-corner-6" data-medallion="glyph" data-medallion-tint="sage" ' +
      'style="width: 22px; height: 22px; --fab-medallion-tint: var(--fab-tag-sage);">' +
      '<i aria-hidden="true" class="fas fa-leaf"></i></span>' +
      NAME('Ironwort') +
      '<span class="fabricate-list-row-quantity">3</span></div>',
  ],
  [
    'tone neutral',
    { name: 'Copper', tone: 'neutral', quantity: '×1' },
    `<div class="fabricate-list-row" data-list-row="dense">${BOX}${NAME('Copper')}` +
      '<span class="fabricate-list-row-quantity">×1</span></div>',
  ],
  [
    'tone positive at a zero quantity',
    { name: 'Copper', tone: 'positive', quantity: 0 },
    `<div class="fabricate-list-row is-positive" data-list-row="dense">${BOX}${NAME('Copper')}` +
      '<span class="fabricate-list-row-quantity">0</span></div>',
  ],
  [
    'muted with no quantity',
    { name: 'Tin', muted: true, quantity: null, detail: 'Not recorded' },
    `<div class="fabricate-list-row is-muted" data-list-row="dense">${BOX}${NAME('Tin')}` +
      '<span class="fabricate-list-row-detail">Not recorded</span></div>',
  ],
  [
    'truncateName',
    { name: 'A very long material name', truncateName: true, detail: 'Consumed' },
    `<div class="fabricate-list-row is-truncated" data-list-row="dense">${BOX}` +
      NAME('A very long material name') +
      '<span class="fabricate-list-row-detail" title="Consumed">Consumed</span></div>',
  ],
  [
    'class and a root hook',
    { name: 'Bronze', class: 'probe-caller', 'data-probe-row': 'b1' },
    '<div class="fabricate-list-row probe-caller" data-probe-row="b1" data-list-row="dense">' +
      `${BOX}${NAME('Bronze')}</div>`,
  ],
  [
    'a name on a root with a role',
    { name: 'Bronze', role: 'listitem', ariaLabel: 'Bronze, locked' },
    '<div class="fabricate-list-row" aria-label="Bronze, locked" role="listitem" data-list-row="dense">' +
      `${BOX}${NAME('Bronze')}</div>`,
  ],
  [
    'no name on a root without a role',
    { name: 'Bronze', ariaLabel: 'Bronze, locked' },
    `<div class="fabricate-list-row" data-list-row="dense">${BOX}${NAME('Bronze')}</div>`,
  ],
]);

/** The sheet's dense rules as shipped before the selectable form existed. */
const DENSE_CSS = [
  '.fabricate-list-row {',
  '  display: flex;',
  '  align-items: center;',
  '  min-width: 0;',
  '  gap: var(--fab-space-2);',
  '  padding: var(--fab-space-2) var(--fab-space-3);',
  '  border: 1px solid var(--fab-border);',
  '  border-radius: 9px;',
  '  background: var(--fab-bg-1);',
  '  color: var(--fab-text-muted);',
  '  font-size: 10.5px;',
  '}',
  '',
  '.fabricate-list-row .fabricate-list-row-name {',
  '  min-width: 0;',
  '  flex: 1 1 auto;',
  '  color: var(--fab-text);',
  '  font-family: var(--font-body, var(--font-primary, sans-serif));',
  '  font-size: 12px;',
  '  font-weight: 600;',
  '  overflow-wrap: anywhere;',
  '}',
  '',
  '.fabricate-list-row .fabricate-list-row-quantity {',
  '  flex: 0 0 auto;',
  '  font-family: var(--fab-font-mono);',
  '  font-weight: 500;',
  '  font-variant-numeric: tabular-nums;',
  '}',
  '',
  '.fabricate-list-row.is-truncated .fabricate-list-row-name,',
  '.fabricate-list-row.is-truncated .fabricate-list-row-detail {',
  '  overflow: hidden;',
  '  text-overflow: ellipsis;',
  '  white-space: nowrap;',
  '}',
  '',
  '.fabricate-list-row.is-truncated .fabricate-list-row-detail {',
  '  flex: 0 1 50%;',
  '}',
  '',
  '.fabricate-list-row .fabricate-list-row-detail {',
  '  min-width: 0;',
  '  overflow-wrap: anywhere;',
  '}',
  '',
  '.fabricate-list-row.is-positive {',
  '  border-color: var(--fab-success-border);',
  '  background: var(--fab-success-soft);',
  '  color: var(--fab-text-secondary);',
  '}',
  '',
  '.fabricate-list-row.is-muted {',
  '  border-style: dashed;',
  '}',
  '',
  '.fabricate-list-row.is-muted .fabricate-list-row-name {',
  '  color: var(--fab-text-muted);',
  '}',
].join('\n');

const SHEET = readStylesheet().replaceAll('\r\n', '\n');

/** Dynamic states and pseudo-elements, stripped so a selector is matched as the element it paints. */
const DYNAMIC_PARTS =
  /::?(?:after|before|hover|focus-visible|focus-within|focus|active|enabled|disabled)\b/g;

/** Every selector naming the row family, inside at-rules too, its dynamic parts stripped. */
function familySelectors(sheet) {
  const found = [];
  postcssScss.parse(sheet).walkRules((rule) => {
    for (const selector of rule.selectors) {
      if (!/fabricate-list-row|data-list-row/.test(selector)) continue;
      found.push(selector.replaceAll(DYNAMIC_PARTS, '').replaceAll(/:not\(\s*\)/g, ''));
    }
  });
  return found;
}

/** One rule per shape a class-only reading of the sheet lets through. */
const BYPASSES = Object.freeze([
  '.fabricate-list-row:not(.is-form) { padding: 0; }',
  "[data-list-row='dense'] { padding: 0; }",
  '.fabricate-list-row .fab-medallion { width: 30px; }',
  '@container (min-width: 1px) { .fabricate-list-row.is-muted { border-style: solid; } }',
  '@media (min-width: 1px) { .fabricate-list-row:hover { opacity: 0.5; } }',
  '.fabricate-list-row:has(> .fabricate-list-row-name) { gap: 0; }',
]);

describe('ListRow dense form is unchanged', () => {
  before(() => harness.setup());
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  for (const [label, props, markup] of DENSE_MATRIX) {
    it(`renders the pinned dense markup: ${label}`, async () => {
      const target = await harness.mount(props);
      const rows = target.querySelectorAll('[data-list-row]');
      assert.equal(rows.length, 1, 'one row');
      assert.equal(serialize(rows[0]), markup);
    });
  }

  it('keeps the dense rules of the sheet byte for byte, once', () => {
    assert.ok(SHEET.includes(DENSE_CSS), 'the dense block is present and unchanged');
    assert.equal(SHEET.indexOf(DENSE_CSS), SHEET.lastIndexOf(DENSE_CSS), 'and written once');
  });

  it('adds no rule outside the pinned block that matches any element of a dense row', async () => {
    const sheet = familySelectors(SHEET.replace(DENSE_CSS, ''));
    const probes = BYPASSES.map(familySelectors);
    const formOnly = familySelectors('.fabricate-list-row.is-card { gap: 0; }');
    const reached = new Set();
    for (const [, props] of DENSE_MATRIX) {
      const target = await harness.mount(props);
      const row = target.querySelector('[data-list-row]');
      const elements = [row, ...row.querySelectorAll('*')];
      for (const selector of [...sheet, ...probes.flat(), ...formOnly]) {
        if (elements.some((element) => element.matches(selector))) reached.add(selector);
      }
      harness.remount();
    }
    assert.ok(sheet.length > 0, 'the sheet names the row family');
    assert.deepEqual(
      sheet.filter((selector) => reached.has(selector)),
      [],
      'a new rule must name a class or state the dense row never has'
    );
    for (const [index, selectors] of probes.entries()) {
      assert.ok(
        selectors.length > 0 && selectors.every((selector) => reached.has(selector)),
        `the guard sees ${BYPASSES[index]}`
      );
    }
    assert.ok(
      formOnly.every((selector) => !reached.has(selector)),
      'and passes a form-only rule'
    );
  });
});

/** A row with every region filled, so each assertion below is over the full form. */
function fullRow(overrides = {}) {
  return {
    name: 'Healing Potion',
    art: 'icons/svg/item-bag.svg',
    markSize: 30,
    badges: snippet('<span class="probe-badge">In progress</span>'),
    meta: snippet('<span class="probe-meta">Stage 1 of 2</span>'),
    children: snippet('<span class="probe-children">A gentle tonic.</span>'),
    aside: snippet('<div class="probe-aside"><div role="meter" aria-label="Progress"></div></div>'),
    trailing: snippet('<button type="button" class="probe-trailing">Favourite</button>'),
    ...overrides,
  };
}

const controlOf = (target) => target.querySelector('.fabricate-list-row-open');

/** The declarations of the one sheet rule whose selector list names `selector`, as a map. */
function declarationsFor(selector) {
  const rules = [];
  postcssScss.parse(SHEET).walkRules((rule) => {
    if (rule.selectors.includes(selector)) rules.push(rule);
  });
  assert.equal(rules.length, 1, `one rule names ${selector}`);
  const declarations = new Map();
  rules[0].walkDecls(({ prop, value }) => declarations.set(prop, value));
  return declarations;
}

describe('ListRow selectable form, as the sheet declares it', () => {
  it('stacks the overlay above the aside and below the content and trailing controls', () => {
    const overlay = declarationsFor('.fabricate-list-row > button.fabricate-list-row-open::after');
    const content = declarationsFor('.fabricate-list-row > .fabricate-list-row-open > *');
    const trailing = declarationsFor('.fabricate-list-row > .fabricate-list-row-trailing');
    const aside = declarationsFor('.fabricate-list-row > .fabricate-list-row-aside');
    const root = declarationsFor('.fabricate-list-row.is-form');
    assert.equal(root.get('position'), 'relative', 'the overlay is placed against the root');
    assert.equal(root.get('isolation'), 'isolate', 'and its layers stay inside the row');
    assert.equal(overlay.get('content'), "''", 'the overlay is drawn at all');
    assert.equal(overlay.get('position'), 'absolute');
    assert.equal(overlay.get('inset'), '-1px', 'and covers the whole row, its border included');
    const layer = (rule) => Number(rule.get('z-index'));
    assert.ok(layer(aside) < layer(overlay), 'a click on the aside lands on the control');
    for (const above of [content, trailing]) {
      assert.ok(layer(above) > layer(overlay), 'content and trailing controls sit above it');
      assert.equal(above.get('pointer-events'), 'auto', "undoing core's `button > *` rule");
    }
  });

  it('insets the dense selectable row so four Active runs share the Journal with four Finished', () => {
    const root = declarationsFor('.fabricate-list-row.is-form');
    assert.deepEqual(
      [root.get('padding'), root.get('row-gap')],
      ['var(--fab-space-1) var(--fab-space-2)', 'var(--fab-space-1)'],
      "a timed run row measures 63.9px here, and 75.9px at the dense specimen's space-2/space-3 " +
        'inset and space-2 gap, against the 64px each of four Active rows has'
    );
  });

  it('rings a focused row on its overlay, inside the row, and never on the button itself', () => {
    const own = declarationsFor('.fabricate-list-row > .fabricate-list-row-open:focus-visible');
    const ring = declarationsFor(
      '.fabricate-list-row > .fabricate-list-row-open:focus-visible::after'
    );
    assert.equal(own.get('outline'), 'none', "the button's own ring would hug its content");
    assert.deepEqual(
      [ring.get('inset'), ring.get('outline'), ring.get('outline-offset')],
      ['0', '2px solid var(--fab-accent)', '-2px'],
      "drawn inside the row's edge, where a scrolling list cannot clip it"
    );
  });

  it('draws the selected fill and edge from the pressed state alone', () => {
    const edge = declarationsFor(
      ".fabricate-list-row:has(> .fabricate-list-row-open[aria-pressed='true'])"
    );
    assert.equal(edge.get('border-color'), 'var(--fab-accent-border)');
    const fill = declarationsFor(
      ".fabricate-list-row:not(.is-danger):has(> .fabricate-list-row-open[aria-pressed='true'])"
    );
    assert.equal(
      fill.get('background'),
      'var(--fab-surface-active)',
      'a selected row is a fill behind the edge; a danger row keeps its ground'
    );
  });
});

describe('ListRow selectable form', () => {
  before(() => harness.setup());
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  it('draws one native button holding phrasing content only, with the block regions beside it', async () => {
    const target = await harness.mount(fullRow({ onOpen: () => {} }));
    const row = target.querySelector('[data-list-row]');
    const buttons = row.querySelectorAll('button.fabricate-list-row-open');
    assert.equal(buttons.length, 1, 'one control per row');
    const control = buttons[0];
    assert.equal(control.getAttribute('type'), 'button');
    assert.equal(control.getAttribute('data-keyboard-focus'), 'true');
    assert.ok(!row.querySelector(':scope button button'), 'no control nests another');
    const blocks = [...control.querySelectorAll(NON_PHRASING_CONTENT)];
    assert.deepEqual(
      blocks.map((node) => node.tagName.toLowerCase()),
      [],
      'no block content inside'
    );
    for (const part of ['probe-badge', 'probe-meta', 'probe-children']) {
      assert.ok(control.querySelector(`.${part}`), `${part} sits inside the control`);
    }
    const aside = row.querySelector('.fabricate-list-row-aside');
    assert.ok(aside?.querySelector('[role="meter"]'), 'the meter sits in the aside');
    assert.equal(aside.parentElement, row, 'the aside is a child of the root');
    const trailing = row.querySelector('.probe-trailing').parentElement;
    assert.ok(
      trailing.matches('.fabricate-list-row-trailing'),
      "trailing sits in the row's wrapper"
    );
    assert.equal(trailing.parentElement, row, 'beside the control');
    assert.ok(row.classList.contains('is-form'), 'the root carries the form class');
    assert.equal(row.querySelector('.fab-medallion').style.width, '30px', 'the 30px rung');
  });

  it('lists the region ids in aria-describedby, then the caller’s, each resolving', async () => {
    const target = await harness.mount(
      fullRow({ onOpen: () => {}, openProps: { 'aria-describedby': 'caller-note' } })
    );
    const ids = controlOf(target).getAttribute('aria-describedby').split(' ');
    assert.equal(ids.length, 4, ids.join(' '));
    assert.equal(ids.at(-1), 'caller-note', "the caller's id comes last");
    const regions = ids.slice(0, 3).map((id) => target.querySelector(`[id="${id}"]`));
    assert.deepEqual(
      regions.map((node) => node?.className),
      ['fabricate-list-row-meta', 'fabricate-list-row-children', 'fabricate-list-row-aside']
    );
  });

  it('states aria-pressed only when `selected` is given', async () => {
    const seen = [];
    for (const selected of [undefined, false, true]) {
      const target = await harness.mount({ name: 'Run', onOpen: () => {}, selected });
      seen.push(controlOf(target).getAttribute('aria-pressed'));
      harness.remount();
    }
    assert.deepEqual(seen, [null, 'false', 'true'], 'an action row states no pressed state');
  });

  it("merges the caller's class and drops the attributes the control owns", async () => {
    let siteClicks = 0;
    let opened = 0;
    const target = await harness.mount({
      name: 'Run',
      selected: true,
      onOpen: () => {
        opened += 1;
      },
      openProps: {
        class: ['journal-run-card', 'is-selected'],
        role: 'link',
        tabindex: '-1',
        type: 'submit',
        'aria-pressed': 'mixed',
        'data-keyboard-focus': 'false',
        disabled: true,
        onclick: () => {
          siteClicks += 1;
        },
        onclickcapture: () => {
          siteClicks += 1;
        },
        'data-run-id': 'r1',
        title: 'Open the run',
      },
    });
    const control = controlOf(target);
    assert.deepEqual(
      [...control.classList],
      ['fabricate-list-row-open', 'journal-run-card', 'is-selected']
    );
    assert.ok(!control.hasAttribute('role'), 'the caller cannot re-role the control');
    assert.ok(!control.hasAttribute('tabindex'), 'nor take it out of the tab order');
    assert.equal(control.getAttribute('type'), 'button');
    assert.equal(control.getAttribute('aria-pressed'), 'true', 'the pressed state is the row’s');
    assert.equal(control.getAttribute('data-keyboard-focus'), 'true');
    assert.ok(!control.disabled, "nor disable it; `disabled` is the row's own prop");
    assert.equal(control.getAttribute('data-run-id'), 'r1', 'a hook passes through');
    assert.equal(control.getAttribute('title'), 'Open the run');
    control.click();
    assert.deepEqual([opened, siteClicks], [1, 0], 'activation is onOpen alone');
  });

  it("keeps a caller's own data-tooltip-text when the row is given no tooltip", async () => {
    const target = await harness.mount({
      name: 'Card',
      onOpen: () => {},
      openProps: { 'data-tooltip-text': 'From the caller' },
    });
    assert.equal(controlOf(target).getAttribute('data-tooltip-text'), 'From the caller');
  });

  it('hands onOpen the activating event, so a modifier reaches the caller', async () => {
    let received = null;
    const target = await harness.mount({
      name: 'Card',
      onOpen: (event) => {
        received = event;
      },
    });
    controlOf(target).dispatchEvent(
      new globalThis.MouseEvent('click', { bubbles: true, shiftKey: true })
    );
    assert.equal(received?.shiftKey, true);
  });

  it('passes other handlers through to the control', async () => {
    const keys = [];
    const target = await harness.mount({
      name: 'Card',
      onOpen: () => {},
      openProps: {
        onkeydown: (event) => {
          keys.push(event.key);
        },
        draggable: 'true',
      },
    });
    const control = controlOf(target);
    control.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    assert.deepEqual(keys, ['Enter']);
    assert.equal(control.getAttribute('draggable'), 'true');
  });

  it('refuses a click while disabled', async () => {
    let opened = 0;
    const target = await harness.mount({
      name: 'Component',
      disabled: true,
      onOpen: () => {
        opened += 1;
      },
    });
    const control = controlOf(target);
    assert.equal(control.disabled, true);
    control.click();
    assert.equal(opened, 0);
  });

  it('opens nothing from a trailing control', async () => {
    let opened = 0;
    const target = await harness.mount(
      fullRow({
        onOpen: () => {
          opened += 1;
        },
      })
    );
    target.querySelector('.probe-trailing').click();
    assert.equal(opened, 0);
    target.querySelector('.probe-meta').click();
    assert.equal(opened, 1, 'while content inside the control opens it');
  });

  it('renders an inert div for openProps alone, and no wrapper with neither', async () => {
    let clicks = 0;
    const inert = await harness.mount(
      fullRow({
        openProps: {
          class: 'site-static',
          role: 'button',
          tabindex: '0',
          'aria-pressed': 'true',
          'data-keyboard-focus': 'true',
          onclick: () => {
            clicks += 1;
          },
        },
      })
    );
    const wrapper = controlOf(inert);
    assert.equal(wrapper.tagName, 'DIV');
    assert.ok(wrapper.classList.contains('site-static'));
    for (const owned of ['role', 'tabindex', 'aria-pressed', 'data-keyboard-focus']) {
      assert.ok(!wrapper.hasAttribute(owned), `the inert wrapper drops ${owned}`);
    }
    wrapper.click();
    assert.equal(clicks, 0, 'and the click handler');
    assert.equal(inert.querySelectorAll('button').length, 1, 'only the trailing button remains');
    harness.remount();
    const bare = await harness.mount(fullRow({ trailing: null }));
    assert.ok(!controlOf(bare), 'no wrapper');
    assert.equal(bare.querySelectorAll('button, [tabindex]').length, 0, 'nothing is focusable');
    assert.ok(bare.querySelector('.fabricate-list-row-body'), 'the regions still render');
  });

  // An inventory card's `interactive` toggle: one root throughout.
  it('swaps the button for the inert div in the same root when onOpen goes, and back', async () => {
    const props = {
      name: 'Iron Ingot',
      layout: 'card',
      openProps: { class: 'site-card' },
      leading: snippet('<span class="probe-leading"></span>'),
    };
    const target = await harness.mount({ ...props, onOpen: () => {} });
    const row = target.querySelector('[data-list-row]');
    const classes = [...row.classList].join(' ');
    for (const [onOpen, tag] of [
      [null, 'DIV'],
      [() => {}, 'BUTTON'],
    ]) {
      await harness.setProps({ ...props, onOpen });
      assert.ok(target.querySelector('[data-list-row]') === row, 'the same root');
      assert.equal([...row.classList].join(' '), classes, 'with the same classes');
      const wrapper = controlOf(target);
      assert.equal(wrapper.tagName, tag);
      assert.ok(wrapper.querySelector(':scope > .fabricate-list-row-leading > .probe-leading'));
    }
  });

  it('draws each mark rung literally, and takes 22 for any other value', async () => {
    const widths = [];
    const warned = [];
    const warn = console.warn;
    console.warn = (message) => {
      warned.push(String(message));
    };
    try {
      for (const markSize of [22, 26, 28, 30, 34, 38, 36]) {
        const target = await harness.mount({ name: 'Mark', onOpen: () => {}, markSize });
        widths.push(target.querySelector('.fab-medallion').style.width);
        harness.remount();
      }
    } finally {
      console.warn = warn;
    }
    assert.deepEqual(widths, ['22px', '26px', '28px', '30px', '34px', '38px', '22px']);
    assert.equal(warned.length, 1, warned.join(' | '));
    assert.match(warned[0], /markSize/);
  });

  it('lets `leading` replace the mark, and names the density, layout and danger tone', async () => {
    const target = await harness.mount({
      name: 'Glade',
      density: 'default',
      layout: 'card',
      tone: 'danger',
      nameClass: 'site-name',
      leading: snippet('<span class="probe-leading"></span>'),
    });
    const row = target.querySelector('[data-list-row]');
    assert.equal(row.getAttribute('data-list-row'), 'default');
    for (const name of ['is-form', 'is-default', 'is-card', 'is-danger']) {
      assert.ok(row.classList.contains(name), name);
    }
    assert.ok(
      row.querySelector('.probe-leading')?.parentElement.matches('.fabricate-list-row-leading'),
      "the leading snippet renders in the row's own wrapper"
    );
    assert.ok(!row.querySelector('.fab-medallion'), 'in place of the mark');
    assert.ok(row.querySelector('.fabricate-list-row-name.site-name'), 'the site name class');
  });
});

describe('ListRow inset and detailAlign', () => {
  before(() => harness.setup());
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  /** The root's class list and attribute names for one mount. */
  async function rootOf(props) {
    const target = await harness.mount(props);
    const row = target.querySelector('[data-list-row]');
    const seen = { classes: [...row.classList], attributes: row.getAttributeNames() };
    harness.remount();
    return seen;
  }

  it('writes is-row-inset only on a dense selectable form given `inset="row"`', async () => {
    const open = () => {};
    const cases = [
      ['the default', { name: 'Idol', onOpen: open }, false],
      ['a dense form', { name: 'Idol', onOpen: open, inset: 'row' }, true],
      ['a dense row with no form prop', { name: 'Idol', inset: 'row' }, false],
      [
        'the default density',
        { name: 'Idol', onOpen: open, density: 'default', inset: 'row' },
        false,
      ],
      ['the card layout', { name: 'Idol', onOpen: open, layout: 'card', inset: 'row' }, false],
    ];
    const seen = [];
    for (const [label, props] of cases) {
      const { classes, attributes } = await rootOf(props);
      seen.push([label, classes.includes('is-row-inset')]);
      assert.ok(!attributes.includes('inset'), `${label}: the prop never reaches the root`);
    }
    assert.deepEqual(
      seen,
      cases.map(([label, , expected]) => [label, expected])
    );
  });

  it('writes is-detail-end for `detailAlign="end"` alone', async () => {
    const end = await rootOf({ name: 'Idol', detail: 'Recipe', detailAlign: 'end' });
    const start = await rootOf({ name: 'Idol', detail: 'Recipe' });
    assert.ok(end.classes.includes('is-detail-end'));
    assert.ok(!start.classes.includes('is-detail-end'), 'the default keeps the detail column');
    assert.ok(!end.attributes.includes('detailalign'), 'the prop never reaches the root');
  });

  it('writes is-body-fill only on a form row given `bodyBasis="fill"`', async () => {
    const open = () => {};
    const cases = [
      ['the default form', { name: 'Idol', onOpen: open }, false],
      ['a dense row with no form prop', { name: 'Idol', bodyBasis: 'fill' }, false],
      ['a filled form', { name: 'Idol', onOpen: open, bodyBasis: 'fill' }, true],
    ];
    const seen = [];
    for (const [label, props] of cases) {
      const { classes, attributes } = await rootOf(props);
      seen.push([label, classes.includes('is-body-fill')]);
      assert.ok(!attributes.includes('bodybasis'), `${label}: the prop never reaches the root`);
    }
    assert.deepEqual(
      seen,
      cases.map(([label, , expected]) => [label, expected])
    );
  });

  it('keeps inset and detailAlign out of the byte-pinned DENSE_MATRIX, so the markup pin covers their absent defaults', () => {
    for (const [label, props] of DENSE_MATRIX) {
      assert.ok(!('inset' in props) && !('detailAlign' in props), label);
    }
  });
});

describe('ListRow asideControls', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  const ASIDE = '.fabricate-list-row.is-aside-controls > .fabricate-list-row-aside';
  const layer = (rule) => Number(rule.get('z-index'));

  it('lifts the aside’s controls and a radiogroup’s whole box above the overlay, and leaves the rest beneath', () => {
    const overlay = declarationsFor('.fabricate-list-row > button.fabricate-list-row-open::after');
    const aside = declarationsFor(ASIDE);
    const controls = declarationsFor(`${ASIDE} button`);
    assert.equal(aside.get('z-index'), 'auto', 'the aside is no stacking context of its own');
    assert.equal(controls.get('position'), 'relative');
    assert.ok(layer(controls) > layer(overlay), 'a radio in the aside takes its own click');
    for (const control of ['input', 'a[href]', "[role='radiogroup']"]) {
      assert.deepEqual(declarationsFor(`${ASIDE} ${control}`), controls, control);
    }
    assert.equal(controls.get('pointer-events'), 'auto');
    const chips = declarationsFor('.fabricate-list-row > .fabricate-list-row-aside');
    assert.ok(layer(chips) < layer(overlay), 'without the prop the aside lies beneath the overlay');
  });

  it('writes is-aside-controls only when asked and an aside is drawn', async () => {
    const lifted = await harness.mount(fullRow({ onOpen: () => {}, asideControls: true }));
    assert.ok(lifted.querySelector('.fabricate-list-row').classList.contains('is-aside-controls'));
    harness.remount();
    const bare = await harness.mount(
      fullRow({ onOpen: () => {}, asideControls: true, aside: null })
    );
    assert.ok(!bare.querySelector('.fabricate-list-row').classList.contains('is-aside-controls'));
  });

  it('draws the same markup with the prop absent as with it false', async () => {
    const absent = await harness.mount(fullRow({ onOpen: () => {} }));
    const html = absent.querySelector('.fabricate-list-row').outerHTML.replaceAll(/\bc\d+-/g, '');
    harness.remount();
    const off = await harness.mount(fullRow({ onOpen: () => {}, asideControls: false }));
    assert.equal(
      off.querySelector('.fabricate-list-row').outerHTML.replaceAll(/\bc\d+-/g, ''),
      html
    );
    assert.ok(!html.includes('is-aside-controls'));
  });
});
