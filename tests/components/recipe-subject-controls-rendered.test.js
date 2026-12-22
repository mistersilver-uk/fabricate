import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { after, before, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createRawSnippet } from 'svelte';

import { recipeResultKinds } from '../../src/ui/svelte/components/resultRows.js';
import { openLayoutContext } from '../helpers/layout-harness.js';
import { scopedComponentCss } from '../helpers/scoped-component-css.js';
import {
  createMountedComponentHarness,
  RESULT_ROW_COMPILED_MODULES,
  RESULT_ROW_RAW_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  TYPEAHEAD_RUNE_MODULES,
} from '../helpers/svelte-component-harness.js';

import { css } from './manager-layout-shared.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TREE = [...new Set([...SELECT_COMPILED_MODULES, ...RESULT_ROW_COMPILED_MODULES])];

/** The two 26px buttons a line's controls draw, as the caller's snippet. */
const controls = createRawSnippet(() => ({
  render: () =>
    '<span class="manager-recipe-subject-controls"><button class="probe-26" type="button"></button><button class="probe-26" type="button"></button></span>',
}));

const harness = createMountedComponentHarness({
  repoRoot: REPO_ROOT,
  tmpPrefix: 'fabricate-subject-controls-',
  rawModules: [...SEARCHABLE_POPOVER_RAW_MODULES, ...RESULT_ROW_RAW_MODULES],
  runeModules: TYPEAHEAD_RUNE_MODULES,
  compiledModules: TREE,
  componentPath: 'src/ui/svelte/components/ChoiceGroup.svelte',
});
let context;
before(async () => {
  await harness.setup();
  context = await openLayoutContext({ viewport: { width: 1200, height: 900 } });
});
after(async () => {
  harness.teardown();
  await context?.close();
});

/** The result-row wrap rules the sheet declares, read from it. */
const RULE = {
  flat: Number(/fabricate-result-rows \(max-width: (\d+)px\)/.exec(css)[1]),
  members: Number(/fabricate-result-members \(max-width: (\d+)px\)/.exec(css)[1]),
};

const offer = recipeResultKinds({
  componentOptions: [{ id: 'cmp-ingot', name: 'Iron Ingot' }],
  currencyUnits: [
    { id: 'gold', label: 'Gold', abbreviation: 'gp' },
    { id: 'mark', label: 'Guild mark', abbreviation: 'gold' },
  ],
  currencyEnabled: true,
});
async function markup(props) {
  const html = (await harness.mount(props)).innerHTML;
  harness.remount();
  return html;
}

function page(body) {
  const scoped = TREE.filter((path) =>
    readFileSync(resolve(REPO_ROOT, path), 'utf8').includes('\n<style>')
  ).map((path) => scopedComponentCss(resolve(REPO_ROOT, path)).css);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <style>${readFileSync(resolve(REPO_ROOT, 'tests/fixtures/foundry-core-min.css'), 'utf8')}</style>
    <style>@layer modules { ${css} }</style><style>${scoped.join('\n')}</style>
    <style>:root { --font-primary: Arial, sans-serif; } body { margin: 0; }
      .probe-26 { width: 26px; height: 26px; padding: 0; flex: none; }
      .fas::before, .fa-solid::before { content: "x"; }</style>
    </head><body>${body}</body></html>`;
}

/** Each row's lines at `width`, counting a row's visible parts by their vertical centres. */
const layoutAt = (target, list, width) =>
  target.evaluate(
    ([selector, inline]) => {
      const container = document.querySelector(selector);
      container.style.cssText = `width: ${inline}px; max-width: none; min-width: 0; flex: none`;
      return [...container.querySelectorAll(':scope > .is-result')].map((row) => {
        const box = row.querySelector(':scope > .manager-recipe-option-controls');
        const parts = [
          ...row.querySelectorAll(':scope > :not(.manager-recipe-option-controls)'),
          ...box.children,
        ].filter(
          (part) =>
            !part.matches('.manager-recipe-reward-body, .manager-recipe-option-invalid') &&
            part.getBoundingClientRect().width > 0
        );
        const centres = parts
          .map((part) => {
            const rect = part.getBoundingClientRect();
            return Math.round(rect.top + rect.height / 2);
          })
          .toSorted((x, y) => x - y);
        const lines = centres.filter((c, i) => i === 0 || c - centres[i - 1] > 8).length;
        const lead = row.querySelector('.probe-26');
        const name = row.querySelector('.manager-recipe-option-name-field');
        const middle = (node) => {
          const rect = node.getBoundingClientRect();
          return Math.round(rect.top + rect.height / 2);
        };
        return {
          byRule: getComputedStyle(box).display === 'contents',
          lines,
          withName: Math.abs(middle(lead) - middle(name)) <= 14,
        };
      });
    },
    [list, width]
  );

it('keeps the line controls on the name’s line just over the flat wrap rule, and wraps by rule at it', async () => {
  const flat = await markup({
    side: 'result',
    reward: true,
    offer,
    subjectControls: controls,
    group: { id: 'f', kind: 'component', componentId: 'cmp-ingot', quantity: 1 },
  });
  const target = await context.newPage();
  try {
    await target.setContent(
      page(`<main class="fabricate-manager" style="width: 1100px">
        <div class="manager-recipe-ingredient-set-groups">${flat}</div></main>`)
    );
    const FLAT = '.manager-recipe-ingredient-set-groups';
    const over = await layoutAt(target, FLAT, RULE.flat + 1);
    assert.deepEqual(
      over.map(({ byRule, lines, withName }) => [byRule, lines, withName]),
      [[false, 1, true]],
      'one line, the controls on the name’s line'
    );
    const at = await layoutAt(target, FLAT, RULE.flat);
    assert.deepEqual(
      at.map(({ byRule, lines }) => [byRule, lines]),
      [[true, 2]],
      'two lines by rule at the width'
    );
    for (let width = RULE.flat + 1; width >= RULE.flat - 24; width -= 1) {
      const [row] = await layoutAt(target, FLAT, width);
      assert.equal(row.withName, true, `the controls stay with the name at ${width}`);
    }
  } finally {
    await target.close();
  }
});

it('keeps an ingredient row’s line controls beside its name at the narrowest editor column', async () => {
  const html = await markup({
    group: {
      id: 'g-ing',
      options: [{ quantity: 2, match: { type: 'component', componentId: 'cmp-ingot' } }],
    },
    componentOptions: [{ id: 'cmp-ingot', name: 'Iron Ingot' }],
    itemTags: [],
    subjectControls: controls,
  });
  const target = await context.newPage();
  await target.setViewportSize({ width: 1024, height: 640 });
  try {
    await target.setContent(
      page(`<main class="fabricate-manager" style="width: 560px">${html}</main>`)
    );
    const report = await target.evaluate(() => {
      const row = document.querySelector('.manager-recipe-ingredient-option-row');
      const rect = (node) => node.getBoundingClientRect();
      const lead = rect(row.querySelector('.probe-26'));
      const name = rect(row.querySelector('.manager-recipe-option-name-field'));
      const controlsBox = rect(row.querySelector('.manager-recipe-option-controls'));
      const box = rect(row);
      return {
        beside:
          lead.left >= name.left &&
          Math.abs(lead.top + lead.height / 2 - (name.top + name.height / 2)) <= 14,
        inside: lead.right <= box.right && controlsBox.right <= box.right + 0.5,
        overflow: row.scrollWidth > row.clientWidth,
      };
    });
    assert.deepEqual(report, { beside: true, inside: true, overflow: false });
  } finally {
    await target.close();
  }
});
