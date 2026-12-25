/**
 * The published `SetPicker`'s Add under `addPlacement: 'start'`, measured in Chromium on the markup
 * the seam draws: it stands before the first token on the run's line, and a pointer at its centre
 * reaches the Add itself, with no token, count or overlay drawn over it; the default draws it after
 * the last token.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  fabricateTarget,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-set-picker-add-placement-rendered-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

const OPTIONS = ['ada', 'bo', 'cy', 'di'].map((id) => ({ id, label: id.toUpperCase() }));
const CASES = Object.freeze([
  ['start', { addPlacement: 'start' }],
  ['end', {}],
]);

let browser;
let tab;

before(async () => {
  const shells = [];
  const cells = [];
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report() {} });
    for (const [id, extra] of CASES) {
      const target = fabricateTarget(shells);
      const props = {
        label: 'Members',
        options: OPTIONS,
        value: OPTIONS.map((option) => option.id),
        onChange() {},
        ...extra,
      };
      const handle = ui.mount('SetPicker', { target, props });
      await settle();
      cells.push(`<div data-case="${id}">${target.innerHTML}</div>`);
      handle.destroy();
    }
  } finally {
    for (const shell of shells) shell.remove();
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 600, height: 400 } });
  await tab.setContent(
    `${renderedPageHead(['SetPicker', 'Chip', 'ChipFrame', 'Kicker'])}<body class="game">` +
      '<div class="fabricate fabricate-app" data-fabricate-theme="fabricate">' +
      '<div class="window-content" style="background:var(--fab-bg-1)">' +
      '<style>[data-case]{width:520px;padding:8px}</style>' +
      `${cells.join('')}</div></div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

/** The Add's and the tokens' boxes, and what a pointer at the Add's centre reaches. */
const layout = (id) =>
  tab.$eval(`[data-case="${id}"]`, (cell) => {
    const group = cell.querySelector('[role="group"]');
    const add = group.querySelector('button[aria-haspopup]:not([data-set-picker-more])');
    const tokens = [...group.querySelectorAll('[data-set-picker-token]')];
    const box = add.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return {
      addLeft: box.left,
      addRight: box.right,
      firstLeft: tokens[0].getBoundingClientRect().left,
      lastRight: tokens.at(-1).getBoundingClientRect().right,
      reachesAdd: add === hit || add.contains(hit),
    };
  });

describe('the published SetPicker Add in Chromium', () => {
  it('stands before the first token under start, and a pointer at its centre reaches it', async () => {
    const drawn = await layout('start');
    assert.ok(drawn.addRight <= drawn.firstLeft, 'Add ends before the first token begins');
    assert.ok(drawn.reachesAdd, 'the pointer reaches the Add');
  });

  it('stands after the last token by default, and a pointer at its centre reaches it', async () => {
    const drawn = await layout('end');
    assert.ok(drawn.addLeft >= drawn.lastRight, 'Add begins after the last token ends');
    assert.ok(drawn.reachesAdd, 'the pointer reaches the Add');
  });
});
