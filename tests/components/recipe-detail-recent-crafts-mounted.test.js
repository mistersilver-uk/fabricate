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

  it('draws a craft under way, a reward to choose and the tier reached', async () => {
    const crafts = [
      {
        runId: 'going',
        outcome: 'underWay',
        made: [],
        startedAt: 100,
        finishedAt: null,
        wait: { kind: 'gate', availableAt: 400, finalStep: true },
      },
      {
        runId: 'pick',
        outcome: 'succeeded',
        rewardPending: true,
        made: [{ name: 'Camp Hatchet', quantity: 1 }],
        startedAt: 50,
        finishedAt: 90,
      },
      {
        runId: 'done',
        outcome: 'succeeded',
        tier: 'Masterwork',
        made: [{ name: 'Sheath', quantity: 2 }],
        startedAt: 10,
        finishedAt: 20,
      },
    ];
    const target = await harness.mount({
      recipe: recipe({ recentCrafts: crafts }),
      craftability: craftability(),
      worldClock: { now: 100, secondsPerDay: 86_400 },
    });
    const row = (id) => target.querySelector(`[data-recent-craft-run="${id}"]`);
    const state = (id) => row(id)?.getAttribute('data-recent-craft-state');
    assert.deepEqual(['going', 'pick', 'done'].map(state), ['underWay', 'succeeded', 'succeeded']);
    assert.ok(row('going').innerHTML.includes('fa-hourglass-half'), 'an hourglass for under way');
    assert.ok(
      (row('going').querySelector('.fab-log-list-when')?.textContent ?? '').trim() !== '',
      'the time to ready'
    );
    assert.ok(row('pick').innerHTML.includes('fa-gift'), 'a gift for a reward to choose');
    assert.ok(row('pick').textContent.includes('Camp Hatchet'), 'what was made leads');
    assert.ok(row('done').textContent.includes('Masterwork'), 'the tier reached follows');
    assert.ok(!row('pick').textContent.includes('Masterwork'));
  });

  it('shows no time for a craft without a finish time or a world clock', async () => {
    const crafts = [
      craft('dated', 'succeeded', [{ name: 'Sheath', quantity: 1 }], 90),
      craft('undated', 'succeeded', [{ name: 'Hatchet', quantity: 1 }], null),
    ];
    const whenOf = (target, id) =>
      (
        target.querySelector(`[data-recent-craft-run="${id}"] .fab-log-list-when`)?.textContent ??
        ''
      ).trim();
    const clocked = await harness.mount({
      recipe: recipe({ recentCrafts: crafts }),
      craftability: craftability(),
      worldClock: { now: 90 + 86_400 * 3, secondsPerDay: 86_400 },
    });
    assert.notEqual(whenOf(clocked, 'dated'), '');
    assert.equal(whenOf(clocked, 'undated'), '', 'a missing finish time is not day zero');
    const clockless = await harness.mount({
      recipe: recipe({ recentCrafts: crafts }),
      craftability: craftability(),
      worldClock: null,
    });
    assert.equal(whenOf(clockless, 'dated'), '', 'a missing clock is not today');
  });

  it('words a run whose results are withheld, and an unknown status, neutrally', async () => {
    const crafts = [
      { ...craft('hidden', 'succeeded', [], 90), withheld: true },
      craft('odd', 'unknown', [], 80),
      { ...craft('lost', 'failed', [], 70), withheld: true },
    ];
    const target = await harness.mount({
      recipe: recipe({ recentCrafts: crafts }),
      craftability: craftability(),
      worldClock: { now: 100, secondsPerDay: 86_400 },
    });
    const row = (id) => target.querySelector(`[data-recent-craft-run="${id}"]`);
    assert.ok(row('hidden').innerHTML.includes('fa-circle-check'));
    assert.ok(!row('hidden').textContent.includes('Nothing recorded'));
    assert.ok(row('odd').innerHTML.includes('fa-circle-question'), 'not a success tick');
    assert.ok(!row('odd').innerHTML.includes('fa-circle-check'));
    assert.ok(
      row('lost').querySelector('[data-recent-craft-outcome]') === null,
      'no chip when withheld'
    );
  });

  it("draws a failed row's glyph once", async () => {
    const target = await harness.mount({
      recipe: recipe({ recentCrafts: [craft('f', 'failed', [], 10)] }),
      craftability: craftability(),
      worldClock: { now: 100, secondsPerDay: 86_400 },
    });
    const row = target.querySelector('[data-recent-craft-run="f"]');
    assert.equal(row.querySelectorAll('.fa-circle-xmark').length, 1);
    assert.ok(Boolean(row.querySelector('[data-recent-craft-outcome="failed"]')), 'the word stays');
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
