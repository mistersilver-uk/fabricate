/**
 * The All-of Alternative on the real Ingredients tab and the Tool repair set: the mode gate on `and`,
 * a multi-step recipe's step included, a split All-of spliced into the set as requirements with
 * ids and the group's name, focus on the first of them, and the tab's polite region saying so
 * after focus has moved (again for the same sentence, and never when focus did not land), as it
 * does after an and or an append makes an All-of, and an Any one of box heads with its accent Chip.
 * Each All-of readiness issue's address resolves onto the drawn All-of box, where Go to lands.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';
import { createClassComponent } from 'svelte/legacy';

import { ALL_OF_ISSUES } from '../../src/ui/svelte/apps/manager/recipe/recipeAllOfReadiness.js';
import { evaluateRecipeReadiness } from '../../src/ui/svelte/apps/manager/recipe/recipeReadiness.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import { createKeyedI18n, rendered } from '../helpers/localizedCopy.js';

import {
  disposeManagerSuite,
  managerComponent,
  managerLocalizer,
  useKeyedLocalization,
} from './manager-mounted-shared.js';

const TAB = 'src/ui/svelte/apps/manager/recipe/RecipeIngredientsTab.svelte';
const EDIT_VIEW = 'src/ui/svelte/apps/manager/RecipeEditView.svelte';
const REPAIR = 'src/ui/svelte/apps/manager/tools/ToolRepairRequirements.svelte';
const AND = '[data-recipe-option] .manager-recipe-or-trigger';
const component = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const COMPONENTS = [
  { id: 'oak', name: 'Oak haft', img: '' },
  { id: 'hide', name: 'Leather strip', img: '' },
  { id: 'bone', name: 'Bone grip', img: '' },
];
const member = { id: 'g1', options: [component('oak'), component('bone')] };

let mounted = null;
let target = null;
let restoreI18n;

const wait = (ms = 0) => new Promise((done) => setTimeout(done, ms));
async function settle() {
  for (let i = 0; i < 3; i += 1) await wait();
  await tick();
  flushSync();
}

async function render(path, props) {
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = createClassComponent({
    component: await managerComponent(path),
    target,
    props,
    context: managerLocalizer(),
  });
  await settle();
}

/** The tab over one set holding `groups`, each change handed back as the recipe. */
function openTab(groups, resolutionMode = 'simple') {
  return openSets([{ id: 's1', ingredientGroups: groups }], resolutionMode);
}

/** The tab over `ingredientSets`, each change handed back as the recipe. */
async function openSets(ingredientSets, resolutionMode = 'simple') {
  const changes = [];
  let recipe = { ingredientSets };
  await render(TAB, {
    recipe,
    componentOptions: COMPONENTS,
    resolutionMode,
    onUpdateIngredientSets: (_stepId, sets) => {
      changes.push(sets);
      recipe = { ...recipe, ingredientSets: sets };
      mounted.$set({ recipe });
    },
  });
  return changes;
}

/** The tab over a multi-step recipe whose one step holds `groups`. */
async function openStepTab(groups, resolutionMode = 'simple') {
  const changes = [];
  const stepOf = (sets) => ({ id: 'st1', name: 'Shape', ingredientSets: sets });
  let recipe = { steps: [stepOf([{ id: 's1', ingredientGroups: groups }])] };
  await render(TAB, {
    recipe,
    isMultiStep: true,
    componentOptions: COMPONENTS,
    resolutionMode,
    onUpdateIngredientSets: (stepId, sets) => {
      changes.push({ stepId, sets });
      recipe = { ...recipe, steps: [stepOf(sets)] };
      mounted.$set({ recipe });
    },
  });
  return changes;
}

const ANNOUNCER = '[data-recipe-ingredients-announcer]';
const announced = () => target.querySelector(ANNOUNCER).textContent.trim();

/** Removes the plain member of the two-member group `id`, which splits its All-of. */
async function splitGroup(id) {
  const removes = target.querySelectorAll(
    `:scope [data-recipe-group-id="${id}"] [data-recipe-remove="alternative"]`
  );
  [...removes].at(-1).click();
  await settle();
  await wait(ANNOUNCE_AFTER_FOCUS_MS + 30);
}

before(async () => {
  await managerComponent(TAB);
  await managerComponent(EDIT_VIEW);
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

describe('the Ingredients tab’s mode gate on and', () => {
  for (const mode of ['simple', 'routedByIngredients', 'routedByCheck']) {
    it(`a ${mode} system’s members offer and`, async () => {
      await openTab([member], mode);
      assert.equal(target.querySelectorAll(AND).length, 2);
    });
  }

  for (const mode of ['progressive', 'alchemy', 'iterative']) {
    it(`a ${mode} system’s members offer none, and an All-of held stays removable`, async () => {
      const kit = { allOf: [component('oak'), component('hide')] };
      const changes = await openTab([{ id: 'g1', options: [kit, component('bone')] }], mode);
      assert.equal(target.querySelectorAll(AND).length, 0);
      target.querySelector('[data-recipe-remove="all-of"]').click();
      await settle();
      assert.deepEqual(changes.at(-1)[0].ingredientGroups[0].options, [component('bone')]);
    });
  }

  // Two sets draw the list of set cards rather than the one chromeless card.
  for (const [mode, count] of [
    ['simple', 4],
    ['progressive', 0],
  ]) {
    it(`a ${mode} system’s list of two sets offers and on ${count} members`, async () => {
      const second = { id: 'g2', options: [component('hide'), component('bone')] };
      await openSets(
        [
          { id: 's1', ingredientGroups: [member] },
          { id: 's2', ingredientGroups: [second] },
        ],
        mode
      );
      assert.equal(target.querySelectorAll('.manager-recipe-ingredient-set-item').length, 2);
      assert.equal(target.querySelectorAll(AND).length, count);
    });
  }

  it('a multi-step simple recipe’s step offers and, and says a split after focus moves', async () => {
    const kit = { allOf: [component('oak'), component('hide')] };
    const changes = await openStepTab([member, { id: 'g2', options: [kit, component('bone')] }]);
    assert.equal(target.querySelectorAll(AND).length, 3, 'each plain member offers and');
    await splitGroup('g2');
    assert.equal(changes.at(-1).stepId, 'st1');
    assert.equal(changes.at(-1).sets[0].ingredientGroups.length, 3);
    assert.equal(announced(), rendered('FABRICATE.Admin.Manager.Recipe.AllOf.Split', { count: 2 }));
  });

  it('a multi-step progressive recipe’s step offers none', async () => {
    await openStepTab([member], 'progressive');
    assert.equal(target.querySelectorAll(AND).length, 0);
  });
});

describe('a split All-of becomes requirements of the set', () => {
  it('splices its parts in with ids, focuses the first and says so after focus moves', async () => {
    const kit = { allOf: [component('oak'), component('hide')] };
    const changes = await openTab([
      { id: 'g0', options: [component('bone')] },
      { id: 'g1', options: [kit, component('bone')] },
    ]);
    const removes = target.querySelectorAll(
      ':scope [data-recipe-group-id="g1"] [data-recipe-remove="alternative"]'
    );
    [...removes].at(-1).click();
    await settle();
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 30);

    const groups = changes.at(-1)[0].ingredientGroups;
    assert.equal(groups.length, 3);
    assert.equal(groups[0].id, 'g0');
    assert.deepEqual(
      groups.slice(1).map((group) => group.options),
      [[component('oak')], [component('hide')]]
    );
    const ids = groups.slice(1).map((group) => group.id);
    assert.ok(
      ids.every((id) => typeof id === 'string' && id !== '' && id !== 'g1'),
      'new ids'
    );
    assert.equal(new Set(ids).size, 2);
    const first = target.querySelector(`[data-recipe-group-id="${ids[0]}"]`);
    assert.ok(first.contains(document.activeElement), 'focus is on the first split row');
    assert.equal(
      target.querySelector('[data-recipe-ingredients-announcer]').textContent.trim(),
      rendered('FABRICATE.Admin.Manager.Recipe.AllOf.Split', { count: 2 })
    );
  });

  it('keeps the group’s name on the first requirement it splits into', async () => {
    const kit = { allOf: [component('oak'), component('hide')] };
    const changes = await openTab([{ id: 'g1', name: 'Haft', options: [kit, component('bone')] }]);
    await splitGroup('g1');
    const groups = changes.at(-1)[0].ingredientGroups;
    assert.equal(groups.length, 2);
    assert.equal(groups[0].name, 'Haft');
    assert.equal(groups[1].name, undefined);
  });

  it('speaks the same sentence a second time, clearing the region between', async () => {
    const kit = () => ({ allOf: [component('oak'), component('hide')] });
    await openTab([
      { id: 'g1', options: [kit(), component('bone')] },
      { id: 'g2', options: [kit(), component('bone')] },
    ]);
    const said = rendered('FABRICATE.Admin.Manager.Recipe.AllOf.Split', { count: 2 });
    await splitGroup('g1');
    assert.equal(announced(), said);

    const heard = [];
    const region = target.querySelector(ANNOUNCER);
    const observer = new MutationObserver(() => {
      heard.push(region.textContent.trim());
    });
    observer.observe(region, { childList: true, characterData: true, subtree: true });
    await splitGroup('g2');
    await settle();
    observer.disconnect();
    assert.deepEqual(heard, ['', said], 'cleared, then the sentence again');
  });

  it('says nothing when focus does not land on the split row', async () => {
    const kit = { allOf: [component('oak'), component('hide')] };
    const changes = await openTab([{ id: 'g1', options: [kit, component('bone')] }]);
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = () => {};
    try {
      await splitGroup('g1');
    } finally {
      HTMLElement.prototype.focus = focus;
    }
    assert.equal(changes.at(-1)[0].ingredientGroups.length, 2, 'the split was written');
    assert.equal(announced(), '');
  });
});

describe('an All-of readiness issue', () => {
  it('addresses a control the mounted tab draws', async () => {
    const empty = { quantity: 1, match: { type: 'component', componentId: null } };
    const groups = [
      { id: 'g1', options: [{ allOf: [component('oak'), empty] }, component('bone')] },
      { id: 'g2', options: [{ allOf: [component('oak'), component('oak')] }, component('bone')] },
      {
        id: 'g3',
        options: [
          component('hide'),
          { allOf: ['oak', 'hide', 'bone', 'oak', 'hide'].map(component) },
        ],
      },
      { id: 'g4', options: [component('ash'), { allOf: [component('oak')] }] },
    ];
    await openTab(groups);
    const { issues } = evaluateRecipeReadiness({
      name: 'Wrap',
      ingredientSets: [{ id: 's1', ingredientGroups: groups }],
    });
    const raised = issues.filter((issue) => ALL_OF_ISSUES.includes(issue.id));
    assert.deepEqual(
      raised.map((issue) => issue.id).toSorted((a, b) => a.localeCompare(b)),
      [...ALL_OF_ISSUES, 'allOfPartRepeated'].toSorted((a, b) => a.localeCompare(b))
    );
    for (const issue of raised) {
      const control = target.querySelector(`[data-validation-target="${issue.focusTarget}"]`);
      assert.ok(control, `${issue.id} addresses a drawn control`);
      assert.ok(control.matches('[data-recipe-all-of]'), `${issue.id}: the All-of box itself`);
    }
  });
});

describe('the Validation tab’s Go to on an All-of issue', () => {
  it('lands on the All-of box of the option it names', async () => {
    const empty = { quantity: 1, match: { type: 'component', componentId: null } };
    await render(EDIT_VIEW, {
      recipe: {
        id: 'r1',
        name: 'Wrap',
        enabled: false,
        ingredientSets: [
          {
            id: 's1',
            ingredientGroups: [
              { id: 'g1', options: [component('bone'), { allOf: [component('oak'), empty] }] },
            ],
          },
        ],
        resultGroups: [{ id: 'r1', results: [component('axe')] }],
      },
      componentOptions: COMPONENTS,
      saving: false,
      onUpdateRecipe: () => {},
      onToggleEnabled: () => {},
    });
    target.querySelector('[data-recipe-tab-button="validation"]').click();
    await settle();
    const view = target.querySelector(
      ':scope [data-issue="allOfPartEmpty"] [data-recipe-issue-view]'
    );
    assert.ok(view, 'the issue row offers Go to');
    view.click();
    await settle();
    const box = target.querySelector('[data-validation-target="ingredient-group-g1-option-2"]');
    assert.ok(box?.matches('[data-recipe-all-of]'), 'the address is the All-of box');
    assert.equal(document.activeElement === box, true, 'and it holds focus');
  });
});

describe('the edit view’s resolution mode on the Results tab', () => {
  const row = (id, componentId) => ({ id, componentId, quantity: 1 });
  /** The edit view under `resolutionMode`, open on its Results tab over one player-chooses group. */
  async function openResults(resolutionMode) {
    await render(EDIT_VIEW, {
      recipe: {
        id: 'r1',
        name: 'Wrap',
        enabled: false,
        ingredientSets: [{ id: 's1', ingredientGroups: [member] }],
        resultGroups: [
          {
            id: 'set1',
            results: [{ id: 'loot', alternatives: [row('a', 'oak'), row('b', 'hide')] }],
          },
        ],
      },
      resolutionMode,
      componentOptions: COMPONENTS,
      saving: false,
      onUpdateRecipe: () => {},
      onToggleEnabled: () => {},
    });
    target.querySelector('[data-recipe-tab-button="results"]').click();
    await settle();
  }
  const resultAnd = () =>
    target.querySelectorAll(':scope [data-recipe-result-member] .manager-recipe-or-trigger').length;

  it('offers and on a result member under a mode that accepts an All-of', async () => {
    await openResults('simple');
    assert.ok(target.querySelector('[data-recipe-result-group]'), 'the group is drawn');
    assert.equal(resultAnd(), 2, 'each member offers and');
  });

  it('offers none under one that does not', async () => {
    await openResults('alchemy');
    assert.ok(target.querySelector('[data-recipe-result-member]'), 'the members are drawn');
    assert.equal(resultAnd(), 0, 'and no member offers and');
  });
});

describe('the Validation tab’s Go to on a result All-of issue', () => {
  it('lands on the result All-of box of the option it names', async () => {
    const row = (id, componentId) => ({ id, componentId, quantity: 1 });
    await render(EDIT_VIEW, {
      recipe: {
        id: 'r1',
        name: 'Wrap',
        enabled: false,
        ingredientSets: [
          { id: 's1', ingredientGroups: [{ id: 'g1', options: [component('bone')] }] },
        ],
        resultGroups: [
          {
            id: 'set1',
            results: [
              {
                id: 'loot',
                alternatives: [
                  row('a', 'oak'),
                  { id: 'kit', allOf: [row('k1', 'oak'), row('k2', null)] },
                ],
              },
            ],
          },
        ],
      },
      componentOptions: COMPONENTS,
      saving: false,
      onUpdateRecipe: () => {},
      onToggleEnabled: () => {},
    });
    target.querySelector('[data-recipe-tab-button="validation"]').click();
    await settle();
    const view = target.querySelector(
      ':scope [data-issue="resultAllOfPartEmpty"] [data-recipe-issue-view]'
    );
    assert.ok(view, 'the issue row offers Go to');
    view.click();
    await settle();
    const box = target.querySelector('[data-validation-target="result-choice-loot-option-2"]');
    assert.ok(box?.matches('[data-recipe-all-of]'), 'the address is the result All-of box');
    assert.ok(box.querySelector('[data-recipe-all-of-invalid]'), 'which draws its caption');
    assert.equal(document.activeElement === box, true, 'and it holds focus');
  });
  it('lands on the box in a multi-step recipe’s step, its row naming the step', async () => {
    const row = (id, componentId) => ({ id, componentId, quantity: 1 });
    await render(EDIT_VIEW, {
      recipe: {
        id: 'r1',
        name: 'Wrap',
        enabled: false,
        steps: [
          {
            id: 'st1',
            name: 'Shape',
            ingredientSets: [{ id: 's1', ingredientGroups: [member] }],
            resultGroups: [
              {
                id: 'set1',
                results: [
                  {
                    id: 'loot',
                    alternatives: [
                      row('a', 'oak'),
                      { id: 'kit', allOf: [row('k1', null), row('k2', 'hide')] },
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: 'st2',
            name: 'Finish',
            ingredientSets: [{ id: 's2', ingredientGroups: [member] }],
            resultGroups: [{ id: 'set2', results: [row('z', 'bone')] }],
          },
        ],
      },
      multiStepEnabled: true,
      componentOptions: COMPONENTS,
      saving: false,
      onUpdateRecipe: () => {},
      onToggleEnabled: () => {},
    });
    target.querySelector('[data-recipe-tab-button="validation"]').click();
    await settle();
    const issue = target.querySelector(':scope [data-issue="resultAllOfPartEmpty"]');
    assert.ok(issue?.textContent.includes('Shape'), 'the row names its step');
    issue.querySelector('[data-recipe-issue-view]').click();
    await settle();
    const box = target.querySelector('[data-validation-target="result-choice-loot-option-2"]');
    assert.ok(box?.matches('[data-recipe-all-of]'), 'the address is the result All-of box');
    assert.equal(document.activeElement === box, true, 'and it holds focus');
  });
});

describe('the Tool repair set', () => {
  it('offers no and on a choice group’s members', async () => {
    await render(REPAIR, { groups: [member], componentOptions: COMPONENTS });
    assert.ok(target.querySelector('[data-recipe-any-one-of]'), 'the box is drawn');
    assert.equal(target.querySelectorAll(AND).length, 0);
  });
});

describe('the Any one of box', () => {
  it('heads with an accent Chip, whose label names the box', async () => {
    await openTab([member]);
    const pill = target.querySelector('[data-recipe-any-one-of]');
    assert.ok(pill.classList.contains('manager-chip'), 'the pill is a Chip root');
    assert.ok(pill.classList.contains('is-accent'), 'in the accent tone');
    const box = pill.closest('[data-recipe-group]');
    const name = target.querySelector(`[id="${box.getAttribute('aria-labelledby')}"]`);
    assert.ok(pill.contains(name), 'the box is named by the pill');
    assert.equal(name.textContent.trim(), rendered('FABRICATE.Admin.Manager.Recipe.AnyOneOf'));
  });
});

describe('the Ingredients tab says what an and or an append made', () => {
  const NOW = 'FABRICATE.Admin.Manager.Recipe.AllOf.Now';
  /** Opens the trigger at `selector` and picks its component item once its menu is drawn. */
  async function pick(selector) {
    target.querySelector(selector).click();
    await settle();
    document.querySelector('[data-menu-item$="-component"]').click();
    await settle();
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 30);
  }

  it('says the option is all of two after and, then of three after an append', async () => {
    const changes = await openTab([member]);
    await pick(AND);
    const [converted] = changes.at(-1)[0].ingredientGroups[0].options;
    assert.equal(converted.allOf.length, 2, 'the member became an All-of of two');
    assert.equal(announced(), rendered(NOW, { n: 1, count: 2 }));
    await pick('[data-recipe-add="all-of-part"]');
    assert.equal(changes.at(-1)[0].ingredientGroups[0].options[0].allOf.length, 3);
    assert.equal(announced(), rendered(NOW, { n: 1, count: 3 }));
  });
});
