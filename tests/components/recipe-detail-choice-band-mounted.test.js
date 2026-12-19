/** RecipeDetail over a band: a chosen short frame adds one Craft reason naming its first short part. */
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

const BAND = 'FABRICATE.App.Crafting.Band';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-detail-choice-band-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
});

const part = (name, have, need, claimedAbove = 0) => ({ name, have, need, claimedAbove });
const bandChoice = (selectedOptionIndex, groupName) => ({
  kind: 'option',
  band: true,
  groupId: `g-${groupName}`,
  groupName,
  selectedOptionIndex,
  options: [
    { optionIndex: 0, satisfied: true, parts: [part('Oak Haft', 3, 1)] },
    {
      optionIndex: 1,
      satisfied: false,
      parts: [part('Ash Haft', 2, 1), part('Steel Ingot', 5, 4, 2)],
    },
  ],
});

function mountDetail(choices, extra = {}) {
  return harness.mount({
    recipe: recipe({ browseStatus: 'available', blockingReasons: [] }),
    selectedSetId: recipe().defaultSetId,
    craftability: craftability({ ingredientChoices: choices, ...extra }),
  });
}

const noticeOf = (target) => target.querySelector('[data-recipe-blocking]');

/** Craft is offered and pressable. */
function assertCraftEnabled(target) {
  const craft = target.querySelector('[data-crafting-craft]');
  assert.ok(Boolean(craft), 'Craft is offered');
  assert.equal(craft.disabled, false);
  assert.equal(craft.dataset.craftingCraftDisabled, 'false');
}

describe('RecipeDetail with a Choose one band', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  after(async () => {
    restoreI18n?.();
    await harness.teardown();
  });
  afterEach(harness.remount);

  it('adds no reason and keeps Craft while the chosen frame is ready', async () => {
    const target = await mountDetail([bandChoice(0, 'Grip')]);
    assert.ok(!noticeOf(target), 'nothing blocks the craft');
    assertCraftEnabled(target);
  });

  it('names the first blocked band first short part with its spare and need', async () => {
    const target = await mountDetail(
      [bandChoice(0, 'Grip'), bandChoice(1, 'Edge'), bandChoice(1, 'Tang')],
      {
        canCraft: false,
      }
    );
    const notice = noticeOf(target);
    const reason = localized(`${BAND}.Reason`, {
      group: 'Edge',
      need: 4,
      name: 'Steel Ingot',
      have: 3,
      unit: '',
    });

    assert.ok(notice.textContent.includes(reason));
    assert.ok(
      !notice.textContent.includes(
        localized(`${BAND}.Reason`, {
          group: 'Tang',
          need: 4,
          name: 'Steel Ingot',
          have: 3,
          unit: '',
        })
      ),
      'only the first blocked band is named'
    );
  });
});
