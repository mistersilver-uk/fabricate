/**
 * The smoke's seed, patch and cleanup helpers. Each document is made in its own
 * `page.evaluate`, so Node registers its id the moment it exists, and a seed that throws deletes
 * what it made before it rethrows. A patch reads its prior in one evaluate and writes in the next,
 * so the restore is armed before the write. Builders run in Node; no function reaches the page.
 */

import { installCreatedPicker } from './createdByName.mjs';

/** Stable identities for the seed helpers' refusals, so a test tells one from another. */
export const ITERATIVE_FORGE_CODES = Object.freeze({
  CLEANUP_KIND_UNKNOWN: 'CLEANUP_KIND_UNKNOWN',
  ITEMS_SHORT: 'ITEMS_SHORT',
  HELD_SHORT: 'HELD_SHORT',
  HELD_NOT_ONE: 'HELD_NOT_ONE',
});

const refusal = (code, message) => Object.assign(new Error(message), { code });

/** The walk's cleanup list each registrable kind joins. */
export const CLEANUP_KEYS = Object.freeze({
  system: 'executionSystemIds',
  item: 'executionItemIds',
  recipe: 'recipeIds',
});

const ROLLBACK_KINDS = Object.freeze(['held', 'recipe', 'component', 'system', 'item']);
const SUCCESS = Object.freeze([{ end: 'success', rules: [] }]);

/** The one way a seed's ids join `cleanup`: appended, duplicates kept, an unknown kind refused. */
export function cleanupRegister(cleanup) {
  return (kind, ids) => {
    const key = CLEANUP_KEYS[kind];
    if (!key) {
      throw refusal(ITERATIVE_FORGE_CODES.CLEANUP_KIND_UNKNOWN, `no cleanup list for ${kind}`);
    }
    cleanup[key] = [...(cleanup[key] || []), ...ids];
  };
}

/**
 * Runs `body`, then `restore` whatever happened; a failing restore never hides the body's failure,
 * since both surface in one AggregateError.
 */
export async function withRestore(body, restore) {
  let failure = null;
  try {
    await body();
  } catch (error) {
    failure = error;
  }
  try {
    await restore();
  } catch (restoreError) {
    if (!failure) throw restoreError;
    throw new AggregateError(
      [failure, restoreError],
      `${failure.message}; and the restore failed`,
      {
        cause: restoreError,
      }
    );
  }
  if (failure) throw failure;
}

/** Deletes what a seed made, held → recipes → components → system → items, each delete settled. */
async function rollBack(page, made) {
  await page.evaluate(async ({ held, recipe, component, system, item }) => {
    const csm = game.fabricate.getCraftingSystemManager();
    const rm = game.fabricate.getRecipeManager();
    const settle = (work) =>
      Promise.resolve()
        .then(work)
        .catch(() => {});
    const byOwner = (rows, key) => {
      const groups = new Map();
      for (const row of rows) groups.set(row[key], [...(groups.get(row[key]) ?? []), row.id]);
      return groups;
    };
    // A batch delete naming one id already gone deletes none, so each batch keeps the present.
    for (const [crafterId, ids] of byOwner(held, 'crafterId')) {
      const actor = game.actors.get(crafterId);
      const present = [...new Set(ids)].filter((id) => actor?.items.has(id));
      if (present.length > 0) await settle(() => actor.deleteEmbeddedDocuments('Item', present));
    }
    for (const { id } of recipe) await settle(() => rm.deleteRecipe(id));
    for (const [systemId, ids] of byOwner(component, 'systemId')) {
      await settle(() => csm.deleteComponents(systemId, ids));
    }
    for (const { id } of system) await settle(() => csm.deleteSystem(id));
    const items = [...new Set(item.map(({ id }) => id))].filter((id) => game.items.has(id));
    if (items.length > 0) await settle(() => Item.deleteDocuments(items));
  }, made);
}

/**
 * Runs `body(track, onRollback)`. `track(kind, ids, owner)` registers systems, items and recipes
 * and records them, with held copies (`{ crafterId }`) and components on a system the seed does not
 * own (`{ systemId }`) recorded for rollback only; `onRollback(undo)` arms an undo for a write that
 * is not a document, before that write is made. A throw deletes what was made, runs each armed undo
 * newest first, each settled, and rethrows the original error; registration stays, so Phase F
 * covers anything the rollback missed.
 */
export async function seedWithRollback(page, register, body) {
  const made = Object.fromEntries(ROLLBACK_KINDS.map((kind) => [kind, []]));
  const undos = [];
  const track = (kind, ids, owner = {}) => {
    if (!made[kind]) throw new Error(`cannot track ${kind}`);
    if (CLEANUP_KEYS[kind]) register(kind, ids);
    made[kind].push(...ids.map((id) => ({ id, ...owner })));
  };
  try {
    return await body(track, (undo) => {
      undos.push(undo);
    });
  } catch (error) {
    await rollBack(page, made).catch(() => {});
    for (const undo of undos.toReversed())
      await Promise.resolve()
        .then(undo)
        .catch(() => {});
    throw error;
  }
}

/**
 * `currency` as an `actorProperty` ladder led by `gpUnit`. The ladder is valid only when every
 * unit names its path, so each other world unit keeps its own or takes dnd5e's.
 */
export function gpLadder(currency, gpUnit) {
  const units = (currency.units ?? [])
    .filter((unit) => unit?.id && unit.id !== 'gp')
    .map((unit) => ({ ...unit, actorPath: unit.actorPath || `system.currency.${unit.id}` }));
  return { ...currency, spendStrategy: 'actorProperty', units: [gpUnit, ...units] };
}

/** Writes the world currency config and reloads its store; a restore writes the prior back. */
export async function writeCurrencyConfig(page, config) {
  await page.evaluate(async (config) => {
    await game.settings.set('fabricate', 'currencyConfig', config);
    await game.fabricate.getCurrencyConfigStore?.()?.load?.();
  }, config);
}

/**
 * Arms the restore of `prior` with `onRollback`, then writes the gp ladder `gpUnit` leads: a seed
 * that fails after this point writes the prior config back.
 */
export async function writeGpLadder(page, prior, gpUnit, onRollback) {
  onRollback(() => writeCurrencyConfig(page, prior));
  await writeCurrencyConfig(page, gpLadder(prior, gpUnit));
}

/**
 * World items in one batch, `loot` when the world offers it, else its first Item type, picked by
 * name; every id the reply holds is tracked before any check. A reply short of `entries` fails even
 * when repeated names let each pick succeed.
 */
export async function createWorldItems(page, entries, track) {
  await installCreatedPicker(page);
  const { ids, picked, error, code } = await page.evaluate(async (entries) => {
    const types = [...(game.documentTypes?.Item ?? [])];
    const type = types.includes('loot') ? 'loot' : types[0] || 'loot';
    const made = (await Item.createDocuments(entries.map((entry) => ({ ...entry, type })))) ?? [];
    const ids = made.map((document) => document.id);
    try {
      const picked = entries.map(({ name }) => {
        const { id, uuid, type, img } = globalThis.__fabricateSmokePickCreated(made, name);
        return { id, uuid, name, type, img };
      });
      return { ids, picked };
    } catch (error) {
      return { ids, error: error.message, code: error.code };
    }
  }, entries);
  track('item', ids);
  if (error) throw Object.assign(new Error(error), code === undefined ? {} : { code });
  if (ids.length < entries.length) {
    throw refusal(
      ITERATIVE_FORGE_CODES.ITEMS_SHORT,
      `made ${ids.length} of ${entries.length} items`
    );
  }
  return picked;
}

/** One world item through `createWorldItems`; throws, naming it, when the reply holds none. */
export async function createWorldItem(page, entry, track) {
  return (await createWorldItems(page, [entry], track))[0];
}

export async function createSystem(page, { name, description }, track) {
  const systemId = await page.evaluate(
    async (data) => (await game.fabricate.getCraftingSystemManager().createSystem(data)).id,
    { name, description }
  );
  track('system', [systemId]);
  return systemId;
}

/** Adds the item at `uuid` as a component; with `track`, the component joins the rollback. */
export async function addComponent(page, systemId, uuid, track = null) {
  const componentId = await page.evaluate(
    async ({ systemId, uuid }) =>
      (await game.fabricate.getCraftingSystemManager().addItemFromUuid(systemId, uuid)).item.id,
    { systemId, uuid }
  );
  track?.('component', [componentId], { systemId });
  return componentId;
}

export async function writeSystem(page, systemId, update) {
  await page.evaluate(
    async ({ systemId, update }) => {
      await game.fabricate.getCraftingSystemManager().updateSystem(systemId, update);
    },
    { systemId, update }
  );
}

/** Writes the `prior` a patch answered back onto the system. */
export const restoreSystem = writeSystem;

/**
 * Reads the system's `pick` keys into a deep-cloned `prior`, hands it to `onPrior`, then writes
 * `apply(copy of prior)` in a second evaluate; answers `prior`.
 */
export async function patchSystem(page, systemId, { pick, apply }, onPrior = () => {}) {
  const prior = await page.evaluate(
    async ({ systemId, pick }) => {
      const system = await game.fabricate.getCraftingSystemManager().getSystem(systemId);
      return foundry.utils.deepClone(Object.fromEntries(pick.map((key) => [key, system[key]])));
    },
    { systemId, pick }
  );
  onPrior(prior);
  await writeSystem(page, systemId, apply(structuredClone(prior)));
  return prior;
}

/** `patchSystem` around `body`, restoring whatever happens once `prior` was read. */
export async function withSystemPatch(
  page,
  systemId,
  change,
  body,
  { restore = restoreSystem } = {}
) {
  let prior = null;
  await withRestore(
    async () => {
      await patchSystem(page, systemId, change, (read) => {
        prior = read;
      });
      await body();
    },
    async () => {
      if (prior !== null) await restore(page, systemId, prior);
    }
  );
}

/** The iterative forge settings: global visibility, chat output on, multi-step off. */
export async function configureIterativeSystem(page, systemId, { routed, library }) {
  await patchSystem(page, systemId, {
    pick: ['features', 'craftingCheck'],
    apply: (current) => ({
      resolutionMode: 'iterative',
      // the player must see the recipe for its check to be public, so the facade posts the player's own roll
      visibilityMode: 'global',
      features: { ...current.features, chatOutput: true, multiStepRecipes: false },
      craftingCheck: { ...current.craftingCheck, routed },
      iterative: library,
    }),
  });
}

/**
 * A one-ingredient recipe awarding one `result.componentId`; `result`'s other keys join its one
 * group, and an `iterative` recipe produces it when the step succeeds.
 */
export function recipeData({
  name,
  description,
  systemId,
  img,
  ingredientName = 'Ingot',
  ingredientComponentId,
  result: { name: groupName, componentId, ...group },
  iterative,
}) {
  const option = { quantity: 1, match: { type: 'component', componentId: ingredientComponentId } };
  return {
    name,
    description,
    craftingSystemId: systemId,
    img,
    ingredientSets: [{ ingredientGroups: [{ name: ingredientName, options: [option] }] }],
    resultGroups: [
      {
        name: groupName,
        ...(iterative && { producedWhen: structuredClone(SUCCESS) }),
        ...group,
        results: [{ componentId, quantity: 1 }],
      },
    ],
    ...(iterative && { iterative }),
  };
}

export async function createRecipe(page, data, track) {
  const recipeId = await page.evaluate(
    async (data) => (await game.fabricate.getRecipeManager().createRecipe(data)).id,
    data
  );
  track('recipe', [recipeId]);
  return recipeId;
}

/** Grants the actor knowledge of the recipe. */
export async function grantKnowledge(page, { actorId, recipeId }) {
  await page.evaluate(
    async (request) => {
      await game.fabricate.grantRecipeKnowledge(request);
    },
    { actorId, recipeId }
  );
}

/** Writes the actor's learned-recipes flag back to `learned`, deleting it when that is null. */
export async function restoreLearnedRecipes(page, actorId, learned) {
  await page.evaluate(
    async ({ actorId, learned }) => {
      const actor = game.actors.get(actorId);
      // The forced form matches `forcedDeletionEntry` in src/config/flags.js and avoids V14's
      // deprecation of a hand-built `-=` key.
      const Forced = foundry.data?.operators?.ForcedDeletion;
      const parent = 'flags.fabricate.fabricate';
      await actor.update(
        Forced
          ? { [`${parent}.learnedRecipes`]: new Forced() }
          : { [`${parent}.-=learnedRecipes`]: null }
      );
      if (learned) await actor.setFlag('fabricate', 'fabricate.learnedRecipes', learned);
    },
    { actorId, learned }
  );
}

/** The crafter's copy of a world item, its source kept in `flags.core.sourceId`. */
export function heldCopy({ name, type, img, uuid }) {
  return { name, type, img, flags: { core: { sourceId: uuid } } };
}

/** Deletes the crafter's copies among `ids` it still holds, in one strict batch; none is no call. */
export async function deleteHeldCopies(page, crafterId, ids) {
  await page.evaluate(
    async ({ crafterId, ids }) => {
      const actor = game.actors.get(crafterId);
      const present = [...new Set(ids)].filter((id) => actor?.items.has(id));
      if (present.length > 0) await actor.deleteEmbeddedDocuments('Item', present);
    },
    { crafterId, ids }
  );
}

/**
 * One embedded batch on the crafter; answers and tracks the ids its reply holds, then fails a reply
 * short of `entries`.
 */
export async function giveHeld(page, crafterId, entries, track) {
  const held = await page.evaluate(
    async ({ crafterId, entries }) =>
      ((await game.actors.get(crafterId).createEmbeddedDocuments('Item', entries)) ?? []).map(
        ({ id, name }) => ({ id, name })
      ),
    { crafterId, entries }
  );
  track(
    'held',
    held.map(({ id }) => id),
    { crafterId }
  );
  if (held.length < entries.length) {
    throw refusal(
      ITERATIVE_FORGE_CODES.HELD_SHORT,
      `gave ${held.length} of ${entries.length} held copies`
    );
  }
  return held;
}

const INGOT_IMG = 'icons/commodities/metal/ingot-iron.webp';

/**
 * An ingot and a bar, both components of `systemId`, a recipe consuming one ingot and awarding the
 * bar, and `ingotCount` ingots held. Components are tracked unless the seed owns the system.
 */
export async function seedRecipeOn(
  page,
  { crafterId, systemId, names, description, recipeBlock, ingotCount = 1, systemOwned = false },
  track
) {
  const ingot = await createWorldItem(page, { name: names.ingotName, img: INGOT_IMG }, track);
  const bar = await createWorldItem(page, { name: names.barName, img: INGOT_IMG }, track);
  const componentTrack = systemOwned ? null : track;
  const ingotId = await addComponent(page, systemId, ingot.uuid, componentTrack);
  const barComponentId = await addComponent(page, systemId, bar.uuid, componentTrack);
  const data = recipeData({
    name: names.recipeName,
    description,
    systemId,
    img: INGOT_IMG,
    ingredientComponentId: ingotId,
    result: { name: 'Bar', componentId: barComponentId },
    iterative: recipeBlock,
  });
  const recipeId = await createRecipe(page, data, track);
  const copies = Array.from({ length: ingotCount }, () => heldCopy(ingot));
  await giveHeld(page, crafterId, copies, track);
  return { recipeId, itemIds: [ingot.id, bar.id], barComponentId, barName: bar.name };
}

/**
 * The shared one-recipe seed on a forge it does not own; `names` is `{ ingotName, barName,
 * recipeName }`. Answers `{ recipeId, itemIds, barComponentId, barName }`.
 */
export async function seedIterativeRecipe(page, spec, register) {
  return await seedWithRollback(page, register, (track) => seedRecipeOn(page, spec, track));
}

/**
 * An iterative forge of its own: `spec.items` made in order, the system, each item a component,
 * the configured library (`spec.library`, or its builder over the component ids), a recipe
 * consuming and awarding the first component, and one held copy of each item.
 */
export async function seedForgeOn(page, spec, track) {
  const items = [];
  for (const entry of spec.items) items.push(await createWorldItem(page, entry, track));
  const systemId = await createSystem(page, spec.system, track);
  const componentIds = [];
  for (const item of items) componentIds.push(await addComponent(page, systemId, item.uuid));
  const library = typeof spec.library === 'function' ? spec.library(componentIds) : spec.library;
  await configureIterativeSystem(page, systemId, { routed: spec.routed, library });
  const data = recipeData({
    name: spec.recipe.name,
    description: spec.recipe.description,
    systemId,
    img: items[0].img,
    ingredientComponentId: componentIds[0],
    result: { name: spec.recipe.resultName, componentId: componentIds[0] },
    iterative: spec.recipe.iterative,
  });
  const recipeId = await createRecipe(page, data, track);
  const held = await giveHeld(page, spec.crafterId, items.map(heldCopy), track);
  return { systemId, recipeId, itemIds: items.map(({ id }) => id), componentIds, held };
}

/** `seedForgeOn` with rollback; answers `{ systemId, recipeId, itemIds, componentIds, held }`. */
export async function seedForge(page, spec, register) {
  return await seedWithRollback(page, register, (track) => seedForgeOn(page, spec, track));
}
