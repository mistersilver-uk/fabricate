/** The parity capture's Journal page pin, held against the real Pagination markup (issue #3207). */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import {
  ACTIVE_LIST,
  ACTIVE_NEXT,
  ACTIVE_SIZE_CHECKED,
  ACTIVE_SIZE_OPTION,
  JOURNAL_PAGE_SIZE,
} from '../scripts/foundry-smoke/parity/nav.mjs';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from './helpers/foundryBridgeModules.js';
import { choosePageSize } from './helpers/page-size-control.js';
import {
  PAGINATION_COMPILED_MODULES,
  createMountedComponentHarness,
} from './helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '..'),
  tmpPrefix: 'fabricate-parity-journal-page-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/appLocalizer.js',
  ],
  compiledModules: [...PAGINATION_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/components/Pagination.svelte',
});

/** happy-dom lacks `:enabled`, which Playwright reads; `:not(:disabled)` is the same set. */
const dom = (selector) => selector.replaceAll(':enabled', ':not(:disabled)');

const PAGER = { totalCount: 10, pageSizeOptions: [4, 6, 12, 25] };

/** A Journal shell: the mounted Active pager, and a History pager cloned from it, next enabled. */
async function journal(props) {
  const active = await harness.mount({ ...PAGER, ...props });
  const finished = active.cloneNode(true);
  const root = active.ownerDocument.createElement('div');
  for (const [name, content] of [
    ['active', active],
    ['finished', finished],
  ]) {
    const section = root.ownerDocument.createElement('section');
    section.setAttribute('data-journal-list', name);
    section.append(content);
    root.append(section);
  }
  active.ownerDocument.body.append(root);
  return root;
}

describe('the parity Journal pins its Active list to one page', () => {
  before(() => harness.setup());
  after(() => harness.teardown());

  it('resolves the size-12 option exactly once, inside the Active list', async () => {
    const root = await journal({ pageSize: 4 });
    assert.equal(JOURNAL_PAGE_SIZE, 12);
    assert.equal(root.querySelectorAll(ACTIVE_SIZE_OPTION).length, 1);
    assert.equal(root.querySelectorAll('[data-pagination-size-option="12"]').length, 2);
  });

  it('presses it to size 12, after which no Active next page remains', async () => {
    const chosen = [];
    const paged = await journal({
      pageSize: 4,
      onPageSizeChange: (size) => {
        chosen.push(size);
      },
    });
    assert.equal(paged.querySelectorAll(dom(ACTIVE_NEXT)).length, 1, 'size 4 pages ten runs');
    assert.equal(paged.querySelectorAll(ACTIVE_SIZE_CHECKED).length, 0);
    choosePageSize(paged, ACTIVE_LIST, 12);
    assert.deepEqual(chosen, [12]);
    const root = await journal({ pageSize: 12 });
    assert.equal(root.querySelectorAll(ACTIVE_SIZE_CHECKED).length, 1);
    assert.equal(root.querySelectorAll(dom(ACTIVE_NEXT)).length, 0);
  });

  it('does not count the History pager’s enabled next page', async () => {
    const root = await journal({ pageSize: 12 });
    root.querySelector('[data-journal-list="finished"]').append(
      (() => {
        const next = root.ownerDocument.createElement('button');
        next.setAttribute('data-pagination-next', '');
        return next;
      })()
    );
    assert.equal(root.querySelectorAll(dom('[data-pagination-next]:enabled')).length, 1);
    assert.equal(root.querySelectorAll(dom(ACTIVE_NEXT)).length, 0);
  });
});
