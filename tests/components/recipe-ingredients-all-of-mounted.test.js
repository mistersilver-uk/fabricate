/**
 * The All-of Alternative on the real Ingredients tab and the Tool repair set: the mode gate on `and`,
 * a split All-of spliced into the set as requirements with ids, focus on the first of them, and
 * the tab's polite region saying so after focus has moved, and each All-of readiness issue's
 * address resolving onto the drawn requirement.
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
  useKeyedLocalization,
} from './manager-mounted-shared.js';

const TAB = 'src/ui/svelte/apps/manager/recipe/RecipeIngredientsTab.svelte';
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
  mounted = createClassComponent({ component: await managerComponent(path), target, props });
  await settle();
}

/** The tab over one set holding `groups`, each change handed back as the recipe. */
async function openTab(groups, resolutionMode = 'simple') {
  const changes = [];
  let recipe = { ingredientSets: [{ id: 's1', ingredientGroups: groups }] };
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

before(async () => {
  await managerComponent(TAB);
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
      assert.ok(
        control.querySelector('[data-recipe-all-of]'),
        `${issue.id}: the requirement holding it`
      );
    }
  });
});

describe('the Tool repair set', () => {
  it('offers no and on a choice group’s members', async () => {
    await render(REPAIR, { groups: [member], componentOptions: COMPONENTS });
    assert.ok(target.querySelector('[data-recipe-any-one-of]'), 'the box is drawn');
    assert.equal(target.querySelectorAll(AND).length, 0);
  });
});
