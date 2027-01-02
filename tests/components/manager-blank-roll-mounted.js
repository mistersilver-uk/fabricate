/**
 * A Rolled amount or count left without a roll in the recipe and component editors (#3886): the
 * header Save is unavailable and says why, and neither it nor the leave prompt's Save writes.
 */

import assert from 'node:assert/strict';
import { afterEach, before, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { createKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createManagerMounts } from '../helpers/manager/managerMount.js';
import { act, createManagerQueries, headerSaveButton } from '../helpers/manager/managerQueries.js';
import { createStore } from '../helpers/manager/managerStoreFake.js';

import {
  assertNoTitledIconButton,
  managerComponents,
  settleBetweenTests,
  titledIconButtons,
  useKeyedLocalization,
} from './manager-mounted-shared.js';

let Component;
let mounted;
let target;

const queries = createManagerQueries(() => target);
const { openRecipeEditor } = createManagerMounts({
  queries,
  component: () => Component,
  adopt: (nextMounted, nextTarget) => {
    mounted = nextMounted;
    target = nextTarget;
  },
  adoptStore: () => {},
});
const MISSING = 'FABRICATE.Admin.Manager.Recipe.AmountRollMissing';
// Keyed copy for the next mount; the suite's `afterEach` restores the identity.
const useKeyedCopy = () => useKeyedLocalization(createKeyedI18n());
const COMPONENT_SAVE = ':scope button[form="manager-component-edit-form"]';

/** A held Save's state: unavailable, not disabled, and the words its description says. */
function heldState(button) {
  const describedBy = (button.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
  return {
    unavailable: button.getAttribute('aria-disabled') === 'true',
    disabled: button.disabled,
    said: describedBy.map((id) => target.querySelector(`[id="${id}"]`)?.textContent.trim()),
  };
}

async function openRolled(row) {
  const rolled = row.querySelector(':scope [data-recipe-option-amount-mode="rolled"] input');
  rolled.checked = true;
  rolled.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
  await tick();
  flushSync();
}

async function openRecipeWithBlank(calls, storeOptions = {}) {
  await openRecipeEditor(calls, {
    recipeOverrides: {
      resultGroups: [
        { id: 'g1', name: 'Primary', results: [{ id: 'res-1', componentId: 'c1', quantity: 3 }] },
      ],
    },
    ...storeOptions,
  });
  await act(target.querySelector('#recipe-tab-results'));
  await openRolled(target.querySelector('[data-recipe-result-item]'));
}

// Mount with salvage authoring on and open c1's editor, its salvage on with one set and one row.
async function openSalvageWithBlank(calls, storeOptions = {}) {
  target = document.createElement('div');
  document.body.appendChild(target);
  const features = { essences: true, itemTags: true, gathering: true, salvage: true };
  const salvage = { enabled: true, resultGroups: [], outcomeRouting: {} };
  mounted = mount(Component, {
    target,
    props: {
      store: createStore(calls, {
        selectedFeatures: features,
        salvageResolutionMode: 'simple',
        salvageCraftingCheck: { enabled: true, simple: {} },
        componentSalvage: salvage,
        ...storeOptions,
      }),
      services: { openCurrentAdmin: () => {}, onDropItem: () => {} },
    },
  });
  flushSync();
  await act(target.querySelector('#manager-nav-component-rules'));
  target.querySelector('[data-component-edit="c1"]').click();
  flushSync();
  await tick();
  flushSync();
  await act(target.querySelector(':scope [data-salvage-section] [data-add-salvage-group]'));
  await act(target.querySelector(':scope [data-salvage-section] [data-add-salvage-result]'));
  await act(target.querySelector(':scope .fabricate-manager .manager-travel-option'));
  await openRolled(target.querySelector(':scope [data-salvage-section] [data-recipe-option]'));
}

const writes = (calls, name) => calls.filter((call) => call[0] === name).length;
const view = () => target.querySelector('.fabricate-manager').dataset.managerView;

/** Register these cases in `manager-mounted.test.js`’s one describe. */
export function registerBlankRollCases() {
  before(async () => {
    ({ Component } = await managerComponents());
  });

  afterEach(async () => {
    const titled = titledIconButtons();
    if (mounted) {
      unmount(mounted);
      mounted = null;
    }
    target?.remove();
    target = null;
    await settleBetweenTests();
    assertNoTitledIconButton(titled);
  });

  it('holds the recipe header Save, readable and saying why, until a roll is typed', async () => {
    // Break: disable the Save instead, and it leaves the tab order saying nothing.
    const calls = [];
    useKeyedCopy();
    await openRecipeWithBlank(calls);
    const row = target.querySelector('[data-recipe-result-item]');
    assert.ok(row.querySelector(':scope [data-recipe-option-invalid]'), 'its row says why');
    assert.deepEqual(heldState(headerSaveButton(target)), {
      unavailable: true,
      disabled: false,
      said: [localized(MISSING)],
    });
    await act(headerSaveButton(target));
    assert.equal(writes(calls, 'updateRecipe'), 0, 'a press writes nothing');

    const field = row.querySelector(':scope [data-recipe-option-formula]');
    field.value = '1d4';
    field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await tick();
    flushSync();
    assert.equal(heldState(headerSaveButton(target)).unavailable, false, 'a typed roll frees it');
  });

  it('refuses the recipe leave prompt’s Save while a roll is blank, and stays', async () => {
    // Break: check the blank at the header alone, and the prompt's Save writes it as Fixed.
    const calls = [];
    await openRecipeWithBlank(calls, { confirmDiscardRecipeResult: 'save' });
    const back = [
      ...target.querySelectorAll(':scope .manager-header-actions .fabricate-button'),
    ].find((button) => button.querySelector(':scope .fa-arrow-left'));
    await act(back);
    await tick();
    flushSync();
    assert.equal(writes(calls, 'confirmDiscardDirtyRecipeDraft'), 1, 'the prompt was asked');
    assert.equal(writes(calls, 'updateRecipe'), 0, 'its Save wrote nothing');
    assert.equal(view(), 'recipe-edit', 'the editor stays open');
  });

  it('holds the component header Save, readable and saying why, while salvage is on', async () => {
    const calls = [];
    useKeyedCopy();
    await openSalvageWithBlank(calls);
    assert.deepEqual(heldState(target.querySelector(COMPONENT_SAVE)), {
      unavailable: true,
      disabled: false,
      said: [localized(MISSING)],
    });
    await act(target.querySelector(COMPONENT_SAVE));
    assert.equal(writes(calls, 'updateComponent'), 0, 'a press writes nothing');
  });

  it('refuses the component leave prompt’s Save while a roll is blank, and stays', async () => {
    // Break: check the blank at the header alone, and the prompt's Save writes it as Fixed.
    const calls = [];
    await openSalvageWithBlank(calls, { confirmDiscardComponentResult: 'save' });
    await act(target.querySelector('[data-component-edit-back]'));
    await tick();
    flushSync();
    assert.equal(writes(calls, 'confirmDiscardDirtyComponentDraft'), 1, 'the prompt was asked');
    assert.equal(writes(calls, 'updateComponent'), 0, 'its Save wrote nothing');
    assert.equal(view(), 'component-edit', 'the editor stays open');
  });
}
