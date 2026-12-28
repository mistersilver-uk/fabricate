/**
 * "Use GM's order" under a progressive recipe's stage list, drawn by `ProgressiveOrderNote` through
 * `RecipeDetail`: unavailable in the GM's order and while a craft is in flight, each saying why,
 * offered once the order is the player's, and absent where the GM fixed the order or there are no
 * stages to order.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { craftability, recipe } from '../helpers/crafting-fixtures.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-progressive-order-note-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
});

const DETAIL = 'FABRICATE.App.Crafting.Detail.';
const STAGES = [
  { id: 's1', componentId: 'c1', name: 'Rough Blade', difficulty: 2, threshold: 2 },
  { id: 's2', componentId: 'c2', name: 'Fine Blade', difficulty: 3, threshold: 5 },
];

function mountBody({ stages = STAGES, canReorder = true, custom = false, busy = false } = {}) {
  const resets = [];
  const mounted = harness.mount({
    recipe: recipe({ modeToken: 'progressive' }),
    craftability: craftability(),
    progressiveStages: stages,
    canReorderStages: canReorder,
    stageOrderCustom: custom,
    busy,
    onResetStageOrder: () => {
      resets.push('reset');
    },
  });
  return mounted.then((target) => ({ target, resets }));
}

const button = (target) =>
  target.querySelector(':scope [data-progressive-order-note] [data-progressive-order-reset]');
const description = (node) =>
  node.textContent.replace(localized(`${DETAIL}StageOrderUseGms`), '').trim();

describe("ProgressiveBody — Use GM's order", () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it("names the affordance and reads as unavailable in the GM's order, saying why", async () => {
    const { target, resets } = await mountBody();
    const note = target.querySelector('[data-progressive-order-note]');
    assert.ok(note.textContent.includes(localized(`${DETAIL}StageOrderYours`)), 'the sentence');
    const reset = button(target);
    assert.ok(reset.textContent.includes(localized(`${DETAIL}StageOrderUseGms`)), 'the label');
    assert.equal(reset.getAttribute('aria-disabled'), 'true');
    assert.equal(reset.disabled, false, 'unavailable, never disabled, so it keeps focus');
    assert.equal(description(reset), localized(`${DETAIL}StageOrderAlreadyGms`));
    reset.click();
    assert.deepEqual(resets, [], 'a press does nothing');
    assert.ok(
      target.querySelector('[data-progressive-stage-fixed-note]') === null,
      'no fixed note'
    );
  });

  it("is offered once the order is the player's, and a press asks for the reset", async () => {
    const { target, resets } = await mountBody({ custom: true });
    const reset = button(target);
    assert.equal(reset.getAttribute('aria-disabled'), null);
    assert.equal(description(reset), '', 'nothing to explain');
    reset.click();
    assert.deepEqual(resets, ['reset']);
  });

  it('reads as unavailable while a craft is in flight, saying why', async () => {
    const { target, resets } = await mountBody({ custom: true, busy: true });
    const reset = button(target);
    assert.equal(reset.getAttribute('aria-disabled'), 'true');
    assert.equal(description(reset), localized(`${DETAIL}StageOrderBusy`));
    reset.click();
    assert.deepEqual(resets, [], 'the order a running craft reads does not move');
  });

  it('is absent where the GM fixed the order, which the fixed note says, and with no stages', async () => {
    const { target } = await mountBody({ canReorder: false, custom: true });
    assert.ok(button(target) === null, 'no button');
    assert.ok(
      target
        .querySelector('[data-progressive-stage-fixed-note]')
        .textContent.includes(localized(`${DETAIL}StageOrderFixed`))
    );
    harness.remount();
    const { target: empty } = await mountBody({ stages: [] });
    assert.ok(empty.querySelector('[data-progressive-order-note]') === null, 'nothing to order');
  });
});
