/**
 * The iterative recipe editor's Requirements tab, mounted over the real route model
 * and the real manager services: the world library's rows and their staged writes, a requirement
 * the library no longer holds, and "Who can attempt it" judged on each player character's live
 * roll data with the Access tab's controller sub-line.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import { Recipe } from '../../src/models/Recipe.js';
import { iterativeStartRefusal } from '../../src/systems/iterative/iterativeCraftGate.js';
import { createManagerServices } from '../../src/ui/managerServices.js';
import { ironworksWorld } from '../helpers/ironworksWorld.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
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
const text = (key) => game.i18n.localize(key);
const RECIPE = 'FABRICATE.Admin.Manager.Recipe';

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
async function mountTab(recipe, { system = SYSTEM } = {}) {
  const live = new SvelteMap([['recipe', recipe]]);
  const calls = { patches: [], views: [] };
  const services = createManagerServices({});
  const route = createRoute({
    store: () => ({ iterative: null }),
    selectedSystem: () => system,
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
  calls.route = route;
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

let restoreI18n;
before(async () => {
  Tab = await managerComponent(TAB);
  ({ createIterativeRouteModel: createRoute } = await managerModule(MODEL));
  restoreI18n = installKeyedI18n({ fillSlots: true });
});

beforeEach(() => {
  heldGame = {
    actors: globalThis.game.actors,
    users: globalThis.game.users,
    fabricate: globalThis.game.fabricate,
  };
  world = {
    raw: SYSTEM,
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
    getCraftingSystemManager: () => ({
      getSystem: (id) => (world.raw?.id === id ? world.raw : null),
    }),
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

after(() => {
  restoreI18n();
  disposeManagerSuite();
});

describe('the Requirements tab', () => {
  it('judges a pf2e actor.-rooted requirement on each player character’s live roll data', async () => {
    await mountTab(recipeOf(['trained']));
    assert.deepEqual(
      $$('[data-iterative-attempt-row]').map((entry) => entry.dataset.iterativeAttemptRow),
      ['pc-lark', 'pc-pell'],
      'player characters only, by name'
    );
    assert.equal(
      $('[data-iterative-attempt-hint]').textContent.trim(),
      rendered(`${RECIPE}.Iterative.AttemptHint`)
    );
    assert.equal(row('pc-pell').dataset.meets, 'true', 'rank 1 meets Trained through actor.system');
    assert.equal(
      row('pc-pell').querySelector('[data-iterative-attempt-verdict]').textContent.trim(),
      rendered(`${RECIPE}.Iterative.AttemptMeets`)
    );
    assert.ok(Boolean(row('pc-pell').querySelector('.fa-circle-check')));
    assert.equal(row('pc-lark').dataset.meets, 'false');
    assert.equal(
      row('pc-lark').querySelector('[data-iterative-attempt-verdict]').textContent.trim(),
      rendered(`${RECIPE}.Iterative.AttemptUnmet`, { names: TRAINED.name })
    );
    assert.ok(Boolean(row('pc-lark').querySelector('.fa-circle-xmark')));
  });

  it('draws the roster as one framed, named list of divided frameless rows', async () => {
    await mountTab(recipeOf(['trained']));
    const frames = $$('.fab-well[data-iterative-attempt-frame]');
    assert.equal(frames.length, 1, 'one frame');
    assert.ok(frames[0].classList.contains('is-flush'), 'a flush well');
    const list = frames[0].querySelector('ul[data-iterative-attempt-roster]');
    assert.ok(Boolean(list), 'one ul in the frame');
    assert.equal(list.getAttribute('role'), 'list');
    assert.equal(list.getAttribute('aria-label'), rendered(`${RECIPE}.Iterative.AttemptHeading`));
    const items = [...list.children];
    assert.deepEqual(
      items.map((item) => item.tagName),
      ['LI', 'LI']
    );
    for (const item of items) {
      const listRow = item.querySelector('[data-iterative-attempt-row]');
      assert.ok(listRow.classList.contains('is-frameless'), 'no card of its own');
    }
    assert.equal($$('[data-iterative-attempt-row]').length, 2, 'no row outside the list');
  });

  it('draws no sub-line for a character no player controls', async () => {
    world.actors.push(pf2eActor('pc-moss', 'Moss', 0));
    await mountTab(recipeOf(['trained']));
    const moss = row('pc-moss');
    assert.ok(
      !moss.querySelector(':scope .fabricate-list-row-head .manager-iterative-attempt-played'),
      'no empty meta'
    );
    assert.ok(!moss.querySelector('[aria-describedby]'), 'nothing points at an empty node');
    assert.equal(
      row('pc-lark')
        .querySelector(':scope .fabricate-list-row-head .manager-iterative-attempt-played')
        .textContent.trim(),
      rendered(`${RECIPE}.AccessTab.SharedWithAllPlayers`)
    );
    assert.equal(
      row('pc-pell')
        .querySelector(':scope .fabricate-list-row-head .manager-iterative-attempt-played')
        .textContent.trim(),
      `${rendered(`${RECIPE}.AccessTab.PlayedBy`)} ${ADA.name}, ${BRAM.name}`
    );
  });

  it('keeps every row of an invalid requirement list in the one list, the verdict in text', async () => {
    await mountTab(recipeOf('trained'));
    const rows = $$('ul[data-iterative-attempt-roster] [data-iterative-attempt-row]');
    assert.equal(rows.length, 2);
    for (const entry of rows) {
      const glyph = entry.querySelector('.fa-circle-xmark');
      assert.equal(glyph.closest('[aria-hidden="true"]') !== null, true, 'the glyph is hidden');
      assert.ok(entry.querySelector('[data-iterative-attempt-verdict]').textContent.trim() !== '');
    }
  });

  it('lists every unmet requirement of a character in the order the recipe names them', async () => {
    await mountTab(recipeOf(['ranked', 'trained']));
    const verdict = row('pc-lark').querySelector('[data-iterative-attempt-verdict]');
    assert.equal(
      verdict.textContent.trim(),
      rendered(`${RECIPE}.Iterative.AttemptUnmet`, { names: `${RANKED.name}, ${TRAINED.name}` })
    );
  });

  it('names who plays each character through the shared controller sub-line', async () => {
    await mountTab(recipeOf(['trained']));
    const meta = (id) =>
      row(id)
        .querySelector(':scope .fabricate-list-row-head .manager-iterative-attempt-played')
        .textContent.trim();
    const playedBy = rendered(`${RECIPE}.AccessTab.PlayedBy`);
    assert.equal(
      meta('pc-pell'),
      `${playedBy} ${ADA.name}, ${BRAM.name}`,
      'a set of controllers, never one name'
    );
    assert.equal(meta('pc-lark'), rendered(`${RECIPE}.AccessTab.SharedWithAllPlayers`));
    assert.ok(!row('pc-pell').querySelector('.fabricate-list-row-detail'), 'under the name');
    assert.ok(!row('pc-lark').classList.contains('is-danger'), 'the glyph and verdict carry it');
  });

  it('states one requirement in the singular', async () => {
    await mountTab(recipeOf(['trained']));
    assert.equal(
      $('[data-iterative-requirements-summary]').textContent.trim(),
      rendered(`${RECIPE}.Iterative.RequirementsOne`)
    );
  });

  it('states a requirement list that is not a list as a fault, blocking the roster until cleared', async () => {
    const calls = await mountTab(recipeOf('trained'));
    const fault = $('[data-iterative-requirements-fault] .fab-notice.is-danger');
    assert.ok(Boolean(fault), 'the fault is stated');
    assert.ok(!$('[data-iterative-requirements-summary="none"]'), 'never "No requirements"');
    assert.equal(row('pc-pell').dataset.meets, 'false', 'nobody can start an unready recipe');
    assert.ok(
      $$('[data-iterative-requirement] input[type="checkbox"]').every((box) => box.disabled),
      'no checkbox replaces the authored value unseen'
    );
    assert.equal(calls.patches.length, 0);
    await press(fault.querySelector('.fab-notice-button'), 'Clear');
    assert.ok(!('prerequisiteIds' in calls.patches.at(-1).iterative), 'Clear drops the value');
    assert.ok(!$('[data-iterative-requirements-fault]'));
  });

  it('moves focus to the next gone notice after Remove, then to the first checkbox', async () => {
    await mountTab(recipeOf(['gone', 'lost']));
    await press($('[data-iterative-requirement-missing="gone"] .fab-notice-button'), 'Remove');
    assert.ok(
      document.activeElement === $('[data-iterative-requirement-missing="lost"] .fab-notice-button')
    );
    await press($('[data-iterative-requirement-missing="lost"] .fab-notice-button'), 'Remove');
    assert.ok(
      document.activeElement === $('[data-iterative-requirement="trained"] input[type="checkbox"]'),
      'focus falls back to the first library row'
    );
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
    assert.ok(
      notice.textContent.includes(rendered('FABRICATE.Admin.Manager.Iterative.PrerequisiteGone'))
    );
    assert.ok(
      row('pc-pell')
        .querySelector('[data-iterative-attempt-verdict]')
        .textContent.includes(rendered(`${RECIPE}.Iterative.AttemptUnmet`, { names: 'gone' })),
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
      rendered(`${RECIPE}.Iterative.AttemptEmpty`)
    );
    assert.ok(!$('[data-iterative-attempt-row]'));
    assert.ok(!$('[data-iterative-attempt-hint]'), 'the empty state says it alone');
    assert.ok(!$('[data-iterative-attempt-frame], [data-iterative-attempt-roster]'), 'no list');
  });

  it('adds the step 1 sentence to the hint on a multi-step recipe only', async () => {
    await mountTab(recipeOf(undefined));
    assert.equal(
      $('[data-iterative-requirements-hint]').textContent.trim(),
      rendered(`${RECIPE}.Iterative.RequirementsHint`)
    );
    unmount(mounted);
    target.remove();
    await mountTab(recipeOf(undefined, { steps: [{ id: 's1' }, { id: 's2' }] }));
    assert.equal(
      $('[data-iterative-requirements-hint]').textContent.trim(),
      rendered(`${RECIPE}.Iterative.RequirementsHint`) +
        rendered(`${RECIPE}.Iterative.RequirementsHintMulti`)
    );
  });
});

describe('the Requirements tab over the manager projection', () => {
  const LEGACY = Object.freeze({
    id: 'legacy',
    name: 'Old guild mark',
    path: 'rank',
    op: 'gte',
    value: 2,
  });
  const plain = (id, rank) => ({
    id,
    name: id,
    type: 'character',
    system: {},
    ownership: {},
    testUserPermission: () => false,
    getRollData: () => ({ rank }),
  });

  /** The lab's start-ready Blade, requiring `legacy`, and its raw system holding the legacy copy. */
  function legacyWorld() {
    const { content, system } = ironworksWorld({ recipes: 'authoring' });
    const { iterative } = system;
    const raw = { ...system, characterPrerequisites: [{ ...LEGACY }] };
    // The manager projection never carries `characterPrerequisites` (world scope since 1308).
    const projection = { id: raw.id, name: raw.name, resolutionMode: 'iterative', iterative };
    const draft = structuredClone(content.recipes.find((entry) => entry.id === 'iw-r-blade'));
    draft.iterative.prerequisiteIds = ['legacy'];
    return { raw, projection, draft };
  }

  it('judges and offers the legacy copy the start refusal reads, never as gone', async () => {
    const { raw, projection, draft } = legacyWorld();
    world.raw = raw;
    world.definitions = [TRAINED];
    world.actors = [plain('pc-high', 3), plain('pc-low', 1)];
    const { route } = await mountTab(draft, { system: projection });

    assert.ok(
      route.characterPrerequisites.some((entry) => entry.id === 'legacy'),
      'the pickers offer the legacy entry'
    );
    assert.ok(!$('[data-iterative-requirement-missing]'), 'a legacy-only id is not gone');
    assert.equal($('[data-iterative-requirement="legacy"] input[type="checkbox"]').checked, true);

    const recipe = new Recipe(structuredClone(draft));
    const roster = route.attemptRoster(draft);
    const refusals = world.actors.map((actor) => iterativeStartRefusal(raw, recipe, actor));
    assert.deepEqual(
      refusals.map((refusal) => refusal?.reason ?? null),
      [null, 'recipe-prerequisite-unmet'],
      'the authority starts one and refuses the other on the legacy requirement'
    );
    for (const [index, actor] of world.actors.entries()) {
      const row = roster.find((entry) => entry.id === actor.id);
      assert.equal(row.unmet.length === 0, refusals[index] === null, `${actor.id} agrees`);
    }
    assert.equal(row('pc-low').dataset.meets, 'false');
    assert.match(row('pc-low').textContent, /Old guild mark/);
  });

  it('keeps a legacy-only requirement out of the recipe Validation the editor draws', async () => {
    const { raw, projection, draft } = legacyWorld();
    world.raw = raw;
    world.definitions = [];
    const { route } = await mountTab(draft, { system: projection });
    const codes = route.recipeReadinessInput(draft).issues.map((issue) => issue.code);
    assert.ok(!codes.includes('iterativeUnknownPrerequisite'), codes.join(', '));
    const gone = structuredClone(draft);
    gone.iterative.prerequisiteIds = ['legacy', 'retired'];
    assert.ok(
      route
        .recipeReadinessInput(gone)
        .issues.some((issue) => issue.code === 'iterativeUnknownPrerequisite'),
      'an id no library holds still raises it'
    );
  });
});
