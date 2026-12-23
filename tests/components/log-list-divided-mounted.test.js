/** `<LogList layout="divided">`: one flush list for a caller's frame, its rows ruled apart. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { recorder } from '../helpers/publishedComponentFakes.js';
import { scopedComponentCss } from '../helpers/scoped-component-css.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const LOG_LIST = 'src/ui/svelte/components/LogList.svelte';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-log-list-divided-',
  compiledModules: ['src/ui/svelte/components/Medallion.svelte', LOG_LIST],
  componentPath: LOG_LIST,
  rootClass: 'fabricate fabricate-app',
});

const HIDE = { id: 'hide', label: 'Hide entry', icon: 'fa-eye-slash', role: 'ghost' };

const ENTRIES = [
  {
    key: 'order',
    text: 'The Apothecary’s Standing Order',
    sub: 'Sela Marrow',
    when: 'Day 12',
    icon: 'fa-circle-check',
    ink: 'success',
    chips: [{ label: '60 gp', icon: 'fa-coins', tone: 'positive' }],
  },
  {
    key: 'forge',
    text: 'Charcoal for the Forge',
    sub: 'Odo Fenwick',
    when: 'Day 8',
    icon: 'fa-circle-xmark',
    ink: 'danger',
    tone: 'danger',
    outcome: { icon: 'fa-circle-xmark', label: 'Failed', tone: 'danger' },
    details: [{ label: 'Reason', text: 'The ink ran before the last folio was dry.' }],
  },
  {
    key: 'tavern',
    text: 'Rebuild the Tavern',
    sub: 'Sela Marrow, Odo Fenwick',
    when: 'Day 11',
    icon: 'fa-circle-check',
    ink: 'success',
    hidden: true,
    tag: { label: 'Group', tone: 'info' },
    chips: [
      { label: '40 gp', tone: 'positive' },
      { label: 'Raven ink', struck: true, struckLabel: 'declined' },
    ],
  },
];

async function mountDivided(props = {}) {
  const acted = recorder();
  const root = await harness.mount({
    entries: ENTRIES,
    ariaLabel: 'Ended work',
    idStem: 'hist',
    rowActions: [HIDE],
    onRowAction: acted.record,
    layout: 'divided',
    ...props,
  });
  return { root, acted: acted.calls };
}

const itemOf = (root, key) => root.querySelector(`#hist-${key}-hide`).closest('[role="listitem"]');

/** `root`'s markup drawn in Chromium at `width` on the frame's `--fab-bg-1`; `read`'s answer. */
async function inChromium(root, width, read, forcedColors = 'none') {
  const { css } = scopedComponentCss(resolve(repoRoot, LOG_LIST));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 }, forcedColors });
    await page.setContent(
      `<!doctype html><html><head><style>@layer modules { ${readStylesheet()} }</style>` +
        `<style>${css}</style></head><body><div class="fabricate fabricate-app"` +
        ` data-fabricate-theme="fabricate" style="width:${width}px;background:var(--fab-bg-1)">` +
        `${root.innerHTML}</div></body></html>`
    );
    return await page.evaluate(read);
  } finally {
    await browser.close();
  }
}

/** Each entry's geometry and paint, by key, read in the page. */
function readRows() {
  const box = (node) => node.getBoundingClientRect();
  const rows = {};
  for (const item of document.querySelectorAll('[role="listitem"]')) {
    const entry = item.querySelector('.fab-log-list-entry');
    const style = getComputedStyle(entry);
    const at = (selector) => entry.querySelector(selector);
    const key = at('.fab-log-list-actions button').id.split('-', 2)[1];
    const name = box(at('.fab-log-list-text'));
    const sub = box(at('.fab-log-list-sub'));
    const when = box(at('.fab-log-list-when'));
    const action = box(at('.fab-log-list-actions'));
    const glyph = at('.fab-log-list-glyph');
    const chips = at('.fab-log-list-chips');
    rows[key] = {
      radius: style.borderTopLeftRadius,
      sides: [style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth],
      top: style.borderTopWidth,
      ground: style.backgroundColor,
      edge: style.boxShadow,
      glyphLeads: Boolean(glyph) && box(glyph).right <= name.left,
      glyphInk: glyph ? getComputedStyle(glyph).color : '',
      subBesideName: Math.abs(sub.top - name.top) < 4 && sub.left > name.right,
      whenAtEdge: Math.round(action.left - when.right) <= 12 && when.left > sub.right,
      whenOnNameLine: Math.abs(when.top - name.top) < 4,
      chipsUnder: chips ? box(chips).top >= name.bottom : null,
      inside: [name, sub, when, action].every(
        (rect) => rect.left >= box(entry).left - 0.5 && rect.right <= box(entry).right + 0.5
      ),
      height: box(entry).height,
    };
  }
  return {
    rows,
    gap: getComputedStyle(document.querySelector('.fab-log-list')).rowGap,
    overflow: document.querySelector('.fab-log-list').scrollWidth,
    width: document.querySelector('.fab-log-list').clientWidth,
    inks: Object.fromEntries(
      ['--fab-success-text', '--fab-danger-soft', '--fab-bg-0', '--fab-accent'].map((token) => {
        const probe = document.createElement('i');
        probe.style.color = `var(${token})`;
        document.querySelector('.fabricate').append(probe);
        const value = getComputedStyle(probe).color;
        probe.remove();
        return [token, value];
      })
    ),
  };
}

describe('LogList divided', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('marks the list divided only for the literal `divided`', async () => {
    const { root } = await mountDivided();
    assert.ok(root.querySelector('.fab-log-list').classList.contains('is-divided'));
    for (const layout of ['cards', 'Divided', true, undefined]) {
      harness.remount();
      const other = await mountDivided({ layout });
      const list = other.root.querySelector('.fab-log-list');
      assert.ok(!list.classList.contains('is-divided'), `${String(layout)} draws the cards`);
      assert.ok(other.root.querySelector('.fab-medallion'), `${String(layout)} keeps the tile`);
    }
  });

  it('leads with a bare glyph, then the name, its chips and the person, the time last', async () => {
    const { root } = await mountDivided();
    const open = itemOf(root, 'forge').querySelector('.fab-log-list-open');
    const order = [...open.children].map((node) => node.className.split(' ', 1)[0]);
    assert.deepEqual(order, ['fas', 'fab-log-list-name', 'fab-log-list-sub', 'fab-log-list-when']);
    const glyph = open.firstElementChild;
    assert.ok(glyph.classList.contains('fab-log-list-glyph'), 'the glyph is the list’s own');
    assert.equal(glyph.getAttribute('aria-hidden'), 'true', 'and is decoration');
    assert.ok(!root.querySelector('.fab-medallion'), 'no tile is drawn for an icon');
    assert.ok(
      open.querySelector(':scope .fab-log-list-name .fab-log-list-outcome'),
      'outcome by name'
    );
  });

  it('keeps the actions, ids, struck chips, tag and details of the card form', async () => {
    const { root, acted } = await mountDivided();
    const tavern = itemOf(root, 'tavern');
    assert.ok(tavern.querySelector('.fab-log-list-entry.is-hidden'), 'hidden');
    assert.ok(tavern.querySelector('.fab-log-list-tag'), 'tag');
    assert.equal(tavern.querySelector('.fab-log-list-hidden').textContent, ', declined');
    assert.ok(itemOf(root, 'forge').querySelector('.fab-log-list-details'), 'details');
    root.querySelector('#hist-forge-hide').click();
    assert.deepEqual(acted, [['forge', 'hide']]);
  });

  it('draws flush rows ruled apart at 900px: person beside the name, time by the action', async () => {
    const { root } = await mountDivided({ selectedKey: 'order', onOpen: () => {} });
    const read = await inChromium(root, 900, readRows);
    assert.equal(read.gap, '0px', 'the rows touch');
    const [order, forge, tavern] = ['order', 'forge', 'tavern'].map((key) => read.rows[key]);
    for (const [key, row] of Object.entries(read.rows)) {
      assert.equal(row.radius, '0px', `${key} draws no card corner`);
      assert.deepEqual(row.sides, ['0px', '0px', '0px'], `${key} draws no card edge`);
      assert.ok(row.glyphLeads, `${key} leads with its glyph`);
      assert.ok(row.subBesideName, `${key} draws the person beside the name`);
      assert.ok(row.whenAtEdge, `${key} draws the time at the far edge by the action`);
      assert.ok(row.whenOnNameLine, `${key} keeps the time on the name's line`);
      assert.ok(row.inside, `${key} keeps its line inside the row`);
    }
    assert.equal(order.top, '0px', 'the first row has no rule above it');
    assert.equal(forge.top, '1px', 'each later row is ruled from the one above');
    assert.equal(order.ground, 'rgba(0, 0, 0, 0)', 'a selected row keeps the frame’s ground');
    assert.equal(order.edge, `${read.inks['--fab-accent']} 2px 0px 0px 0px inset`, 'and its edge');
    assert.equal(forge.edge, 'none', 'a row not selected draws no edge');
    assert.equal(forge.ground, read.inks['--fab-danger-soft'], 'a failed row keeps its fill');
    assert.equal(tavern.ground, read.inks['--fab-bg-0'], 'a hidden row is recessive');
    assert.equal(order.glyphInk, read.inks['--fab-success-text'], 'the glyph takes its ink');
    assert.ok(order.chipsUnder && tavern.chipsUnder, 'the rewards sit under the line');
  });

  it('wraps whole parts at 480px and never spills past the frame', async () => {
    const entries = ENTRIES.map((entry) => ({
      ...entry,
      text: `${entry.text} for the Lantern Company’s long winter`,
    }));
    const { root } = await mountDivided({ entries });
    const read = await inChromium(root, 480, readRows);
    assert.ok(read.overflow <= read.width, `nothing spills (${read.overflow} > ${read.width})`);
    for (const [key, row] of Object.entries(read.rows)) {
      assert.ok(row.inside, `${key} keeps its line inside the row at 480px`);
      assert.ok(row.glyphLeads, `${key} still leads with its glyph`);
      assert.ok(!row.whenOnNameLine, `${key} drops the person and time under a long name`);
      assert.ok(row.whenAtEdge, `${key} keeps the time at the far edge on that line`);
    }
  });

  it('keeps the glyph beside a wrapping name in a 480px Manager’s column', async () => {
    const { root } = await mountDivided();
    // The History column of a Manager 480px wide hands the list about 224px.
    const read = await inChromium(root, 224, () => {
      const box = (node) => node.getBoundingClientRect();
      return [...document.querySelectorAll('.fab-log-list-entry')].map((entry) => {
        const at = (selector) => entry.querySelector(selector);
        const [glyph, name, text, sub, when] = [
          '.fab-log-list-glyph',
          '.fab-log-list-name',
          '.fab-log-list-text',
          '.fab-log-list-sub',
          '.fab-log-list-when',
        ].map((selector) => box(at(selector)));
        // One line of the 11px name is under 16px tall, so two make a box over 20px.
        const line = 16;
        return {
          text: at('.fab-log-list-text').textContent,
          beside: glyph.right <= name.left && glyph.top >= name.top && glyph.bottom <= name.bottom,
          whole: at('.fab-log-list-text').scrollWidth <= at('.fab-log-list-text').clientWidth,
          wraps: text.height > line + 4,
          under: sub.top >= name.bottom - 0.5 && Math.abs(when.top - sub.top) < 4,
          whenAtEnd: when.left > sub.right,
        };
      });
    });
    for (const row of read) {
      assert.ok(row.beside, `${row.text}: the glyph stays beside the name`);
      assert.ok(row.whole, `${row.text}: the name is never cut`);
      assert.ok(row.under, `${row.text}: the person and the day share the next line`);
      assert.ok(row.whenAtEnd, `${row.text}: the day after the person`);
    }
    assert.ok(read[0].wraps, 'a name too long for the line wraps rather than being cut');
  });

  it('reserves its lead’s own width beside a wrapping name, and none without one', async () => {
    const long = 'The Apothecary’s Standing Order of the Long Winter';
    const { root } = await mountDivided({
      entries: [
        { ...ENTRIES[0], text: long },
        { ...ENTRIES[1], key: 'bare', text: long, icon: undefined, outcome: undefined },
      ],
    });
    const read = await inChromium(root, 224, () =>
      [...document.querySelectorAll('.fab-log-list-open')].map((open) => {
        const style = getComputedStyle(open);
        const inner = open.getBoundingClientRect().right - Number.parseFloat(style.paddingRight);
        return {
          lead: Boolean(open.querySelector('.fab-log-list-glyph')),
          slack: Math.round(
            inner - open.querySelector('.fab-log-list-name').getBoundingClientRect().right
          ),
        };
      })
    );
    assert.deepEqual(read, [
      { lead: true, slack: 0 },
      { lead: false, slack: 0 },
    ]);
  });

  it('marks a selected row and a hidden one by more than their ground, forced colours included', async () => {
    const { root } = await mountDivided({ selectedKey: 'order', onOpen: () => {} });
    const read = (forced) =>
      inChromium(
        root,
        900,
        () =>
          Object.fromEntries(
            ['order', 'forge', 'tavern'].map((key) => {
              const entry = document
                .querySelector(`#hist-${key}-hide`)
                .closest('.fab-log-list-entry');
              const style = getComputedStyle(entry);
              return [
                key,
                {
                  start: style.borderLeftStyle + ' ' + style.borderLeftWidth,
                  outline: style.outlineStyle,
                },
              ];
            })
          ),
        forced
      );
    for (const forced of ['none', 'active']) {
      const rows = await read(forced);
      assert.equal(
        rows.tavern.outline,
        'dashed',
        `a hidden row is ruled dashed (forced ${forced})`
      );
      assert.equal(rows.forge.outline, 'none', `a shown row is not (forced ${forced})`);
      assert.equal(rows.forge.start, 'solid 0px', `nor edged (forced ${forced})`);
    }
    const forced = await read('active');
    assert.equal(
      forced.order.start,
      'solid 2px',
      'the selected row keeps its edge in forced colours'
    );
  });

  it('draws each published ink on its glyph, and the secondary ink for neutral or another', async () => {
    const inks = ['success', 'danger', 'warning', 'info', 'accent', 'neutral', 'plum'];
    const { root } = await mountDivided({
      entries: inks.map((ink) => ({ key: ink, text: ink, icon: 'fa-circle', ink })),
      rowActions: undefined,
    });
    const read = await inChromium(root, 900, () => {
      const tokenInk = (token) => {
        const probe = document.createElement('i');
        probe.style.color = `var(${token})`;
        document.querySelector('.fabricate').append(probe);
        const value = getComputedStyle(probe).color;
        probe.remove();
        return value;
      };
      return {
        drawn: [...document.querySelectorAll('.fab-log-list-glyph')].map(
          (glyph) => getComputedStyle(glyph).color
        ),
        expected: [
          '--fab-success-text',
          '--fab-danger-text',
          '--fab-warning-text',
          '--fab-info-text',
          '--fab-accent-text',
          '--fab-text-secondary',
          '--fab-text-secondary',
        ].map(tokenInk),
      };
    });
    assert.deepEqual(read.drawn, read.expected);
  });

  it('leads with a 22px art tile in place of the glyph', async () => {
    const { root } = await mountDivided({
      entries: [{ ...ENTRIES[0], art: 'icons/svg/item-bag.svg' }],
    });
    const read = await inChromium(root, 900, () => {
      const tile = document.querySelector('.fab-log-list-open > .fab-medallion');
      const { width, height } = tile.getBoundingClientRect();
      return { width, height, glyph: document.querySelector('.fab-log-list-glyph') === null };
    });
    assert.deepEqual(read, { width: 22, height: 22, glyph: true });
  });
});
