/** `RecipeResultGroupCard` on a gathering task: a currency offered beside a component. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { recipeResultKinds } from '../../src/ui/svelte/components/resultRows.js';
import { withKeyedI18n } from '../helpers/recipeEditCopy.js';
import { mountResultCard, RESULT_CARD_HARNESS } from '../helpers/recipeResultCardHarness.js';
import { selectOptionValues } from '../helpers/select-control.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...RESULT_CARD_HARNESS,
  tmpPrefix: 'fabricate-result-card-currency-',
});

const COMPONENTS = Object.freeze([
  { id: 'cmp-herb', name: 'Mountain Herb', img: 'icons/herb.webp' },
]);
const ADDER = '[data-recipe-add="result-item"]';
const KIND_TRIGGER = '.fabricate-select-trigger[data-recipe-option-kind]';
const settle = () => new Promise((done) => setTimeout(done, 0));
const rows = (target) => [...target.querySelectorAll('[data-recipe-result-item]')];
const mountCard = (results, extra = {}) =>
  mountResultCard(harness, results, { componentOptions: COMPONENTS, ...extra });

withKeyedI18n(harness);
before(() => harness.setup());
after(() => harness.teardown());

describe('RecipeResultGroupCard: a gathering task’s currency kind', () => {
  it('offers a currency beside a component when its kinds include one, as no reward row', async () => {
    const kinds = recipeResultKinds({
      componentOptions: COMPONENTS,
      currencyUnits: [{ id: 'gp', label: 'Gold' }],
      currencyEnabled: true,
    });
    const { target, groups } = await mountCard(
      [{ id: 'r1', componentId: 'cmp-herb', quantity: 2 }],
      {
        surface: undefined,
        resultKinds: kinds,
      }
    );
    assert.deepEqual(selectOptionValues(target, KIND_TRIGGER), ['component', 'currency']);
    assert.ok(!rows(target)[0].classList.contains('is-reward'), 'a gathering row is no reward row');
    target.querySelector(ADDER).click();
    await settle();
    const doc = target.ownerDocument;
    [...doc.querySelectorAll(':scope .manager-recipe-result-menu [role="menuitem"]')]
      .find((entry) => entry.getAttribute('data-menu-item') === 'result-currency')
      .click();
    await settle();
    const added = groups.at(-1).results[1];
    assert.deepEqual({ ...added, id: 'x' }, { id: 'x', kind: 'currency', unit: '', quantity: 1 });
  });
});
