/**
 * The result All-of Alternative on the real Results tab: the mode gate on `and`, a multi-step
 * recipe's step included and an iterative system's results never, and the tab's one polite
 * region saying what a convert and a dissolve did, after focus has moved.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';
import { createClassComponent } from 'svelte/legacy';

import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import { createKeyedI18n, rendered } from '../helpers/localizedCopy.js';

import {
  disposeManagerSuite,
  managerComponent,
  managerLocalizer,
  useKeyedLocalization,
} from './manager-mounted-shared.js';

const TAB = 'src/ui/svelte/apps/manager/recipe/RecipeResultsTab.svelte';
const AND = '[data-recipe-result-member] .manager-recipe-or-trigger';
const ANNOUNCER = '[data-recipe-results-announcer]';
const ALL_OF = 'FABRICATE.Admin.Manager.Recipe.AllOf';
const COMPONENTS = [
  { id: 'ore', name: 'Iron ore', img: '' },
  { id: 'coal', name: 'Coal', img: '' },
];
const row = (id, componentId) => ({ id, componentId, quantity: 1 });
const loot = () => ({ id: 'loot', alternatives: [row('a', 'ore'), row('b', 'coal')] });
const setOf = (results) => ({ id: 'r1', name: 'Spoils', results });

let mounted = null;
let target = null;
let restoreI18n;

const wait = (ms = 0) => new Promise((done) => setTimeout(done, ms));
async function settle() {
  for (let i = 0; i < 3; i += 1) await wait();
  await tick();
  flushSync();
}

/** The tab over `recipe`, each scope's change handed back as the recipe. */
async function openTab(recipe, props = {}) {
  let current = recipe;
  const changes = [];
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = createClassComponent({
    component: await managerComponent(TAB),
    target,
    context: managerLocalizer(),
    props: {
      recipe: current,
      componentOptions: COMPONENTS,
      resolutionMode: 'simple',
      onUpdateResultGroups: (stepId, groups) => {
        changes.push(groups);
        current = stepId
          ? { ...current, steps: current.steps.map((s) => ({ ...s, resultGroups: groups })) }
          : { ...current, resultGroups: groups };
        mounted.$set({ recipe: current });
      },
      ...props,
    },
  });
  await settle();
  return changes;
}

const announced = () => target.querySelector(ANNOUNCER).textContent.trim();

async function press(node) {
  assert.ok(node, 'the control is drawn');
  node.click();
  await settle();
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

describe('the Results tab’s mode gate on and', () => {
  it('offers and on a simple recipe’s members, and on a multi-step recipe’s step', async () => {
    await openTab({ resultGroups: [setOf([loot()])] });
    assert.equal(target.querySelectorAll(AND).length, 2);
    mounted.$destroy();
    target.remove();
    await openTab(
      { steps: [{ id: 'st1', name: 'Shape', resultGroups: [setOf([loot()])] }] },
      { isMultiStep: true }
    );
    assert.equal(target.querySelectorAll(AND).length, 2);
  });

  it('offers none under a mode that refuses an All-of, or in an iterative system', async () => {
    await openTab({ resultGroups: [setOf([loot()])] }, { resolutionMode: 'alchemy' });
    assert.equal(target.querySelectorAll('[data-recipe-result-member]').length, 2);
    assert.equal(target.querySelectorAll(AND).length, 0);
    mounted.$destroy();
    target.remove();
    await openTab(
      { resultGroups: [setOf([loot()])], iterative: { counters: [] } },
      { iterative: { counters: [], library: null } }
    );
    assert.equal(target.querySelectorAll('[data-recipe-result-member]').length, 2);
    assert.equal(target.querySelectorAll(AND).length, 0);
  });
});

describe('the Results tab’s polite region', () => {
  it('says what a convert made, after focus lands in the new row', async () => {
    const changes = await openTab({ resultGroups: [setOf([loot()])] });
    await press(target.querySelector(AND));
    const item = [
      ...document.querySelectorAll(':scope .manager-recipe-or-menu [role="menuitem"]'),
    ].find((entry) => entry.dataset.menuItem === 'alternative-component');
    await press(item);
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 30);

    const [group] = changes.at(-1)[0].results;
    assert.equal(group.alternatives[0].allOf.length, 2);
    const box = target.querySelector('[data-recipe-all-of]');
    const parts = box.querySelectorAll('[data-recipe-all-of-part]');
    assert.ok(parts[1].contains(document.activeElement), 'focus is in the new row');
    assert.equal(announced(), rendered(`${ALL_OF}.ResultNow`, { n: 1, count: 2 }));
    assert.equal(target.querySelectorAll('[aria-live="polite"]').length, 1, 'one region');
  });

  it('names the survivor a dissolve leaves', async () => {
    const kit = { id: 'kit', allOf: [row('k1', 'ore'), row('k2', 'coal')] };
    const changes = await openTab({
      resultGroups: [setOf([{ id: 'loot', alternatives: [kit, row('b', 'coal')] }])],
    });
    const box = target.querySelector('[data-recipe-all-of]');
    await press(
      box.querySelectorAll('[data-recipe-all-of-part]')[1].querySelector('[data-recipe-remove]')
    );
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 30);

    assert.deepEqual(changes.at(-1)[0].results[0].alternatives[0], row('k1', 'ore'));
    assert.equal(announced(), rendered(`${ALL_OF}.Dissolved`, { n: 1, name: 'Iron ore' }));
  });
});
