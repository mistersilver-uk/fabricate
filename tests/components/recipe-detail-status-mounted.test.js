/**
 * How the recipe details state whether the recipe can be crafted: the status chip, the pip that
 * stands in for it, and the callout, as the listing and the live reading agree or differ.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { chipGroundAlpha, themeTokens } from '../helpers/chipPaint.js';
import { chipToneOf } from '../helpers/chipTone.js';
import { craftability, recipe } from '../helpers/crafting-fixtures.js';
import { primaryButtons } from '../helpers/playerDetailHeaderAssertions.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const THEMES = themeTokens(readStylesheet());

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-detail-status-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
});

describe('The craftable status in the recipe details', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('states an uncraftable status on its chip alone, with no pip or fade on the tile', async () => {
    const blocked = recipe({
      browseStatus: 'missingMaterials',
      blockingReasons: ['You are missing some required materials.'],
    });
    const target = await harness.mount({
      recipe: blocked,
      selectedSetId: blocked.defaultSetId,
      craftability: craftability({ canCraft: false }),
    });

    const header = target.querySelector('[data-recipe-header]');
    assert.ok(
      !header.querySelector('.player-detail-header-tile.is-dimmed, .crafting-detail-pip'),
      'the tile keeps its art whole while the chip says why'
    );
    assert.ok(
      Boolean(header.querySelector(':scope .player-detail-header-meta [data-crafting-status]')),
      'the labelled status chip states it'
    );
  });

  // The listing bakes `available`; an override to a short alternative, a short set or a pool
  // stepped below its need re-evaluates craftability without reloading the listing.
  it('reads a listed-available recipe the live evaluation refuses as missing materials', async () => {
    const target = await harness.mount({
      recipe: recipe({ browseStatus: 'available', blockingReasons: [] }),
      selectedSetId: recipe().defaultSetId,
      craftability: craftability({ canCraft: false }),
    });

    const header = target.querySelector('[data-recipe-header]');
    const [craft] = primaryButtons(target);
    assert.equal(craft?.getAttribute('aria-disabled'), 'true', 'the commit verb is unavailable');
    assert.ok(
      !header.querySelector(':scope .player-detail-header-meta [data-crafting-status]'),
      'so no chip may still say the recipe is ready'
    );
    const tile = header.querySelector('.player-detail-header-tile.is-dimmed');
    assert.ok(Boolean(tile.querySelector('.crafting-detail-pip')), 'the status moves to the pip');
    // The pip is the shared icon-only chip at its published default square, not a local disc.
    const pip = tile.querySelector(':scope .crafting-detail-pip > .manager-chip');
    assert.deepEqual(
      ['is-icon-only', 'is-solid', 'is-danger'].filter((name) => !pip.classList.contains(name)),
      []
    );
    assert.equal(pip.getAttribute('role'), 'img');
    assert.match(pip.getAttribute('aria-label'), /Status\.MissingMaterials/);
    assert.equal(chipGroundAlpha(pip, THEMES), 1, 'opaque over the artwork it covers');
    assert.equal(
      tile.querySelector('[data-crafting-status]').getAttribute('data-crafting-status'),
      'missingMaterials',
      'which states the live status, not the listed one'
    );
    const notice = target.querySelector('[data-recipe-blocking]');
    assert.equal(notice.getAttribute('data-notice-tone'), 'danger');
    assert.ok(
      notice.textContent.includes('FABRICATE.App.Crafting.Blocking.MissingMaterials'),
      'and the absent primary is explained in words'
    );
  });

  it('leads the callout with the live shortfall when the authority also refuses', async () => {
    const target = await harness.mount({
      recipe: recipe({ browseStatus: 'available', blockingReasons: [] }),
      selectedSetId: recipe().defaultSetId,
      craftability: craftability({ canCraft: false }),
      authorityRefusal: 'No GM is connected.',
    });
    const text = target.querySelector('[data-recipe-blocking]').textContent;
    const shortfall = text.indexOf('Blocking.MissingMaterials');
    assert.ok(
      shortfall !== -1 && shortfall < text.indexOf('No GM is connected.'),
      'the blocker the player can act on comes first'
    );
  });

  // No craftability is no evaluation, as on the no-actor view: no readiness claim, no shortfall
  // claim, and no commit verb.
  it('claims neither readiness nor a shortfall when nothing evaluated the recipe', async () => {
    const target = await harness.mount({
      recipe: recipe({ browseStatus: 'available', blockingReasons: [] }),
      selectedSetId: recipe().defaultSetId,
      craftability: null,
    });

    const header = target.querySelector('[data-recipe-header]');
    assert.equal(primaryButtons(target).length, 0, 'no commit verb without a craftable reading');
    assert.ok(!header.querySelector('[data-crafting-status]'), 'no ready chip and no status pip');
    assert.ok(!header.querySelector('.crafting-detail-pip'));
    assert.ok(!target.querySelector('[data-recipe-blocking]'), 'and no invented shortfall');
    assert.ok(Boolean(header.querySelector('[data-recipe-filed]')), 'the facts remain');
  });

  it('keeps the labelled status badge (no pip) for a craftable recipe', async () => {
    const target = await harness.mount({
      recipe: recipe({ browseStatus: 'available' }),
      selectedSetId: recipe().defaultSetId,
      craftability: craftability(),
    });

    const header = target.querySelector('[data-recipe-header]');
    assert.ok(
      header.querySelector(':scope .player-detail-header-meta [data-crafting-status]'),
      'craftable recipe keeps the labelled status badge'
    );
    assert.ok(
      header.querySelector('.crafting-detail-pip') === null,
      'no thumbnail pip when craftable'
    );
  });

  it('draws that badge as the shared chip, in the tone the map routes it to', async () => {
    // `AVAILABLE` returns `tone: 'success'`.
    const target = await harness.mount({
      recipe: recipe({ browseStatus: 'available' }),
      selectedSetId: recipe().defaultSetId,
      craftability: craftability(),
    });

    const chip = target.querySelector(':scope .player-detail-header-meta [data-crafting-status]');
    assert.ok(chip.classList.contains('manager-chip'), 'the badge IS the shared chip now');
    assert.equal(chipToneOf(chip), 'positive', 'and an available recipe still reads as green');
    assert.ok(chip.classList.contains('is-list'), 'at the browser row scale');
    assert.ok(chip.textContent.trim().length > 0, 'the detail header keeps its label');
  });
});
