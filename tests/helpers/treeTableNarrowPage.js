/**
 * A Chromium page of the published `TreeTable` held at 192, 366, 546 and 1026px, as a narrow
 * editor pane draws it: a check column, a tree column over a child row, four columns that hide at
 * each rung and a figure column that never does, and a head line holding a published search field, a count and a button.
 */
import { resolve } from 'node:path';

import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  fabricateTarget,
  settle,
  shippedSeam,
} from './publishedComponentModules.js';
import { renderedPageHead } from './renderedPageHead.js';
import { createMountedComponentHarness } from './svelte-component-harness.js';

export const NARROW_WIDTHS = Object.freeze([192, 226, 366, 546, 1026]);
/** The table's two 1px borders, between its width and its scroll box's. */
export const FRAME = 2;

export const NARROW_COLUMNS = Object.freeze([
  { key: 'label', label: 'Category', rowHeader: true },
  { key: 'uses', label: 'Uses', cell: 'figure', hideBelow: 480, width: '60px' },
  { key: 'note', label: 'Note', hideBelow: 640, width: '90px' },
  { key: 'owner', label: 'Owner', hideBelow: 900, width: '100px' },
  { key: 'kind', label: 'Kind', hideBelow: 1024, width: '110px' },
  { key: 'total', label: 'Total', cell: 'figure' },
]);

const REST = { note: 'A note', owner: 'Guild', kind: 'Built in' };
export const NARROW_ROWS = Object.freeze([
  { id: 'work', label: 'Work for others', icon: 'fas fa-folder', uses: 9, total: 1, ...REST },
  {
    id: 'escort',
    parentId: 'work',
    label: 'Escort party',
    icon: 'fas fa-tag',
    uses: 4,
    total: 2,
    ...REST,
  },
  { id: 'bounty', parentId: 'work', label: 'Bounty', locked: true, uses: 1, total: 4, ...REST },
  {
    id: 'exam',
    parentId: 'work',
    label: 'Guild examination',
    locked: true,
    uses: 1,
    total: 5,
    ...REST,
  },
  { id: 'travel', label: 'Travel', icon: 'fas fa-tag', uses: 2, total: 3, ...REST },
  {
    id: 'state',
    label: 'Escort party two',
    locked: true,
    sub: 'Overridden',
    uses: 1,
    total: 6,
    ...REST,
  },
  {
    id: 'filtered',
    label: 'Caravan guard',
    sub: 'Child of Work for others, Guild examination and more',
    uses: 1,
    total: 7,
    ...REST,
  },
]);

/** The page's table props, each as `props` overrides. */
const tableProps = (props) => ({
  rows: NARROW_ROWS,
  columns: NARROW_COLUMNS,
  ariaLabel: 'Categories',
  heading: '',
  count: '19 categories · 18 can be chosen',
  checkable: true,
  lockedLabel: 'Built in',
  checkedIds: ['work'],
  selectedKey: 'work',
  onSelectRow() {},
  search: true,
  actions: true,
  ...props,
});

/** Mounts the search field and a button in a table's head slots, as a companion does. */
function fillSlots(ui, handle) {
  const into = (key, grows) => {
    const host = handle.slot(key);
    const element = host.ownerDocument.createElement('span');
    element.style.display = 'grid';
    if (grows) element.style.flex = '1 1 auto';
    host.append(element);
    return element;
  };
  ui.mount('SearchField', {
    target: into('search', true),
    props: { ariaLabel: 'Search categories', placeholder: 'Search categories' },
  });
  ui.mount('Button', {
    target: into('actions', false),
    props: { children: 'New category', role: 'primary', size: '30', onclick() {} },
  });
}

/**
 * The page's HTML with each table in a `#t<width>` host `width` wide, drawn by the shipped seam
 * under the module sheet, the fonts pinned so a wider CI face cannot move a width test.
 */
export async function drawNarrowPage({ tmpPrefix, props = {}, widths = NARROW_WIDTHS }) {
  const harness = createMountedComponentHarness({
    repoRoot: resolve(import.meta.dirname, '../..'),
    tmpPrefix,
    rawModules: PUBLISHED_RAW_MODULES,
    runeModules: PUBLISHED_RUNE_MODULES,
    compiledModules: PUBLISHED_COMPILED_MODULES,
    componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
  });
  const shells = [];
  const hosts = [];
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report() {} });
    for (const width of widths) {
      const target = fabricateTarget(shells);
      const handle = ui.mount('TreeTable', {
        target,
        props: tableProps({ ...props, idStem: `t${width}` }),
      });
      await settle();
      fillSlots(ui, handle);
      await settle();
      hosts.push(`<div id="t${width}" style="width:${width}px">${target.innerHTML}</div>`);
      handle.destroy();
    }
  } finally {
    for (const shell of shells) shell.remove();
    harness.teardown();
  }
  const head = renderedPageHead([
    'Chip',
    'ChipFrame',
    'EmptyState',
    'Medallion',
    'SelectionCheckbox',
  ]).replace(
    '</head>',
    '<style>.fabricate{--fab-font-mono:Arial,sans-serif !important}</style></head>'
  );
  return `${head}<body class="game"><div class="fabricate fabricate-app">${hosts.join('')}</div></body></html>`;
}
