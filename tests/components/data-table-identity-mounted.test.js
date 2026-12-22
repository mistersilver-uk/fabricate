/**
 * The library's `<DataTable>` identity cell and a column's `hideBelow` on Fabricate's real Svelte
 * runtime: the cell's tile (an `Avatar` for a portrait or initials, a `Medallion` for a record's
 * glyph), its label and muted `sub`, an identity row header that stays the selection button, a
 * sortable identity column, each `hideBelow` rung's class on the column's `col`, `th` and `td`s, an
 * unlisted rung and the row header drawing as no rung, and a caller passing neither drawing as before.
 * Limit: happy-dom applies no container query, so what each rung hides is the rendered suite's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const DATA_TABLE = 'src/ui/svelte/components/DataTable.svelte';
const CELLS = 'src/ui/svelte/util/dataTableCells.js';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-data-table-identity-',
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/utils/scalars.js',
    CELLS,
  ],
  compiledModules: [
    'src/ui/svelte/components/IconButton.svelte',
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    ...PAGINATION_COMPILED_MODULES,
    DATA_TABLE,
  ],
  componentPath: DATA_TABLE,
});

let cells;

before(async () => {
  await harness.setup();
  cells = await harness.loadRawModule(CELLS);
});
after(() => harness.teardown());
afterEach(() => harness.remount());

const WREN = Object.freeze({
  label: 'Wren Ashdown',
  sub: 'Ashfall Company',
  art: 'icons/wren.webp',
});
const FORGE = Object.freeze({ label: 'Forge blades', sub: 'Solo', icon: 'fas fa-hammer' });
const QUILL = Object.freeze({ label: 'Quill' });

const rows = () => [
  { id: 'wren', who: WREN, work: 'Herbs', due: '3 days' },
  { id: 'forge', who: FORGE, work: 'Blades', due: '1 day' },
  { id: 'quill', who: QUILL, work: 'Rest', due: '—' },
];

const mountTable = (columns, extra = {}) =>
  harness.mount({ columns, rows: rows(), rowKey: 'id', heading: 'Tracking', ...extra });

const IDENTITY_COLUMNS = Object.freeze([
  { key: 'who', label: 'Character', cell: 'identity' },
  { key: 'work', label: 'Work' },
]);

const identities = (target) => [...target.querySelectorAll('[data-data-table-identity]')];

describe('the identity cell model', () => {
  it('reads a label, a sub, art and an icon, each trimmed, a blank one as empty', () => {
    assert.deepEqual(cells.identityCell({ label: 'Wren', sub: ' Party ', art: ' a.webp ' }), {
      label: 'Wren',
      sub: 'Party',
      art: 'a.webp',
      icon: '',
    });
    assert.deepEqual(cells.identityCell({ label: 4, sub: '  ', icon: 'fas fa-x', art: 7 }), {
      label: '4',
      sub: '',
      art: '',
      icon: 'fas fa-x',
    });
  });

  it('draws nothing for a value with no label, or one that is not an identity', () => {
    for (const value of [undefined, null, 'Wren', 4, [], {}, { label: '  ' }, { sub: 'x' }]) {
      assert.ok(!cells.identityCell(value), JSON.stringify(value) ?? 'undefined');
    }
  });

  it('names identity among the cell kinds', () => {
    assert.ok(cells.CELL_KINDS.includes('identity'));
    assert.equal(cells.cellKind({ cell: 'identity' }), 'identity');
  });

  it('reads hideBelow as one of the four rungs, any other value and the row header as none', () => {
    for (const rung of [480, 640, 900, 1024]) {
      assert.equal(cells.hideBelowOf({ hideBelow: rung }), rung);
      assert.equal(cells.hideBelowOf({ hideBelow: rung, rowHeader: true }), 0);
    }
    for (const value of [undefined, null, 0, 700, 1200, '640', -480, 640.5, NaN, {}]) {
      assert.equal(cells.hideBelowOf({ hideBelow: value }), 0, String(value));
    }
    assert.deepEqual([...cells.HIDE_BELOW_RUNGS], [480, 640, 900, 1024]);
  });
});

describe('the DataTable identity cell', () => {
  it('draws a portrait for art, a record tile for an icon, and initials for neither, each at 28', async () => {
    const target = await mountTable(IDENTITY_COLUMNS);
    const [wren, forge, quill] = identities(target);
    const portrait = wren.querySelector('.fab-avatar');
    assert.equal(portrait.dataset.avatar, 'image');
    assert.equal(portrait.querySelector('img').getAttribute('src'), WREN.art);
    assert.equal(portrait.querySelector('img').getAttribute('alt'), '', 'the label names it');
    const tile = forge.querySelector('.fab-medallion');
    assert.equal(tile.dataset.medallion, 'glyph');
    assert.ok(tile.querySelector('i').classList.contains('fa-hammer'));
    assert.ok(!forge.querySelector('.fab-avatar'), 'an icon draws the record tile alone');
    assert.equal(quill.querySelector('.fab-avatar').dataset.avatar, 'initials');
    assert.equal(quill.querySelector('.fab-avatar-initials').textContent.trim(), 'QU');
    for (const tileNode of [portrait, tile, quill.querySelector('.fab-avatar')]) {
      assert.match(tileNode.getAttribute('style'), /width:\s*28px;\s*height:\s*28px/u);
    }
  });

  it('draws a record’s art in its record tile when it also names an icon', async () => {
    const target = await harness.mount({
      columns: IDENTITY_COLUMNS,
      rows: [{ id: 'a', who: { ...FORGE, art: 'icons/forge.webp' } }],
      rowKey: 'id',
      heading: 'Work',
    });
    const tile = identities(target)[0].querySelector('.fab-medallion');
    assert.equal(tile.dataset.medallion, 'image');
    assert.equal(tile.querySelector('img').getAttribute('alt'), '');
  });

  it('draws the label, then the sub as its own line, read as one name', async () => {
    const target = await mountTable(IDENTITY_COLUMNS);
    const [wren, , quill] = identities(target);
    assert.equal(
      wren.querySelector('.fabricate-data-table-identity-label').textContent,
      WREN.label
    );
    assert.equal(wren.querySelector('.fabricate-data-table-identity-sub').textContent, WREN.sub);
    assert.equal(wren.textContent.replaceAll(/\s+/gu, ' ').trim(), `${WREN.label} ${WREN.sub}`);
    assert.ok(!quill.querySelector('.fabricate-data-table-identity-sub'), 'no sub, no line');
  });

  it('draws an empty cell for a value that is not an identity', async () => {
    const target = await harness.mount({
      columns: IDENTITY_COLUMNS,
      rows: [
        { id: 'a', who: 'Wren' },
        { id: 'b', who: { sub: 'x' } },
      ],
      rowKey: 'id',
      heading: 'Work',
    });
    assert.equal(identities(target).length, 0);
    const cellsDrawn = [...target.querySelectorAll(':scope tbody td:first-child')];
    assert.deepEqual(
      cellsDrawn.map((node) => node.textContent.trim()),
      ['', '']
    );
  });

  it('keeps an identity row header the selection button, current on the selected row', async () => {
    const picked = [];
    const target = await mountTable(
      [{ ...IDENTITY_COLUMNS[0], rowHeader: true }, IDENTITY_COLUMNS[1]],
      {
        selectedKey: 'forge',
        onSelectRow: (row) => {
          picked.push(row.id);
        },
      }
    );
    const buttons = [
      ...target.querySelectorAll(':scope th[scope="row"] > [data-data-table-select]'),
    ];
    assert.equal(buttons.length, 3);
    assert.deepEqual(
      buttons.map((button) => [
        button.tagName,
        button.getAttribute('aria-current'),
        Boolean(button.querySelector('[data-data-table-identity]')),
      ]),
      [
        ['BUTTON', null, true],
        ['BUTTON', 'true', true],
        ['BUTTON', null, true],
      ]
    );
    assert.equal(
      buttons[0].textContent.replaceAll(/\s+/gu, ' ').trim(),
      `${WREN.label} ${WREN.sub}`,
      'the button is named by the label and the sub'
    );
    buttons[2].click();
    assert.deepEqual(picked, ['quill']);
  });

  it('draws an identity row header as a plain header in a table that selects nothing', async () => {
    const target = await mountTable([{ ...IDENTITY_COLUMNS[0], rowHeader: true }]);
    assert.ok(!target.querySelector('[data-data-table-select]'));
    assert.equal(
      target.querySelectorAll(':scope th[scope="row"] [data-data-table-identity]').length,
      3
    );
  });

  it('sorts by the header the caller passes rows for, by label, and hands the press back', async () => {
    const sorts = [];
    const byLabel = rows().sort((a, b) => a.who.label.localeCompare(b.who.label));
    const target = await harness.mount({
      columns: [{ ...IDENTITY_COLUMNS[0], sortable: true }, IDENTITY_COLUMNS[1]],
      rows: byLabel,
      rowKey: 'id',
      heading: 'Tracking',
      sort: { key: 'who', dir: 'asc' },
      onSort: (next) => {
        sorts.push(next);
      },
    });
    const head = target.querySelector(':scope thead th');
    assert.equal(head.getAttribute('aria-sort'), 'ascending');
    assert.deepEqual(
      identities(target).map(
        (node) => node.querySelector('.fabricate-data-table-identity-label').textContent
      ),
      byLabel.map(({ who }) => who.label)
    );
    head.querySelector('button').click();
    assert.deepEqual(sorts, [{ key: 'who', dir: 'desc' }]);
  });
});

describe('a DataTable column’s hideBelow', () => {
  const RUNGS = [480, 640, 900, 1024];
  const columnsWith = (hideBelow, extra = {}) => [
    { key: 'who', label: 'Character', cell: 'identity', rowHeader: true, hideBelow: 480 },
    { key: 'work', label: 'Work', hideBelow, ...extra },
    { key: 'due', label: 'Due' },
  ];
  const hideClasses = (node) =>
    [...node.classList].filter((name) => name.startsWith('is-hide-below-'));
  const columnNodes = (target, index) => [
    target.querySelectorAll(':scope colgroup > col')[index],
    target.querySelectorAll(':scope thead th')[index],
    ...[...target.querySelectorAll(':scope tbody > tr')].map((tr) => tr.children[index]),
  ];
  const scrollOf = (target) => target.querySelector('.fabricate-data-table-scroll');

  for (const rung of RUNGS) {
    it(`marks the column's col, header and every cell with the ${rung} rung`, async () => {
      const target = await mountTable(columnsWith(rung));
      for (const node of columnNodes(target, 1)) {
        assert.deepEqual(hideClasses(node), [`is-hide-below-${rung}`], node.tagName);
      }
      for (const node of [...columnNodes(target, 0), ...columnNodes(target, 2)]) {
        assert.deepEqual(hideClasses(node), [], node.tagName);
      }
      assert.ok(
        scrollOf(target).classList.contains('has-hide-below'),
        'the wrapper is a container'
      );
    });
  }

  it('never marks the row header, whatever rung it states', async () => {
    const target = await mountTable(columnsWith(undefined));
    for (const node of columnNodes(target, 0)) assert.deepEqual(hideClasses(node), []);
    assert.ok(!scrollOf(target).classList.contains('has-hide-below'), 'no rung, no container');
  });

  it('reads an unlisted value as no rung, and draws the HTML a caller passing none draws', async () => {
    // The instance id differs per mount, so it is read as one placeholder.
    const markup = (target) => target.innerHTML.replaceAll(/\bc\d+-/gu, 'id-');
    const plain = markup(await mountTable(columnsWith(undefined)));
    harness.remount();
    for (const value of [700, '640', 0, null, 1200]) {
      const target = await mountTable(columnsWith(value));
      assert.equal(markup(target), plain, String(value));
      harness.remount();
    }
  });

  it('draws the HTML it drew before for a table passing no identity and no rung', async () => {
    const columns = [
      { key: 'name', label: 'Name', rowHeader: true },
      { key: 'work', label: 'Work' },
    ];
    const target = await harness.mount({
      columns,
      rows: [{ id: 'a', name: 'Wren', work: 'Herbs' }],
      rowKey: 'id',
      heading: 'Tracking',
    });
    assert.ok(!target.querySelector('[class*="hide-below"]'));
    assert.ok(!target.querySelector('[data-data-table-identity]'));
  });
});
