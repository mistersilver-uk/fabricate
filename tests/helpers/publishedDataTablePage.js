/**
 * The published `DataTable` drawn through the seam for a Chromium or Firefox page: each table's
 * markup as the seam mounts it, and the page head that styles it as Fabricate's window does, the
 * module sheet, the parts' own blocks and the table's compiled block.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { compile } from 'svelte/compiler';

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

const repoRoot = resolve(import.meta.dirname, '../..');

/** The parts a published table composes, whose own style blocks the page carries. */
const TABLE_PARTS = Object.freeze([
  'Avatar',
  'Chip',
  'ChipFrame',
  'DataTableIdentity',
  'DataTableProgress',
  'EmptyState',
  'FillBar',
  'Medallion',
]);

function tableCss() {
  const path = resolve(repoRoot, 'src/ui/svelte/components/DataTable.svelte');
  // ratchet-exempt(source-pin): the table's compiled style block is this page's stylesheet, read as Svelte would inject it
  return compile(readFileSync(path, 'utf8'), { filename: path, css: 'external' }).css.code;
}

/** Each entry's markup, by its key, as the seam draws `DataTable` for its props. */
export async function drawnDataTables(propsByKey, tmpPrefix) {
  const harness = createMountedComponentHarness({
    repoRoot,
    tmpPrefix,
    rawModules: PUBLISHED_RAW_MODULES,
    runeModules: PUBLISHED_RUNE_MODULES,
    compiledModules: PUBLISHED_COMPILED_MODULES,
    componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
  });
  const shells = [];
  const drawn = {};
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report() {} });
    for (const [key, props] of Object.entries(propsByKey)) {
      const target = fabricateTarget(shells);
      const handle = ui.mount('DataTable', { target, props });
      await settle();
      drawn[key] = target.innerHTML;
      handle.destroy();
    }
  } finally {
    for (const shell of shells) shell.remove();
    harness.teardown();
  }
  return drawn;
}

/**
 * A whole page holding `body` inside Fabricate's window classes, styled as the table is in Foundry, but
 * with Arial for the column headings' monospace face, whose fallback differs in width by machine.
 */
export const dataTablePage = (body) =>
  renderedPageHead([...TABLE_PARTS]).replace(
    '</head>',
    `<style>${tableCss()}</style><style>.fabricate{--fab-font-mono:Arial,sans-serif !important}</style></head>`
  ) + `<body class="game"><div class="fabricate fabricate-app">${body}</div></body></html>`;
