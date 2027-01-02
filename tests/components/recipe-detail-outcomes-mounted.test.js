/**
 * The recipe details' check, outcomes and results cards: picks share one card with their
 * All-of pairs inside, a lone pick is asked by its heading, and every mode draws the same cards.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { craftability, recipe } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-detail-outcomes-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
});

const CHECK = {
  dc: 12,
  rollFormula: '1d20 + 5',
  skill: 'Smithing',
  optional: false,
  mandatory: true,
  usable: true,
};
const item = (name, qty = 1, extra = {}) => ({ name, img: null, qty, ...extra });
const group = (members, extra = {}) => ({
  kind: 'group',
  chooser: 'playerChooses',
  strategy: 'anyOne',
  count: 1,
  name: 'You choose one of…',
  img: null,
  qty: 1,
  members,
  ...extra,
});
const pair = (...parts) => ({ kind: 'allOf', name: 'Pair', img: null, qty: 1, parts });
const picks = group([item('Bar'), pair(item('Belt'), item('Leather', 2))]);

const mountResult = (items) =>
  harness.mount({
    recipe: recipe({ result: { items, timeLabel: null, xp: null } }),
    selectedSetId: recipe().defaultSetId,
    craftability: craftability(),
  });

const mountTiers = (awardedResults, overrides = {}) =>
  harness.mount({
    recipe: recipe({
      modeToken: 'routedByCheck',
      check: CHECK,
      result: { items: [], timeLabel: null, xp: null },
      outcomeTiers: [
        { id: 't-a', ids: ['t-a'], names: ['Masterwork'], success: true, awardedResults },
        { id: 't-b', ids: ['t-b'], names: ['Ruined'], success: false, awardedResults: [] },
      ],
      ...overrides,
    }),
    selectedSetId: recipe().defaultSetId,
    craftability: craftability(),
  });

describe('Results as rows in one card', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('puts a pick and its All-of pair in one well, the pair nested one level only', async () => {
    const target = await mountResult([item('Sword'), picks]);
    const outputs = target.querySelector('[data-io-group="outputs"]');

    const wells = outputs.querySelectorAll('.fab-well');
    assert.equal(wells.length, 2, 'the pick, and the pair inside it');
    assert.equal(outputs.querySelectorAll(':scope .fab-well .fab-well .fab-well').length, 0);
    const nested = outputs.querySelector(':scope .fab-well .fab-well[data-io-output="allOf"]');
    assert.equal(nested.querySelectorAll('.fabricate-list-row').length, 2, 'a row per part');
    assert.equal(outputs.querySelectorAll(':scope .fab-well > .fabricate-list-row').length, 0);
  });

  it('asks a lone pick in the heading and draws its alternatives with no well', async () => {
    const lone = await mountResult([group([item('Bar'), item('Coal')])]);
    const outputs = lone.querySelector('[data-io-group="outputs"]');
    assert.equal(outputs.querySelectorAll('.fab-well').length, 0);
    assert.equal(outputs.querySelectorAll('.fabricate-list-row').length, 2);
    assert.match(outputs.textContent, /OutputChooseOne/u);
    harness.remount();

    const upTo = await mountResult([
      group([item('Bar'), item('Coal')], { strategy: 'upTo', count: 2 }),
    ]);
    assert.match(upTo.querySelector('[data-io-group="outputs"]').textContent, /OutputChooseUpTo/u);
  });

  it('keeps a pick drawn by roll in its well under its own caption', async () => {
    const target = await mountResult([group([item('Bar')], { chooser: 'rolled' })]);
    const outputs = target.querySelector('[data-io-group="outputs"]');
    assert.equal(outputs.querySelectorAll('.fab-well').length, 1);
    assert.doesNotMatch(outputs.textContent, /OutputChooseOne/u);
  });
});

describe('The outcomes card', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('leads the requirements, under a check card that says it is required', async () => {
    const target = await mountTiers([item('Sword')]);
    const card = target.querySelector('[data-recipe-section="outcome-tiers"]');

    assert.ok(card.classList.contains('fabricate-card'), 'the card itself');
    assert.equal(card.querySelectorAll('[data-outcome-tier]').length, 2);
    assert.ok(target.querySelector('[data-recipe-section="check"][data-check-mandatory="true"]'));
    const order = [...target.querySelectorAll('[data-recipe-section]')].map((node) =>
      node.getAttribute('data-recipe-section')
    );
    assert.ok(order.indexOf('check') < order.indexOf('outcome-tiers'));
    assert.ok(order.indexOf('outcome-tiers') < order.indexOf('requirement-rail'));
  });

  it('draws a tier lone pick under a small heading and a mixed one in a well with its pair', async () => {
    const lone = await mountTiers([group([item('Bar'), item('Coal')])]);
    const tier = lone.querySelector('[data-outcome-tier="t-a"]');
    assert.equal(tier.querySelectorAll('.fab-well').length, 0);
    assert.equal(tier.querySelectorAll('[data-result-heading]').length, 1);
    harness.remount();

    const mixed = await mountTiers([item('Sword'), picks]);
    const masterwork = mixed.querySelector('[data-outcome-tier="t-a"]');
    assert.equal(masterwork.querySelectorAll(':scope .fab-well .fab-well').length, 1);
    assert.equal(masterwork.querySelectorAll('[data-result-heading]').length, 0);
  });

  it('states no award for a tier that gives nothing', async () => {
    const target = await mountTiers([item('Sword')]);
    assert.equal(
      target.querySelectorAll(':scope [data-outcome-tier="t-b"] [data-outcome-empty]').length,
      1
    );
  });
});

describe('Progressive and iterative bodies use the same cards', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('draws the progressive stage list inside an outcomes card', async () => {
    const stage = { id: 's1', name: 'Rough', complications: [] };
    const target = await harness.mount({
      recipe: recipe({ modeToken: 'progressive', check: CHECK }),
      selectedSetId: recipe().defaultSetId,
      craftability: craftability(),
      progressiveStages: [stage],
    });
    const card = target.querySelector('[data-io-group="outcomes"]');
    assert.ok(Boolean(card?.querySelector('[data-recipe-section="progressive-stages"]')));
  });

  it('draws the iterative goal as a titled card of facts', async () => {
    const target = await harness.mount({
      recipe: recipe({
        modeToken: 'iterative',
        iterative: {
          goal: { succeeds: 'Done', fails: null, produces: 'A blade' },
          workpiece: null,
        },
      }),
      selectedSetId: recipe().defaultSetId,
      craftability: craftability(),
    });
    const strip = target.querySelector('[data-iterative-goal-strip]');
    assert.ok(Boolean(strip?.querySelector('.fab-kicker, [class*="kicker"]')), 'a title');
    assert.equal(strip.querySelectorAll('[data-iterative-goal]').length, 2);
  });
});
