/**
 * The iterative recipe editor's Requirements tab (issue 3088), mounted over the real route model
 * and the real manager services: the world library's rows and their staged writes, a requirement
 * the library no longer holds, and "Who can attempt it" judged on each player character's live
 * roll data with the Access tab's controller sub-line.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import { createManagerServices } from '../../src/ui/managerServices.js';
import { pf2eRollData, TRAINED } from '../helpers/pf2eRollData.js';

import { disposeManagerSuite, managerComponent, managerModule } from './manager-mounted-shared.js';

const TAB = 'src/ui/svelte/apps/manager/recipe/iterative/IterativeRequirementsTab.svelte';
const MODEL = 'src/ui/svelte/apps/manager/iterative/iterativeRouteModel.svelte.js';
const RANKED = Object.freeze({
  id: 'ranked',
  name: 'Ranked smith',
  path: 'rank',
  op: 'gte',
  value: 2,
});
const SYSTEM = Object.freeze({
  id: 'ironworks',
  name: 'Ironworks',
  resolutionMode: 'iterative',
  iterative: { version: 4, counters: [], actions: [] },
});
const text = (_key, fallback) => fallback;

const ADA = { id: 'u-ada', name: 'Ada', isGM: false };
const BRAM = { id: 'u-bram', name: 'Bram', isGM: false };

/**
 * A pf2e-shaped player character: its `getRollData()` is live, with `actor.system` a getter, and
 * its own `system` holds no `actor` root, so only the live roll data meets an `actor.` path.
 */
function pf2eActor(id, name, rank, { owners = [], shared = false, type = 'character' } = {}) {
  const live = pf2eRollData(rank);
  return {
    id,
    name,
    img: '',
    type,
    system: { skills: {} },
    ownership: { default: shared ? 3 : 0 },
    testUserPermission: (user) => owners.includes(user.id),
    getRollData: () => live,
  };
}

let Tab;
let createRoute;
let mounted;
let target;
let world;
let heldGame;

async function settle() {
  for (let index = 0; index < 4; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

/** Mounts the tab on `recipe` over the real route model; each patch replaces the draft as the shell does. */
async function mountTab(recipe) {
  const live = new SvelteMap([['recipe', recipe]]);
  const calls = { patches: [], views: [] };
  const services = createManagerServices({});
  const route = createRoute({
    store: () => ({ iterative: null }),
    selectedSystem: () => SYSTEM,
    currentView: () => 'recipe-edit',
    viewState: () => ({}),
    setView: (view) => {
      calls.views.push(view);
    },
    services: () => services,
    text,
  });
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(Tab, {
    target,
    props: {
      get recipe() {
        return live.get('recipe');
      },
      iterative: route,
      text,
      onUpdateRecipe: (patch) => {
        calls.patches.push(structuredClone(patch));
        live.set('recipe', { ...live.get('recipe'), ...patch });
      },
    },
  });
  await settle();
  return calls;
}

const recipeOf = (prerequisiteIds, extra = {}) => ({
  id: 'r-blade',
  name: 'Blade',
  iterative: {
    counters: [{ counterId: 'heat', start: 0 }],
    ...(prerequisiteIds && { prerequisiteIds }),
  },
  ...extra,
});
const $ = (selector) => target.querySelector(selector);
const $$ = (selector) => [...target.querySelectorAll(selector)];
const row = (id) => $(`[data-iterative-attempt-row="${id}"]`);

async function press(element, what) {
  assert.ok(Boolean(element), `${what} did not render`);
  element.click();
  await settle();
}

before(async () => {
  Tab = await managerComponent(TAB);
  ({ createIterativeRouteModel: createRoute } = await managerModule(MODEL));
});

beforeEach(() => {
  heldGame = {
    actors: globalThis.game.actors,
    users: globalThis.game.users,
    fabricate: globalThis.game.fabricate,
  };
  world = {
    definitions: [TRAINED, RANKED],
    actors: [
      pf2eActor('pc-pell', 'Pell', 1, { owners: [ADA.id, BRAM.id] }),
      pf2eActor('pc-lark', 'Lark', 0, { shared: true }),
      pf2eActor('npc-ox', 'Ox', 3, { type: 'npc' }),
    ],
  };
  globalThis.game.actors = {
    get contents() {
      return world.actors;
    },
  };
  globalThis.game.users = { players: [ADA, BRAM] };
  globalThis.game.fabricate = {
    getCharacterLibrariesStore: () => ({
      isSeeded: () => true,
      listCharacterPrerequisites: () => world.definitions,
    }),
  };
});

afterEach(() => {
  if (mounted) unmount(mounted);
  mounted = null;
  target?.remove();
  Object.assign(globalThis.game, heldGame);
});

after(() => disposeManagerSuite());

describe('the Requirements tab (issue 3088)', () => {
  it('judges a pf2e actor.-rooted requirement on each player character’s live roll data', async () => {
    await mountTab(recipeOf(['trained']));
    assert.deepEqual(
      $$('[data-iterative-attempt-row]').map((entry) => entry.dataset.iterativeAttemptRow),
      ['pc-lark', 'pc-pell'],
      'player characters only, by name'
    );
    assert.equal(row('pc-pell').dataset.meets, 'true', 'rank 1 meets Trained through actor.system');
    assert.equal(
      row('pc-pell').querySelector('[data-iterative-attempt-verdict]').textContent.trim(),
      'Can attempt it'
    );
    assert.ok(Boolean(row('pc-pell').querySelector('.fa-circle-check')));
    assert.equal(row('pc-lark').dataset.meets, 'false');
    assert.equal(
      row('pc-lark').querySelector('[data-iterative-attempt-verdict]').textContent.trim(),
      'Doesn’t meet Trained crafter'
    );
    assert.ok(Boolean(row('pc-lark').querySelector('.fa-circle-xmark')));
  });

  it('names who plays each character through the shared controller sub-line', async () => {
    await mountTab(recipeOf(['trained']));
    const detail = (id) => row(id).querySelector('.fabricate-list-row-detail').textContent.trim();
    assert.equal(detail('pc-pell'), 'Played by Ada, Bram', 'a set of controllers, never one name');
    assert.equal(detail('pc-lark'), 'Shared with all players');
  });

  it('stages a library row’s checkbox into iterative.prerequisiteIds and re-judges the roster', async () => {
    const calls = await mountTab(recipeOf(undefined));
    assert.equal(
      $('[data-iterative-requirements-summary]').dataset.iterativeRequirementsSummary,
      'none'
    );
    assert.equal(row('pc-lark').dataset.meets, 'true', 'no requirement, so anyone can');
    const box = (id) => $(`[data-iterative-requirement="${id}"] input[type="checkbox"]`);
    await press(box('trained'), 'the Trained checkbox');
    assert.deepEqual(calls.patches.at(-1), {
      iterative: { counters: [{ counterId: 'heat', start: 0 }], prerequisiteIds: ['trained'] },
    });
    assert.equal(box('trained').checked, true);
    assert.equal(row('pc-lark').dataset.meets, 'false');
    assert.equal(
      $('[data-iterative-requirements-summary]').dataset.iterativeRequirementsSummary,
      'all'
    );
    await press(box('trained'), 'the Trained checkbox');
    assert.ok(
      !('prerequisiteIds' in calls.patches.at(-1).iterative),
      'an empty list drops the key'
    );
  });

  it('draws a gone requirement as a danger notice whose Remove writes it out', async () => {
    const calls = await mountTab(recipeOf(['trained', 'gone']));
    assert.ok(!$('[data-iterative-requirement="gone"]'), 'never a library row');
    const notice = $('[data-iterative-requirement-missing="gone"] .fab-notice.is-danger');
    assert.ok(Boolean(notice));
    assert.match(notice.textContent, /No longer a character prerequisite\./);
    assert.match(
      row('pc-pell').querySelector('[data-iterative-attempt-verdict]').textContent,
      /Doesn’t meet gone/,
      'a gone id fails closed, as the start refusal judges it'
    );
    await press(notice.querySelector('.fab-notice-button'), 'Remove');
    assert.deepEqual(calls.patches.at(-1).iterative.prerequisiteIds, ['trained']);
    assert.ok(!$('[data-iterative-requirement-missing]'));
  });

  it('states an empty world library, and opens it from Manage prerequisites', async () => {
    world.definitions = [];
    const calls = await mountTab(recipeOf(undefined));
    assert.ok(Boolean($('[data-iterative-requirements-library-empty]')));
    assert.ok(!$('[data-iterative-requirements-list]'));
    await press($('[data-iterative-requirements-manage]'), 'Manage prerequisites');
    assert.deepEqual(calls.views, ['world-prerequisites']);
  });

  it('states a world with no player characters', async () => {
    world.actors = world.actors.filter((actor) => actor.type !== 'character');
    await mountTab(recipeOf(['trained']));
    assert.equal(
      $('[data-iterative-attempt-empty]').textContent.trim(),
      'No player characters in this world.'
    );
    assert.ok(!$('[data-iterative-attempt-row]'));
  });

  it('adds the step 1 sentence to the hint on a multi-step recipe only', async () => {
    await mountTab(recipeOf(undefined));
    assert.equal(
      $('[data-iterative-requirements-hint]').textContent.trim(),
      'What a character must meet to attempt this recipe.'
    );
    unmount(mounted);
    target.remove();
    await mountTab(recipeOf(undefined, { steps: [{ id: 's1' }, { id: 's2' }] }));
    assert.equal(
      $('[data-iterative-requirements-hint]').textContent.trim(),
      'What a character must meet to attempt this recipe. Checked when they start step 1.'
    );
  });
});
