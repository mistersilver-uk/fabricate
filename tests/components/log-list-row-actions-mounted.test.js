/** `<LogList>` row actions and entry detail: `rowActions`, `actions`, `sub`, `chips`, `details`, `tag`, `hidden`, `icon`. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { createRawSnippet } from '../../node_modules/svelte/src/index-client.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { legacyCases, legacyMarkup } from '../helpers/logListLegacyMarkup.js';
import { recorder } from '../helpers/publishedComponentFakes.js';
import { scopedComponentCss } from '../helpers/scoped-component-css.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const LOG_LIST = 'src/ui/svelte/components/LogList.svelte';
const LEGACY = JSON.parse(
  readFileSync(resolve(repoRoot, 'tests/fixtures/log-list/legacy-markup.json'), 'utf8')
);

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-log-list-actions-',
  compiledModules: ['src/ui/svelte/components/Medallion.svelte', LOG_LIST],
  componentPath: LOG_LIST,
  rootClass: 'fabricate fabricate-app',
});

const HIDE = { id: 'hide', label: 'Hide entry', icon: 'fa-eye-slash', role: 'ghost' };
const REOPEN = { id: 'reopen', label: 'Reopen', role: 'neutral' };
const LOCKED = {
  id: 'lock',
  label: 'Delete entry',
  icon: 'fas fa-trash',
  role: 'ghost-danger',
  disabled: true,
  disabledReason: 'Kept while the run is shared',
};

const ENTRIES = [
  { key: 'a', text: 'Iron sword', when: 'Day 4', props: { 'data-probe-entry': 'a' } },
  { key: 'b c', text: 'Healing draught', when: 'Day 2', props: { 'data-probe-entry': 'b' } },
];

const byId = (root, id) => root.querySelector(`#${id}`);
const entryOf = (root, key) => root.querySelector(`[data-probe-entry="${key}"]`);
const itemOf = (root, key) => entryOf(root, key).closest('[role="listitem"]');
const keydown = (name) =>
  new globalThis.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });

async function mountActions(props = {}) {
  const opened = recorder();
  const acted = recorder();
  const root = await harness.mount({
    entries: ENTRIES,
    ariaLabel: 'History',
    idStem: 'probe',
    rowActions: [HIDE, REOPEN, LOCKED],
    onOpen: opened.record,
    onRowAction: acted.record,
    ...props,
  });
  return { root, opened: opened.calls, acted: acted.calls };
}

/** `root`'s markup drawn in Chromium at `width` under the sheet and the list's own styles; `read`'s answer. */
async function inChromium(root, width, read) {
  const { css } = scopedComponentCss(resolve(repoRoot, LOG_LIST));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 500, height: 400 } });
    await page.setContent(
      `<!doctype html><html><head><style>@layer modules { ${readStylesheet()} }</style>` +
        `<style>${css}</style></head><body><div class="fabricate fabricate-app"` +
        ` data-fabricate-theme="ironblood-forge" style="width:${width}px">${root.innerHTML}` +
        '</div></body></html>'
    );
    return await page.evaluate(read);
  } finally {
    await browser.close();
  }
}

describe('LogList row actions and entry detail', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('pins the markup a caller that passes none of the new props renders', async () => {
    for (const [name, props] of Object.entries(legacyCases(createRawSnippet))) {
      const root = await harness.mount(props);
      assert.equal(legacyMarkup(root), LEGACY[name], `the ${name} mount is unchanged`);
      harness.remount();
    }
  });

  it('draws each action beside the open control, named by its label and described by the entry', async () => {
    const { root } = await mountActions();
    const hide = byId(root, 'probe-a-hide');
    const reopen = byId(root, 'probe-a-reopen');
    assert.equal(hide.tagName, 'BUTTON');
    assert.equal(hide.getAttribute('aria-label'), HIDE.label, 'an icon action is named by label');
    assert.ok(hide.classList.contains('is-size-28'), 'at the 28px rung');
    assert.ok(hide.querySelector('i').classList.contains('fas'), 'a bare glyph takes `fas`');
    assert.equal(reopen.getAttribute('aria-label'), null, 'a worded action is named by its words');
    assert.ok(!entryOf(root, 'a').contains(hide), 'a button is never nested in the open control');
    const described = hide.getAttribute('aria-describedby').split(' ');
    const text = root.querySelector(`#${described[0]}`);
    assert.ok(text.classList.contains('fab-log-list-text'), 'described by the entry text');
    assert.ok(entryOf(root, 'a').contains(text), 'its own entry text');
    assert.ok(byId(root, 'probe-b_20c-hide'), 'the key is encoded into the id');
  });

  it('calls onRowAction with the key and action id on a pointer press, and never opens', async () => {
    const { root, opened, acted } = await mountActions();
    byId(root, 'probe-a-hide').click();
    byId(root, 'probe-b_20c-reopen').click();
    assert.deepEqual(acted, [
      ['a', 'hide'],
      ['b c', 'reopen'],
    ]);
    assert.deepEqual(opened, [], 'a press on an action never opens its entry');
  });

  it('takes focus and the Enter and Space keys on each action without opening the entry', async () => {
    const { root, opened, acted } = await mountActions();
    for (const id of ['probe-a-hide', 'probe-a-reopen', 'probe-a-lock']) {
      const control = byId(root, id);
      control.focus();
      assert.ok(globalThis.document.activeElement === control, `${id} takes focus`);
      for (const name of ['Enter', ' ']) {
        const event = keydown(name);
        control.dispatchEvent(event);
        assert.equal(event.defaultPrevented, false, `${id} keeps the button's own activation`);
      }
      control.click();
    }
    assert.deepEqual(opened, [], 'no key on an action opens the entry');
    assert.deepEqual(acted, [
      ['a', 'hide'],
      ['a', 'reopen'],
    ]);
  });

  it('keeps a disabled action focusable, aria-disabled, stating its reason, and refuses the press', async () => {
    const { root, acted } = await mountActions();
    const locked = byId(root, 'probe-a-lock');
    assert.equal(locked.getAttribute('aria-disabled'), 'true');
    assert.ok(!locked.disabled, 'never the disabled attribute, so it keeps its tab stop');
    locked.focus();
    assert.ok(globalThis.document.activeElement === locked, 'it takes focus');
    const ids = locked.getAttribute('aria-describedby').split(' ');
    const reason = ids
      .map((id) => root.querySelector(`#${id}`))
      .find((node) => locked.contains(node));
    assert.equal(reason?.textContent, LOCKED.disabledReason, 'its reason describes it');
    assert.ok(ids.length === 2, 'after the entry text');
    locked.click();
    assert.deepEqual(acted, [], 'an unavailable action calls nothing');
  });

  it("draws an entry's own actions over the list's, and none for an empty list", async () => {
    const entries = [
      { ...ENTRIES[0], actions: [REOPEN] },
      { ...ENTRIES[1], actions: [] },
    ];
    const { root } = await mountActions({ entries });
    assert.ok(byId(root, 'probe-a-reopen'), 'the entry action is drawn');
    assert.ok(!byId(root, 'probe-a-hide'), "the list's action is overridden");
    const empty = itemOf(root, 'b');
    assert.ok(!empty.querySelector('button'), 'an entry with `[]` draws no action');
    assert.ok(!empty.querySelector('.fab-log-list-text[id]'), 'and writes no description id');
  });

  it('draws the data actions and not the snippet when both are given', async () => {
    const action = createRawSnippet((entry) => ({
      render: () => `<button type="button" data-probe-snippet="${entry().key}">x</button>`,
    }));
    const { root } = await mountActions({ action });
    assert.ok(byId(root, 'probe-a-hide'), 'the data actions are drawn');
    assert.ok(!root.querySelector('[data-probe-snippet]'), 'the snippet is not');
    harness.remount();
    const bare = await mountActions({ action, rowActions: undefined });
    assert.ok(bare.root.querySelector('[data-probe-snippet="a"]'), 'alone, the snippet draws');
  });

  it('draws an entry sub before its time, titled, and nothing for an entry without one', async () => {
    const entries = [{ ...ENTRIES[0], sub: 'Aldric Vane' }, ENTRIES[1]];
    const { root } = await mountActions({ entries });
    const sub = itemOf(root, 'a').querySelector('.fab-log-list-sub');
    assert.equal(sub.getAttribute('title'), entries[0].sub);
    assert.ok(
      sub.nextElementSibling.classList.contains('fab-log-list-when'),
      'it leads the time line'
    );
    assert.ok(!itemOf(root, 'b').querySelector('.fab-log-list-sub'), 'no sub, no span');
  });

  it('draws the chip run under the line, toned, glyphed, and dropping a blank chip', async () => {
    const chips = [
      { label: '50 gp', icon: 'fa-coins', tone: 'positive' },
      { label: 'Sword', tone: 'nonsense' },
      { label: '  ', icon: 'fa-ghost' },
    ];
    const { root } = await mountActions({ entries: [{ ...ENTRIES[0], chips }, ENTRIES[1]] });
    const run = itemOf(root, 'a').querySelector('.fab-log-list-chips');
    const drawn = [...run.querySelectorAll('.manager-chip')];
    assert.equal(drawn.length, 2, 'a blank label draws no chip');
    assert.ok(drawn[0].classList.contains('is-positive'), 'a Chip tone is kept');
    assert.ok(drawn[0].querySelector('i.fas.fa-coins'), 'its glyph is drawn');
    assert.ok(!drawn[1].querySelector('i'), 'no icon, no glyph');
    assert.ok(!entryOf(root, 'a').contains(run), 'the run sits outside the open control');
    assert.ok(run.parentElement.classList.contains('has-chips'), 'the entry grows to hold it');
    assert.ok(!itemOf(root, 'b').querySelector('.fab-log-list-chips'), 'no chips, no run');
  });

  it('leads an entry without art with its icon in its ink, and art wins over an icon', async () => {
    const entries = [
      { ...ENTRIES[0], icon: 'fa-circle-check', ink: 'success' },
      { ...ENTRIES[1], icon: 'fa-ban', art: 'icons/svg/sword.svg' },
    ];
    const { root } = await mountActions({ entries });
    const glyph = entryOf(root, 'a').querySelector('.fab-medallion');
    assert.ok(glyph.classList.contains('is-ink-success'), 'the glyph takes the ink');
    assert.ok(glyph.querySelector('i.fas.fa-circle-check'), 'the icon is the glyph');
    const art = entryOf(root, 'b').querySelector('.fab-medallion');
    assert.ok(art.querySelector('img'), 'art draws its image');
    assert.ok(!art.querySelector('i'), 'and no glyph');
  });

  it('keeps each action a 28px pointer target inside its 44px entry, with chips under the line and only the open control a pointer target', async () => {
    const entries = [
      { ...ENTRIES[0], sub: 'Aldric Vane', chips: [{ label: '50 gp' }] },
      ENTRIES[1],
    ];
    const target = await mountActions({ entries });
    const read = await inChromium(target.root, 360, () => {
      const box = (node) => node.getBoundingClientRect();
      const hits = [...document.querySelectorAll('.fab-log-list-actions button')].map((node) => {
        const rect = box(node);
        const entry = box(node.closest('.fab-log-list-entry'));
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return {
          size: [rect.width, rect.height],
          inside: rect.top >= entry.top && rect.bottom <= entry.bottom,
          hit: node === hit || node.contains(hit),
        };
      });
      const plain = box(document.querySelectorAll('.fab-log-list-entry')[1]);
      const run = box(document.querySelector('.fab-log-list-chips'));
      const copy = box(document.querySelector('.fab-log-list-copy'));
      const cursor = (selector) => getComputedStyle(document.querySelector(selector)).cursor;
      return {
        hits,
        plain: plain.height,
        under: run.top >= copy.bottom,
        cursors: [cursor('.fab-log-list-open'), cursor('.fab-log-list-chips')],
      };
    });
    assert.ok(
      read.hits.every(({ size }) => size[1] === 28),
      'every action is a 28px rung'
    );
    assert.ok(
      read.hits.every(({ inside }) => inside),
      'every action sits inside its entry'
    );
    assert.ok(
      read.hits.every(({ hit }) => hit),
      'nothing covers an action at its centre'
    );
    assert.equal(read.plain, 44, 'an entry with actions keeps its 44px row');
    assert.ok(read.under, 'the chip run is drawn under the line');
    assert.deepEqual(read.cursors, ['pointer', 'auto'], 'only the open control looks clickable');
  });

  it('keeps the copy inside the entry’s content box beside an outcome and a tag, with a sub and a time', async () => {
    const entries = [
      {
        ...ENTRIES[0],
        sub: 'Aldric Vane',
        outcome: { icon: 'fa-check', label: 'Success', tone: 'success' },
        tag: { label: 'Group' },
      },
      ENTRIES[1],
    ];
    const target = await mountActions({ entries });
    const read = await inChromium(target.root, 360, () => {
      const entry = document.querySelector('.fab-log-list-entry');
      const style = getComputedStyle(entry);
      const outer = entry.getBoundingClientRect();
      const copy = document.querySelector('.fab-log-list-copy').getBoundingClientRect();
      const top =
        outer.top + Number.parseFloat(style.borderTopWidth) + Number.parseFloat(style.paddingTop);
      const bottom =
        outer.bottom -
        Number.parseFloat(style.borderBottomWidth) -
        Number.parseFloat(style.paddingBottom);
      return { height: outer.height, over: [top - copy.top, copy.bottom - bottom] };
    });
    assert.equal(read.height, 44, 'the entry keeps its 44px row');
    assert.ok(
      read.over.every((spill) => spill <= 0.5),
      `the copy spills ${read.over.map((spill) => spill.toFixed(2)).join('px above, ')}px below its content box`
    );
  });

  it('keeps the actions on the line beside a long name at 300px, with chips and details under it', async () => {
    const entries = [
      {
        ...ENTRIES[0],
        text: 'The Apothecary’s Standing Order for the Lantern Company’s winter stores',
        outcome: { icon: 'fa-xmark', label: 'Failed', tone: 'danger' },
        tag: { label: 'Group' },
        chips: [{ label: '50 gp' }, { label: 'Raven ink', struck: true, struckLabel: 'declined' }],
        details: [
          { label: 'Cost', chips: [{ label: '2 days' }] },
          {
            text: 'They chose the silver ring the Lantern Company held back for the winter feast.',
          },
        ],
      },
    ];
    const target = await mountActions({ entries });
    const read = await inChromium(target.root, 300, () => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const actions = box('.fab-log-list-actions');
      const open = box('.fab-log-list-open');
      return {
        sameLine: actions.top < open.bottom && actions.bottom > open.top,
        spoken: [box('.fab-log-list-hidden').width, box('.fab-log-list-hidden').height],
        above: actions.bottom <= box('.fab-log-list-chips').top,
        inside: actions.right <= box('.fab-log-list-entry').right,
        cut: ['.fab-log-list-text', '.fab-log-list-detail-text'].map((selector) => {
          const text = document.querySelector(selector);
          return text.scrollWidth > text.clientWidth && text.getClientRects().length === 1;
        }),
      };
    });
    assert.ok(read.sameLine, 'the actions share the open control’s line');
    assert.ok(read.above && read.inside, 'and sit above the chip run, inside the entry');
    assert.deepEqual(read.spoken, [1, 1], 'a struck chip’s spoken state takes no visible room');
    assert.deepEqual(read.cut, [true, true], 'the long name and detail sentence are ellipsized');
  });

  it('draws a hidden entry recessive, its open control and actions still operable', async () => {
    const entries = [{ ...ENTRIES[0], hidden: true }, ENTRIES[1]];
    const { root, opened, acted } = await mountActions({ entries });
    const hidden = entryOf(root, 'a').closest('.fab-log-list-entry');
    assert.ok(hidden.classList.contains('is-hidden'), 'the whole row is marked hidden');
    assert.ok(
      !entryOf(root, 'b').closest('.fab-log-list-entry').classList.contains('is-hidden'),
      'and no other row'
    );
    assert.equal(entryOf(root, 'a').getAttribute('tabindex'), '0', 'its open control keeps focus');
    entryOf(root, 'a').click();
    byId(root, 'probe-a-hide').click();
    assert.deepEqual(
      opened.map(([entry]) => entry.key),
      ['a'],
      'it still opens'
    );
    assert.deepEqual(acted, [['a', 'hide']], 'and its action still acts');
  });

  it('speaks a struck chip’s struckLabel after its label as hidden text, in a run and a detail', async () => {
    const chips = [
      { label: 'Raven ink', struck: true, struckLabel: ' declined ' },
      { label: 'Quill', struckLabel: 'declined' },
      { label: 'Vellum', struck: true, struckLabel: 7 },
    ];
    const details = [
      { label: 'Cost', chips: [{ label: '2 days', struck: true, struckLabel: 'waived' }] },
    ];
    const { root } = await mountActions({
      entries: [{ ...ENTRIES[0], chips, details }, ENTRIES[1]],
    });
    const item = itemOf(root, 'a');
    const read = (selector) =>
      [...item.querySelectorAll(`:scope ${selector} .manager-chip`)].map((chip) => [
        chip.textContent.replaceAll(/\s+/gu, ' ').trim(),
        [...chip.querySelectorAll(':scope .fab-log-list-hidden')].map((node) => node.textContent),
      ]);
    assert.deepEqual(read('.fab-log-list-chips'), [
      ['Raven ink, declined', [', declined']],
      ['Quill', []],
      ['Vellum', []],
    ]);
    assert.deepEqual(read('.fab-log-list-detail'), [['2 days, waived', [', waived']]]);
  });

  it('strikes a chip whose struck is true, and no other', async () => {
    const chips = [
      { label: 'Sword', struck: true },
      { label: 'Shield', struck: 'yes' },
    ];
    const { root } = await mountActions({ entries: [{ ...ENTRIES[0], chips }, ENTRIES[1]] });
    const drawn = [
      ...itemOf(root, 'a').querySelectorAll(':scope .fab-log-list-chips .manager-chip'),
    ];
    assert.deepEqual(
      drawn.map((chip) => chip.classList.contains('is-struck')),
      [true, false]
    );
  });

  it('draws each detail under the chip run as a kicker over a sentence or a chip run', async () => {
    const details = [
      { text: 'They chose the silver ring.' },
      { label: 'Cost', chips: [{ label: '2 days', struck: true }] },
      { label: 'Notes', text: 'Ran Restock' },
      { label: 'Empty' },
    ];
    const entries = [{ ...ENTRIES[0], chips: [{ label: '50 gp' }], details }, ENTRIES[1]];
    const { root } = await mountActions({ entries });
    const item = itemOf(root, 'a');
    const block = item.querySelector('.fab-log-list-details');
    const lines = [...block.querySelectorAll(':scope > .fab-log-list-detail')];
    assert.equal(lines.length, 3, 'a detail with neither text nor chips is dropped');
    assert.ok(
      item.querySelector('.fab-log-list-chips').nextElementSibling === block,
      'the details follow the chip run'
    );
    assert.deepEqual(
      lines.map((line) => [
        Boolean(line.querySelector('.fab-kicker')),
        Boolean(line.querySelector('.fab-log-list-detail-text')),
        line.querySelectorAll('.manager-chip').length,
      ]),
      [
        [false, true, 0],
        [true, false, 1],
        [true, true, 0],
      ]
    );
    assert.ok(lines[1].querySelector('.manager-chip.is-struck'), 'a detail chip may be struck');
    assert.equal(
      lines[0].querySelector('.fab-log-list-detail-text').getAttribute('title'),
      'They chose the silver ring.',
      'a detail sentence carries its whole text as its title'
    );
    assert.ok(!entryOf(root, 'a').contains(block), 'outside the open control');
    assert.ok(
      block.parentElement.classList.contains('has-details'),
      'the entry grows to hold them'
    );
  });

  it('draws the outcome and the tag beside the name, in that order, the tag titled and toned', async () => {
    const entries = [
      {
        ...ENTRIES[0],
        outcome: { icon: 'fa-xmark', label: 'Failed', tone: 'danger' },
        tag: { label: 'Group', title: 'Shared by the party', icon: 'fa-users', tone: 'info' },
      },
      { ...ENTRIES[1], tag: { label: ' ' } },
    ];
    const { root } = await mountActions({ entries });
    const name = entryOf(root, 'a').querySelector('.fab-log-list-name');
    assert.deepEqual(
      [...name.children].map((child) =>
        ['fab-log-list-text', 'fab-log-list-outcome', 'fab-log-list-tag'].find((name) =>
          child.classList.contains(name)
        )
      ),
      ['fab-log-list-text', 'fab-log-list-outcome', 'fab-log-list-tag']
    );
    const tag = name.querySelector('.fab-log-list-tag');
    assert.equal(tag.getAttribute('title'), entries[0].tag.title);
    assert.ok(tag.classList.contains('is-info') && tag.querySelector('i.fas.fa-users'));
    assert.ok(!entryOf(root, 'b').querySelector('.fab-log-list-tag'), 'a blank tag draws none');
  });
});
