/** The mounted Preview suites' shared world, queries and no-writes hooks. */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { get } from 'svelte/store';

import { Recipe } from '../../src/models/Recipe.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import { createServices } from '../helpers/adminStoreServices.js';
import { ironworksWorld } from '../helpers/ironworksWorld.js';
import { assertButtonsHoldTheirLabels } from '../helpers/labelInNameRatchet.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import { recordedRollDouble } from '../helpers/recordedRollParse.js';
import { createLabRoll } from '../view-lab/foundry/labRoll.js';

import {
  disposeManagerSuite,
  labCaseSelector,
  managerComponent,
  managerModule,
} from './manager-mounted-shared.js';

const EDIT_VIEW = 'src/ui/svelte/apps/manager/RecipeEditView.svelte';
const CONTROLLER =
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewController.svelte.js';
export const DRY_RUN = 'src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
export const PREVIEW_CHECK = 'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';
export const CASE = (id) => labCaseSelector(`manager-recipe-edit-iterative-preview-${id}`);

/** Every write the Preview could make: the editor's callbacks, the actor's and the chat's. */
const WRITES = [];
const writing =
  (kind) =>
  (...args) => {
    WRITES.push([kind, ...args]);
    return Promise.resolve(null);
  };

export const BRENNA = Object.freeze({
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
export function ironworks(library = 'workpiece', recipes = 'preview') {
  const world = ironworksWorld({ library, recipes });
  return { system: world.system, recipes: world.recipes.map((entry) => new Recipe(entry)) };
}

export async function draftOf(world, id) {
  const store = createAdminStore(createServices(world.system, world.recipes));
  await store.selectSystem(world.system.id);
  const row = get(store.viewState).recipes.find((entry) => entry.id === id);
  return JSON.parse(JSON.stringify(row));
}

/** The system as the editor reads it: the manager's projection, which carries no components. */
export async function projectedSystem(world) {
  const store = createAdminStore(createServices(world.system, world.recipes));
  await store.selectSystem(world.system.id);
  return get(store.viewState).selectedSystem;
}

let EditView;
export let createPreviewController;
export let foundryTooltips;
/** The mounted tree and its host; the shared `afterEach` unmounts whatever a test left here. */
export const dom = { mounted: null, target: null };

export async function settle() {
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

/** `ms` of real time, then a settle. */
export async function wait(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
  await settle();
}

export const announcement = () => $('[data-iterative-preview-announcement]').textContent.trim();

/**
 * Runs a scheduled announcement under the test's `setTimeout` mock: it must still be empty 1 ms
 * before the delay, then lands once the last millisecond is ticked.
 */
export async function announceAfterFocus(t) {
  await settle();
  t.mock.timers.tick(ANNOUNCE_AFTER_FOCUS_MS - 1);
  await settle();
  assert.equal(announcement(), '', 'the announcement waits for focus to settle');
  t.mock.timers.tick(1);
  await settle();
}

/** A controller over the defaults, with a seed source that counts its calls. */
export function countedController(extra = {}) {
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
export async function openPreview(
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
  dom.target = document.createElement('div');
  dom.target.className = 'fabricate-manager';
  document.body.appendChild(dom.target);
  dom.mounted = mount(EditView, {
    target: dom.target,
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

export const $ = (selector) => dom.target.querySelector(selector);
export const preview = () => $('[data-iterative-preview]');
export const hook = (name) => preview()?.getAttribute(`data-iterative-preview-${name}`);
export const cardOf = (actionId) => $(`[data-iterative-action="${actionId}"]`);
export const openButton = (actionId) => cardOf(actionId)?.querySelector('.fabricate-list-row-open');

/**
 * Label-in-name over every button but the action cards, whose name is "Take {action}" over a
 * whole card; each card's name instead holds the action's own name. Under the keyed stand-in this
 * proves each name carries its visible slot data (an action name, a count), not that the shipped
 * wording of the name contains the visible wording.
 */
export function assertLabelsHeld() {
  assertButtonsHoldTheirLabels(assert, preview(), 'button:not(.fabricate-list-row-open)');
  for (const card of preview().querySelectorAll('[data-iterative-action]')) {
    const name = card.querySelector('.fabricate-list-row-name').textContent.trim();
    const label = card.querySelector('.fabricate-list-row-open').getAttribute('aria-label');
    assert.ok(label.includes(name), `${label} names ${name}`);
  }
}

export async function click(element, what) {
  assert.ok(Boolean(element), `${what} did not render`);
  element.click();
  await settle();
}

/** Opens the character picker and chooses `optionId` (`no-actor` for No actor). */
export async function chooseCharacter(optionId) {
  await click($('[data-iterative-preview-character]'), 'the character trigger');
  await click(
    document.querySelector(`[data-popover-option="${optionId}"]`),
    `the ${optionId} option`
  );
}

/**
 * Registers the suite's hooks once per file: load the tree, reset the world, assert no writes.
 * `useLocalization` installs the suite's localizer and returns its restore thunk.
 */
export function installPreviewSuite({
  useLocalization = () => installKeyedI18n({ fillSlots: true }),
} = {}) {
  let restoreLocalization = null;
  before(async () => {
    EditView = await managerComponent(EDIT_VIEW);
    ({ createPreviewController } = await managerModule(CONTROLLER));
    ({ foundryTooltips } = await managerModule('src/ui/svelte/util/foundryTooltip.js'));
  });
  beforeEach(() => {
    WRITES.length = 0;
    restoreLocalization = useLocalization();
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
    if (dom.mounted) unmount(dom.mounted);
    dom.mounted = null;
    dom.target?.remove();
    restoreLocalization?.();
    restoreLocalization = null;
    delete globalThis.game.actors;
    assert.deepEqual(written, [], 'the Preview wrote something');
  });
  after(() => disposeManagerSuite());
}

/** Starts `id` under a counted controller, with any `extra` seams; answers the controller. */
export async function running(id, { world, ...extra } = {}) {
  const { controller } = countedController(extra);
  await openPreview(id, { controller, ...(world && { world }) });
  await click($('[data-iterative-preview-start]'), 'Start');
  return controller;
}

export const tierButtons = () => [
  ...document.querySelectorAll('.fabricate-popover [data-iterative-preview-outcome]'),
];
export const tierButton = (id) =>
  document.querySelector(`.fabricate-popover [data-iterative-preview-outcome="${id}"]`);

/** Checks the radio inside the segment hooked `attr="value"`. */
export async function segment(attr, value) {
  await click($(`[${attr}="${value}"] input`), `the ${value} segment`);
}

/**
 * Presses `actionId`; with an `outcome`, in Choose mode, through the card's outcome chooser (a
 * single-tier card takes its tier with no chooser).
 */
export async function press(actionId, outcome = null) {
  if (outcome && hook('mode') !== 'choose') {
    await segment('data-iterative-preview-mode-option', 'choose');
  }
  const button = openButton(actionId);
  button.focus();
  await click(button, `the ${actionId} card`);
  if (!outcome || !button.hasAttribute('aria-haspopup')) return;
  await click(tierButton(outcome), `the ${outcome} tier`);
}

export const HAMMER_HIT = ['hammer', 'success'];

/**
 * Presses `actionId` of `id` through the real runner, over a lab die that rolls low; `before(controller)`
 * runs once the step has started.
 */
export async function pressRolled(id, actionId, { world, before = async () => {} } = {}) {
  const previous = { Roll: globalThis.Roll };
  let controller;
  const { replaceFormulaData, validate } = recordedRollDouble();
  Object.assign(globalThis, {
    Roll: createLabRoll({ random: () => 0.1, replaceFormulaData, validate }),
  });
  try {
    controller = await running(id, { rollCheck: undefined, ...(world && { world }) });
    await before(controller);
    let last;
    const pressOriginal = controller.press.bind(controller);
    controller.press = (...args) => (last = pressOriginal(...args));
    await press(actionId);
    await last;
    await settle();
  } finally {
    Object.assign(globalThis, previous);
  }
  return controller;
}
