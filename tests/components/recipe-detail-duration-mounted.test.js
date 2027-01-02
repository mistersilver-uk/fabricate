import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { multiStepRecipe, recipe } from '../helpers/crafting-fixtures.js';
import { rendered } from '../helpers/localizedCopy.js';
import { withKeyedI18n } from '../helpers/recipeEditCopy.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipe-detail-duration-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
});
withKeyedI18n(harness);

const DETAIL_DURATION = 'FABRICATE.App.Crafting.Detail.Duration';
const DETAIL_TOTAL_DURATION = 'FABRICATE.App.Crafting.Detail.TotalDuration';
const abbrev = (unit) => rendered(`FABRICATE.Admin.Manager.Recipe.DurationUnitAbbrev.${unit}`);

describe('RecipeDetail craft duration (mounted)', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('shows the authored craft duration chip before crafting for a timed recipe', async () => {
    // A player choosing a timed recipe must see how long it takes BEFORE
    // starting the craft, not only as a countdown once it is underway. The chip reads
    // the recipe's dedicated authored duration and formats it with the shared
    // compact formatter the manager uses.
    const timed = recipe({
      duration: { minutes: 30, hours: 2, days: 0, months: 0, years: 0 },
    });
    const target = await harness.mount({
      recipe: timed,
      selectedSetId: timed.defaultSetId,
      craftability: timed.ingredientSets[0].craftability,
    });

    const chip = target.querySelector(':scope .player-detail-header-meta [data-recipe-duration]');
    assert.ok(chip, 'the pre-craft duration chip renders for a timed recipe');
    // Largest-unit-first compact formatting (mirrors the manager Overview).
    assert.equal(
      chip.textContent.replaceAll(/\s+/g, ' ').trim(),
      `${rendered(DETAIL_DURATION)}: 2 ${abbrev('hours')} 30 ${abbrev('minutes')}`
    );
  });

  it('shows no duration chip for an instant (zero-duration) recipe', async () => {
    // The default fixture has result.time === null (instant). An instant craft must not
    // show a misleading "0 min" — the chip is omitted entirely.
    const instant = recipe();
    const target = await harness.mount({
      recipe: instant,
      selectedSetId: instant.defaultSetId,
      craftability: instant.ingredientSets[0].craftability,
    });

    assert.ok(
      target.querySelector('[data-recipe-duration]') === null,
      'no duration chip on an instant recipe'
    );
  });

  it('does not leak the craft duration on a redacted (discovery) teaser', async () => {
    // A timed recipe that is still undiscovered must not reveal its timing.
    const teaser = recipe({
      redaction: { redacted: true, hiddenFields: ['ingredients', 'results', 'description'] },
      browseStatus: 'discovery',
      duration: { minutes: 0, hours: 4, days: 0, months: 0, years: 0 },
    });
    const target = await harness.mount({
      recipe: teaser,
      selectedSetId: null,
      craftability: null,
    });

    assert.ok(target.querySelector('[data-recipe-undiscovered-note]'), 'callout rendered');
    assert.ok(!target.querySelector('[data-recipe-teaser]'), 'and no second hint');
    assert.ok(
      target.querySelector('[data-recipe-duration]') === null,
      'no duration chip leaks on a discovery teaser'
    );
  });

  it('omits a zero-duration step chip from a mixed timed and instant sequence', async () => {
    const fixture = multiStepRecipe();
    fixture.steps[1].duration = null;
    fixture.duration = { minutes: 30, hours: 0, days: 0, months: 0, years: 0 };
    const target = await harness.mount({
      recipe: fixture,
      selectedSetId: fixture.defaultSetId,
      craftability: fixture.ingredientSets[0].craftability,
      steps: fixture.steps,
    });

    const stepChips = target.querySelectorAll('[data-recipe-step-duration]');
    assert.equal(stepChips.length, 1, 'only the timed step renders a duration chip');
    assert.equal(
      stepChips[0].textContent.replaceAll(/\s+/g, ' ').trim(),
      `30 ${abbrev('minutes')}`
    );
    assert.equal(
      target.querySelector('[data-recipe-duration]').textContent.replaceAll(/\s+/g, ' ').trim(),
      `${rendered(DETAIL_TOTAL_DURATION)}: 30 ${abbrev('minutes')}`
    );
  });

  it('shows each step its own duration and the header the aggregate over a multi-step recipe', async () => {
    const fixture = multiStepRecipe();
    const target = await harness.mount({
      recipe: fixture,
      selectedSetId: fixture.defaultSetId,
      craftability: fixture.ingredientSets[0].craftability,
      steps: fixture.steps,
    });
    const steps = target.querySelectorAll(
      ':scope [data-recipe-section="steps"] ol > [data-recipe-step]'
    );
    assert.equal(
      steps[0].querySelector('[data-recipe-step-label]').textContent.replaceAll(/\s+/g, ' ').trim(),
      `1 ${fixture.steps[0].label} 30 ${abbrev('minutes')}`,
      'first step shows its ordinal, label, and duration'
    );
    assert.equal(
      steps[1]
        .querySelector('[data-recipe-step-duration]')
        .textContent.replaceAll(/\s+/g, ' ')
        .trim(),
      `1 ${abbrev('hours')}`,
      'second step shows its distinct authored duration'
    );
    assert.equal(
      target.querySelector('[data-recipe-duration]').textContent.replaceAll(/\s+/g, ' ').trim(),
      `${rendered(DETAIL_TOTAL_DURATION)}: 1 ${abbrev('hours')} 30 ${abbrev('minutes')}`,
      'the header visibly identifies the aggregate duration once'
    );
  });
});
