/**
 * The Journal listing of the iterative workbench's lab runs: the `workpiece` world's
 * runs, built by the real `RunJournalBuilder` over a fake run source and localized from the real
 * `lang/en.json`, so a test can read a state's run exactly as the Journal does.
 */
import { Fabricate } from '../../src/bootstrap/Fabricate.js';
import { Recipe } from '../../src/models/Recipe.js';
import { archiveRunTerms } from '../../src/systems/iterative/iterativeStepState.js';
import { ResolutionModeService } from '../../src/systems/ResolutionModeService.js';
import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';
import { makeGetFlag, seedFabricateFlag } from '../view-lab/world/labFlags.js';
import {
  applyAttempt,
  ITERATIVE_SCENARIOS,
  seedIterativeWorkpieces,
} from '../view-lab/world/labIterativeRuns.js';
import { seedSupplyEntries } from '../view-lab/world/labIterativeSupply.js';

import { installFoundryUtilsEnv } from './foundryEnv.js';
import { ironworksWorld } from './ironworksWorld.js';
import { createLangBackedI18n } from './langBackedI18n.js';
import { repoRoot } from './sourceScan.js';

export const WORKPIECE_NOW = 1_209_600;
export const WORKPIECE_PLAYER = Object.freeze({ id: 'user-lab-player', isGM: false });
export const WORKPIECE_GM = Object.freeze({ id: 'user-lab-gm', isGM: true });
export const WORKPIECE_ACTOR = Object.freeze({
  id: 'lab-workpiece',
  uuid: 'Actor.lab-workpiece',
  name: 'Akra',
  img: 'icons/a.webp',
  isOwner: true,
  getRollData: () => ({}),
  items: [
    {
      id: 'lab-bars',
      uuid: 'Actor.lab-workpiece.Item.lab-bars',
      name: 'Iron bar',
      componentId: 'iw-iron-bar',
      system: { quantity: 6 },
    },
  ],
});

const LANG = createLangBackedI18n(repoRoot);

/** The builder's `localize`: a key read from `lang/en.json`, interpolated when it carries data. */
export const workpieceLocalize = (key, data) =>
  data ? LANG.format(key, data) : LANG.localize(key);

/** The builder's `localize` under a keyed `game.i18n`: a token for a key, filled with its data. */
export const workpieceKeyedLocalize = (key, data) =>
  data ? game.i18n.format(key, data) : game.i18n.localize(key);

/** The `foundry.utils` and empty `game` a `Recipe` reads while the lab recipes are built. */
export function installWorkpieceEnv() {
  installFoundryUtilsEnv();
  Object.assign(globalThis, { game: globalThis.game ?? {} });
}

/** The lab content with the `workpiece` Ironworks, or a material state over it, and its system. */
export function workpieceContent(iterative = 'workpiece') {
  const { content, persisted } = ironworksWorld({ library: iterative });
  return { content, system: persisted };
}

/**
 * The run containers a matrix state persists, `{ craftingRuns: { active, history } }`, over the
 * world's `systems` and `recipes` when given.
 */
export function workpieceRuns(state, systems = [], recipes = null) {
  return ITERATIVE_SCENARIOS[state].build({
    actorUuid: WORKPIECE_ACTOR.uuid,
    userId: WORKPIECE_PLAYER.id,
    systems,
    recipes,
  }).craftingRuns;
}

/** The actor carrying `holdings`, `{ componentId: quantity }`, beside its iron bars. */
export function workpieceActor(holdings = {}) {
  const stacks = Object.entries(holdings).map(([componentId, quantity]) => ({
    id: `lab-${componentId}`,
    uuid: `${WORKPIECE_ACTOR.uuid}.Item.lab-${componentId}`,
    name: componentId,
    componentId,
    system: { quantity },
  }));
  return { ...WORKPIECE_ACTOR, items: [...WORKPIECE_ACTOR.items, ...stacks] };
}

/** The builder's reads of a material state: the actor's stock by `componentId`, and no purse. */
const MATERIAL_READS = Object.freeze({
  getComponentSourceActors: ({ actor }) => [actor],
  resolveComponentForItem: (item, components) =>
    components.find((entry) => entry.id === item?.componentId) ?? null,
});

/**
 * The builder that lists `active` and `history` runs. `hidden` names the recipes the viewer may not see,
 * `missing` the ones that do not resolve, `toolMissing` gives every stage one Tool the actor
 * lacks, `edit(system)` changes Ironworks before the build, and `iterative` names the lab state
 * Ironworks is seeded in; a material state reads the actor's stock and the `reads` given, and
 * `units` is the currency ladder the recipe manager answers (none by default), and `localize`
 * is the builder's localizer.
 */
export function workpieceBuilder({
  active = [],
  history = [],
  hidden = [],
  missing = [],
  toolMissing = false,
  authority = null,
  now = WORKPIECE_NOW,
  edit = () => {},
  iterative = 'workpiece',
  reads = {},
  units = null,
  localize = workpieceLocalize,
} = {}) {
  const { content, system } = workpieceContent(iterative);
  edit(system);
  const recipes = content.recipes
    .filter((entry) => !missing.includes(entry.id))
    .map((entry) => new Recipe(entry));
  const getSystem = (id) => content.systems.find((entry) => entry.id === id) ?? null;
  const builder = new RunJournalBuilder({
    craftingRunManager: { getActiveRuns: () => active, getRunHistory: () => history },
    recipeManager: {
      getRecipe: (id) => recipes.find((recipe) => recipe.id === id) ?? null,
      ...(units && { _resolveNormalizedCurrencyUnits: () => units }),
      ingredientMatchesItem: (_recipe, option, item) =>
        item?.componentId === option?.match?.componentId,
      ...(toolMissing && {
        getToolsForSet: () => [{ id: 'iw-tongs', name: 'Tongs' }],
        resolveToolStates: () => [{ name: 'Tongs', available: false }],
      }),
    },
    recipeVisibility: {
      evaluateRecipeAccess: ({ recipe }) => ({ visible: !hidden.includes(recipe?.id) }),
    },
    resolutionModeService: new ResolutionModeService({ getSystem }),
    getSystem,
    getComponent: (systemId, id) =>
      getSystem(systemId)?.components?.find((entry) => entry.id === id) ?? null,
    getJournalActionAvailability: authority ? () => authority : null,
    localize,
    nowWorldTime: () => now,
    ...(iterative !== 'workpiece' && MATERIAL_READS),
    ...reads,
  });
  return builder;
}

/** The listing `viewer` reads of `actor`'s runs, by `workpieceBuilder` under the same options. */
export function workpieceListing({
  viewer = WORKPIECE_PLAYER,
  actor = WORKPIECE_ACTOR,
  ...options
} = {}) {
  return workpieceBuilder(options).buildListing({ actor, viewer });
}

/**
 * `{ actor, listing }`: a `scenario`'s active runs over the lab's `iterative` supply state, read
 * at `now`, the character holding the entry that state names or `entry` for Ironworks;
 * `edit(active)` changes the persisted runs first. The listing is the real Journal facade's
 * `listJournalForActor` over `workpieceBuilder`, so it carries the facade's `sessionSupplies`.
 */
export function supplyListing(
  scenario,
  iterative,
  { entry = null, now = WORKPIECE_NOW, edit = () => {} } = {}
) {
  const actor = workpieceActor();
  seedSupplyEntries([actor], iterative);
  if (entry) seedFabricateFlag(actor, ['fabricate', 'sessionSupply'], { 'lab-ironworks': entry });
  actor.getFlag = makeGetFlag(actor);
  const { content } = workpieceContent(iterative);
  const containers = seedIterativeWorkpieces(
    {
      actorUuid: WORKPIECE_ACTOR.uuid,
      userId: WORKPIECE_PLAYER.id,
      systems: content.systems,
      recipes: content.recipes,
    },
    scenario
  );
  const active = Object.values(containers.craftingRuns.active);
  edit(active);
  const facade = Object.assign(new Fabricate(), {
    ready: true,
    craftingSystemManager: { getSystems: () => content.systems },
    _runJournalBuilder: workpieceBuilder({ active, iterative, now }),
    _resolveJournalActor: () => actor,
  });
  const user = game.user;
  game.user = WORKPIECE_PLAYER;
  try {
    return { actor, listing: facade.listJournalForActor({ rememberedActorId: actor.id }) };
  } finally {
    game.user = user;
  }
}

/** The model of a state's selected run, after `mutate(run)` edits the persisted run. */
export function workpieceModel(state, { mutate = () => {}, ...options } = {}) {
  const { content } = workpieceContent(options.iterative ?? 'workpiece');
  const { active, history } = workpieceRuns(state, content.systems, content.recipes);
  const runId = ITERATIVE_SCENARIOS[state].runId;
  const run = active[runId] ?? history.find((entry) => entry.id === runId);
  mutate(run);
  const listing = workpieceListing({ active: Object.values(active), history, ...options });
  return [...listing.activeRuns, ...listing.history].find((entry) => entry.id === runId);
}

/**
 * The model of a state's selected run after one press of `actionId` answered with `check`, resolved
 * as the lab's controller resolves it: `mutate(run)` before the press and `afterPress(run)` after
 * it; `archive` then closes the run as failed and archives it before `afterArchive(run)`, and
 * `edit(system)` changes Ironworks, and `localize` is the builder's localizer.
 */
export function pressedModel(state, options) {
  const { actionId, check = null, iterative = 'workpiece', archive = false } = options;
  const { mutate = () => {}, afterPress = () => {}, afterArchive = () => {} } = options;
  const { content } = workpieceContent(iterative);
  const runs = workpieceRuns(state, content.systems, content.recipes);
  const runId = ITERATIVE_SCENARIOS[state].runId;
  const run = runs.active[runId];
  mutate(run);
  applyAttempt({
    container: runs,
    run,
    actionId,
    attemptId: `${state}-pressed`,
    check,
    now: WORKPIECE_NOW,
  });
  afterPress(run);
  if (archive && runs.active[runId]) {
    delete runs.active[runId];
    Object.assign(run, { status: 'failed', finishedAt: WORKPIECE_NOW });
    archiveRunTerms(run);
    afterArchive(run);
    runs.history.unshift(run);
  }
  const { edit = () => {}, localize } = options;
  const active = Object.values(runs.active);
  const listing = workpieceListing({ active, history: runs.history, iterative, edit, localize });
  return [...listing.activeRuns, ...listing.history].find((entry) => entry.id === runId);
}
