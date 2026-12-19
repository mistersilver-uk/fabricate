/**
 * Recipe Detail over an engine-built band, measured in Chromium: choosing between ready frames
 * moves and resizes nothing in the rail, the band, its frames and tiles, or the Craft primary,
 * even as the choice is announced through the rail's visually hidden live region.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { component, deps, matchesItem, stack } from '../helpers/choiceBandFixtures.js';
import { CHOICE_BAND_MODULES } from '../helpers/choiceBandModules.js';
import { craftability, recipe } from '../helpers/crafting-fixtures.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { scopedComponentCss } from '../helpers/scoped-component-css.js';
import {
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => crypto.randomUUID(), getProperty: () => undefined } },
});

const { IngredientSet } = await import('../../src/models/IngredientSet.js');
const { buildIngredientChoices, buildIngredientStates } =
  await import('../../src/systems/recipeDisplayStates.js');

const repoRoot = resolve(import.meta.dirname, '../..');
const read = (path) => readFileSync(resolve(repoRoot, path), 'utf8');
const DETAIL = 'src/ui/svelte/apps/crafting/RecipeDetail.svelte';
const COMPILED = [...new Set([...CRAFTING_APP_COMPILED_MODULES, ...CHOICE_BAND_MODULES])];
/** A component's scoped CSS, or none when its styles are all global. */
function scopedCss(path) {
  try {
    return scopedComponentCss(resolve(repoRoot, path)).css;
  } catch {
    return '';
  }
}

const GROUPS = [
  { id: 'g-fixed', name: 'Head', options: [component('steel', 2)] },
  { id: 'g-grip', name: 'Grip', options: [component('oak'), component('sinew')] },
];
const ITEMS = [stack('steel', 6), stack('oak', 1), stack('sinew', 1)];

/** The detail's craftability with the band's frame `optionIndex` chosen, as the engine reads it. */
function craftabilityChoosing(optionIndex) {
  const ingredientSet = IngredientSet.fromJSON({ ingredientGroups: GROUPS });
  const overrides = { 'g-grip': { optionIndex } };
  const resolve = (optionOverrides) =>
    ingredientSet.resolveIngredientSelection(
      ITEMS,
      (option, item) => matchesItem(null, option, item),
      {
        optionOverrides,
      }
    );
  const selection = resolve(overrides);
  return craftability({
    canCraft: selection.success,
    ingredientStates: buildIngredientStates(null, deps, ingredientSet, selection, ITEMS),
    ingredientChoices: buildIngredientChoices(
      null,
      deps,
      ingredientSet,
      selection,
      ITEMS,
      overrides,
      {
        probe: (groupId, override) => resolve({ ...overrides, [groupId]: override }),
      }
    ),
  });
}

const page = (markup) => `<!doctype html><html><head><meta charset="utf-8">
<style>${read('tests/fixtures/foundry-core-min.css')}</style>
<style>@layer modules {${readStylesheet()}}</style>
<style>${COMPILED.map(scopedCss).join('\n')}</style>
<style>:root{--font-primary:Arial,sans-serif}</style>
</head><body class="game"><div class="fabricate fabricate-app" style="width:900px">${markup}</div>
</body></html>`;

let browser;
let tab;
const markup = [];
// The first mount is the detail before any choice; the second announces choosing frame 1.
const ANNOUNCE = () => localized('FABRICATE.App.Crafting.Band.Announce', { n: 2, group: 'Grip' });

before(async () => {
  const harness = createMountedComponentHarness({
    repoRoot,
    tmpPrefix: 'fabricate-choice-band-detail-rendered-',
    rawModules: CRAFTING_APP_RAW_MODULES,
    compiledModules: COMPILED,
    componentPath: DETAIL,
  });
  const restoreI18n = installKeyedI18n();
  await harness.setup();
  try {
    for (const optionIndex of [0, 1]) {
      const target = await harness.mount({
        recipe: recipe({ browseStatus: 'available', blockingReasons: [] }),
        selectedSetId: recipe().defaultSetId,
        craftability: craftabilityChoosing(optionIndex),
        rail: {
          chosenGroupIds: ['g-grip'],
          announcement: optionIndex === 0 ? '' : ANNOUNCE(),
        },
      });
      markup.push(target.innerHTML);
      await harness.remount();
    }
  } finally {
    harness.teardown();
    restoreI18n();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
});

after(async () => {
  await browser?.close();
});

/** The rail, its live region, band, frame, tile and Craft boxes, rounded to a tenth of a pixel. */
function boxes() {
  return tab.evaluate(() =>
    [
      ...document.querySelectorAll(
        '[data-recipe-section="requirement-rail"], [data-requirement-rail-live], [data-choice-band], [data-choice-band-frame], [data-choice-band-frame] .fab-slot-tile, [data-crafting-craft]'
      ),
    ].map((node) => {
      const box = node.getBoundingClientRect();
      return [box.x, box.y, box.width, box.height].map((value) => Math.round(value * 10) / 10);
    })
  );
}

describe('Recipe Detail over a band, rendered', () => {
  it('moves nothing in the band or the header primary when another ready frame is chosen', async () => {
    await tab.setContent(page(markup[0]), { waitUntil: 'load' });
    const first = await boxes();
    const checked = () =>
      tab.evaluate(
        () =>
          document.querySelector('[data-choice-band-frame][aria-checked="true"]')?.dataset
            .choiceBandFrame
      );
    assert.equal(await checked(), '0');
    await tab.setContent(page(markup[1]), { waitUntil: 'load' });
    assert.equal(await checked(), '1');
    const second = await boxes();
    const live = await tab.evaluate(() => {
      const node = document.querySelector('[data-requirement-rail-live]');
      const box = node.getBoundingClientRect();
      return { text: node.textContent.trim(), area: box.width * box.height };
    });

    assert.equal(live.text, ANNOUNCE(), 'the second mount announces the choice');
    assert.ok(live.area <= 1, 'the live region draws no visible box');
    assert.equal(first.length, 8, 'rail, live region, band, two frames, two tiles and Craft');
    assert.deepEqual(second, first);
  });
});
