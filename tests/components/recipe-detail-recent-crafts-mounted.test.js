/**
 * The recent crafts card, the last card of a recipe's details: its rows, its empty line, its
 * Journal link, and its absence for a teaser.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { craftability, recipe } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-detail-recent-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
});

const craft = (runId, outcome, made, finishedAt) => ({ runId, outcome, made, finishedAt });
const HISTORY = [
  craft(
    'run-3',
    'succeeded',
    [
      { name: 'Camp Hatchet', quantity: 1 },
      { name: 'Sheath', quantity: 2 },
    ],
    90
  ),
  craft('run-2', 'failed', [], 50),
  craft('run-1', 'cancelled', [], 10),
];
const MODES = ['simple', 'routedByIngredients', 'routedByCheck', 'progressive', 'iterative'];

const card = (target) => target.querySelector('[data-recipe-section="recent-crafts"]');
const rowsOf = (target) => [...target.querySelectorAll('[data-recent-craft-run]')];

describe('The recent crafts card', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('lists one row per finished craft with its outcome and what it made', async () => {
    const target = await harness.mount({
      recipe: recipe({ recentCrafts: HISTORY }),
      craftability: craftability(),
      worldClock: { now: 90 + 86_400 * 3, secondsPerDay: 86_400 },
    });
    const rows = rowsOf(target);
    assert.deepEqual(
      rows.map((row) => row.getAttribute('data-recent-craft-run')),
      ['run-3', 'run-2', 'run-1']
    );
    const text = card(target).textContent;
    assert.ok(text.includes('Camp Hatchet') && text.includes('Sheath'), 'names what was made');
    const outcomes = [...target.querySelectorAll('[data-recent-craft-outcome]')].map((chip) =>
      chip.getAttribute('data-recent-craft-outcome')
    );
    assert.deepEqual(
      outcomes,
      ['failed', 'cancelled'],
      'a failure says so in a word, not by colour'
    );
    assert.ok(Boolean(target.querySelector('[data-recent-crafts-journal]')), 'the history link');
  });

  it('is the last card of every recipe body', async () => {
    for (const modeToken of MODES) {
      const target = await harness.mount({
        recipe: recipe({ modeToken, recentCrafts: HISTORY }),
        craftability: craftability(),
      });
      const sections = [...target.querySelectorAll('[data-recipe-section]')];
      assert.equal(sections.at(-1), card(target), `${modeToken}: the card closes the body`);
      harness.remount();
    }
  });

  it('says so when the recipe was never crafted, and offers no link', async () => {
    const target = await harness.mount({
      recipe: recipe({ recentCrafts: [] }),
      craftability: craftability(),
    });
    assert.ok(Boolean(target.querySelector('[data-recent-crafts-empty]')));
    assert.equal(rowsOf(target).length, 0);
    assert.ok(!target.querySelector('[data-recent-crafts-journal]'), 'no link without history');
    assert.ok(Boolean(card(target)), 'the card stays');
  });

  it('draws no card for a teaser, which carries no list', async () => {
    const target = await harness.mount({
      recipe: recipe({ redaction: { redacted: true, hiddenFields: [] } }),
      craftability: craftability(),
    });
    assert.ok(!card(target), 'no card');
  });

  it('opens the Journal at the recipe from the link', async () => {
    let opened = 0;
    const target = await harness.mount({
      recipe: recipe({ recentCrafts: HISTORY }),
      craftability: craftability(),
      onOpenJournalHistory: () => {
        opened += 1;
      },
    });
    target.querySelector('[data-recent-crafts-journal]').click();
    flushSync();
    assert.equal(opened, 1);
  });

  it('redraws when a craft finishes and the recipe is hydrated again', async () => {
    const target = await harness.mount({
      recipe: recipe({ recentCrafts: [] }),
      craftability: craftability(),
    });
    assert.equal(rowsOf(target).length, 0);
    await harness.setProps({ recipe: recipe({ recentCrafts: HISTORY.slice(0, 1) }) });
    assert.equal(rowsOf(target).length, 1);
  });
});
