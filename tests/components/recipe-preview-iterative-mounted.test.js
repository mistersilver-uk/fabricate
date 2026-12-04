/**
 * The recipe editor's Preview tab (issue 3013), mounted over the lab's `preview` Ironworks: the
 * Setup card, the ready face of a multi-step, single-step, blocked and refused recipe, No actor,
 * the character picker, Restart, a terms reset, tab switches, focus after each transition, and the
 * controller's epoch, seeds and disposal. Nothing is saved, posted or changed.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { get } from 'svelte/store';

import { Recipe } from '../../src/models/Recipe.js';
import { normalizeIterativeLibrary } from '../../src/systems/normalize/iterativeLibrary.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import { createServices } from '../helpers/adminStoreServices.js';
import { forgeLibrary, forgeRecipe, ROUTED_CHECK } from '../helpers/iterativeCommandWorld.js';
import { assertButtonsHoldTheirLabels } from '../helpers/labelInNameRatchet.js';
import {
  identityLocalize,
  shippedString,
  useShippedLocalization,
} from '../helpers/manager/managerLocalization.js';
import { recordedRollDouble } from '../helpers/recordedRollParse.js';
import { createLabRoll } from '../view-lab/foundry/labRoll.js';
import { buildLabActors } from '../view-lab/world/labActors.js';
import { buildLabContent, LAB_SYSTEM_IDS } from '../view-lab/world/labContent.js';
import { seedIterativeRecipes, seedIterativeState } from '../view-lab/world/labIterative.js';
import { seedIterativeRequirements } from '../view-lab/world/labIterativeRequirements.js';

import {
  disposeManagerSuite,
  labCaseSelector,
  managerComponent,
  managerModule,
} from './manager-mounted-shared.js';

const EDIT_VIEW = 'src/ui/svelte/apps/manager/RecipeEditView.svelte';
const CONTROLLER =
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewController.svelte.js';
const DRY_RUN = 'src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
const PREVIEW_CHECK = 'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';
const CASE = (id) => labCaseSelector(`manager-recipe-edit-iterative-preview-${id}`);

/** Every write the Preview could make: the editor's callbacks, the actor's and the chat's. */
const WRITES = [];
const writing =
  (kind) =>
  (...args) => {
    WRITES.push([kind, ...args]);
    return Promise.resolve(null);
  };

const BRENNA = Object.freeze({
  id: 'pc-brenna',
  name: 'Brenna',
  type: 'character',
  img: '',
  getRollData: () => ({ abilities: { str: { mod: 2 } } }),
  update: writing('actor.update'),
  createEmbeddedDocuments: writing('actor.createEmbeddedDocuments'),
  updateEmbeddedDocuments: writing('actor.updateEmbeddedDocuments'),
  deleteEmbeddedDocuments: writing('actor.deleteEmbeddedDocuments'),
  setFlag: writing('actor.setFlag'),
});

/** The lab's `workpiece` Ironworks with the Preview's recipes, its recipes as models. */
function ironworks(iterative = 'workpiece', recipes = 'preview') {
  const content = buildLabContent();
  seedIterativeState(content, iterative);
  seedIterativeRecipes(content, [], recipes);
  const persisted = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.IRONWORKS);
  const system = { ...persisted, iterative: normalizeIterativeLibrary(persisted.iterative) };
  const models = content.recipes
    .filter((entry) => entry.craftingSystemId === system.id)
    .map((entry) => new Recipe(entry));
  return { system, recipes: models };
}

async function draftOf(world, id) {
  const store = createAdminStore(createServices(world.system, world.recipes));
  await store.selectSystem(world.system.id);
  const row = get(store.viewState).recipes.find((entry) => entry.id === id);
  return JSON.parse(JSON.stringify(row));
}

/** The system as the editor reads it: the manager's projection, which carries no components. */
async function projectedSystem(world) {
  const store = createAdminStore(createServices(world.system, world.recipes));
  await store.selectSystem(world.system.id);
  return get(store.viewState).selectedSystem;
}

/** The forge library over a routed 1d20 check: `blast` ends a step in two presses, `hammer` rolls. */
const forgeSystem = () => ({
  id: 'forge',
  resolutionMode: 'iterative',
  modifiers: [],
  craftingCheck: { routed: structuredClone(ROUTED_CHECK), consumption: {} },
  iterative: forgeLibrary(),
});

let EditView;
let createPreviewController;
let foundryTooltips;
let mounted;
let target;

async function settle() {
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

/** `ms` of real time, then a settle, so a queued announcement lands. */
async function wait(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
  await settle();
}

/** A controller over the defaults, with a seed source that counts its calls. */
function countedController(extra = {}) {
  const seeds = [];
  const controller = createPreviewController({
    newSeed: () => {
      seeds.push(seeds.length + 1);
      return seeds.length;
    },
    Twister: class {
      random() {
        return 0.5;
      }
    },
    ...extra,
  });
  return { controller, seeds };
}

/** Mounts the editor on `id` and opens the Preview; `writes` counts every persisting call. */
async function openPreview(
  id,
  { world = ironworks(), runs = 0, controller, edit = () => {}, prerequisites, ...extra } = {}
) {
  const draft = await draftOf(world, id);
  edit(draft);
  const live = new SvelteMap([['recipe', draft]]);
  const writes = WRITES;
  const iterative = {
    counters: world.system.iterative.counters,
    actions: world.system.iterative.actions,
    library: world.system.iterative,
    system: await projectedSystem(world),
    systemName: world.system.name,
    recipeIssues: () => [],
    recipeReadinessInput: () => null,
    activeRunCount: () => runs,
    updateSystem: writing('updateSystem'),
    ...(prerequisites && { characterPrerequisites: prerequisites }),
  };
  live.set('iterative', iterative);
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(EditView, {
    target,
    // The manager root's tooltip facade, as `mountWithLocalizer` hands it to the tree.
    context: new Map([[Symbol.for('fabricate.appTooltips'), foundryTooltips]]),
    props: {
      get recipe() {
        return live.get('recipe');
      },
      get iterative() {
        return live.get('iterative');
      },
      resolutionMode: 'iterative',
      multiStepEnabled: true,
      componentOptions: world.system.components.map(({ id, name, img }) => ({ id, name, img })),
      currencyUnits: [{ id: 'gp', label: 'Gold', abbreviation: 'gp' }],
      onUpdateRecipe: (patch) => {
        writes.push(['updateRecipe', patch]);
        live.set('recipe', { ...live.get('recipe'), ...patch });
      },
      onToggleEnabled: () => {
        writes.push(['toggleEnabled']);
      },
      ...(controller && { previewController: controller }),
      ...extra,
    },
  });
  await settle();
  await click($('#recipe-tab-preview'), 'the Preview tab');
  return { live, writes };
}

const $ = (selector) => target.querySelector(selector);
const preview = () => $('[data-iterative-preview]');
const hook = (name) => preview()?.getAttribute(`data-iterative-preview-${name}`);
const cardOf = (actionId) => $(`[data-iterative-action="${actionId}"]`);
const openButton = (actionId) => cardOf(actionId)?.querySelector('.fabricate-list-row-open');

/**
 * Label-in-name over every button but the action cards, whose name is "Take {action}" over a
 * whole card; each card's name instead holds the action's own name.
 */
function assertLabelsHeld() {
  assertButtonsHoldTheirLabels(assert, preview(), 'button:not(.fabricate-list-row-open)');
  for (const card of preview().querySelectorAll('[data-iterative-action]')) {
    const name = card.querySelector('.fabricate-list-row-name').textContent.trim();
    const label = card.querySelector('.fabricate-list-row-open').getAttribute('aria-label');
    assert.ok(label.includes(name), `${label} names ${name}`);
  }
}

async function click(element, what) {
  assert.ok(Boolean(element), `${what} did not render`);
  element.click();
  await settle();
}

/** Opens the character picker and chooses `optionId` (`no-actor` for No actor). */
async function chooseCharacter(optionId) {
  await click($('[data-iterative-preview-character]'), 'the character trigger');
  await click(
    document.querySelector(`[data-popover-option="${optionId}"]`),
    `the ${optionId} option`
  );
}

before(async () => {
  EditView = await managerComponent(EDIT_VIEW);
  ({ createPreviewController } = await managerModule(CONTROLLER));
  ({ foundryTooltips } = await managerModule('src/ui/svelte/util/foundryTooltip.js'));
});
beforeEach(() => {
  WRITES.length = 0;
  useShippedLocalization();
  Object.assign(globalThis, { ChatMessage: { create: writing('ChatMessage.create') } });
  globalThis.game.actors = {
    contents: [BRENNA],
    get: (id) => (id === BRENNA.id ? BRENNA : null),
  };
});
afterEach(() => {
  // Nothing the Preview does is saved, posted or changed, in any test.
  const written = WRITES.map(([kind]) => kind);
  WRITES.length = 0;
  delete globalThis.ChatMessage;
  if (mounted) unmount(mounted);
  mounted = null;
  target?.remove();
  globalThis.game.i18n.localize = identityLocalize;
  delete globalThis.game.actors;
  assert.deepEqual(written, [], 'the Preview wrote something');
});
after(() => disposeManagerSuite());

describe('the ready face', () => {
  it('draws Setup, the step chips and the step card in order, for the first character', async () => {
    const { writes } = await openPreview('iw-r-longsword');
    assert.ok(Boolean(target.querySelector(CASE('ready'))));
    assert.equal(hook('actor'), BRENNA.id);
    const setup = $('[data-iterative-preview-setup]');
    const chips = $('ul.iterative-preview-steps');
    const card = $('[data-iterative-preview-step-card]');
    const FOLLOWS = 4; // Node.DOCUMENT_POSITION_FOLLOWING
    assert.ok(setup.compareDocumentPosition(chips) & FOLLOWS, 'chips follow Setup');
    assert.ok(chips.compareDocumentPosition(card) & FOLLOWS, 'the step card follows the chips');
    assert.equal(chips.getAttribute('aria-label'), 'Steps');
    assert.deepEqual(
      [...chips.children].map((chip) => [
        chip.tagName,
        chip.textContent.trim(),
        chip.getAttribute('aria-current'),
      ]),
      [
        ['LI', '1. Rough out the blade', 'step'],
        ['LI', '2. Draw out the edge', null],
      ]
    );
    assert.match(card.textContent, /Step 1 of 2: Rough out the blade/);
    assert.match(card.textContent, /Not started/);
    assert.match($('[data-iterative-preview-check-sentence]').textContent, /Brenna rolls 1d20\./);
    const goal = card.querySelector('[role="group"][aria-label="Goal"]');
    assert.match(goal.textContent, /Succeeds when\s*Shape 0 · needs ≥ 20/);
    const heat = $('[data-iterative-preview-counter="heat"]');
    assert.match(heat.textContent, /Rolls when the step starts/, 'a formula start is unresolved');
    assert.match($('[data-iterative-preview-counter="shape"]').textContent, /Shape\s*0\s*0 to 100/);
    const start = $('[data-iterative-preview-start]');
    assert.equal(start.textContent.trim(), 'Start step 1');
    assert.ok(Boolean(start.querySelector('i.fa-play')), 'Start carries the play icon');
    assert.equal(hook('phase'), 'ready');
    const note = $('[data-iterative-preview-start-note="ready"]');
    assert.equal(start.getAttribute('aria-describedby'), note.id, 'the note describes Start');
    assert.equal(target.querySelectorAll('.fabricate-button.is-primary').length, 1, 'one primary');
    assert.equal(
      $('[data-iterative-preview-character]').getAttribute('aria-label'),
      'Character: Brenna'
    );
    assertButtonsHoldTheirLabels(assert, preview());
    const produced = $('[data-iterative-preview-produced]');
    assert.ok(card.compareDocumentPosition(produced) & FOLLOWS, 'Produced follows the step card');
    assert.match(produced.textContent, /Produced so far\s*Nothing yet\./);
    const sessions = card.querySelector('[data-iterative-sessions]');
    const counters = card.querySelector('[data-iterative-preview-counter="shape"]');
    assert.ok(counters.compareDocumentPosition(sessions) & FOLLOWS, 'attempts follow Counters');
    assert.match(sessions.textContent, /Actions taken[\s\S]*No actions taken yet\./);
    assert.deepEqual(writes, []);
  });

  it('words the empty attempt table the same from its fallback as from en.json', async () => {
    const emptyTitle = () => $('[data-iterative-sessions] .manager-empty h3')?.textContent.trim();
    await openPreview('iw-r-longsword');
    const shipped = emptyTitle();
    unmount(mounted);
    target.remove();
    globalThis.game.i18n.localize = identityLocalize;
    await openPreview('iw-r-longsword');
    assert.equal(shipped, 'No actions taken yet.');
    assert.equal(emptyTitle(), shipped, 'the fallback-only localizer draws the same words');
  });

  it('reads a single step by the recipe name, with no chips and "Start crafting"', async () => {
    await openPreview('iw-r-spear');
    assert.ok(Boolean(target.querySelector(CASE('single'))));
    assert.ok(!$('ul.iterative-preview-steps'), 'no step chips');
    assert.match($('[data-iterative-preview-step-card]').textContent, /Forge a Spear/);
    assert.equal($('[data-iterative-preview-start]').textContent.trim(), 'Start crafting');
    const produces = $('[data-iterative-preview-step-card] [data-outcome-ladder]');
    assert.match(produces.textContent, /Spearhead/, 'a result names its component');
    assert.doesNotMatch(produces.textContent, /Unknown/);
  });

  it('disables Start while the start gate refuses, naming the issue and its tab', async () => {
    for (const id of ['iw-r-tongs', 'iw-r-hook']) {
      await openPreview(id);
      if (id === 'iw-r-tongs') assert.ok(Boolean(target.querySelector(CASE('blocked'))));
      const start = $('[data-iterative-preview-start]');
      assert.equal(start.getAttribute('aria-disabled'), 'true', id);
      assert.ok(!start.hasAttribute('disabled'), `${id}: a blocked Start stays focusable`);
      assert.match(
        $('[data-iterative-preview-start-note]').textContent,
        /^This recipe has a blocking issue: .+ Fix it on the Overview tab first\.$/,
        id
      );
      unmount(mounted);
      mounted = null;
      target.remove();
    }
  });
});

describe('a blocked Start', () => {
  it('swallows the press, leaving the phase ready', async () => {
    await openPreview('iw-r-tongs');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'ready');
    assert.ok(!$('[data-iterative-preview-last="refusal"]'), 'a swallowed press refuses nothing');
  });

  it('takes focus back after Restart', async () => {
    await openPreview('iw-r-tongs');
    await click($('[data-iterative-preview-restart]'), 'Restart');
    await settle();
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
  });
});

describe('Start and its focus', () => {
  it('starts the step, then focuses the first enabled card', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'running');
    assert.equal(controller.dryRun.phase, 'running');
    assert.match($('[data-iterative-preview-step-card]').textContent, /Session 1/);
    assert.ok(!$('[data-iterative-preview-start]'), 'Start leaves with the ready face');
    assert.ok(document.activeElement === openButton('hammer'), 'focus on the first enabled card');
    assertLabelsHeld();
  });

  it('runs a step no action is allowed in, naming it, and focuses the Actions heading', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-spear', {
      controller,
      world: ironworks('workpiece', 'previewNoActions'),
    });
    assert.equal($('[data-iterative-preview-start]').disabled, false, 'nothing blocks the start');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(Boolean(target.querySelector(CASE('no-actions'))));
    assert.equal(
      $('[data-iterative-preview-no-actions]').textContent.trim(),
      'This recipe allows no actions, so it can’t be worked.'
    );
    assert.ok(!$('[data-iterative-action]'), 'no card');
    const actions = $('[data-iterative-preview-actions]');
    assert.equal(actions.getAttribute('tabindex'), '-1');
    assert.equal(actions.getAttribute('data-keyboard-focus'), 'true');
    assert.ok(document.activeElement === actions, 'focus moved to the Actions heading');
  });

  it('refuses a start that reads a character value under No actor, and keeps focus on Start', async () => {
    await openPreview('iw-r-rivet');
    await chooseCharacter('no-actor');
    const start = $('[data-iterative-preview-start]');
    start.focus();
    await click(start, 'Start');
    assert.ok(Boolean(target.querySelector(CASE('start-refused'))));
    const notice = $('[data-iterative-preview-last="refusal"]');
    assert.match(notice.textContent, /Couldn’t start crafting/);
    assert.match(notice.textContent, /Shape’s start value doesn’t work out with No actor\./);
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus stays');
  });
});

describe('the character, Restart and a terms change', () => {
  it('reads the check with every value as 0 under No actor, and restarts on the change', async () => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    assert.equal(seeds.length, 1, 'the first mount mints one seed');
    await chooseCharacter('no-actor');
    assert.ok(Boolean(target.querySelector(CASE('no-actor'))));
    assert.equal(seeds.length, 2, 'a character change mints a seed');
    assert.equal(
      $('[data-iterative-preview-check-sentence]').textContent.trim(),
      'The check rolls 1d20, with every character value read as 0.'
    );
    assert.equal(
      $('[data-iterative-preview-character]').getAttribute('aria-label'),
      'Character: No actor'
    );
    assert.ok(document.activeElement === $('[data-iterative-preview-character]'), 'focus stays');
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 20);
    assert.equal(
      $('[data-iterative-preview-announcement]').textContent.trim(),
      'Simulation restarted.'
    );
  });

  it('lists the roster after No actor when the picker opens', async () => {
    await openPreview('iw-r-longsword');
    await click($('[data-iterative-preview-character]'), 'the character trigger');
    assert.ok(Boolean(document.querySelector(CASE('character'))));
    const options = [
      ...document.querySelectorAll('.fabricate-picker-popover [data-popover-option]'),
    ];
    assert.deepEqual(
      options.map((option) => option.getAttribute('data-popover-option')),
      ['no-actor', BRENNA.id]
    );
  });

  it('restarts a started run, focusing Start, and announces after focus moves', async () => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    const epoch = controller.epoch;
    await click($('[data-iterative-preview-restart]'), 'Restart');
    assert.equal(hook('phase'), 'ready');
    assert.equal(controller.epoch, epoch + 1);
    assert.equal(seeds.length, 2, 'Restart mints a seed, Start does not');
    assert.ok(!$('[data-iterative-preview-reset]'), 'Restart shows no reset notice');
    await settle();
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
    assert.equal($('[data-iterative-preview-announcement]').textContent.trim(), '');
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 20);
    assert.equal(
      $('[data-iterative-preview-announcement]').textContent.trim(),
      'Simulation restarted.'
    );
  });

  it('starts over with a notice when the terms change, until the next Start', async () => {
    const { controller, seeds } = countedController();
    const { live, writes } = await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    await click($('#recipe-tab-overview'), 'Overview');
    live.set('recipe', { ...live.get('recipe'), name: 'Forge a Sabre' });
    await settle();
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.equal(hook('phase'), 'ready', 'the dry run started over');
    assert.equal(seeds.length, 2);
    assert.match($('[data-iterative-preview-reset]').textContent, /The recipe changed/);
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(!$('[data-iterative-preview-reset]'), 'Start clears the notice');
    assert.deepEqual(writes, [], 'the rename was staged by the test, not by the Preview');
  });

  it('starts over when the system’s crafting check changes', async () => {
    const world = ironworks();
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { world, controller });
    world.system.craftingCheck = {
      ...world.system.craftingCheck,
      routed: { ...world.system.craftingCheck.routed, rollFormula: '1d12' },
    };
    unmount(mounted);
    target.remove();
    await openPreview('iw-r-longsword', { world, controller });
    assert.equal(seeds.length, 2, 'a Checks Studio edit is a terms change');
    assert.ok(Boolean($('[data-iterative-preview-reset]')));
  });

  it('keeps the dry run across a tab switch, minting no seed', async () => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    await click($('#recipe-tab-overview'), 'Overview');
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.deepEqual([hook('phase'), hook('step'), seeds.length], ['running', '0', 1]);
  });
});

describe('workpieces in progress', () => {
  it('states them on Overview, and draws no banner on the Preview', async () => {
    await openPreview('iw-r-blade', { world: ironworks('populated', 'midRun'), runs: 2 });
    assert.ok(Boolean(target.querySelector(CASE('mid-run'))));
    await click($('#recipe-tab-overview'), 'Overview');
    assert.ok(Boolean($('[data-iterative-mid-run]')), 'Overview states them');
  });
});

describe('the controller', () => {
  const world = ironworks();
  const terms = async () => {
    const { dryRunTerms } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js'
    );
    return dryRunTerms(await draftOf(world, 'iw-r-spear'), world.system);
  };

  /** A controller synced and started on Spear, whose `rollCheck` waits on `release`. */
  async function pendingPress() {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const { controller, seeds } = countedController({ rollCheck });
    const synced = await terms();
    controller.sync({ recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced });
    controller.start();
    const { previewCheckPlan } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js'
    );
    const plan = previewCheckPlan({ terms: synced, system: world.system, actor: null });
    const reply = controller.press('hammer', { mode: 'roll', plan });
    await settle();
    return { controller, seeds, reply, release: (value) => release(value), synced };
  }

  const HIT = { check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null };

  it('drops a reply started before a Restart', async () => {
    const { controller, reply, release } = await pendingPress();
    assert.equal(controller.pending.actionId, 'hammer');
    controller.restart();
    const fresh = controller.dryRun;
    release(HIT);
    assert.deepEqual(await reply, { dropped: true });
    assert.ok(controller.dryRun === fresh, 'the new dry run is untouched');
    assert.equal(controller.dryRun.requestCount, 0);
  });

  it('drops a reply started before a character or terms change, or disposal', async () => {
    for (const change of ['actor', 'terms', 'dispose']) {
      const { controller, reply, release, synced } = await pendingPress();
      if (change === 'dispose') controller.dispose();
      else {
        const next = change === 'actor' ? { actorId: BRENNA.id } : { actorId: 'none' };
        const edited =
          change === 'terms' ? { ...synced, recipe: { ...synced.recipe, name: 'X' } } : synced;
        controller.sync({ recipeId: 'iw-r-spear', actor: null, terms: edited, ...next });
      }
      const before = controller.dryRun;
      release(HIT);
      assert.deepEqual(await reply, { dropped: true }, change);
      assert.ok(controller.dryRun === before, `${change}: nothing written`);
      assert.equal(controller.pending, null, change);
    }
  });

  it('takes a reply under the same epoch, and a rejection commits nothing but the refusal', async () => {
    const taken = await pendingPress();
    taken.release(HIT);
    assert.deepEqual(await taken.reply, { dropped: false, ended: false });
    assert.equal(taken.controller.dryRun.requestCount, 1);
    let reject;
    const { controller } = countedController({
      rollCheck: () =>
        new Promise((resolve, fail) => {
          reject = fail;
        }),
    });
    const synced = await terms();
    controller.sync({ recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced });
    controller.start();
    const { previewCheckPlan } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js'
    );
    const plan = previewCheckPlan({ terms: synced, system: world.system, actor: null });
    const reply = controller.press('hammer', { plan });
    await settle();
    reject(new Error('the runner failed'));
    await reply;
    assert.equal(controller.pending, null, 'every control re-enables');
    assert.equal(controller.dryRun.requestCount, 0);
    assert.equal(controller.dryRun.last.refusal.reason, 'roll-unavailable');
  });

  it('takes one press at a time, answering a second as dropped', async () => {
    let calls = 0;
    const { controller } = countedController({
      rollCheck: () => {
        calls += 1;
        return new Promise(() => {});
      },
    });
    const synced = await terms();
    controller.sync({ recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced });
    controller.start();
    const { previewCheckPlan } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js'
    );
    const plan = previewCheckPlan({ terms: synced, system: world.system, actor: null });
    controller.press('hammer', { plan });
    await settle();
    const second = controller.press('hammer', { plan });
    const answer = await Promise.race([
      second,
      new Promise((resolve) => setTimeout(() => resolve('hung'), 20)),
    ]);
    assert.deepEqual(answer, { dropped: true });
    assert.equal(calls, 1, 'one roll in flight');
    assert.equal(controller.pending.actionId, 'hammer', 'the first press is still pending');
  });

  it('mints its seed from the clock by default', async () => {
    const realNow = Date.now;
    const seen = [];
    const Twister = class {
      constructor(seed) {
        seen.push(seed);
      }
      random() {
        return 0.5;
      }
    };
    Date.now = () => 7;
    try {
      const controller = createPreviewController({ Twister });
      const synced = await terms();
      controller.sync({ recipeId: 'iw-r-dagger', actorId: 'none', actor: null, terms: synced });
      controller.dryRun.rollDie(6);
    } finally {
      Date.now = realNow;
    }
    assert.deepEqual(seen, [7]);
  });

  it('answers why each sync reset, and nothing for the same key', async () => {
    const { controller, seeds } = countedController();
    const synced = await terms();
    const input = { recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced };
    const state = () => [seeds.length, controller.epoch, controller.resetNotice];
    assert.equal(controller.sync(input), 'created');
    assert.deepEqual(state(), [1, 1, false]);
    assert.equal(controller.sync(input), null, 'the same key resets nothing');
    assert.equal(controller.sync({ ...input }), null, 'and keeps answering so');
    assert.deepEqual(state(), [1, 1, false]);
    const brenna = { ...input, actorId: BRENNA.id, actor: BRENNA };
    assert.equal(controller.sync(brenna), 'actor');
    assert.deepEqual(state(), [2, 2, false], 'a character change shows no notice');
    const edited = { ...synced, recipe: { ...synced.recipe, name: 'Forge a Sabre' } };
    assert.equal(controller.sync({ ...brenna, terms: edited }), 'terms');
    assert.deepEqual(state(), [3, 3, true], 'a terms change shows the notice');
    assert.equal(controller.sync({ ...brenna, terms: edited }), null);
    assert.equal(controller.sync({ ...brenna, recipeId: 'iw-r-dagger', terms: edited }), 'created');
    assert.deepEqual(state(), [4, 4, false], 'another recipe starts fresh, with no notice');
    controller.sync({ ...brenna, recipeId: 'iw-r-dagger', terms: synced });
    assert.equal(controller.resetNotice, true);
    assert.equal(controller.sync({ ...input, recipeId: 'iw-r-dagger', terms: synced }), 'actor');
    assert.equal(controller.resetNotice, false, 'a character change clears a standing notice');
  });

  it('keeps one dry run when only the recipe’s clock stamp changes', async () => {
    const { controller, seeds } = countedController();
    const synced = await terms();
    const input = { recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced };
    controller.sync(input);
    const stamped = (stamp) => ({ ...synced, recipe: { ...synced.recipe, metadata: stamp } });
    assert.equal(controller.sync({ ...input, terms: stamped({ createdAt: 1 }) }), null);
    assert.equal(controller.sync({ ...input, terms: stamped({ createdAt: 2 }) }), null);
    assert.equal(seeds.length, 1);
  });

  it('refuses a second press while one is pending, rolling the check once', async () => {
    const { controller, reply, release } = await pendingPress();
    const before = controller.dryRun;
    assert.deepEqual(await controller.press('hammer', { plan: null }), { dropped: true });
    assert.ok(controller.dryRun === before, 'the refused press changed nothing');
    assert.equal(controller.pending.actionId, 'hammer', 'the first press is still the pending one');
    release(HIT);
    assert.deepEqual(await reply, { dropped: false, ended: false });
  });

  it('answers whether a press ended the step, and forwards its mode, tier and check result', async () => {
    const calls = [];
    const RESULT = { mode: 'rolled', raw: { marker: 'runner' } };
    const rollCheck = async (plan) => {
      calls.push(plan);
      return { check: { success: true, outcomeId: 'hit', value: 14 }, checkResult: RESULT };
    };
    const { controller } = countedController({ rollCheck });
    const { dryRunTerms } = await managerModule(DRY_RUN);
    const { previewAgainst, previewCheckPlan } = await managerModule(PREVIEW_CHECK);
    const system = forgeSystem();
    const synced = dryRunTerms(forgeRecipe({ steps: 2 }).toJSON(), system);
    controller.sync({ recipeId: 'forge-recipe', actorId: 'none', actor: null, terms: synced });
    controller.start();
    const plan = previewCheckPlan({ terms: synced, system, actor: null });
    assert.deepEqual(await controller.press('hammer', { plan }), { dropped: false, ended: false });
    assert.deepEqual(calls, [plan], 'Roll mode hands the plan to the runner');
    assert.deepEqual(
      controller.dryRun.last.checkResult,
      { ...RESULT, against: previewAgainst(plan) },
      'the runner’s result is kept, with what it was measured against'
    );
    const choose = { mode: 'choose', outcomeId: 'hit', plan };
    assert.deepEqual(await controller.press('hammer', choose), { dropped: false, ended: false });
    assert.equal(calls.length, 1, 'Choose mode rolls nothing');
    assert.deepEqual(controller.dryRun.last.checkResult, { mode: 'chosen', outcomeId: 'hit' });
    assert.equal(controller.dryRun.last.entry.check.outcomeId, 'hit');
    assert.deepEqual(await controller.press('blast', { plan }), { dropped: false, ended: true });
    assert.equal(controller.dryRun.phase, 'ended');
    controller.next();
    assert.deepEqual(
      [controller.dryRun.phase, controller.dryRun.stepIndex],
      ['ready', 1],
      'Next moves to the second step’s ready face'
    );
  });

  it('keeps Restart and an empty announcement safe before the first sync', () => {
    const { controller, seeds } = countedController();
    controller.restart();
    assert.deepEqual([controller.dryRun, seeds.length, controller.epoch], [null, 0, 0]);
    controller.announce('Simulation restarted.');
    assert.equal(controller.announcement, 'Simulation restarted.');
    controller.announce(null);
    assert.equal(controller.announcement, '', 'no sentence clears the live region');
    assert.equal(controller.start(), false, 'there is nothing to start');
    assert.deepEqual(controller.next(), undefined);
    assert.equal(controller.dryRun, null);
  });
});

describe('the Setup card, read closely', () => {
  it('starts a step whose start value reads the chosen character', async () => {
    await openPreview('iw-r-rivet');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'running');
    assert.ok(!$('[data-iterative-preview-last="refusal"]'));
    assert.equal($('[data-iterative-preview-counter="shape"]').children[1].textContent.trim(), '2');
  });

  const sentence = () => $('[data-iterative-preview-check-sentence]').textContent.trim();

  it('reads a count check as its pool for the chosen character', async () => {
    const world = ironworks();
    world.system.craftingCheck = {
      ...world.system.craftingCheck,
      routed: {
        ...world.system.craftingCheck.routed,
        rollFormula: '4d10',
        evaluation: {
          product: 'count',
          direction: 'under',
          pool: { die: 10, base: '@abilities.str.mod + 2', threshold: '3', required: 1 },
        },
      },
    };
    await openPreview('iw-r-longsword', { world });
    assert.equal(sentence(), 'Brenna rolls 4d10; each die showing 3 or lower is a success.');
  });

  it('captions its three fields, and words the terms-change notice as information', async () => {
    const { live } = await openPreview('iw-r-longsword');
    const captions = () =>
      [
        ...$('[data-iterative-preview-setup]').querySelectorAll(':scope .fabricate-field > span'),
      ].map((caption) => caption.textContent);
    assert.deepEqual(captions(), ['Character', 'Requirements', 'Check']);
    await click($('#recipe-tab-overview'), 'Overview');
    live.set('recipe', { ...live.get('recipe'), name: 'Forge a Sabre' });
    await settle();
    await click($('#recipe-tab-preview'), 'the Preview tab');
    const notice = $('[data-iterative-preview-reset]');
    assert.equal(notice.getAttribute('data-notice-tone'), 'info');
    assert.equal(
      notice.querySelector('.fab-notice-title').textContent,
      'The recipe changed, so the simulation started over.'
    );
  });

  it('says so when no crafting check is set up', async () => {
    await openPreview('iw-r-rivet', { world: ironworks('workpiece', 'previewNoCheck') });
    assert.equal(sentence(), 'No crafting check is set up.');
  });

  it('keeps the chosen character across a tab switch, minting no seed', async () => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await chooseCharacter('no-actor');
    await click($('#recipe-tab-overview'), 'Overview');
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.equal(hook('actor'), 'none');
    assert.equal(
      $('[data-iterative-preview-character]').getAttribute('aria-label'),
      'Character: No actor'
    );
    assert.equal(seeds.length, 2, 'one seed for the open, one for the change');
  });

  it('restarts and announces nothing when the chosen character is picked again', async () => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    await chooseCharacter(BRENNA.id);
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 20);
    assert.equal(hook('phase'), 'running', 'the run stays');
    assert.equal(seeds.length, 1);
    assert.equal($('[data-iterative-preview-announcement]').textContent.trim(), '');
  });

  it('clears the reset notice when the character changes', async () => {
    const { live } = await openPreview('iw-r-longsword');
    await click($('#recipe-tab-overview'), 'Overview');
    live.set('recipe', { ...live.get('recipe'), name: 'Forge a Sabre' });
    await settle();
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.ok(Boolean($('[data-iterative-preview-reset]')), 'the terms change shows it');
    await chooseCharacter('no-actor');
    assert.ok(!$('[data-iterative-preview-reset]'), 'a character change clears it');
  });

  it('announces each Restart afresh', async () => {
    await openPreview('iw-r-longsword');
    const announced = () => $('[data-iterative-preview-announcement]').textContent.trim();
    await click($('[data-iterative-preview-restart]'), 'Restart');
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 20);
    assert.equal(announced(), 'Simulation restarted.');
    await click($('[data-iterative-preview-restart]'), 'Restart');
    assert.equal(announced(), '', 'the live region empties first, so it speaks again');
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 20);
    assert.equal(announced(), 'Simulation restarted.');
  });

  it('disables Start, Restart and the picker while a press is pending', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    const controls = () => [
      $('[data-iterative-preview-start]').disabled,
      $('[data-iterative-preview-restart]').disabled,
      $('[data-iterative-preview-character]').disabled,
    ];
    assert.deepEqual(controls(), [false, false, false]);
    controller.pending = { actionId: 'hammer', epoch: controller.epoch };
    await settle();
    assert.deepEqual(controls(), [true, true, true]);
    controller.pending = null;
    await settle();
    assert.deepEqual(controls(), [false, false, false]);
  });
});

describe('the step card, read closely', () => {
  const cells = (row) =>
    [...row.children].map((cell) => `${cell.tagName} ${cell.textContent.trim()}`);

  it('draws the counters table with its caption, columns and each counter', async () => {
    await openPreview('iw-r-longsword');
    const table = $('[data-iterative-preview-step-card] table');
    assert.equal(
      table.querySelector(':scope .fabricate-data-table-heading').textContent,
      'Counters'
    );
    assert.equal(table.querySelector(':scope .fabricate-data-table-count').textContent, '4');
    assert.deepEqual(
      [...table.querySelectorAll(':scope thead th')].map((head) => head.textContent.trim()),
      ['Counter', 'Value', 'Bounds', 'Target', 'Players']
    );
    const rows = [...table.querySelectorAll(':scope tbody tr')];
    assert.deepEqual(
      rows.map((row) => row.getAttribute('data-iterative-preview-counter')),
      ['shape', 'integrity', 'heat', 'qzxHidden']
    );
    assert.deepEqual(cells(rows[0]), ['TH Shape', 'TD 0', 'TD 0 to 100', 'TD 100', 'TD Shown']);
    assert.deepEqual(cells(rows[1]), ['TH Integrity', 'TD 12', 'TD 0 to 12', 'TD —', 'TD Shown']);
    assert.equal(cells(rows[2])[1], 'TD Rolls when the step starts');
    assert.equal(cells(rows[3])[4], 'TD Hidden');
    assert.ok(rows[0].children[1].classList.contains('is-mono'), 'a value reads in mono');
  });

  it('says so when the recipe or the step tracks no counters', async () => {
    const none = (draft) => {
      draft.iterative = { ...draft.iterative, counters: [] };
    };
    await openPreview('iw-r-spear', { edit: none });
    const card = () => $('[data-iterative-preview-step-card]');
    assert.equal(card().querySelectorAll('[data-iterative-preview-counter]').length, 0);
    assert.match(card().textContent, /This recipe tracks no counters./);
    unmount(mounted);
    target.remove();
    await openPreview('iw-r-longsword', { edit: none });
    assert.equal(card().querySelectorAll('[data-iterative-preview-counter]').length, 0);
    assert.match(card().textContent, /This step tracks no counters./);
  });

  it('states the goal, and what the step would produce now', async () => {
    await openPreview('iw-r-longsword');
    const card = $('[data-iterative-preview-step-card]');
    assert.match(
      card.querySelector('[data-iterative-preview-goal="success"]').textContent,
      /Succeeds when\s*Shape 0 · needs ≥ 20/
    );
    assert.match(
      card.querySelector('[data-iterative-preview-goal="failure"]').textContent,
      /Fails when\s*Integrity 12 · ends at ≤ 0/
    );
    const tiers = [...card.querySelectorAll('[data-outcome-tier]')];
    assert.deepEqual(
      tiers.map((tier) => tier.getAttribute('data-outcome-tier')),
      ['iterative-next-step'],
      'a set that produces nothing is no tier'
    );
    const [next] = tiers;
    assert.match(next.textContent, /Step 2 starts/);
    assert.ok(
      !next.classList.contains('is-reached') && !/Now/.test(next.textContent),
      'the next step’s start is never marked Now'
    );
    assert.equal(next.querySelector('[data-outcome-status]').textContent, 'Success');
    assert.equal(next.querySelector('[data-outcome-empty]').textContent, 'No items');
    assert.ok(!card.querySelector('[data-iterative-preview-actions]'), 'no Actions before Start');
  });

  it('reads the step’s description on a multi-step recipe only', async () => {
    const describe = (text) => (draft) => {
      if (draft.steps?.length > 0) draft.steps[0].description = text;
    };
    await openPreview('iw-r-longsword', { edit: describe('Bring the bar to a cherry red.') });
    assert.equal(
      $('.iterative-preview-step-description')?.textContent.trim(),
      'Bring the bar to a cherry red.'
    );
  });

  it('names a component, a currency and a taught recipe in what the step produces', async () => {
    await openPreview('iw-r-spear', {
      recipeOptions: [{ id: 'iw-r-dagger', name: 'Hone a Dagger' }],
      currencyUnits: [{ id: 'gp', label: 'Gold', abbreviation: 'cr' }],
      edit: (draft) => {
        draft.resultGroups[0].results.push(
          { kind: 'currency', unit: 'gp', quantity: 15 },
          { kind: 'knowledge', recipeId: 'iw-r-dagger' }
        );
      },
    });
    const rows = [
      ...$('[data-iterative-preview-step-card] [data-outcome-ladder]').querySelectorAll(
        '[data-outcome-yield]'
      ),
    ].map((row) => row.textContent.trim().replaceAll(/\s+/g, ' '));
    assert.deepEqual(rows, [
      'Spearhead ×1',
      'cr 15 cr',
      'Hone a Dagger Recipe knowledge',
      'Slag ×1',
    ]);
  });

  it('says when nothing is set to be produced', async () => {
    await openPreview('iw-r-spear', {
      edit: (draft) => {
        draft.resultGroups = [];
      },
    });
    assert.match(
      $('[data-iterative-preview-step-card] [data-outcome-ladder]').textContent,
      /Nothing is set to be produced\./
    );
  });

  it('words a refused Start as a danger notice, its title over its detail', async () => {
    await openPreview('iw-r-rivet');
    await chooseCharacter('no-actor');
    await click($('[data-iterative-preview-start]'), 'Start');
    const notice = $('[data-iterative-preview-last="refusal"]');
    assert.equal(notice.getAttribute('data-notice-tone'), 'danger');
    assert.equal(notice.querySelector('.fab-notice-title').textContent, 'Couldn’t start crafting');
    assert.match(
      notice.querySelector('.fab-notice-detail').textContent,
      /^Shape’s start value doesn’t work out with No actor\. /
    );
    const start = $('[data-iterative-preview-start]');
    assert.ok(
      start.compareDocumentPosition(notice) & 4,
      'the notice follows Start, which stays pressable'
    );
    assert.equal(start.disabled, false);
  });

  it('moves focus to Start after a refused Start, from wherever it was', async () => {
    await openPreview('iw-r-rivet');
    await chooseCharacter('no-actor');
    $('[data-iterative-preview-restart]').focus();
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(Boolean($('[data-iterative-preview-last="refusal"]')));
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
  });

  it('draws the step chips with their tone and the current one solid', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    const [first, second] = [...$('ul.iterative-preview-steps').children];
    assert.notEqual(first.className, second.className, 'the current step reads apart');
    assert.equal(first.getAttribute('aria-current'), 'step');
    assert.equal(second.getAttribute('aria-current'), null);
    assert.ok(first.classList.contains('is-solid'), 'the current chip is solid');
    assert.ok(!second.classList.contains('is-solid'));
    assert.ok(
      $('[data-iterative-preview-status]').className.includes('is-accent'),
      'a step not started reads in the accent tone'
    );
    await click($('[data-iterative-preview-start]'), 'Start');
    const [started] = [...$('ul.iterative-preview-steps').children];
    assert.ok(started.classList.contains('is-info'), 'the running step reads in the info tone');
    assert.ok(started.classList.contains('is-solid'));
  });
});

describe('the editor around the Preview', () => {
  it('offers the Preview tab, labelled and with its play icon, selected once opened', async () => {
    await openPreview('iw-r-longsword');
    const tab = $('#recipe-tab-preview');
    assert.equal(tab.textContent.trim(), 'Preview');
    assert.ok(Boolean(tab.querySelector('i.fa-play')), 'the play icon');
    assert.equal(tab.getAttribute('aria-selected'), 'true');
    assert.equal($('#recipe-panel-preview').getAttribute('aria-labelledby'), 'recipe-tab-preview');
  });

  it('drops the Preview and falls back to Overview when the system stops being iterative', async () => {
    const { live } = await openPreview('iw-r-longsword');
    assert.ok(Boolean(preview()));
    live.set('iterative', null);
    await settle();
    assert.ok(!$('#recipe-tab-preview'), 'the strip draws no Preview');
    assert.ok(!preview(), 'and no Preview panel');
    assert.equal($('#recipe-tab-overview').getAttribute('aria-selected'), 'true');
  });

  it('drops pending replies when the editor closes', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    const epoch = controller.epoch;
    unmount(mounted);
    mounted = null;
    assert.equal(controller.epoch, epoch + 1);
  });

  it('gives each editor its own dry run', async () => {
    await openPreview('iw-r-spear');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'running');
    unmount(mounted);
    target.remove();
    await openPreview('iw-r-spear');
    assert.equal(hook('phase'), 'ready', 'a fresh editor starts a fresh dry run');
  });

  it('draws no workpiece banner on the Preview', async () => {
    await openPreview('iw-r-blade', { world: ironworks('populated', 'midRun'), runs: 2 });
    assert.ok(!$('[data-iterative-mid-run]'), 'the Preview states no workpieces');
    await click($('#recipe-tab-validation'), 'Validation');
    assert.ok(!$('[data-iterative-mid-run]'), 'nor does Validation');
    await click($('#recipe-tab-tools'), 'Tools');
    assert.ok(Boolean($('[data-iterative-mid-run]')), 'a tab that states them still does');
  });
});

describe('where focus lands after each Preview transition', () => {
  let movePreviewFocus;
  let root;

  before(async () => {
    ({ movePreviewFocus } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewFocus.js'
    ));
  });
  afterEach(() => root?.remove());

  /** A Preview root holding `html`, in the document so its nodes can take focus. */
  function drawn(html) {
    root = document.createElement('div');
    root.innerHTML = html;
    document.body.appendChild(root);
    return root;
  }
  const at = (selector) => root.querySelector(selector);

  const READY_CARD =
    '<div data-iterative-action="a" data-iterative-card-state="ready"><button id="card"></button></div>';
  const KICKER = '<span data-iterative-preview-actions tabindex="-1" id="kicker"></span>';

  it('moves Start to the first enabled card, else the Actions kicker', () => {
    drawn(
      `${KICKER}<div data-iterative-action="b" data-iterative-card-state="disabled"><button id="off" disabled></button></div>${READY_CARD}`
    );
    assert.ok(movePreviewFocus(root, 'start') === at('#card'));
    assert.ok(document.activeElement === at('#card'));
    drawn(
      `${KICKER}<div data-iterative-action="a" data-iterative-card-state="busy"><button id="card"></button></div>`
    );
    assert.ok(movePreviewFocus(root, 'start') === at('#kicker'), 'a busy card is not ready');
    drawn(
      `${KICKER}<div data-iterative-action="a" data-iterative-card-state="ready"><button id="card" disabled></button></div>`
    );
    assert.ok(movePreviewFocus(root, 'start') === at('#kicker'), 'a disabled button is skipped');
    assert.ok(document.activeElement === at('#kicker'));
  });

  it('moves a step-ending press to Next, else the End notice', () => {
    drawn(
      '<button data-iterative-preview-next id="next"></button><div data-iterative-preview-end tabindex="-1" id="end"></div>'
    );
    assert.ok(movePreviewFocus(root, 'ended') === at('#next'));
    drawn(
      '<button data-iterative-preview-next id="next" disabled></button><div data-iterative-preview-end tabindex="-1" id="end"></div>'
    );
    assert.ok(movePreviewFocus(root, 'ended') === at('#end'), 'a disabled Next is skipped');
    drawn('<div data-iterative-preview-end tabindex="-1" id="end"></div>');
    assert.ok(movePreviewFocus(root, 'ended') === at('#end'));
    assert.ok(document.activeElement === at('#end'));
  });

  it('moves Next, Restart and a refused Start to Start, and a character change to the picker', () => {
    drawn(
      '<button data-iterative-preview-start id="start"></button><button data-iterative-preview-restart id="restart"></button><button data-iterative-preview-character id="character"></button>'
    );
    for (const transition of ['next', 'restart', 'refused']) {
      assert.ok(movePreviewFocus(root, transition) === at('#start'), transition);
      assert.ok(document.activeElement === at('#start'), transition);
    }
    assert.ok(movePreviewFocus(root, 'actor') === at('#character'));
    assert.ok(document.activeElement === at('#character'));
  });

  it('moves nothing when no target is present or enabled, or the transition is unknown', () => {
    drawn('<button data-iterative-preview-start id="start" disabled></button>');
    const before = document.activeElement;
    for (const transition of ['next', 'restart', 'refused', 'start', 'ended', 'actor', 'dropped']) {
      assert.equal(movePreviewFocus(root, transition), false, transition);
    }
    assert.equal(movePreviewFocus(null, 'next'), false, 'with no root');
    assert.ok(document.activeElement === before, 'focus stayed where it was');
  });
});

/** Starts `id` under a counted controller, with any `extra` seams; answers the controller. */
async function running(id, { world, ...extra } = {}) {
  const { controller } = countedController(extra);
  await openPreview(id, { controller, ...(world && { world }) });
  await click($('[data-iterative-preview-start]'), 'Start');
  return controller;
}

const tierButtons = () => [
  ...document.querySelectorAll('.fabricate-popover [data-iterative-preview-outcome]'),
];
const tierButton = (id) =>
  document.querySelector(`.fabricate-popover [data-iterative-preview-outcome="${id}"]`);
const chooser = () => document.querySelector('.fabricate-popover');

/** Checks the radio inside the segment hooked `attr="value"`. */
async function segment(attr, value) {
  await click($(`[${attr}="${value}"] input`), `the ${value} segment`);
}

/**
 * Presses `actionId`; with an `outcome`, in Choose mode, through the card's outcome chooser (a
 * single-tier card takes its tier with no chooser).
 */
async function press(actionId, outcome = null) {
  if (outcome && hook('mode') !== 'choose') {
    await segment('data-iterative-preview-mode-option', 'choose');
  }
  const button = openButton(actionId);
  button.focus();
  await click(button, `the ${actionId} card`);
  if (!outcome || !button.hasAttribute('aria-haspopup')) return;
  await click(tierButton(outcome), `the ${outcome} tier`);
}

const HAMMER_HIT = ['hammer', 'success'];
const HAMMER_MISS = ['hammer', 'failure'];

describe('the running face', () => {
  it('draws each card with its sub-line, effects and state, and the check controls', async () => {
    await running('iw-r-longsword');
    assert.ok(Boolean(target.querySelector(CASE('cards'))));
    const state = (id) => cardOf(id).getAttribute('data-iterative-card-state');
    assert.deepEqual(['hammer', 'planish', 'stoke', 'normalise', 'grind'].map(state), [
      'ready',
      'disabled',
      'ready',
      'disabled',
      'ready',
    ]);
    assert.match(cardOf('planish').textContent, /Needs 50 Heat; the piece has \d+/);
    assert.match(cardOf('normalise').textContent, /Needs Shape ≥ 40/);
    assert.match(cardOf('stoke').textContent, /Heat \d+ is at or above 30: also Integrity −1/);
    assert.match(cardOf('hammer').textContent, /Rolls the crafting check/);
    assert.doesNotMatch(cardOf('hammer').textContent, /Costs/, 'the costs are the chips alone');
    const hammer = openButton('hammer');
    assert.equal(hammer.getAttribute('aria-label'), 'Take Hammer');
    const detail = hammer.getAttribute('data-tooltip-text');
    assert.equal(detail.split('\n').length, 3, 'one line per tier');
    assert.equal(hammer.getAttribute('data-tooltip-class'), 'workpiece-action-tooltip');
    const hidden = cardOf('hammer').querySelector('.workpiece-action-detail');
    assert.equal(hidden.textContent, detail.replaceAll('\n', '; '), 'one tier a clause');
    assert.ok(hidden.classList.contains('visually-hidden'));
    const described = hammer.getAttribute('aria-describedby').split(' ');
    assert.ok(
      described.some((idRef) => document.querySelector(`[id="${idRef}"]`)?.contains(hidden))
    );
    assert.match($('[data-iterative-preview-actions]').textContent, /Amounts that depend on/);
    const modes = $('[role="radiogroup"][aria-label="How the check is decided"]');
    assert.deepEqual(
      [...modes.querySelectorAll('.manager-segment-label')].map((node) => node.textContent),
      ['Roll for Brenna', 'Choose the outcome']
    );
    assert.equal(hook('mode'), 'roll');
    assert.ok(!$('[role="radiogroup"][aria-label="Outcome"]'), 'no step-wide Outcome control');
    assertLabelsHeld();
  });

  it('reads idle before the first press, and draws no controls without a usable check', async () => {
    await running('iw-r-spear');
    assert.ok(Boolean(target.querySelector(CASE('running'))));
    const idle = $('[data-iterative-preview-last="idle"]');
    assert.equal(idle.getAttribute('role'), null, 'the idle line is not a live region');
    assert.match(idle.textContent, /Take an action to see its result here\./);
    unmount(mounted);
    target.remove();
    await running('iw-r-rivet', { world: ironworks('workpiece', 'previewNoCheck') });
    assert.ok(Boolean(target.querySelector(CASE('no-check'))));
    assert.ok(!$('[data-iterative-preview-mode-option]'), 'no mode control');
    assert.doesNotMatch($('[data-iterative-preview-actions]').textContent, /Amounts/);
  });

  it('reads "Roll the check" under No actor', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-spear', { controller });
    await chooseCharacter('no-actor');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(
      $('[data-iterative-preview-mode-option="roll"]').textContent.trim(),
      'Roll the check'
    );
  });

  it('offers five tiers in the chooser, which fits without a scroll body', async () => {
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewManyTiers') });
    await segment('data-iterative-preview-mode-option', 'choose');
    await click(openButton('hammer'), 'the hammer card');
    assert.ok(Boolean(document.querySelector(CASE('many-tiers'))));
    assert.deepEqual(
      tierButtons().map((button) => button.getAttribute('data-iterative-preview-outcome')),
      ['masterwork', 'greatSuccess', 'success', 'failure', 'botch']
    );
  });
});

describe('the check off', () => {
  const off = () => ironworks('checkOff', null);

  it('says every session succeeds, and offers no Choose mode', async () => {
    await running('iw-r-blade', { world: off() });
    assert.ok(Boolean(target.querySelector(CASE('check-off'))));
    const sentence = $('[data-iterative-preview-check-sentence]');
    assert.equal(
      sentence.textContent.trim(),
      'The crafting check is off, so every session succeeds.'
    );
    assert.equal(sentence.getAttribute('data-iterative-preview-check'), 'off');
    assert.ok(!$('[data-iterative-preview-mode-option]'), 'no Roll or Choose segments');
    assert.equal(hook('mode'), 'roll');
  });

  it('lands a press with no roll, stating "Check off" and no value', async () => {
    const controller = await running('iw-r-hinge', { world: off() });
    await press('stoke');
    assert.ok(Boolean(target.querySelector(CASE('check-off-last'))));
    const notice = $('[data-iterative-preview-last][data-check-landed]');
    assert.equal(notice.getAttribute('data-iterative-preview-check'), 'landed');
    assert.match(notice.textContent, /Check off/);
    assert.match(notice.textContent, /The crafting check is off, so every session succeeds\./);
    assert.ok(!notice.querySelector('[data-check-evidence-rows]'), 'no roll is shown');
    assert.deepEqual(
      [controller.dryRun.last.entry.check.landed, controller.dryRun.last.entry.check.value],
      [true, null]
    );
  });
});

/**
 * Presses `actionId` of `id` through the real runner, over a lab die that rolls low; `before(controller)`
 * runs once the step has started.
 */
async function pressRolled(id, actionId, { world, before = async () => {} } = {}) {
  const previous = { Roll: globalThis.Roll };
  const { replaceFormulaData, validate } = recordedRollDouble();
  Object.assign(globalThis, {
    Roll: createLabRoll({ random: () => 0.1, replaceFormulaData, validate }),
  });
  try {
    const controller = await running(id, { rollCheck: undefined, ...(world && { world }) });
    await before(controller);
    await press(actionId);
    for (let turn = 0; turn < 40 && controller.pending; turn += 1) await wait(5);
  } finally {
    Object.assign(globalThis, previous);
  }
}

describe('a press', () => {
  it('states a no-check result and its ledger, keeping focus on the card', async () => {
    const controller = await running('iw-r-longsword');
    await press('stoke');
    assert.ok(Boolean(target.querySelector(CASE('result'))));
    const notice = $('[data-iterative-preview-last="result"]');
    assert.equal(notice.getAttribute('role'), 'status');
    assert.match(notice.textContent, /Session 1 · Stoke the forge/);
    assert.match(notice.textContent, /Stoke the forge rolls no check, so its effects apply/);
    assert.match(notice.querySelector('[data-iterative-ledger]').textContent, /Heat \+25/);
    assert.equal(controller.dryRun.requestCount, 1);
    assert.ok(document.activeElement === openButton('stoke'), 'focus stays on the card');
    await press('stoke');
    assert.ok(
      $('[data-iterative-preview-last="result"]') === notice,
      'one notice serves every press'
    );
    assert.match(notice.textContent, /Session 2 · Stoke the forge/);
  });

  it('takes a chosen outcome in Choose mode', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    assert.ok(Boolean(target.querySelector(CASE('choose'))));
    const notice = $('[data-iterative-preview-last="result"]');
    assert.match(notice.textContent, /Success, counts as success\./);
    assert.match(notice.textContent, /Outcome chosen: Success/);
    assert.equal(
      $('[data-iterative-preview-counter="shape"]').children[1].textContent.trim(),
      '10'
    );
  });

  it('rolls the check through the runner, stating its evidence', async () => {
    await pressRolled('iw-r-longsword', 'hammer');
    assert.ok(Boolean(target.querySelector(CASE('rolled'))));
    const rows = $('[data-iterative-preview-check="rolled"] [data-check-evidence-rows]');
    assert.match(rows.textContent, /DC \d+/);
  });

  it('states the difficulty a roll was measured against, resolved as the run resolves it', async () => {
    await pressRolled('iw-r-hinge', 'stoke', { world: ironworks('checkTiered', null) });
    assert.ok(Boolean(target.querySelector(CASE('against'))));
    const against = $('[data-iterative-preview-against]');
    assert.match(against.textContent, /Against DC 16, meet or beat/, 'stoke picks Delicate');
  });

  it('measures a press against its own action’s difficulty, not the recipe Check tier’s', async () => {
    const world = ironworks('checkTiered', null);
    const hinge = world.recipes.find((entry) => entry.id === 'iw-r-hinge');
    hinge.checkTierId = 'rough';
    await pressRolled('iw-r-hinge', 'stoke', { world });
    const against = $('[data-iterative-preview-against]');
    assert.match(
      against.textContent,
      /Against DC 16, meet or beat/,
      'stoke picks Delicate, not Rough'
    );
    assert.doesNotMatch(against.textContent, /DC 8/);
  });

  it('states a refusal, changing nothing', async () => {
    const controller = await running('iw-r-dagger');
    await press('warp');
    assert.ok(Boolean(target.querySelector(CASE('refusal'))));
    const notice = $('[data-iterative-preview-last="refusal"]');
    assert.match(notice.textContent, /Couldn’t take that action/);
    assert.match(notice.textContent, /Fix it in the recipe or the system\./);
    assert.equal(controller.dryRun.requestCount, 0);
    assert.equal(hook('phase'), 'running');
  });

  it('pages six sessions, newest first', async () => {
    await running('iw-r-longsword');
    for (let index = 0; index < 6; index += 1) await press('stoke');
    assert.ok(Boolean(target.querySelector(CASE('sessions'))));
    const table = $('[data-iterative-sessions]');
    assert.equal(table.querySelectorAll(':scope tbody tr').length, 5, 'five a page');
    assert.match(table.querySelector(':scope tbody tr').textContent, /^\s*6/);
    assert.ok(Boolean(table.querySelector('[data-pagination-next]')), 'the pager shows past 5');
  });
});

describe('a pending roll', () => {
  /** A Spear run whose hammer Roll waits on the returned `release`. */
  async function pendingHammer() {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const controller = await running('iw-r-longsword', { rollCheck });
    const button = openButton('hammer');
    button.focus();
    button.click();
    await settle();
    return { controller, button, release: (value) => release(value) };
  }
  const HIT = { check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null };

  it('marks the pressed card busy, keeps its focus, and disables every other control', async () => {
    const { controller, button, release } = await pendingHammer();
    assert.ok(Boolean(target.querySelector(CASE('busy'))));
    assert.equal(button.getAttribute('aria-busy'), 'true');
    assert.equal(button.disabled, false, 'busy, never disabled');
    assert.equal(button.getAttribute('aria-label'), 'Take Hammer, working…');
    assert.match(cardOf('hammer').textContent, /Rolling the check…/);
    assert.ok(document.activeElement === button, 'the pressed card keeps focus');
    assert.equal(openButton('stoke').disabled, true);
    assert.equal($('[data-iterative-preview-restart]').disabled, true);
    assert.equal($('[data-iterative-preview-character]').disabled, true);
    const radios = [...preview().querySelectorAll(':scope [role="radiogroup"] input')];
    assert.ok(
      radios.every((input) => input.disabled),
      'both controls wait'
    );
    release(HIT);
    await settle();
    assert.equal(controller.pending, null);
    assert.equal(openButton('stoke').disabled, false, 'every control re-enables');
    assert.equal(hook('mode'), 'roll');
    assert.ok(Boolean($('[data-iterative-preview-last="result"]')));
  });

  it('drops a reply that lands after the editor closes, taking nothing', async () => {
    const { controller, release } = await pendingHammer();
    unmount(mounted);
    mounted = null;
    release(HIT);
    await settle();
    assert.equal(controller.dryRun.requestCount, 0, 'the closed editor’s run took no press');
    assert.equal(controller.pending, null);
  });

  it('shows a reply that lands while another tab is open on return', async () => {
    const { release } = await pendingHammer();
    await click($('#recipe-tab-overview'), 'Overview');
    release(HIT);
    await settle();
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.ok(Boolean($('[data-iterative-preview-last="result"]')));
    assert.ok(!$('[data-iterative-card-state="busy"]'), 'not busy');
  });

  it('drops a reply when Restart came first, moving nothing', async () => {
    const { controller, release } = await pendingHammer();
    controller.restart();
    await settle();
    const focused = document.activeElement;
    release(HIT);
    await settle();
    assert.equal(hook('phase'), 'ready');
    assert.ok(!$('[data-iterative-preview-last="result"]'), 'the dropped reply drew nothing');
    assert.equal(controller.dryRun.requestCount, 0);
    assert.ok(document.activeElement === focused, 'a dropped reply moves no focus');
  });
});

describe('the ended face', () => {
  it('ends a step in success, offers Next and focuses it', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.ok(Boolean(target.querySelector(CASE('step-done'))));
    const end = $('[data-iterative-preview-end="success"]');
    assert.equal(end.getAttribute('tabindex'), '-1');
    assert.match(end.textContent, /Step 1 succeeded/);
    assert.match(end.textContent, /Success rule met: Shape ≥ 20\. The session that ended it/);
    assert.match(preview().textContent, /Nothing is produced\. Step 2 is next\./);
    assert.ok(!$('[data-iterative-preview-rest]'), 'a step with no rest states none');
    const next = $('[data-iterative-preview-next]');
    assert.equal(next.textContent.trim(), 'Start step 2');
    assert.ok(document.activeElement === next, 'focus on Next');
    assert.equal(target.querySelectorAll('.fabricate-button.is-primary').length, 1, 'one primary');
    assertLabelsHeld();
    await click(next, 'Next');
    assert.ok(Boolean(target.querySelector(CASE('next-ready'))));
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
    assert.equal(
      $('[data-iterative-preview-counter="shape"]').children[1].textContent.trim(),
      '20'
    );
  });

  it('states the rest that would follow a success, its name as authored, and never waits', async () => {
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewRest') });
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.ok(Boolean(target.querySelector(CASE('rest-end'))));
    const notice = $('[data-iterative-preview-end="success"] [data-iterative-preview-rest]');
    assert.ok(notice.classList.contains('is-success'), 'the success End carries the rest');
    assert.match(
      notice.textContent,
      /Success rule met: Shape ≥ 20\. The session that ended it: .+\. Then it rests 1 day \(Tempering\) before the result is ready\./
    );
    const next = $('[data-iterative-preview-next]');
    assert.ok(document.activeElement === next, 'Next is offered at once: the dry run never waits');
    await click(next, 'Next');
    assert.equal(hook('step'), '1');
  });

  it('finishes the recipe, listing what it produced, and focuses the end', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    await click($('[data-iterative-preview-next]'), 'Next');
    await click($('[data-iterative-preview-start]'), 'Start');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.ok(Boolean(target.querySelector(CASE('finished'))));
    const end = $('[data-iterative-preview-end="success"]');
    assert.ok(document.activeElement === end, 'no Next, so focus on the end');
    assert.match(preview().textContent, /Produces Fine edge:/);
    const items = $('[data-iterative-preview-end-items]').querySelectorAll(
      ':scope [data-list-row]'
    );
    assert.deepEqual(
      [...items].map((row) => row.querySelector('.fabricate-list-row-name').textContent.trim()),
      ['1× Longsword', 'The crafter chooses one of…', 'gp']
    );
    assert.match(preview().textContent, /The recipe is complete\./);
    const produced = $('[data-iterative-preview-produced]');
    assert.match(produced.textContent, /Produced so far/);
    const rows = [...produced.querySelectorAll('[data-list-row]')].map((row) =>
      row.textContent.replaceAll(/\s+/g, ' ').trim()
    );
    assert.equal(rows.length, 3);
    assert.match(rows[0], /^1× Longsword Step 2$/);
    assert.match(rows[1], /The crafter chooses one of… .*1× Blade blank · 2× Iron bar · Step 2/);
    assert.match(rows[2], /15/);
    assert.ok(!$('[data-iterative-preview-next]'));
  });

  it('draws a result-macro line after the end items, runs no macro, and none while the feature is off', async () => {
    const executed = [];
    const previous = globalThis.fromUuid;
    Reflect.set(globalThis, 'fromUuid', async () => ({
      name: 'Quality from counters',
      execute: (...args) => {
        executed.push(args);
      },
    }));
    try {
      for (const [state, expected] of [
        ['previewMacro', 1],
        ['previewMacroOff', 0],
      ]) {
        await running('iw-r-longsword', { world: ironworks('workpiece', state) });
        await press(...HAMMER_HIT);
        await press(...HAMMER_HIT);
        await click($('[data-iterative-preview-next]'), 'Next');
        await click($('[data-iterative-preview-start]'), 'Start');
        await press(...HAMMER_HIT);
        await press(...HAMMER_HIT);
        await wait(0);
        const lines = preview().querySelectorAll(
          ':scope [data-iterative-preview-end-items] ~ [data-iterative-preview-macro-line]'
        );
        assert.equal(lines.length, expected, state);
        if (expected) {
          assert.match(
            lines[0].textContent.trim(),
            /^Quality from counters runs on Longsword and Blade blank with Shape 40, .*Qzx-Hidden-Fit 7731\./
          );
          assert.equal(lines[0].textContent.includes('Macro.lab'), false, 'no raw uuid');
        }
        unmount(mounted);
        mounted = null;
        target.remove();
      }
      assert.deepEqual(executed, [], 'the dry run executed no macro');
    } finally {
      Reflect.set(globalThis, 'fromUuid', previous);
    }
  });

  it('fails a step, stating the rule and the finish line', async () => {
    await running('iw-r-dagger');
    for (let index = 0; index < 3; index += 1) await press(...HAMMER_MISS);
    assert.ok(Boolean(target.querySelector(CASE('failed'))));
    const end = $('[data-iterative-preview-end="failure"]');
    assert.match(end.textContent, /Crafting failed/);
    assert.match(end.textContent, /Failure rule met: Integrity ≤ 0/);
    assert.match(preview().textContent, /Crafting failed\. Restart to try again\./);
    assert.match($('[data-iterative-preview-produced]').textContent, /1× Slag/);
    assert.match($('[data-iterative-preview-end-items]').textContent, /1× Slag/);
    assert.ok(document.activeElement === end, 'focus on the end');
  });
});

describe('focus after a press that stays on the running face', () => {
  /** A held Longsword Hammer press: its `rollCheck` waits on the returned `release`. */
  async function held() {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const controller = await running('iw-r-longsword', { rollCheck });
    const button = openButton('hammer');
    button.focus();
    button.click();
    await settle();
    return { controller, button, release: (value) => release(value) };
  }
  const HIT = { check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null };

  it('moves focus to the first enabled card when the press disabled the pressed one', async () => {
    await running('iw-r-longsword');
    await press('stoke');
    await press('stoke');
    assert.equal(cardOf('planish').getAttribute('data-iterative-card-state'), 'ready');
    await press('planish', 'success');
    assert.equal(hook('phase'), 'running');
    assert.equal(cardOf('planish').getAttribute('data-iterative-card-state'), 'disabled');
    assert.ok(document.activeElement === openButton('hammer'), 'focus left the disabled card');
  });

  it('restores focus to the first enabled card when a landed reply finds it lost', async () => {
    const { button, release } = await held();
    button.blur();
    assert.ok(document.activeElement === document.body, 'focus is nowhere');
    release(HIT);
    await settle();
    assert.ok(document.activeElement === openButton('hammer'), 'focus came back to a card');
  });

  it('leaves focus on a control outside the Preview when a reply lands', async () => {
    const { release } = await held();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    release(HIT);
    await settle();
    const stayed = document.activeElement === outside;
    outside.remove();
    assert.ok(stayed, 'a landed reply never takes focus from a control the GM moved to');
  });
});

describe('the mode and the busy card', () => {
  it('keeps the mode at Roll without a usable check, whatever the controller holds', async () => {
    const { controller } = countedController();
    controller.chooseMode('choose');
    await openPreview('iw-r-rivet', {
      controller,
      world: ironworks('workpiece', 'previewNoCheck'),
    });
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('mode'), 'roll');
  });

  it('starts each dry run on Roll, so Restart drops Choose', async () => {
    const { controller } = countedController();
    controller.chooseMode('choose');
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('mode'), 'roll', 'a new dry run');
    await segment('data-iterative-preview-mode-option', 'choose');
    assert.equal(hook('mode'), 'choose');
    await click($('[data-iterative-preview-restart]'), 'Restart');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('mode'), 'roll', 'Restart resets it');
  });

  it('refuses a second press of the busy card, and keeps the first', async () => {
    let calls = 0;
    let release;
    const rollCheck = () => {
      calls += 1;
      return new Promise((resolve) => {
        release = resolve;
      });
    };
    const controller = await running('iw-r-longsword', { rollCheck });
    const button = openButton('hammer');
    button.focus();
    button.click();
    await settle();
    button.click();
    await settle();
    assert.equal(calls, 1, 'one roll in flight');
    release({ check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null });
    await settle();
    assert.equal(controller.dryRun.requestCount, 1, 'one press taken');
    assert.match($('[data-iterative-preview-last="result"]').textContent, /Session 1 ·/);
  });

  it('reads any unknown mode as Roll', async () => {
    const { controller } = countedController();
    controller.chooseMode('choose');
    assert.equal(controller.mode, 'choose');
    controller.chooseMode('bogus');
    assert.equal(controller.mode, 'roll');
  });
});

describe('Produced, Actions taken and the end on every face', () => {
  const rowsOf = () => $('[data-iterative-sessions]').getAttribute('data-iterative-rows');
  const heading = () => $('[data-iterative-sessions]').textContent;

  it('keeps Produced and Actions taken on the running face and the ended one', async () => {
    await running('iw-r-longsword');
    assert.match(
      $('[data-iterative-preview-produced]').textContent,
      /Produced so far\s*Nothing yet\./
    );
    assert.match(heading(), /Actions taken[\s\S]*No actions taken yet\./);
    assert.doesNotMatch(heading(), /Choose an action/, 'the Preview’s own empty line');
    await press('stoke');
    assert.equal(rowsOf(), '1');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.equal(hook('phase'), 'ended');
    assert.equal(rowsOf(), '3', 'the ended step keeps its attempts');
    assert.match(heading(), /Actions taken/);
    assert.match($('[data-iterative-preview-produced]').textContent, /Produced so far/);
  });

  it('states the earlier attempts a long step has folded away', async () => {
    const controller = await running('iw-r-longsword');
    await press('stoke');
    const { dryRun } = controller;
    controller.dryRun = { ...dryRun, state: { ...dryRun.state, compacted: { attempts: 7 } } };
    await settle();
    assert.match($('[data-iterative-sessions]').textContent, /Attempts.EarlierMany/);
  });

  it('lists the finished recipe’s currency with its amount, in the end card as in Produced', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    await click($('[data-iterative-preview-next]'), 'Next');
    await click($('[data-iterative-preview-start]'), 'Start');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    const rows = [...$('[data-iterative-preview-end-items]').querySelectorAll('[data-list-row]')];
    assert.match(rows.at(-1).textContent, /15/, 'the purse’s amount');
    assert.match(rows.at(-1).textContent, /gp/);
  });

  it('draws a card’s effect line, and a Result’s tone and icon from its check', async () => {
    await running('iw-r-longsword');
    assert.equal(
      cardOf('stoke').querySelector('.workpiece-action-effect').textContent.trim(),
      'Heat +25, Integrity −1'
    );
    const read = () => {
      const notice = $('[data-iterative-preview-last="result"]');
      return [
        notice.getAttribute('data-notice-tone'),
        [...notice.querySelector(':scope > i').classList],
      ];
    };
    await press('stoke');
    let [tone, icon] = read();
    assert.equal(tone, 'info');
    assert.ok(icon.includes('fa-hand-back-fist'), 'a no-check press');
    await press(...HAMMER_HIT);
    [tone, icon] = read();
    assert.equal(tone, 'success');
    assert.ok(icon.includes('fa-dice-d20'), 'a checked press');
    await press(...HAMMER_MISS);
    [tone, icon] = read();
    assert.equal(tone, 'warning');
    assert.ok(icon.includes('fa-dice-d20'));
  });

  it('draws the end Notice’s tone and icon from how the step ended', async () => {
    const read = (kind) => {
      const notice = $(`[data-iterative-preview-end="${kind}"] .fab-notice`);
      return [
        notice.getAttribute('data-notice-tone'),
        [...notice.querySelector(':scope > i').classList],
      ];
    };
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    const [wonTone, wonIcon] = read('success');
    assert.equal(wonTone, 'success');
    assert.ok(wonIcon.includes('fa-flag-checkered'));
    unmount(mounted);
    target.remove();
    await running('iw-r-dagger');
    for (let index = 0; index < 3; index += 1) await press(...HAMMER_MISS);
    const [lostTone, lostIcon] = read('failure');
    assert.equal(lostTone, 'danger');
    assert.ok(lostIcon.includes('fa-heart-crack'));
  });

  it('draws each end row and each Produced row with its art or glyph, members and amount', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    await click($('[data-iterative-preview-next]'), 'Next');
    await click($('[data-iterative-preview-start]'), 'Start');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    const medallion = (row) => {
      const node = row.querySelector('[data-medallion]');
      return [node.getAttribute('data-medallion'), node.querySelector('img, i')];
    };
    for (const list of [
      '[data-iterative-preview-end-items]',
      '[data-iterative-preview-produced]',
    ]) {
      const rows = [...$(list).querySelectorAll('[data-list-row]')];
      assert.equal(rows.length, 3, list);
      const [component, choice, purse] = rows.map(medallion);
      assert.equal(component[0], 'image', list);
      assert.match(component[1].getAttribute('src'), /sword/, list);
      assert.equal(choice[0], 'glyph', list);
      assert.ok(choice[1].classList.contains('fa-layer-group'), list);
      assert.match(rows[1].textContent, /1× Blade blank · 2× Iron bar/, list);
      assert.ok(purse[1].classList.contains('fa-coins'), list);
      assert.match(
        rows[2].querySelector('.fabricate-list-row-quantity').textContent,
        /15 gp/,
        list
      );
    }
  });

  it('leaves focus on the character picker after a character change', async () => {
    await openPreview('iw-r-longsword');
    await chooseCharacter('no-actor');
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 20);
    assert.ok(document.activeElement === $('[data-iterative-preview-character]'));
  });

  it('declares both focus targets for keyboard focus, and the ended one focusable', async () => {
    await running('iw-r-dagger');
    for (let index = 0; index < 3; index += 1) await press(...HAMMER_MISS);
    const end = $('[data-iterative-preview-end="failure"]');
    assert.equal(end.getAttribute('tabindex'), '-1');
    assert.equal(end.getAttribute('data-keyboard-focus'), 'true');
  });

  it('pages from the first page again after Restart, as a new run’s sessions do', async () => {
    await running('iw-r-longsword');
    for (let index = 0; index < 6; index += 1) await press('stoke');
    await click($('[data-pagination-next]'), 'the pager’s next page');
    assert.equal($('[data-iterative-sessions]').querySelectorAll(':scope tbody tr').length, 1);
    await click($('[data-iterative-preview-restart]'), 'Restart');
    await click($('[data-iterative-preview-start]'), 'Start');
    for (let index = 0; index < 6; index += 1) await press('stoke');
    assert.equal(
      $('[data-iterative-sessions]').querySelectorAll(':scope tbody tr').length,
      5,
      'the first page of the new run'
    );
  });
});

describe('a refused Start, the busy card and the pager’s reset', () => {
  it('moves focus to Start after a refused start, whatever held it', async () => {
    await openPreview('iw-r-rivet');
    await chooseCharacter('no-actor');
    document.activeElement?.blur?.();
    assert.ok(document.activeElement === document.body, 'focus is nowhere');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(Boolean($('[data-iterative-preview-last="refusal"]')), 'the start was refused');
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
  });

  it('marks only the pressed card busy, whichever card it is', async () => {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    await running('iw-r-longsword', { rollCheck });
    await press('stoke');
    await press('stoke');
    const planish = openButton('planish');
    planish.focus();
    planish.click();
    await settle();
    const state = (id) => cardOf(id).getAttribute('data-iterative-card-state');
    assert.deepEqual(
      [state('planish'), state('hammer'), state('stoke')],
      ['busy', 'disabled', 'disabled']
    );
    release({ check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null });
    await settle();
  });

  it('clears the announcement as a reset starts, so the next one is read again', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    controller.announce('Simulation restarted.');
    assert.equal(controller.announcement, 'Simulation restarted.');
    controller.restart();
    assert.equal(controller.announcement, '', 'cleared before the next announcement');
    controller.announce(null);
    assert.equal(controller.announcement, '');
  });

  it('pages from the first page again on the next step', async () => {
    await running('iw-r-longsword');
    for (let index = 0; index < 4; index += 1) await press('stoke');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.equal(hook('phase'), 'ended');
    assert.equal($('[data-iterative-sessions]').getAttribute('data-iterative-rows'), '6');
    await click($('[data-pagination-next]'), 'the pager’s next page');
    assert.equal($('[data-iterative-sessions]').querySelectorAll(':scope tbody tr').length, 1);
    await click($('[data-iterative-preview-next]'), 'Next');
    await click($('[data-iterative-preview-start]'), 'Start');
    for (let index = 0; index < 6; index += 1) await press('grind');
    assert.equal($('[data-iterative-sessions]').getAttribute('data-iterative-rows'), '6');
    assert.equal(
      $('[data-iterative-sessions]').querySelectorAll(':scope tbody tr').length,
      5,
      'the first page of the new step'
    );
  });
});

describe('a card’s effect tooltip and long names', () => {
  it('holds the card’s description while Foundry’s tooltip rewrites it', async () => {
    await running('iw-r-longsword');
    const hammer = openButton('hammer');
    const ids = hammer.getAttribute('aria-describedby');
    assert.ok(ids && ids !== 'tooltip');
    const tooltip = { element: null, activate() {}, deactivate() {} };
    globalThis.game.tooltip = tooltip;
    try {
      tooltip.element = hammer;
      hammer.setAttribute('aria-describedby', 'tooltip');
      await settle();
      assert.equal(hammer.getAttribute('aria-describedby'), `tooltip ${ids}`, 'kept while open');
      tooltip.element = null;
      hammer.removeAttribute('aria-describedby');
      await settle();
      assert.equal(hammer.getAttribute('aria-describedby'), ids, 'restored once it closes');
    } finally {
      delete globalThis.game.tooltip;
    }
  });

  it('opens the effect detail on keyboard focus, with the card’s tooltip class', async () => {
    await running('iw-r-longsword');
    const shown = [];
    globalThis.game.tooltip = {
      element: null,
      activate: (element, options) => {
        shown.push([element, options]);
      },
      deactivate() {},
    };
    try {
      const hammer = openButton('hammer');
      const matches = hammer.matches.bind(hammer);
      hammer.matches = (selector) => selector === ':focus-visible' || matches(selector);
      hammer.dispatchEvent(new FocusEvent('focus'));
      await settle();
      assert.equal(shown.length, 1, 'one tooltip opened');
      const [element, options] = shown[0];
      assert.ok(element === hammer);
      assert.deepEqual(options, {
        text: hammer.getAttribute('data-tooltip-text'),
        cssClass: 'workpiece-action-tooltip',
      });
    } finally {
      delete globalThis.game.tooltip;
    }
  });

  it('names the 60-character action in full on its card', async () => {
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewLongNames') });
    assert.ok(Boolean(target.querySelector(CASE('long-names'))));
    assert.equal(
      openButton('longName').getAttribute('aria-label'),
      'Take Draw the tang out long and true across the horn of the anvil'
    );
    assertLabelsHeld();
  });

  it('leaves focus outside the Preview when a step-ending reply lands', async () => {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    await running('iw-r-longsword', { rollCheck });
    await press(...HAMMER_HIT);
    await segment('data-iterative-preview-mode-option', 'roll');
    const button = openButton('hammer');
    button.focus();
    button.click();
    await settle();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    release({ check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null });
    await settle();
    const stayed = document.activeElement === outside;
    outside.remove();
    assert.equal(hook('phase'), 'ended', 'the reply ended the step');
    assert.ok(stayed, 'Next does not take focus from a control the GM moved to');
  });
});

describe('Action Materials in the Preview (issue 3070)', () => {
  const NONE =
    'Nothing yet. Materials an action uses are counted here; nothing leaves anyone’s inventory.';
  const used = () => $('[data-iterative-preview-used]');
  const materialRunning = (world = ironworks('materials')) => running('iw-r-longsword', { world });

  it('says nothing is used up yet, after what the step would produce, on the ready face', async () => {
    await openPreview('iw-r-longsword', { world: ironworks('materials') });
    const strip = used();
    assert.equal(strip.getAttribute('aria-label'), 'Used up');
    assert.equal(strip.querySelector('.fabricate-info-strip-label').textContent, 'Used up');
    assert.equal(strip.querySelector('.fabricate-info-strip-value').textContent, NONE);
    const ladder = $('[data-iterative-preview-step-card] [data-outcome-ladder]');
    const follows = ladder.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING;
    assert.ok(follows, 'Used up follows Produces');
  });

  it('states what each card uses, with no picker and no materials note', async () => {
    await materialRunning();
    assert.ok(Boolean(target.querySelector(CASE('materials-cards'))));
    const uses = (id) => cardOf(id).querySelector('[data-iterative-preview-uses]')?.textContent;
    assert.equal(uses('stoke'), 'Uses Coal ×1 or Charcoal ×2');
    assert.equal(uses('normalise'), 'Uses Charcoal ×1');
    assert.ok(!cardOf('hammer').querySelector('[data-iterative-preview-uses]'), 'hammer uses none');
    assert.ok(!preview().querySelector('[data-iterative-material-choice]'), 'no picker');
    assert.equal(cardOf('stoke').getAttribute('data-iterative-card-state'), 'ready');
    assert.notEqual(cardOf('stoke').getAttribute('data-iterative-card-note'), 'materials');
    assert.equal(used().getAttribute('data-iterative-preview-used'), 'none');
  });

  it('totals what two stokes used up, and the last session’s ledger names it, writing nothing', async () => {
    const controller = await materialRunning();
    await press('stoke');
    await press('stoke');
    assert.ok(Boolean(target.querySelector(CASE('used'))));
    assert.equal(used().querySelector('.fabricate-info-strip-value').textContent, 'Coal ×2');
    const ledger = $('[data-iterative-preview-last="result"] [data-iterative-ledger-used]');
    assert.equal(ledger.textContent.trim(), 'Coal ×1');
    assert.equal(controller.dryRun.state.log.length, 2);
  });

  it('skips a currency option while currency is off, as the authority would', async () => {
    const world = ironworks('materials');
    world.system.requirements = { ...world.system.requirements, currency: { enabled: false } };
    const stoke = world.system.iterative.actions.find((entry) => entry.id === 'stoke');
    const coin = { id: 'coin', quantity: 1, match: { type: 'currency', unit: 'gp', amount: 5 } };
    stoke.materials[0].options.unshift(coin);
    await materialRunning(world);
    assert.equal(
      cardOf('stoke').querySelector('[data-iterative-preview-uses]').textContent,
      'Uses 5 Gold or Coal ×1 or Charcoal ×2'
    );
    await press('stoke');
    assert.equal(used().querySelector('.fabricate-info-strip-value').textContent, 'Coal ×1');
  });
});

describe('the cards a step-ending press removes', () => {
  it('blur the removed card without reading a derived of a destroyed effect', async () => {
    const warnings = [];
    const warn = console.warn;
    console.warn = (...args) => {
      warnings.push(args.map(String).join(' '));
    };
    try {
      await running('iw-r-longsword');
      await press(...HAMMER_HIT);
      const hammer = openButton('hammer');
      await press(...HAMMER_HIT);
      assert.ok(!hammer.isConnected, 'the step ended, so its cards are gone');
      // Chromium blurs a focused element as it is removed from the document.
      hammer.dispatchEvent(new Event('blur'));
    } finally {
      console.warn = warn;
    }
    assert.deepEqual(
      warnings.filter((entry) => entry.includes('derived_inert')),
      []
    );
  });
});

describe('the active statuses and every session then (issue 3089)', () => {
  const statusWorld = () => ironworks('workpiece', 'previewStatuses');
  const row = () => $('[data-iterative-preview-step-card] [data-iterative-statuses]');
  const chipIds = () =>
    [...row().querySelectorAll('[data-iterative-status-chip]')].map((chip) =>
      chip.getAttribute('data-iterative-status-chip')
    );

  it('draws no statuses row when the library has none', async () => {
    await running('iw-r-longsword');
    assert.ok(Boolean($('[data-iterative-preview-step-card] table')), 'the counters are drawn');
    assert.ok(!row(), 'with no statuses row');
  });

  it('draws the row directly under the Counters table, "None active" before the first press', async () => {
    await openPreview('iw-r-longsword', { world: statusWorld() });
    const table = $('[data-iterative-preview-step-card] table');
    assert.ok(Boolean(row()), 'the row is drawn on the ready face');
    assert.ok(!table.contains(row()), 'outside the table');
    assert.ok(row().previousElementSibling.contains(table), 'directly under it');
    assert.equal(row().getAttribute('data-iterative-statuses-empty'), '');
    assert.match(row().textContent, /None active/);
  });

  it('reads each status a press applies, and THEN in the ledger and the sessions', async () => {
    await running('iw-r-longsword', { world: statusWorld() });
    await press('stoke');
    assert.ok(Boolean(target.querySelector(CASE('every-session'))));
    assert.deepEqual(chipIds(), ['roaring']);
    assert.match(row().textContent, /Roaring · 2 sessions left/);
    const after = $('[data-iterative-preview-last="result"] [data-iterative-ledger-then]');
    assert.ok(Boolean(after), 'the latest press reads THEN');
    assert.match(after.textContent, /Heat −3/);
    const marked = [...preview().querySelectorAll('[data-iterative-session-then]')];
    assert.equal(marked.length, 1);
    assert.match(marked[0].textContent, /· then Heat −3/);
    await press('stoke');
    assert.ok(Boolean(target.querySelector(CASE('statuses'))));
  });
});

describe('the circumstance picker, its bonus and the log (issue 3090)', () => {
  const circumstanceWorld = () => ironworks('workpiece', 'previewCircumstances');
  const trigger = () =>
    $('[data-iterative-preview-step-card] [data-iterative-preview-circumstance]');
  const ledger = () => $('[data-iterative-preview-last="result"] [data-iterative-ledger]');

  /** Opens the head's picker and picks `id`. */
  async function pick(id) {
    await click(trigger(), 'the circumstance trigger');
    await click(document.querySelector(`[data-popover-option="${id}"]`), `the ${id} option`);
  }

  /** A Longsword run in circumstances whose hammer rolls 14 and whose `plans` records each roll. */
  async function circumstanceRun() {
    const plans = [];
    const rollCheck = async (plan) => {
      plans.push(plan);
      return {
        check: { success: true, outcomeId: 'success', value: 14, circumstanceBonus: 0 },
        checkResult: { mode: 'rolled', raw: null },
      };
    };
    const controller = await running('iw-r-longsword', { world: circumstanceWorld(), rollCheck });
    return { controller, plans };
  }

  it('draws the picker in the head only while running with circumstances on', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { world: circumstanceWorld(), controller });
    assert.ok(!trigger(), 'no picker on the ready face');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(Boolean(target.querySelector(CASE('circumstance'))));
    assert.ok(Boolean(trigger().closest('.fab-card-trailing')), 'in the step card’s head');
    assert.match(trigger().closest('.fab-card-trailing').textContent, /Circumstance/);
    assert.match(trigger().textContent, /Normal/, 'the start circumstance is in force');
    unmount(mounted);
    target.remove();
    await running('iw-r-longsword');
    assert.ok(!trigger(), 'a library without circumstances draws none');
  });

  it('offers each circumstance with its description, and sets the next session to the pick', async () => {
    const { controller } = await circumstanceRun();
    await click(trigger(), 'the circumstance trigger');
    const option = document.querySelector('[data-popover-option="poor"]');
    assert.match(option.textContent, /The coal is wet\./, 'the description is the hint');
    await click(option, 'the poor option');
    assert.equal(controller.dryRun.state.circumstanceId, 'poor');
    assert.match(trigger().textContent, /Poor/);
    await press('stoke');
    assert.equal(controller.dryRun.state.log.at(-1).circumstance.id, 'poor', 'worked in the pick');
  });

  it('states Good’s bonus in the ledger of a check rolled in a Good session', async () => {
    const { plans } = await circumstanceRun();
    await pick('good');
    await press('hammer');
    assert.ok(Boolean(target.querySelector(CASE('circumstance-bonus'))));
    assert.match(plans[0].formula, /\+ 2\[Circumstance\]$/, 'the roll carries the bonus');
    assert.match(ledger().textContent, /Success · 12 \+ 2 Good = 14/);
  });

  it('re-derives the plan after a later pick, so the roll states Poor’s bonus, not Good’s', async () => {
    const { plans } = await circumstanceRun();
    await pick('good');
    await pick('poor');
    await press('hammer');
    assert.match(plans[0].formula, /- 2\[Circumstance\]$/);
    assert.match(ledger().textContent, /Success · 16 − 2 Poor = 14/);
    assert.doesNotMatch(ledger().textContent, /Good/);
  });

  it('states no bonus for a chosen tier, which stands at its band value', async () => {
    const { controller } = await circumstanceRun();
    await pick('good');
    await press('hammer', 'success');
    assert.ok(!ledger().querySelector('[data-iterative-ledger-bonus]'), 'no bonus chip');
    assert.equal(controller.dryRun.state.log.at(-1).circumstance.checkBonus, 0);
  });

  it('rolls the bonus through the real runner', async () => {
    await pressRolled('iw-r-longsword', 'hammer', {
      world: circumstanceWorld(),
      before: () => pick('good'),
    });
    const bonus = ledger().querySelector('[data-iterative-ledger-bonus]');
    assert.ok(Boolean(bonus), 'the ledger states the bonus');
    assert.match(ledger().textContent, /\+ 2 Good =/);
  });

  it('disables the picker while a roll is pending, and the controller refuses a pick', async () => {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const controller = await running('iw-r-longsword', { world: circumstanceWorld(), rollCheck });
    await click(openButton('hammer'), 'the hammer card');
    assert.equal(trigger().disabled, true);
    controller.chooseCircumstance('poor');
    assert.equal(controller.dryRun.state.circumstanceId, 'normal');
    release({ check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null });
    await settle();
    assert.equal(trigger().disabled, false);
  });

  it('names each session’s circumstance in the log', async () => {
    await running('iw-r-longsword', { world: circumstanceWorld() });
    await press('stoke');
    await press('stoke');
    assert.ok(Boolean(target.querySelector(CASE('circumstance-log'))));
    const named = [...preview().querySelectorAll('[data-iterative-session-circumstance]')];
    assert.equal(named.length, 2);
    assert.deepEqual(
      named.map((span) => span.getAttribute('data-iterative-session-circumstance')),
      ['normal', 'normal']
    );
  });
});

/** A pf2e-shaped roll-data root: its rank is a prototype getter, so a structured clone drops it. */
class GuildRoot {
  get system() {
    return { skills: { crafting: { rank: 2 } } };
  }
}
const STEADY_HAND = Object.freeze({
  id: 'steady',
  name: 'Steady hand',
  path: 'abilities.str.mod',
  op: 'gte',
  value: 4,
});
const GUILD = Object.freeze({
  id: 'guild',
  name: 'Guild crafter',
  path: 'actor.system.skills.crafting.rank',
  op: 'gte',
  value: 1,
});
const PREREQUISITES = Object.freeze([STEADY_HAND, GUILD]);
/** The shipped string for `key`, its `{name}` slots filled from `data`. */
const localizeShipped = (key, data = {}) =>
  shippedString(key).replaceAll(/\{(\w+)\}/gu, (slot, name) => String(data[name] ?? slot));
const GUILD_ACTOR = Object.freeze({
  id: 'pc-guild',
  name: 'Guild',
  getRollData: () => ({ abilities: { str: { mod: 2 } }, actor: new GuildRoot() }),
});

describe('the requirements (issue 3088, D-9)', () => {
  const SETUP = 'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewSetupCard.svelte';
  const SETUP_MODEL = 'src/ui/svelte/apps/manager/recipe/iterative/preview/previewSetupModel.js';
  const multi = () => ({ ...forgeSystem(), features: { multiStepRecipes: true } });

  /** Forge terms whose two steps end at 2 heat and whose recipe requires `ids`. */
  async function requiringTerms(ids) {
    const { dryRunTerms } = await managerModule(DRY_RUN);
    const json = forgeRecipe({ steps: 2 }).toJSON();
    json.iterative.prerequisiteIds = ids;
    for (const step of json.steps)
      step.iterative.success = [{ source: 'counter', counterId: 'heat', op: '>=', value: 2 }];
    return dryRunTerms(json, multi());
  }

  /** A controller synced on the requiring recipe for `actor`, with the live union. */
  async function synced(actor = GUILD_ACTOR, ids = ['steady', 'guild']) {
    const { controller } = countedController();
    const terms = await requiringTerms(ids);
    const sync = (who) =>
      controller.sync({
        recipeId: 'forge-recipe',
        actorId: who.id,
        actor: who,
        terms,
        prerequisites: PREREQUISITES,
        system: multi(),
        draft: terms.recipe,
      });
    sync(actor);
    return { controller, sync, terms };
  }

  it('refuses step 1’s start while unmet, judged on live roll data, and starts once treated', async () => {
    const { controller } = await synced();
    assert.equal(controller.start(), true, 'Start is refused');
    assert.deepEqual(controller.dryRun.last.refusal.detail, { prerequisiteIds: ['steady'] });
    controller.treatAsMet('guild', true);
    assert.deepEqual(controller.dryRun.treatedAsMet, [], 'a met requirement cannot be treated');
    controller.treatAsMet('steady', true);
    assert.equal(controller.start(), false);
    assert.equal(controller.dryRun.phase, 'running');
  });

  it('drops an override at a character change, a terms change and Restart', async () => {
    const { controller, sync, terms } = await synced();
    controller.treatAsMet('steady', true);
    sync({ ...GUILD_ACTOR, id: 'pc-other' });
    assert.deepEqual(controller.dryRun.treatedAsMet, [], 'a character change');
    controller.treatAsMet('steady', true);
    controller.sync({
      recipeId: 'forge-recipe',
      actorId: 'pc-other',
      actor: GUILD_ACTOR,
      terms: { ...terms, recipe: { ...terms.recipe, name: 'Renamed' } },
      prerequisites: PREREQUISITES,
    });
    assert.deepEqual(controller.dryRun.treatedAsMet, [], 'a terms change');
    controller.treatAsMet('steady', true);
    controller.restart();
    assert.deepEqual(controller.dryRun.treatedAsMet, [], 'Restart');
  });

  it('never blocks step 2’s start on an unmet requirement', async () => {
    const { controller } = await synced();
    controller.treatAsMet('steady', true);
    controller.start();
    for (let n = 0; controller.dryRun.phase === 'running' && n < 10; n += 1) {
      await controller.press('stoke');
    }
    assert.equal(controller.dryRun.ended?.kind, 'success', 'the premise: step 1 succeeded');
    controller.next();
    controller.dryRun = { ...controller.dryRun, treatedAsMet: [] };
    assert.equal(controller.start(), false, 'step 2 starts');
    assert.equal(controller.dryRun.phase, 'running');
  });

  describe('the controller’s gate', () => {
    const syncOf = (controller, terms, extra) => () =>
      controller.sync({
        recipeId: 'forge-recipe',
        actorId: GUILD_ACTOR.id,
        actor: GUILD_ACTOR,
        terms,
        ...extra,
      });

    it('keeps the dry run across syncs that hand it the same references', async () => {
      const { controller } = countedController();
      const terms = await requiringTerms(['steady', 'guild']);
      const sync = syncOf(controller, terms, {
        prerequisites: PREREQUISITES,
        system: multi(),
        draft: terms.recipe,
      });
      sync();
      const first = controller.dryRun;
      sync();
      assert.ok(controller.dryRun === first, 'an unchanged sync keeps the dry run');
    });

    it('keeps the dry run one sync after a reset, too', async () => {
      const { controller } = countedController();
      const terms = await requiringTerms(['steady', 'guild']);
      const extra = { prerequisites: PREREQUISITES, system: multi(), draft: terms.recipe };
      syncOf(controller, terms, extra)();
      const reset = controller.sync({
        recipeId: 'forge-recipe',
        actorId: 'pc-other',
        actor: GUILD_ACTOR,
        terms,
        ...extra,
      });
      assert.equal(reset, 'actor');
      assert.deepEqual(controller.dryRun.gate.prerequisites, PREREQUISITES, 'a reset carries it');
      const after = controller.dryRun;
      controller.sync({
        recipeId: 'forge-recipe',
        actorId: 'pc-other',
        actor: GUILD_ACTOR,
        terms,
        ...extra,
      });
      assert.ok(controller.dryRun === after, 'the sync after a reset keeps the dry run');
    });

    it('gives a new dry run carrying the new gate when a reference changes', async () => {
      const { controller } = countedController();
      const terms = await requiringTerms(['steady', 'guild']);
      const extra = { prerequisites: PREREQUISITES, system: multi(), draft: terms.recipe };
      syncOf(controller, terms, extra)();
      const first = controller.dryRun;
      const union = [...PREREQUISITES];
      syncOf(controller, terms, { ...extra, prerequisites: union })();
      assert.ok(controller.dryRun !== first, 'a changed union makes a new dry run');
      assert.deepEqual(controller.dryRun.gate.prerequisites, union);
    });

    it('judges a union a later sync supplies, for Start and for Treat as met', async () => {
      const { controller } = countedController();
      const terms = await requiringTerms(['steady', 'guild']);
      assert.equal(
        syncOf(controller, terms, { system: multi(), draft: terms.recipe })(),
        'created'
      );
      const sync = syncOf(controller, terms, {
        prerequisites: PREREQUISITES,
        system: multi(),
        draft: terms.recipe,
      });
      assert.equal(sync(), null, 'supplying the union resets nothing');
      assert.equal(controller.start(), true, 'Start is refused on the union');
      assert.deepEqual(controller.dryRun.last.refusal.detail, { prerequisiteIds: ['steady'] });
      controller.treatAsMet('steady', true);
      assert.deepEqual(controller.dryRun.treatedAsMet, ['steady']);
    });
  });

  /** The Setup card mounted alone over `requirements`, recording each toggle press. */
  async function mountSetup(prerequisites, extra = {}) {
    const Setup = await managerComponent(SETUP);
    const pressed = [];
    target = document.createElement('div');
    target.className = 'fabricate-manager';
    document.body.appendChild(target);
    mounted = mount(Setup, {
      target,
      context: new Map([[Symbol.for('fabricate.appTooltips'), foundryTooltips]]),
      props: {
        prerequisites,
        text: (key, fallback) => fallback ?? key,
        onTreatAsMet: (id, on) => {
          pressed.push([id, on]);
        },
        ...extra,
      },
    });
    await settle();
    return pressed;
  }

  async function prerequisitesFor(actor) {
    const { createDryRun } = await managerModule(DRY_RUN);
    const { previewPrerequisites } = await managerModule(SETUP_MODEL);
    const terms = await requiringTerms(['steady', 'guild']);
    const gate = { system: null, recipe: null, prerequisites: PREREQUISITES };
    const dryRun = createDryRun({ terms, actor, seed: 1, Twister: null, gate });
    const localize = (key, data) => localizeShipped(key, data);
    return previewPrerequisites({ dryRun, localize });
  }

  const rowOf = (id) => $(`[data-iterative-preview-requirement="${id}"]`);

  it('draws one row per requirement, offering Treat as met only on an unmet one', async () => {
    const pressed = await mountSetup(await prerequisitesFor(GUILD_ACTOR));
    assert.equal(rowOf('steady').getAttribute('data-met'), 'false');
    assert.equal(rowOf('guild').getAttribute('data-met'), 'true', 'judged on live roll data');
    assert.ok(
      !rowOf('guild').querySelector('[data-iterative-preview-treat]'),
      'no toggle when met'
    );
    const toggle = rowOf('steady').querySelector('[data-iterative-preview-treat]');
    assert.ok(Boolean(toggle), 'Treat as met on the unmet row');
    assert.equal(toggle.getAttribute('aria-pressed'), 'false');
    assert.equal(toggle.textContent.trim(), 'Treat as met');
    await click(toggle, 'Treat as met');
    assert.deepEqual(pressed, [['steady', true]]);
  });

  it('reads None with no requirement, and draws nothing with no union', async () => {
    const { createDryRun } = await managerModule(DRY_RUN);
    const { previewPrerequisites } = await managerModule(SETUP_MODEL);
    const terms = await requiringTerms([]);
    const gate = { system: null, recipe: null, prerequisites: PREREQUISITES };
    const gated = createDryRun({ terms, actor: GUILD_ACTOR, seed: 1, Twister: null, gate });
    const localize = (key, data) => localizeShipped(key, data);
    await mountSetup(previewPrerequisites({ dryRun: gated, localize }));
    const none = $('[data-iterative-preview-requirements="none"]');
    assert.equal(none?.textContent.trim(), 'None, so anyone can attempt it.');
    unmount(mounted);
    target.remove();
    const bare = createDryRun({ terms, actor: GUILD_ACTOR, seed: 1, Twister: null });
    assert.equal(previewPrerequisites({ dryRun: bare, localize }), null, 'no gate, no row model');
    await mountSetup(null);
    assert.ok(!$('[data-iterative-preview-requirements]'), 'no row without the live union');
  });
});

describe('the step start’s contributions (issue 3088, D-9)', () => {
  it('reaches the start-rules and Modifier lab cases', async () => {
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewStartRules') });
    assert.ok(Boolean(target.querySelector(CASE('start-rules'))));
    unmount(mounted);
    target.remove();
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewModifier') });
    await press('stoke');
    assert.ok(Boolean(target.querySelector(CASE('modifier'))));
    const ledger = $('[data-iterative-preview-last="result"] [data-iterative-ledger]');
    assert.match(ledger.textContent, /Heat \+26/u, 'Stoke’s 25 heat, and 1 from Bellows');
  });

  it('names the Modifier an attempt applied beside the delta it moved, in the last session', async () => {
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewModifier') });
    await press('stoke');
    const ledger = $('[data-iterative-preview-last="result"] [data-iterative-ledger]');
    const adjusted = ledger.querySelector('[data-iterative-ledger-adjusted]');
    assert.ok(Boolean(adjusted), 'the adjusted delta carries its hook');
    assert.equal(adjusted.getAttribute('data-iterative-ledger-adjusted'), 'heat');
    assert.equal(adjusted.textContent.trim(), 'Heat +26 (Bellows)');
    const named = ledger.textContent.match(/\(Bellows\)/gu) ?? [];
    assert.equal(named.length, 1, 'only the delta Bellows moved names it');
  });

  it('names each counter the start’s consumption moved, until the first press', async () => {
    const world = ironworks();
    const draft = await draftOf(world, 'iw-r-longsword');
    const option = draft.steps[0].ingredientSets[0].ingredientGroups[0].options.find(
      (entry) => entry.match?.type === 'component'
    );
    world.system.iterative.componentRules = [
      {
        componentId: option.match.componentId,
        rules: [{ id: 'warmth', counterId: 'heat', op: 'add', amount: '2', per: 'unit' }],
      },
    ];
    await running('iw-r-longsword', { world });
    const started = $('[data-iterative-preview-started]');
    assert.ok(Boolean(started), 'the Started with line');
    const part = started.querySelector('[data-start-part="heat"]');
    const name = world.system.components.find(
      (entry) => entry.id === option.match.componentId
    ).name;
    assert.ok(part.textContent.endsWith(`(${name} +${2 * option.quantity})`), part.textContent);
    assert.match(started.textContent.trim(), /^Started with Heat \d+ \(.+\)\.$/u);
    const idle = $('[data-iterative-preview-last="idle"]');
    assert.ok(
      started.compareDocumentPosition(idle) & Node.DOCUMENT_POSITION_FOLLOWING,
      'the line comes before the idle line'
    );
    await press('stoke');
    assert.ok(!$('[data-iterative-preview-started]'), 'gone after the first press');
  });
});

describe('the Requirements row through the tab (issue 3088, D-9)', () => {
  const START = '[data-iterative-preview-start]';
  const rowOf = (id) => $(`[data-iterative-preview-requirement="${id}"]`);
  const treatOf = (id) => rowOf(id)?.querySelector('[data-iterative-preview-treat]');
  const requiring = (draft) => {
    draft.iterative = { ...draft.iterative, prerequisiteIds: ['steady', 'guild'] };
  };
  /** Steady hand at 2, which Brenna's strength meets, and Guild crafter, which only Guild is. */
  const LIBRARY = [{ ...STEADY_HAND, value: 2 }, GUILD];
  const GUILD_PC = { ...GUILD_ACTOR, type: 'character', img: '' };

  beforeEach(() => {
    const roster = [BRENNA, GUILD_PC];
    globalThis.game.actors = {
      contents: roster,
      get: (id) => roster.find((entry) => entry.id === id) ?? null,
    };
  });

  const open = (extra = {}) =>
    openPreview('iw-r-longsword', {
      edit: requiring,
      prerequisites: LIBRARY,
      controller: countedController().controller,
      ...extra,
    });

  it('reads None with no requirement', async () => {
    await openPreview('iw-r-longsword', { prerequisites: LIBRARY });
    const none = $('[data-iterative-preview-requirements="none"]');
    assert.equal(none?.textContent.trim(), 'None, so anyone can attempt it.');
    assert.ok(Boolean(target.querySelector(CASE('requirements-none'))));
  });

  it('judges each row on the character’s live roll data, offering Treat as met only when unmet', async () => {
    await open();
    assert.equal(rowOf('steady').getAttribute('data-met'), 'true');
    assert.ok(!treatOf('steady'), 'no toggle on a met requirement');
    assert.equal(rowOf('guild').getAttribute('data-met'), 'false');
    assert.equal(treatOf('guild').getAttribute('aria-pressed'), 'false');
    assert.ok(Boolean(target.querySelector(CASE('requirements'))));
  });

  it('blocks step 1’s Start while unmet, and starts once treated as met', async () => {
    await open();
    assert.equal($(START).getAttribute('aria-disabled'), 'true');
    const note = $('[data-iterative-preview-start-note]');
    assert.equal(note.getAttribute('data-iterative-preview-start-note'), 'blocked');
    assert.equal(
      note.textContent.trim(),
      'Brenna doesn’t meet this recipe’s requirements. Turn on Treat as met in Setup to simulate it anyway.'
    );
    assert.ok(Boolean(target.querySelector(CASE('requirements-start-blocked'))));
    await click($(START), 'the blocked Start');
    assert.equal(hook('phase'), 'ready', 'a blocked Start starts nothing');
    await click(treatOf('guild'), 'Treat as met');
    assert.equal(treatOf('guild').getAttribute('aria-pressed'), 'true');
    assert.equal(treatOf('guild').textContent.trim(), 'Treated as met');
    assert.ok(Boolean(target.querySelector(CASE('requirements-treated'))));
    assert.equal($(START).getAttribute('aria-disabled'), null);
    await click($(START), 'Start');
    assert.equal(hook('phase'), 'running');
    assert.ok(Boolean(rowOf('guild')), 'the rows stay while running');
  });

  it('refuses the controller’s start on an untreated requirement, and starts once treated', async () => {
    const { controller } = countedController();
    await open({ controller });
    assert.equal(controller.start(), true, 'Start is refused');
    assert.deepEqual(controller.dryRun.last.refusal.detail.prerequisiteIds, ['guild']);
    controller.treatAsMet('guild', true);
    assert.equal(controller.start(), false, 'Start runs once treated');
    assert.equal(controller.dryRun.phase, 'running');
  });

  it('names the prerequisite a card needs on the running face, with no Treat as met for it', async () => {
    const world = ironworks();
    const stoke = world.system.iterative.actions.find((entry) => entry.id === 'stoke');
    stoke.prerequisiteIds = ['guild'];
    // The run's terms resolve an action's prerequisites through the seeded world library.
    const store = {
      isSeeded: () => true,
      listCharacterPrerequisites: () => LIBRARY,
      listModifiers: () => [],
    };
    globalThis.game.fabricate = { getCharacterLibrariesStore: () => store };
    const { controller } = countedController();
    try {
      await openPreview('iw-r-longsword', { world, prerequisites: LIBRARY, controller });
      await click($(START), 'Start');
    } finally {
      delete globalThis.game.fabricate;
    }
    const card = $('[data-iterative-action="stoke"]');
    assert.equal(card.getAttribute('data-iterative-card-note'), 'prerequisite');
    // The journal's own note, not the refusal sentence.
    assert.match(card.textContent, new RegExp(String.raw`Needs ${GUILD.name}(?!\.)`, 'u'));
    assert.equal(card.getAttribute('data-iterative-card-state'), 'disabled');
    assert.ok(!card.querySelector('[data-iterative-preview-treat]'), 'no override on a card');
    assert.ok(Boolean(target.querySelector(CASE('prerequisite-card'))));
  });

  it('locks Treat as met once step 1 starts', async () => {
    const { controller } = countedController();
    await open({ controller });
    await click(treatOf('guild'), 'Treat as met');
    await click($(START), 'Start');
    const locked = treatOf('guild');
    assert.equal(locked.tagName, 'SPAN', 'a reading, not a button');
    assert.equal(locked.getAttribute('data-iterative-preview-treat'), 'indicator');
    assert.equal(locked.textContent.trim(), 'Treated as met');
    controller.treatAsMet('guild', false);
    await settle();
    assert.deepEqual(controller.dryRun.treatedAsMet, ['guild'], 'nothing can be pressed');
  });

  it('reads each row’s verdict to assistive technology, inside a labelled group', async () => {
    await open();
    const group = $('[data-iterative-preview-requirements]');
    assert.equal(group.getAttribute('role'), 'group');
    const label = document.querySelector(`[id="${group.getAttribute('aria-labelledby')}"]`);
    assert.equal(label?.textContent.trim(), 'Requirements');
    const verdict = (id) => rowOf(id).querySelector('[data-prerequisite-verdict]');
    assert.equal(verdict('steady').textContent, 'Met');
    assert.equal(verdict('guild').textContent, 'Not met');
    assert.ok(verdict('guild').classList.contains('visually-hidden'));
    await click(treatOf('guild'), 'Treat as met');
    assert.equal(verdict('guild').textContent, 'Not met', 'a treated row is still not met');
    const hint = $('[data-iterative-preview-requirements-hint]');
    assert.equal(hint?.textContent.trim(), 'Checked only when step 1 starts.');
  });

  it('reads a requirement list that is not a list as a fault, not None', async () => {
    await openPreview('iw-r-longsword', {
      edit: (draft) => {
        draft.iterative = { ...draft.iterative, prerequisiteIds: 'guild' };
      },
      prerequisites: LIBRARY,
      controller: countedController().controller,
    });
    const fault = $('[data-iterative-preview-requirements="fault"]');
    assert.equal(fault?.textContent.trim(), 'These requirements can’t be read.');
    assert.ok(!$('[data-iterative-preview-requirements="none"]'));
  });

  it('drops the override when the character changes', async () => {
    const { controller } = countedController();
    await open({ controller });
    await click(treatOf('guild'), 'Treat as met');
    assert.deepEqual(controller.dryRun.treatedAsMet, ['guild']);
    await chooseCharacter(GUILD_PC.id);
    assert.deepEqual(controller.dryRun.treatedAsMet, []);
    assert.equal(rowOf('guild').getAttribute('data-met'), 'true', 'Guild is a guild crafter');
    await chooseCharacter(BRENNA.id);
    assert.equal(treatOf('guild').getAttribute('aria-pressed'), 'false', 'nothing carried back');
    assert.equal($(START).getAttribute('aria-disabled'), 'true');
  });

  it('keeps the rows on step 2, whose Start no requirement blocks', async () => {
    const { controller } = countedController();
    await open({ controller });
    await click(treatOf('guild'), 'Treat as met');
    await click($(START), 'Start');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    await click($('[data-iterative-preview-next]'), 'Next');
    assert.deepEqual([hook('step'), hook('phase')], ['1', 'ready']);
    assert.ok(Boolean(target.querySelector(CASE('requirements-later-step'))));
    assert.equal(treatOf('guild').getAttribute('data-iterative-preview-treat'), 'indicator');
    controller.dryRun = { ...controller.dryRun, treatedAsMet: [] };
    await settle();
    assert.equal(rowOf('guild').getAttribute('data-met'), 'false', 'the row still reads unmet');
    assert.ok(!treatOf('guild'), 'no toggle on an untreated row outside the gate');
    assert.equal($(START).getAttribute('aria-disabled'), null, 'step 2 is never blocked');
    await click($(START), 'Start');
    assert.equal(hook('phase'), 'running');
  });
});

describe('the requirements lab world (issue 3088)', () => {
  /**
   * The `previewRequirements` frame's world as the View Lab seeds it: the lab's own characters,
   * whose items point back at them, shaped and given the world library through the store.
   */
  async function requirementsWorld() {
    const world = ironworks('workpiece', 'previewRequirements');
    const actorList = buildLabActors(buildLabContent());
    let library = [];
    const store = {
      saveCharacterPrerequisites: async (list) => {
        library = list;
      },
    };
    const lab = { actorList, fabricate: { characterLibrariesStore: store } };
    await seedIterativeRequirements(lab, { iterativeRecipes: 'previewRequirements' });
    const characters = actorList.filter((actor) => actor.type === 'character');
    globalThis.game.actors = {
      contents: characters,
      get: (id) => characters.find((actor) => actor.id === id) ?? null,
    };
    return { world, library };
  }

  it('mounts the Preview over the lab characters and judges Idrin unmet, through a press', async () => {
    const { world, library } = await requirementsWorld();
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { world, prerequisites: library, controller });
    assert.ok(Boolean($('[data-iterative-preview-character]')), 'the Setup card drew');
    await chooseCharacter('lab-actor-idrin');
    const guild = $('[data-iterative-preview-requirement="lab-guild-crafter"]');
    assert.equal(guild?.getAttribute('data-met'), 'false', 'Idrin is no guild crafter');
    assert.ok(Boolean(target.querySelector(CASE('requirements'))));
    await click(guild.querySelector('[data-iterative-preview-treat]'), 'Treat as met');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'running');
    await press('stoke');
    assert.ok(Boolean($('[data-iterative-preview-last="result"]')), 'a press resolved');
  });
});

describe('choosing the outcome on each click', () => {
  /** Heavy Hinge over the count check: `strike` takes three tiers, `stoke` two and `pin` one. */
  const hinge = () => ironworks('checkPerActionTiers', null);
  const TIERS = ['great', 'pass', 'short'];
  const idsOf = () => tierButtons().map((entry) => entry.dataset.iterativePreviewOutcome);

  async function chooseRun({ edit, ...extra } = {}) {
    const { controller } = countedController(extra);
    await openPreview('iw-r-hinge', { controller, world: hinge(), edit });
    await click($('[data-iterative-preview-start]'), 'Start');
    await segment('data-iterative-preview-mode-option', 'choose');
    return controller;
  }
  const taken = (controller) => [
    controller.dryRun.state.log.length,
    controller.dryRun.requestCount,
  ];
  const lastText = () => $('[data-iterative-preview-last]').textContent;
  const escape = (node) =>
    node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const key = (node, init) =>
    node.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  /** The step ends once heat reaches 4, so `pin` (heat +1 from 3) ends it. */
  const endsAtFour = (draft) => {
    draft.iterative.step.success = [{ source: 'counter', counterId: 'heat', op: '>=', value: 4 }];
  };

  it('lists the pressed action’s own tiers and takes the one picked (a)', async () => {
    const controller = await chooseRun();
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'a dialog opens');
    assert.ok(
      Boolean(document.querySelector(CASE('choose-own-tier'))),
      'the frame’s selector holds'
    );
    assert.equal(chooser().getAttribute('role'), 'dialog');
    const heading = chooser().querySelector(`[id="${chooser().getAttribute('aria-labelledby')}"]`);
    assert.equal(heading.textContent.trim(), 'Strike: choose the outcome');
    assert.deepEqual(idsOf(), TIERS);
    assert.deepEqual(
      tierButtons().map((entry) => entry.textContent.trim().split(':', 1)[0]),
      ['Great', 'Pass', 'Short']
    );
    await click(tierButton('short'), 'the Short tier');
    assert.ok(!chooser(), 'the dialog closes');
    assert.match(lastText(), /Outcome chosen: Short/);
    assert.equal(controller.dryRun.last.entry.check.outcomeId, 'short');
  });

  it('asks again on the next press and takes nothing on Escape (b)', async () => {
    const controller = await chooseRun();
    await click(openButton('strike'), 'the strike card');
    await click(tierButton('short'), 'the Short tier');
    const before = taken(controller);
    await click(openButton('strike'), 'the strike card again');
    assert.deepEqual(idsOf(), TIERS, 'the dialog opens again');
    assert.deepEqual(taken(controller), before, 'nothing is taken until a pick');
    escape(chooser());
    await wait(50);
    assert.ok(!chooser(), 'Escape closes it');
    assert.deepEqual(taken(controller), before, 'Escape takes nothing');
    await wait(100);
    assert.ok(
      document.activeElement === openButton('strike'),
      `focus returns to the card, not ${document.activeElement?.tagName}`
    );
    await click(openButton('stoke'), 'the stoke card');
    assert.deepEqual(idsOf(), ['great', 'pass'], 'the custom action lists its own tiers');
    await click(tierButton('pass'), 'the Pass tier');
    assert.equal(controller.dryRun.last.entry.check.outcomeId, 'pass');
  });

  it('takes a single-tier action directly, named for its tier (c)', async () => {
    const controller = await chooseRun();
    const button = openButton('pin');
    assert.equal(button.getAttribute('aria-label'), 'Take Set the pin at Great');
    assert.ok(!button.hasAttribute('aria-haspopup'));
    await click(button, 'the pin card');
    assert.ok(!chooser(), 'no dialog');
    assert.match(lastText(), /Outcome chosen: Great/);
    assert.equal(controller.dryRun.last.entry.check.outcomeId, 'great');
    assert.equal(openButton('strike').getAttribute('aria-haspopup'), 'dialog');
  });

  it('moves focus into the chooser, wraps Tab and takes a tier from the keyboard (d)', async () => {
    const controller = await chooseRun();
    const card = openButton('strike');
    card.focus();
    await click(card, 'the strike card');
    const [first] = tierButtons();
    assert.ok(document.activeElement === first, 'focus enters the first tier');
    const buttons = [...chooser().querySelectorAll('button')];
    const cancel = buttons.at(-1);
    cancel.focus();
    key(cancel, { key: 'Tab' });
    assert.ok(document.activeElement === first, 'Tab wraps to the first tier');
    key(first, { key: 'Tab', shiftKey: true });
    assert.ok(document.activeElement === cancel, 'Shift+Tab wraps to Cancel');
    await click(tierButton('pass'), 'the Pass tier');
    assert.ok(document.activeElement === openButton('strike'), 'focus is on the pressed card');
    assert.equal(controller.dryRun.last.entry.check.outcomeId, 'pass');
    const before = taken(controller);
    await click(openButton('strike'), 'the strike card');
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    await settle();
    assert.ok(!chooser(), 'an outside press closes it');
    assert.deepEqual(taken(controller), before, 'and takes nothing');
  });

  it('draws no Outcome control in either mode (e)', async () => {
    await chooseRun();
    for (const mode of ['choose', 'roll']) {
      await segment('data-iterative-preview-mode-option', mode);
      assert.ok(!$('[role="radiogroup"][aria-label="Outcome"]'), `${mode}: no radiogroup`);
      assert.ok(!$('.iterative-preview-controls .fabricate-select'), `${mode}: no Select`);
    }
  });

  it('toggles on the open card and moves to another card (f)', async () => {
    const controller = await chooseRun();
    const before = taken(controller);
    const strike = openButton('strike');
    await click(strike, 'the strike card');
    assert.equal(strike.getAttribute('aria-expanded'), 'true');
    assert.equal(strike.getAttribute('aria-controls'), `${strike.id}-popover`);
    await click(strike, 'the strike card again');
    assert.ok(!chooser(), 'pressing the open card closes it');
    assert.equal(strike.getAttribute('aria-expanded'), 'false');
    assert.ok(!strike.hasAttribute('aria-controls'));
    assert.deepEqual(taken(controller), before, 'and takes nothing');
    await click(strike, 'the strike card');
    await click(openButton('stoke'), 'the stoke card');
    assert.equal(document.querySelectorAll('.fabricate-popover').length, 1, 'one panel');
    assert.deepEqual(idsOf(), ['great', 'pass']);
    assert.ok(document.activeElement === tierButtons()[0], 'focus is on its first tier');
    assert.equal(strike.getAttribute('aria-expanded'), 'false');
  });

  it('closes the open panel on Roll and on Restart, and does not bring it back (g)', async () => {
    await chooseRun();
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'the panel is open');
    await segment('data-iterative-preview-mode-option', 'roll');
    assert.ok(!chooser(), 'a switch to Roll closes it');
    await segment('data-iterative-preview-mode-option', 'choose');
    assert.ok(!chooser(), 'and Choose does not reopen it');
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'the panel is open again');
    await click($('[data-iterative-preview-restart]'), 'Restart');
    assert.ok(!chooser(), 'Restart closes it');
    await click($('[data-iterative-preview-start]'), 'Start');
    await segment('data-iterative-preview-mode-option', 'choose');
    assert.ok(!chooser(), 'a stale choice does not reopen it');
  });

  it('holds the frames’ selectors on the Longsword and five-tier choosers', async () => {
    await running('iw-r-longsword');
    await segment('data-iterative-preview-mode-option', 'choose');
    await click(openButton('hammer'), 'the hammer card');
    assert.ok(Boolean(document.querySelector(CASE('choose-tiers'))), 'choose-tiers');
    unmount(mounted);
    target.remove();
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewManyTiers') });
    await segment('data-iterative-preview-mode-option', 'choose');
    await click(openButton('hammer'), 'the hammer card');
    assert.ok(Boolean(document.querySelector(CASE('many-tiers-narrow'))), 'many-tiers-narrow');
  });

  it('moves focus to Next when the pick ends the step (h)', async () => {
    const controller = await chooseRun({ edit: endsAtFour });
    const card = openButton('stoke');
    assert.ok(Boolean(card), 'stoke is drawn');
    await click(openButton('strike'), 'the strike card');
    await click(tierButton('great'), 'the Great tier');
    assert.equal(hook('phase'), 'running');
    await click(openButton('stoke'), 'the stoke card');
    await click(tierButton('pass'), 'the Pass tier');
    assert.equal(hook('phase'), 'ended', 'the pick ended the step');
    assert.ok(!openButton('stoke'), 'the card is gone');
    const stop = document.activeElement;
    assert.ok(
      stop === $('[data-iterative-preview-end]') || stop === $('[data-iterative-preview-next]'),
      'focus is on Next or the end'
    );
    assert.equal(controller.dryRun.phase, 'ended');
  });

  it('opens no panel on a busy or disabled card, and none after a dropped press (j)', async () => {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const { controller } = countedController({ rollCheck });
    await openPreview('iw-r-hinge', { controller, world: hinge() });
    await click($('[data-iterative-preview-start]'), 'Start');
    openButton('strike').click();
    await settle();
    controller.chooseMode('choose');
    await settle();
    assert.equal(cardOf('strike').getAttribute('data-iterative-card-state'), 'busy');
    await click(openButton('strike'), 'the busy card');
    await click(openButton('stoke'), 'a disabled card');
    assert.ok(!chooser(), 'no panel while a press is pending');
    release({ check: { success: true, outcomeId: 'great', value: 3 }, checkResult: null });
    await settle();
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'a free card opens one');
    tierButton('short').click();
    controller.restart();
    const fresh = controller.dryRun;
    await settle();
    assert.ok(!chooser(), 'a press a reset dropped leaves no panel');
    assert.ok(controller.dryRun === fresh, 'the dropped press took nothing on the new dry run');
    assert.deepEqual(
      [fresh.phase, fresh.requestCount, fresh.state?.log?.length ?? 0],
      ['ready', 0, 0]
    );
  });

  it('shows the hint only in Choose mode, beside an action with two or more tiers (k)', async () => {
    const hint = () => $('[data-iterative-preview-choose-hint]');
    await chooseRun();
    assert.equal(hint().textContent.trim(), 'Press a checked action to choose its outcome.');
    await segment('data-iterative-preview-mode-option', 'roll');
    assert.ok(!hint(), 'not in Roll mode');
    unmount(mounted);
    target.remove();
    await chooseRun({
      edit: (draft) => {
        draft.iterative.step.actions = { mode: 'only', actionIds: ['pin'] };
      },
    });
    assert.ok(!hint(), 'nor with only single-tier actions');
  });
});

describe('the step card’s chooser over a hand-edited model', () => {
  let StepCard;
  let derived;
  before(async () => {
    StepCard = await managerComponent(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewStepCard.svelte'
    );
    derived = {
      ...(await managerModule(DRY_RUN)),
      ...(await managerModule(PREVIEW_CHECK)),
      ...(await managerModule(
        'src/ui/svelte/apps/manager/recipe/iterative/preview/iterativePreviewModel.js'
      )),
      ...(await managerModule('src/ui/svelte/util/localizeOr.js')),
    };
  });

  /** The running Heavy Hinge step's real model over the count check. */
  async function hingeModel() {
    const world = ironworks('checkPerActionTiers', null);
    const draft = await draftOf(world, 'iw-r-hinge');
    const system = {
      ...(await projectedSystem(world)),
      components: world.system.components.map(({ id, name, img }) => ({ id, name, img })),
    };
    const terms = derived.dryRunTerms(draft, system);
    const planFor = (action) =>
      derived.previewCheckPlan({
        terms,
        system,
        actor: BRENNA,
        action: terms.iterative.actions.find((entry) => entry.id === action?.id),
      });
    const started = derived.startDryRunStep(
      derived.createDryRun({ terms, actor: BRENNA, seed: 1, Twister: null })
    );
    const dryRun = derived.withDryRunGate(started, { system, recipe: draft, prerequisites: null });
    return derived.iterativePreviewModel({
      dryRun,
      system,
      plan: planFor(null),
      planFor,
      actorName: BRENNA.name,
      localize: (key, data) => derived.localizeOr(key, undefined, data ?? null),
      currencyUnits: () => [],
      taughtName: () => null,
    });
  }

  /** Mounts the card on `live`'s model in Choose mode; `presses` records each press. */
  function mountCard(live, presses) {
    target = document.createElement('div');
    target.className = 'fabricate-manager';
    document.body.appendChild(target);
    mounted = mount(StepCard, {
      target,
      context: new Map([[Symbol.for('fabricate.appTooltips'), foundryTooltips]]),
      props: {
        get model() {
          return live.get('model');
        },
        mode: 'choose',
        text: (key, fallback) => derived.localizeOr(key, fallback, null),
        onPress: (...args) => {
          presses.push(args);
        },
      },
    });
  }
  const withChoices = (model, actionId, edit) => ({
    ...model,
    cards: model.cards.map((entry) =>
      entry.actionId === actionId ? { ...entry, choices: edit(entry.choices) } : entry
    ),
  });

  it('updates the listed tiers in place and closes below two choices (l)', async () => {
    const model = await hingeModel();
    const live = new SvelteMap([['model', model]]);
    mountCard(live, []);
    await settle();
    await click(openButton('strike'), 'the strike card');
    assert.deepEqual(
      tierButtons().map((entry) => entry.dataset.iterativePreviewOutcome),
      ['great', 'pass', 'short']
    );
    live.set(
      'model',
      withChoices(model, 'strike', (choices) =>
        choices.map((entry) => ({ ...entry, text: `${entry.text} again` }))
      )
    );
    await settle();
    assert.match(tierButtons()[0].textContent, /again/, 'the text updates in place');
    live.set(
      'model',
      withChoices(model, 'strike', (choices) => choices.filter((entry) => entry.id !== 'short'))
    );
    await settle();
    assert.deepEqual(
      tierButtons().map((entry) => entry.dataset.iterativePreviewOutcome),
      ['great', 'pass'],
      'the list follows the card’s choices'
    );
    live.set(
      'model',
      withChoices(model, 'strike', (choices) => choices.slice(0, 1))
    );
    await settle();
    assert.ok(!chooser(), 'one choice closes the panel');
    live.set('model', model);
    await settle();
    assert.ok(!chooser(), 'and it does not reopen when the choices return');
  });

  /** `model` with the named cards' `card.enabled` set to `enabled`. */
  const withEnabled = (model, actionIds, enabled) => ({
    ...model,
    cards: model.cards.map((entry) =>
      actionIds.includes(entry.actionId) ? { ...entry, card: { ...entry.card, enabled } } : entry
    ),
  });

  it('closes the chooser when its card is disabled, and does not reopen it (Q1)', async () => {
    const model = await hingeModel();
    const live = new SvelteMap([['model', model]]);
    mountCard(live, []);
    await settle();
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'open');
    live.set('model', withEnabled(model, ['strike'], false));
    await settle();
    assert.ok(!chooser(), 'a disabled card closes it');
    live.set('model', model);
    await settle();
    assert.ok(!chooser(), 'and it does not reopen when the card is enabled again');
  });

  it('keeps the chooser’s lifetime across open, end, Next and open again', async () => {
    const model = await hingeModel();
    const ended = {
      ...model,
      phase: 'ended',
      cards: [],
      end: {
        kind: 'success',
        title: 'Step 1 succeeded',
        detail: 'Success rule met.',
        produce: 'It produces nothing.',
        items: [],
        macros: [],
        next: { label: 'Start step 2' },
        finish: '',
      },
    };
    const live = new SvelteMap([['model', model]]);
    mountCard(live, []);
    await settle();
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'open on the running face');
    live.set('model', ended);
    await settle();
    assert.ok(!chooser(), 'the ended face holds no chooser');
    assert.ok(Boolean($('[data-iterative-preview-end]')), 'the end renders');
    live.set('model', model);
    await settle();
    assert.ok(!chooser(), 'it does not reopen on the next running face');
    await click(openButton('strike'), 'the strike card again');
    const [first] = tierButtons();
    assert.ok(document.activeElement === first, 'focus enters the first tier');
    chooser().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(150);
    assert.ok(!chooser(), 'Escape closes it');
    assert.ok(document.activeElement === openButton('strike'), 'focus returns to the card');
  });

  it('hints only while an enabled card has two or more tiers', async () => {
    const hint = () => $('[data-iterative-preview-choose-hint]');
    const model = await hingeModel();
    const live = new SvelteMap([['model', model]]);
    mountCard(live, []);
    await settle();
    assert.ok(Boolean(hint()), 'shown with enabled multi-tier cards');
    live.set('model', withEnabled(model, ['strike', 'stoke'], false));
    await settle();
    assert.ok(!hint(), 'hidden when every multi-tier card is disabled');
  });

  it('presses a zero-tier rolling card at once, with no tier and no dialog (i)', async () => {
    const model = await hingeModel();
    const presses = [];
    mountCard(new SvelteMap([['model', withChoices(model, 'strike', () => [])]]), presses);
    await settle();
    const card = openButton('strike');
    assert.ok(!card.hasAttribute('aria-haspopup'));
    await click(card, 'the strike card');
    assert.ok(!chooser(), 'no dialog');
    assert.deepEqual(presses, [['strike', { outcomeId: null }]]);
  });
});

describe('the card’s popup attributes', () => {
  let ActionCard;
  before(async () => {
    ActionCard = await managerComponent('src/ui/svelte/apps/journal/iterative/ActionCard.svelte');
  });
  const CARD = { actionId: 'hammer', name: 'Hammer', icon: 'fas fa-hammer', check: true };

  function drawn(popup) {
    target = document.createElement('div');
    document.body.appendChild(target);
    mounted = mount(ActionCard, { target, props: { card: CARD, state: 'ready', popup } });
    return target.querySelector('.fabricate-list-row-open');
  }

  it('carries the id, the dialog popup and aria-expanded, and aria-controls only while expanded', () => {
    const closed = drawn({ id: 'card-hammer', expanded: false });
    assert.equal(closed.id, 'card-hammer');
    assert.equal(closed.getAttribute('aria-haspopup'), 'dialog');
    assert.equal(closed.getAttribute('aria-expanded'), 'false');
    assert.ok(!closed.hasAttribute('aria-controls'));
    unmount(mounted);
    target.remove();
    const open = drawn({ id: 'card-hammer', expanded: true });
    assert.equal(open.getAttribute('aria-expanded'), 'true');
    assert.equal(open.getAttribute('aria-controls'), 'card-hammer-popover');
  });

  it('carries none of them with no popup, so the live workpiece is unchanged', () => {
    const button = drawn(null);
    for (const name of ['id', 'aria-haspopup', 'aria-expanded', 'aria-controls']) {
      assert.ok(!button.hasAttribute(name), name);
    }
  });
});
