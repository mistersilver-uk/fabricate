/**
 * An iterative recipe's ingredient Starting counters, mounted on the real Ingredients
 * tab: component options draw the line and tag options never do, an override starts from the
 * component's rules and edits its own rows, and going back to the component's rules deletes the key.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';
import { createClassComponent } from 'svelte/legacy';

import { fromValue, toValue } from '../../src/ui/svelte/components/pickerRowKinds.js';
import { createKeyedI18n } from '../helpers/localizedCopy.js';
import { managerText, recipeMentions, recipeText } from '../helpers/recipeEditCopy.js';

import {
  disposeManagerSuite,
  managerComponent,
  useKeyedLocalization,
} from './manager-mounted-shared.js';

const TAB = 'src/ui/svelte/apps/manager/recipe/RecipeIngredientsTab.svelte';
const RULES = 'StartRules.';
const COMPONENT_RULES = 'Component.StartRules.';

const COUNTERS = [
  { id: 'heat', label: 'Heat' },
  { id: 'quality', label: 'Quality' },
];
const ORE_RULES = [
  { id: 'heatPerOre', counterId: 'heat', op: 'add', amount: '2', per: 'unit' },
  { id: 'polish', counterId: 'quality', op: 'subtract', amount: '1', per: 'once' },
];
const component = (componentId, extra = {}) => ({
  quantity: 1,
  match: { type: 'component', componentId },
  ...extra,
});
const tagged = { quantity: 1, match: { type: 'tags', tags: ['fuel'], tagMatch: 'any' } };
const COMPONENTS = [
  { id: 'ore', name: 'Iron ore', img: '' },
  { id: 'coal', name: 'Coal', img: '' },
];

let Tab;
let mounted = null;
let target = null;
let changes = [];
let opened = [];

const settle = async () => {
  for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

/**
 * Mounts one set holding one requirement of `options`, in a recipe tracking `tracked`; each change
 * is handed back as the recipe, as the editor's draft does.
 */
async function open(
  options,
  { tracked = ['heat', 'quality'], iterative = true, counters = COUNTERS, ...extra } = {}
) {
  changes = [];
  opened = [];
  const route = {
    counters,
    recipeValues: [],
    library: { componentRules: [{ componentId: 'ore', rules: ORE_RULES }] },
    openComponent: (id) => {
      opened.push(id);
    },
    openCounters: () => {
      opened.push('counters');
    },
    ...extra,
  };
  let recipe = {
    ingredientSets: [{ id: 's1', ingredientGroups: [{ id: 'g1', options }] }],
    iterative: { counters: tracked.map((counterId) => ({ counterId })) },
  };
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = createClassComponent({
    component: Tab,
    target,
    props: {
      recipe,
      componentOptions: COMPONENTS,
      itemTags: ['fuel'],
      iterative: iterative ? route : null,
      onUpdateIngredientSets: (_stepId, sets) => {
        changes.push(sets);
        recipe = { ...recipe, ingredientSets: sets };
        mounted.$set({ recipe });
      },
    },
  });
  await settle();
}

const $ = (selector) => target.querySelector(selector);
const $$ = (selector) => [...target.querySelectorAll(selector)];
const lastOptions = () => changes.at(-1)[0].ingredientGroups[0].options;

async function press(selector) {
  const control = $(selector);
  assert.ok(Boolean(control), `${selector} is not on the page`);
  control.click();
  await settle();
}

describe('an iterative recipe’s ingredient Starting counters', () => {
  let restoreI18n;
  before(async () => {
    Tab = await managerComponent(TAB);
    restoreI18n = useKeyedLocalization(createKeyedI18n({ fillSlots: true }));
  });

  afterEach(async () => {
    mounted?.$destroy();
    mounted = null;
    target?.remove();
    target = null;
    await settle();
  });

  after(async () => {
    restoreI18n();
    await disposeManagerSuite();
  });

  it('draws the line under component options only, never under a tag option', async () => {
    await open([component('ore'), tagged, component('coal')]);
    const lines = $$('[data-iterative-start-rules]');
    assert.equal(lines.length, 2, 'one line per component option');
    assert.deepEqual(
      lines.map((line) => line.dataset.iterativeStartRules),
      ['component', 'none']
    );
    const tagRow = $$('[data-recipe-option]')[1];
    assert.ok(
      !tagRow.nextElementSibling?.matches('[data-iterative-start-rules]'),
      'the tag option has no line beneath it'
    );
  });

  it('draws nothing outside an iterative recipe', async () => {
    await open([component('ore')], { iterative: false });
    assert.ok(!$('[data-iterative-start-rules]'));
  });

  it('draws nothing over a library newer than this build', async () => {
    await open([component('ore')], { unsupported: true });
    assert.ok(!$('[data-iterative-start-rules]'), 'the line hides as the card does');
  });

  it('reads the component’s rules, or says it has none', async () => {
    await open([component('ore'), component('coal')]);
    const [ore, coal] = $$('[data-iterative-start-rules]');
    const [heat, quality] = ORE_RULES;
    assert.ok(
      ore.textContent.includes(
        managerText(`${COMPONENT_RULES}ClauseEach`, {
          counter: COUNTERS[0].label,
          amount: `+${heat.amount}`,
        })
      )
    );
    assert.ok(
      ore.textContent.includes(
        managerText(`${COMPONENT_RULES}ClauseOnce`, {
          counter: COUNTERS[1].label,
          amount: `−${quality.amount}`,
        })
      )
    );
    assert.ok(ore.textContent.includes(recipeText(`${RULES}FromComponent`)));
    assert.ok(coal.textContent.includes(recipeText(`${RULES}NoChange`)));
    assert.ok(coal.textContent.includes(recipeText(`${RULES}NoRules`)));
  });

  it('marks a rule on a counter the recipe does not track', async () => {
    await open([component('ore')], { tracked: ['heat'] });
    const marks = $$('[data-start-rule-untracked]');
    assert.equal(marks.length, 1, 'only the Quality rule is untracked');
    assert.equal(marks[0].textContent.trim(), recipeText(`${RULES}Untracked`));
  });

  it('overrides from a copy of the component’s rules', async () => {
    await open([component('ore')]);
    await press('[data-start-rules-override]');
    assert.deepEqual(lastOptions()[0].startingCounterRules, ORE_RULES);
    assert.ok(lastOptions()[0].startingCounterRules !== ORE_RULES, 'a copy, not the library list');
  });

  it('draws an override with its chip and rows, and edits it as the recipe’s', async () => {
    await open([component('ore', { startingCounterRules: [ORE_RULES[0]] })]);
    const line = $('[data-iterative-start-rules="recipe"]');
    assert.ok(Boolean(line), 'an override reads as the recipe’s');
    assert.ok(line.textContent.includes(recipeText(`${RULES}SetHere`)));
    assert.equal(line.querySelectorAll('[data-start-rule]').length, 1);
    await press('[data-start-rule="heatPerOre"] [data-start-rule-remove]');
    assert.deepEqual(lastOptions()[0].startingCounterRules, [], 'removing the last rule keeps []');
  });

  it('reads an empty override as No change', async () => {
    await open([component('ore', { startingCounterRules: [] })]);
    const empty = $('[data-iterative-start-rules="recipe"] [data-iterative-start-rules-empty]');
    assert.ok(Boolean(empty));
    assert.ok(empty.textContent.trim().startsWith(recipeText(`${RULES}NoChange`)));
    await press('[data-start-rule-add]');
    assert.equal(lastOptions()[0].startingCounterRules.length, 1, 'Add appends to the override');
  });

  it('deletes the override key on "Use the component’s rules"', async () => {
    await open([component('ore', { startingCounterRules: [] })]);
    await press('[data-start-rules-inherit]');
    const next = lastOptions()[0];
    assert.ok(!Object.hasOwn(next, 'startingCounterRules'), 'the key is deleted, not left as []');
    assert.equal(next.match.componentId, 'ore');
  });

  it('opens the component’s rules editor', async () => {
    await open([component('ore')]);
    await press('[data-start-rules-open]');
    assert.deepEqual(opened, ['ore']);
  });

  it('drops the override when the option names another component, and on a retype to tag', () => {
    const held = component('ore', { startingCounterRules: [ORE_RULES[0]] });
    const swapped = fromValue(held, { ...toValue(held), id: 'coal' });
    assert.equal(swapped.match.componentId, 'coal');
    assert.ok(!Object.hasOwn(swapped, 'startingCounterRules'), 'override kept after a swap');
    const retyped = fromValue(held, { ...toValue(held), kind: 'tags' });
    assert.ok(!Object.hasOwn(retyped, 'startingCounterRules'), 'key kept after retype to tag');
    const requantified = fromValue(held, { ...toValue(held), quantity: 3 });
    assert.deepEqual(requantified.startingCounterRules, [ORE_RULES[0]], 'a quantity edit keeps it');
  });

  it('names each control for its component, keeping the visible words', async () => {
    await open([component('ore')]);
    const name = (selector) => $(selector).getAttribute('aria-label');
    const named = { component: COMPONENTS[0].name };
    assert.equal(name('[data-start-rules-override]'), recipeText(`${RULES}OverrideNamed`, named));
    assert.equal(name('[data-start-rules-open]'), recipeText(`${RULES}OpenNamed`, named));
    assert.equal(
      $('[data-start-rules-override]').textContent.trim(),
      recipeText(`${RULES}Override`)
    );
    await press('[data-start-rules-override]');
    assert.equal(
      name('[data-start-rules-inherit]'),
      recipeText(`${RULES}UseComponentNamed`, named)
    );
    assert.equal(name('[data-start-rule-add]'), recipeText(`${RULES}AddNamed`, named));
  });

  it('moves focus to the first rule’s amount after Override', async () => {
    await open([component('ore')]);
    await press('[data-start-rules-override]');
    assert.ok(
      document.activeElement === $('[data-start-rule="heatPerOre"] [data-iterative-amount]'),
      'focus is on the first rule’s amount'
    );
  });

  it('moves focus to Add after overriding a component with no rules', async () => {
    await open([component('coal')]);
    await press('[data-start-rules-override]');
    assert.ok(document.activeElement === $('[data-start-rule-add]'), 'focus is on Add');
  });

  it('moves focus to Override after "Use the component’s rules"', async () => {
    await open([component('ore', { startingCounterRules: [] })]);
    await press('[data-start-rules-inherit]');
    assert.ok(document.activeElement === $('[data-start-rules-override]'), 'focus is on Override');
  });

  it('moves focus to a new rule’s amount after Add, seeded on a tracked counter', async () => {
    await open([component('ore', { startingCounterRules: [] })], { tracked: ['quality'] });
    await press('[data-start-rule-add]');
    const added = lastOptions()[0].startingCounterRules[0];
    assert.equal(added.counterId, 'quality', 'the new rule names a counter the recipe tracks');
    assert.ok(
      document.activeElement === $(`[data-start-rule="${added.id}"] [data-iterative-amount]`),
      'focus is on the new rule’s amount'
    );
  });

  it('moves focus to Add after removing the only override rule', async () => {
    await open([component('ore', { startingCounterRules: [ORE_RULES[0]] })]);
    await press('[data-start-rule="heatPerOre"] [data-start-rule-remove]');
    assert.ok(document.activeElement === $('[data-start-rule-add]'), 'focus falls back to Add');
  });

  it('says an empty override does not use the component’s rules', async () => {
    await open([
      component('ore', { startingCounterRules: [] }),
      component('coal', { startingCounterRules: [] }),
    ]);
    const [ore, coal] = $$('[data-iterative-start-rules="recipe"]');
    assert.ok(ore.textContent.includes(recipeText(`${RULES}NotUsed`)));
    assert.ok(
      !recipeMentions(coal.textContent, `${RULES}NotUsed`),
      'no rules to set aside, no line'
    );
  });

  it('separates "No change" from the no-rules words for every reader', async () => {
    await open([component('coal')]);
    const line = $('[data-iterative-start-rules="none"]');
    assert.equal(line.querySelector('[aria-hidden="true"]')?.textContent, ' · ');
    assert.equal(line.querySelector('.visually-hidden')?.textContent, ',');
  });

  it('states an override held as something other than a list', async () => {
    await open([component('ore', { startingCounterRules: 'kept' })]);
    const line = $('[data-iterative-start-rules="recipe"]');
    assert.ok(
      Boolean(line?.querySelector('[data-issue-code="iterativeInvalidStartRule"]')),
      'the override carries its fault line'
    );
  });

  it('offers Open counters when the system has none', async () => {
    await open([component('ore', { startingCounterRules: [] })], { counters: [] });
    const empty = $('[data-iterative-start-rules="recipe"] [data-start-rules-no-counters]');
    assert.ok(Boolean(empty), 'the no-counters state is drawn');
    assert.ok(empty.textContent.includes(managerText(`${COMPONENT_RULES}NoCounters`)));
    await press('[data-start-rules-open-counters]');
    assert.deepEqual(opened, ['counters']);
  });

  it('moves focus to Open counters after overriding in a system with no counters', async () => {
    await open([component('coal')], { counters: [] });
    await press('[data-start-rules-override]');
    assert.ok(
      document.activeElement === $('[data-start-rules-open-counters]'),
      'focus skips the disabled Add'
    );
  });

  it('points a multi-step recipe with no steps to Overview, drawing no ingredient section', async () => {
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = createClassComponent({
      component: Tab,
      target,
      props: { recipe: { steps: [] }, isMultiStep: true },
    });
    await settle();
    assert.ok(
      target.textContent.includes(recipeText('NoStepsHint')),
      'the hint names where steps are added'
    );
    assert.ok(!$('[data-recipe-section]'), 'and no ingredient section is drawn');
  });
});
