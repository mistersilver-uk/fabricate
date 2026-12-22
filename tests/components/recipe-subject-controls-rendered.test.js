/**
 * The "what players see" line controls on the real recipe editor, mounted and drawn in Chromium
 * with the shipped stylesheets at the manager's 1024x640 floor: they share the name's line, never
 * overflow, stay hittable, and the hidden body spans its row. The result-row wrap rules sit just
 * over the width one line needs.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { installLangBackedI18n } from '../helpers/langBackedI18n.js';
import { openLayoutContext } from '../helpers/layout-harness.js';
import { collectScopedCss, managerShellPage } from '../helpers/renderedManagerShell.js';
import {
  createMountedComponentHarness,
  TYPEAHEAD_RUNE_MODULES,
} from '../helpers/svelte-component-harness.js';

import { RECIPE_COMPILED } from './recipe-edit-compiled-modules.js';
import { RECIPE_RAW } from './recipe-edit-raw-modules.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SHOT_DIR = process.env.FABRICATE_SHOT_DIR;
const sheet = readStylesheet();
const scoped = collectScopedCss({ repoRoot, compiledModules: RECIPE_COMPILED }).css;
const CORE = `@layer reset{*,*::before,*::after{box-sizing:border-box}}
  .visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .fas::before,.fa-solid::before{content:"x"}`;

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-subject-geometry-',
  rawModules: RECIPE_RAW,
  runeModules: [
    ...TYPEAHEAD_RUNE_MODULES,
    'src/ui/svelte/apps/manager/recipe/iterative/preview/previewController.svelte.js',
  ],
  compiledModules: RECIPE_COMPILED,
  componentPath: 'src/ui/svelte/apps/manager/RecipeEditView.svelte',
});
let context;
let restoreI18n;
before(async () => {
  await harness.setup();
  if (!globalThis.game) Reflect.set(globalThis, 'game', { i18n: {} });
  restoreI18n = installLangBackedI18n(repoRoot);
  context = await openLayoutContext({ viewport: { width: 1024, height: 640 } });
});
after(async () => {
  restoreI18n?.();
  harness.teardown();
  await context?.close();
});

const tick = () => new Promise((done) => setTimeout(done, 0));
const COMPONENTS = [
  { id: 'cmp-herb', name: 'Mountain Herb', description: 'Green.', img: 'icons/herb.webp' },
  { id: 'cmp-water', name: 'Pure Water', description: 'Clear.', img: 'icons/water.webp' },
  { id: 'cmp-hammer', name: 'Smith Hammer', description: 'Heavy.' },
];
const TOOLS = [
  { id: 'tool-hammer', label: 'Smith Hammer', componentId: 'cmp-hammer' },
  { id: 'tool-tongs', label: 'Tongs', componentId: 'cmp-water' },
];
const HIDDEN = { hidden: true, hiddenName: 'Murky vial', hiddenHint: 'Smells of rain' };
const result = (id, componentId, extra = {}) => ({ id, componentId, quantity: 1, ...extra });
const named = (componentId, extra = {}) => ({
  quantity: 2,
  match: { type: 'component', componentId },
  ...extra,
});
const SEE = { description: 'component', openSheet: true };
const BASE = {
  id: 'r1',
  name: 'Healing Draught',
  description: '',
  img: '',
  enabled: true,
  recipeItemId: '',
  complex: true,
  ingredientSets: [
    {
      id: 'set-1',
      ingredientGroups: [
        { id: 'g1', options: [named('cmp-herb', { disclosure: SEE })] },
        { id: 'g2', options: [named('cmp-herb', { disclosure: SEE }), named('cmp-water')] },
      ],
    },
  ],
  toolIds: ['tool-hammer'],
  toolAlternatives: [{ id: 'tg1', toolIds: ['tool-hammer', 'tool-tongs'] }],
  toolDisclosures: { 'tool-hammer': SEE },
  resultGroups: [
    {
      id: 'rg1',
      name: 'Spoils',
      results: [
        result('flat', 'cmp-herb', { disclosure: HIDDEN }),
        {
          id: 'loot',
          chooser: 'rolled',
          selectionFormula: '1d20',
          alternatives: [
            result('m1', 'cmp-herb', {
              selectionRange: { from: 1, to: 10 },
              quantity: 3,
              disclosure: HIDDEN,
            }),
            result('m2', 'cmp-water', { selectionRange: { from: 11, to: 20 } }),
          ],
        },
        {
          id: 'kitgroup',
          alternatives: [
            {
              id: 'kit',
              allOf: [
                result('k1', 'cmp-herb', { disclosure: HIDDEN }),
                result('k2', 'cmp-water', { disclosure: SEE }),
              ],
            },
            result('kb', 'cmp-water'),
          ],
        },
      ],
    },
  ],
};

async function markupOf(tab, { recipe = {}, props = {}, after: act } = {}) {
  const target = await harness.mount({
    recipe: { ...BASE, ...recipe },
    saving: false,
    onPickImagePath: null,
    onToggleEnabled: () => {},
    onUpdateRecipe: () => {},
    componentOptions: COMPONENTS,
    toolsLibrary: TOOLS,
    ...props,
  });
  target.querySelector(`[data-recipe-tab-button="${tab}"]`).click();
  await tick();
  if (act) await act(target);
  for (const field of target.querySelectorAll('input')) field.setAttribute('value', field.value);
  const body = act ? target.ownerDocument.body.innerHTML : target.innerHTML;
  harness.remount();
  return body;
}

async function open(markup, { fabricate = sheet } = {}) {
  const page = await context.newPage();
  await page.setContent(
    managerShellPage({
      fabricateCss: `@layer modules{${fabricate}}`,
      view: 'recipe-edit',
      productMarkup: markup,
      scopedCss: scoped,
      chrome: CORE,
      hostWidth: 1024,
      hostHeight: 640,
    })
  );
  return page;
}

async function shoot(page, name) {
  if (!SHOT_DIR) return;
  mkdirSync(SHOT_DIR, { recursive: true });
  await page.addStyleTag({ content: '.probe-host{height:auto!important}' });
  await page.setViewportSize({ width: 1024, height: 1500 });
  await page.screenshot({ path: resolve(SHOT_DIR, `${name}.png`), fullPage: true });
  await page.setViewportSize({ width: 1024, height: 640 });
}

/** What each requirement row on the page reports, in the page. */
function auditRows() {
  const centre = (node) => {
    const box = node.getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2];
  };
  return [...document.querySelectorAll('.fabricate-picker-row')]
    .filter((row) => row.querySelector('[data-recipe-disclosure-open]'))
    .map((row) => {
      const name = row.querySelector('.manager-recipe-option-name-field');
      const buttons = [
        ...row.querySelectorAll('[data-recipe-disclosure-open], [data-recipe-disclosure-hide]'),
      ];
      const line = buttons.every((button) => {
        const [, y] = centre(button);
        const box = name.getBoundingClientRect();
        return y > box.top && y < box.bottom;
      });
      const blocked = [...row.querySelectorAll('button, input')]
        .filter(
          (node) =>
            node.getBoundingClientRect().width > 0 &&
            getComputedStyle(node).opacity !== '0' &&
            !node.matches('.manager-segment-input')
        )

        .filter((node) => {
          node.scrollIntoView({ block: 'center', inline: 'nearest' });
          const [x, y] = centre(node);
          const hit = document.elementFromPoint(x, y);
          return !hit || !(node.contains(hit) || hit.contains(node));
        })
        .map(
          (node) =>
            `${node.tagName}.${node.className}[${node.getAttribute('type') ?? ''}]->${document.elementFromPoint(centre(node)[0], centre(node)[1])?.className}`
        );
      const hittable = blocked.length === 0 ? true : blocked;
      const first = buttons[0].getBoundingClientRect().left;
      const gap = first - name.getBoundingClientRect().right;
      const body = row.querySelector('[data-recipe-hidden-body]');
      const remove = row.querySelector('.manager-recipe-option-remove');
      const rowBox = row.getBoundingClientRect();
      const bodyBox = body?.getBoundingClientRect();
      const style = getComputedStyle(row);
      const inner = rowBox.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      return {
        id: row.closest('[data-recipe-option-id], [data-recipe-group-id]')?.id ?? '',
        line,
        gap,
        removeInset: remove ? rowBox.right - remove.getBoundingClientRect().right : null,
        hittable,
        overflow: row.scrollWidth > row.clientWidth + 1,
        bodyFull: body ? bodyBox.width >= inner - 2 : null,
        right: Math.round(rowBox.right),
      };
    });
}

const pageOverflow = (page) =>
  page.evaluate(() => {
    const scroller = [...document.querySelectorAll('*')].filter(
      (node) =>
        node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowX === 'visible'
    );
    return scroller
      .filter(
        (node) =>
          node.classList.contains('fabricate-picker-row') ||
          node.matches('.manager-recipe-result-group-members, .manager-progressive-stage-row')
      )
      .map((node) => node.className);
  });

const SCENES = {
  ingredients: ['ingredients', {}],
  results: ['results', {}],
  tools: ['tools', {}],
  progressive: [
    'results',
    {
      recipe: {
        complex: false,
        resultGroups: [
          {
            id: 'rg1',
            name: '',
            results: [
              result('s1', 'cmp-herb', { disclosure: HIDDEN, difficulty: 10 }),
              result('s2', 'cmp-water', { disclosure: SEE, difficulty: 14 }),
            ],
          },
        ],
      },
      props: { progressive: true, resolutionMode: 'progressive' },
    },
  ],
};

describe('the line controls on the real editor at the 1024x640 floor', () => {
  for (const [name, [tab, options]] of Object.entries(SCENES)) {
    it(`share the name’s line, overflow nothing and stay hittable on ${name}`, async () => {
      const page = await open(await markupOf(tab, options));
      try {
        const rows = await page.evaluate(auditRows);
        assert.ok(rows.length >= 2, `${name} draws rows with controls`);
        for (const row of rows) {
          assert.deepEqual(
            [row.line, row.hittable, row.overflow, row.bodyFull],
            [true, true, false, row.bodyFull === null ? null : true],
            JSON.stringify(row)
          );
          assert.ok(
            row.gap >= 0 && row.gap <= 12,
            `controls follow the name cell: ${JSON.stringify(row)}`
          );
          assert.ok(
            row.removeInset === null || row.removeInset <= 16,
            `remove ends the row: ${JSON.stringify(row)}`
          );
          assert.ok(row.right <= 1024, `inside the window: ${JSON.stringify(row)}`);
        }
        assert.deepEqual(await pageOverflow(page), []);
        await shoot(page, `rows-${name}`);
      } finally {
        await page.close();
      }
    });
  }

  it('draws the dialog over the editor', async () => {
    const markup = await markupOf('ingredients', {
      after: async (target) => {
        target.querySelector('[data-recipe-disclosure-open]').click();
        await tick();
        await tick();
      },
    });
    const page = await open(markup);
    try {
      const box = await page.evaluate(() => {
        const dialog = document.querySelector('[data-recipe-disclosure-dialog]');
        const rect = dialog.getBoundingClientRect();
        const done = dialog.querySelector('[data-recipe-disclosure-done]').getBoundingClientRect();
        return {
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          right: rect.right,
          done: done.bottom,
        };
      });
      assert.ok(
        box.top >= 0 && box.bottom <= 640 && box.left >= 0 && box.right <= 1024,
        JSON.stringify(box)
      );
      assert.ok(box.done <= box.bottom, 'Done sits inside the dialog');
      await shoot(page, 'dialog');
    } finally {
      await page.close();
    }
  });

  it('bounds the component text in a 92px well that scrolls', async () => {
    const long = Array.from({ length: 30 }, (_, index) => `Line ${index + 1} of the herb.`);
    const componentOptions = COMPONENTS.map((component) =>
      component.id === 'cmp-herb' ? { ...component, description: long.join('\n') } : component
    );
    const markup = await markupOf('ingredients', {
      props: { componentOptions },
      after: async (target) => {
        target.querySelector('[data-recipe-disclosure-open]').click();
        await tick();
        await tick();
      },
    });
    const page = await open(markup);
    try {
      const well = await page.evaluate(() => {
        const node = document.querySelector('[data-recipe-disclosure-source]');
        const { height } = node.getBoundingClientRect();
        return { height, scrolls: node.scrollHeight > node.clientHeight };
      });
      assert.deepEqual(well, { height: 92, scrolls: true });
    } finally {
      await page.close();
    }
  });
});

/** A routed result set's list at the 1024px floor. */
const FLOOR_LIST = 734;

/** The gap between each chosen subject cell and the line controls after it, the list `width` wide. */
function subjectGaps([selector, width]) {
  const container = document.querySelector(selector);
  container.style.cssText = `width: ${width}px; max-width: none; min-width: 0; flex: none`;
  return [...container.querySelectorAll(':scope > .is-result')].flatMap((row) => {
    const cell = row.querySelector('.manager-recipe-option-chosen');
    const controls = row.querySelector('.manager-recipe-subject-controls');
    if (!cell || !controls) return [];
    return [controls.getBoundingClientRect().left - cell.getBoundingClientRect().right];
  });
}

/** The narrowest width at which every row of `list` holds one line, with the wrap rules off. */
function narrowestOneLine(selector) {
  const container = document.querySelector(selector);
  const lines = () =>
    Math.max(
      ...[
        ...container.querySelectorAll(
          ':scope > .is-result, :scope [data-recipe-all-of-part] > .is-result'
        ),
      ].map((row) => {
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
          .toSorted((a, b) => a - b);
        return centres.filter((c, i) => i === 0 || c - centres[i - 1] > 8).length;
      })
    );
  let fit = null;
  for (let width = 1100; width >= 500; width -= 1) {
    container.style.cssText = `width: ${width}px; max-width: none; min-width: 0; flex: none`;
    if (lines() > 1) break;
    fit = width;
  }
  return fit;
}

describe('the result-row wrap rules over the real editor rows', () => {
  const RULE = {
    flat: Number(/fabricate-result-rows \(max-width: (\d+)px\)/.exec(sheet)[1]),
    members: Number(/fabricate-result-members \(max-width: (\d+)px\)/.exec(sheet)[1]),
  };
  const off = sheet
    .replace(/(fabricate-result-rows \(max-width: )\d+px/, '$10px')
    .replace(/(fabricate-result-members \(max-width: )\d+px/, '$10px');
  const FLAT = '.manager-recipe-ingredient-set-groups:has(> .is-result)';
  const MEMBERS = '.manager-recipe-result-group-members';

  it('hold one line from the natural fit and sit within a real font’s margin above it', async () => {
    const page = await open(await markupOf('results'), { fabricate: off });
    try {
      const fit = {
        flat: await page.evaluate(narrowestOneLine, FLAT),
        members: await page.evaluate(narrowestOneLine, MEMBERS),
      };
      assert.ok(fit.flat !== null && fit.members !== null, JSON.stringify(fit));
      // A routed result set's list is 734px wide at the 1024px floor, the narrowest a flat row meets
      // there, so the rule stays under it.
      assert.ok(
        RULE.flat < FLOOR_LIST,
        `the flat rule ${RULE.flat}px leaves the floor's rows on one line`
      );
      const name = await page.evaluate(
        ([sel, width]) => {
          const container = document.querySelector(sel);
          container.style.cssText = `width: ${width}px; max-width: none; min-width: 0; flex: none`;
          const field = container.querySelector(
            ':scope > .is-result .manager-recipe-option-name-field'
          );
          return field.getBoundingClientRect().width;
        },
        [FLAT, fit.flat]
      );
      assert.ok(name >= 140, `the name keeps ${name}px at the narrowest one-line width`);
      for (const width of [fit.flat, FLOOR_LIST]) {
        const gaps = await page.evaluate(subjectGaps, [FLAT, width]);
        assert.ok(gaps.length > 0, 'a chosen subject is measured');
        assert.ok(
          gaps.every((gap) => gap >= 0),
          `at ${width}px the subject cell clears its line controls: ${gaps}`
        );
      }
      // The rules sit 8 to 12 px above Arial's fit, which Signika's wider glyphs eat.
      for (const key of ['flat', 'members']) {
        const margin = RULE[key] - (fit[key] - 1);
        assert.ok(margin >= 8 && margin <= 12, `${key}: rule ${RULE[key]} over fit ${fit[key]}`);
      }
    } finally {
      await page.close();
    }
  });

  it('wrap by rule at each width and hold one line just over it', async () => {
    const page = await open(await markupOf('results'));
    try {
      for (const [selector, rule] of [
        [FLAT, RULE.flat],
        [MEMBERS, RULE.members],
      ]) {
        const at = (width) =>
          page.evaluate(
            ([sel, inline]) => {
              const container = document.querySelector(sel);
              container.style.cssText = `width: ${inline}px; max-width: none; min-width: 0; flex: none`;
              return [...container.querySelectorAll(':scope > .is-result')].map(
                (row) =>
                  getComputedStyle(row.querySelector(':scope > .manager-recipe-option-controls'))
                    .display === 'contents'
              );
            },
            [selector, width]
          );
        assert.ok(
          (await at(rule + 1)).every((byRule) => !byRule),
          `${selector} over ${rule}`
        );
        assert.ok((await at(rule)).every(Boolean), `${selector} at ${rule}`);
      }
    } finally {
      await page.close();
    }
  });
});
