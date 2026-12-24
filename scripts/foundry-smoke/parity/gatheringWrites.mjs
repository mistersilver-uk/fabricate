/**
 * The writes every gathering parity seed shares. The `page.evaluate` bodies write only through the
 * crafting system manager, the environment store, the public gathering attempt and the
 * `gatheringConfig` setting the module itself writes; each is self-contained, as an evaluated body
 * sees no module scope. The Node-side helpers turn a spec's item keys into the component ids a
 * system made them under, so every seed resolves its tasks the same way.
 */

/** The routed check every gathering parity system carries: one relative Success tier. */
export const PARITY_ROUTED = Object.freeze({
  rollFormula: '1d20 + @skills.nat.total',
  type: 'relative',
  dc: 12,
  relativeOutcomes: [
    { id: 'failure', name: 'Failure', success: false, dc: -100 },
    { id: 'success', name: 'Success', success: true, dc: 0 },
  ],
  fixedOutcomes: [],
});

const rowsWith = (rows, ids) =>
  (rows ?? []).map(({ item, ...row }) => ({ ...row, componentId: ids[item] }));

/**
 * `entry` (a spec task) with each `item` key replaced by the component id `ids` names for it. A
 * task stored under the legacy `itemDrops` key keeps that key alone, as an older world stored it.
 */
export function withComponents(entry, ids) {
  return {
    ...entry,
    ...(entry.itemDrops
      ? { itemDrops: rowsWith(entry.itemDrops, ids) }
      : { dropRows: rowsWith(entry.dropRows, ids) }),
    resultGroups: (entry.resultGroups ?? []).map((group) => ({
      ...group,
      results: rowsWith(group.results, ids),
    })),
  };
}

/**
 * In-page: create each of `items` (`{ _id, name, img }`) that the world lacks, as the system's
 * loot type (else its first type that is not `base`); answers the ids created.
 */
export async function createParityItems({ items }) {
  const types = [...(game.documentTypes?.Item ?? [])];
  const type = types.includes('loot') ? 'loot' : types.find((t) => t !== 'base') || types[0];
  const missing = items.filter((item) => !game.items.get(item._id));
  if (missing.length === 0) return [];
  const made = await Item.createDocuments(
    missing.map((item) => ({ ...item, type })),
    { keepId: true }
  );
  return made.map((item) => item.id);
}

/**
 * In-page: create the system `name`, add each world item of `items` (`{ key: itemId }`) as a
 * component, apply `patches[key]` to that component, then `update` to the system; answers
 * `{ id, name, components }`, `components` each key's component id.
 */
export async function createGatheringSystem({ name, description, items, update, patches = {} }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const system = await csm.createSystem({ name, description });
  const components = {};
  for (const [key, itemId] of Object.entries(items)) {
    const source = game.items.get(itemId);
    if (!source) throw new Error(`the gathering item ${key} is missing`);
    const { item } = await csm.addItemFromUuid(system.id, source.uuid);
    if (patches[key]) await csm.updateItem(system.id, item.id, patches[key]);
    components[key] = item.id;
  }
  if (update) await csm.updateSystem(system.id, update);
  return { id: system.id, name, components };
}

/**
 * In-page: store each slice of `slices` (`{ systemId: slice }`) as that system's whole gathering
 * slice, every other system's left as stored; answers the stored system ids.
 */
export async function storeGatheringSlices({ slices }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig') || {});
  config.systems = { ...config.systems, ...slices };
  await game.settings.set('fabricate', 'gatheringConfig', config);
  return Object.keys(slices);
}

/**
 * In-page: change `systemId`'s stored slice in place: `set` fields written, `unset` fields
 * removed, each task of `tasks` (`{ taskId: fields }`) given its fields, and `append` tasks added;
 * everything else is kept. Answers the slice as stored.
 */
export async function patchGatheringSlice({
  systemId,
  set = {},
  unset = [],
  tasks = {},
  append = [],
}) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig') || {});
  const slice = config.systems?.[systemId];
  if (!slice) {
    throw Object.assign(new Error(`no gathering slice for ${systemId}`), {
      missingSlice: systemId,
    });
  }
  Object.assign(slice, set);
  for (const field of unset) delete slice[field];
  slice.tasks = [
    ...(slice.tasks ?? []).map((task) => (tasks[task.id] ? { ...task, ...tasks[task.id] } : task)),
    ...append,
  ];
  await game.settings.set('fabricate', 'gatheringConfig', config);
  return game.settings.get('fabricate', 'gatheringConfig').systems[systemId];
}

/** In-page: `systemId`'s stored gathering slice, or null. */
export function storedSlice({ systemId }) {
  return game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId] ?? null;
}

/**
 * In-page: create each of `environments` (`{ id, systemId, name, taskIds }`), targeted and
 * composed by hand, every listed task enabled.
 */
export async function createGatheringEnvironments({ environments, purpose }) {
  const store = game.fabricate.getGatheringEnvironmentStore();
  for (const environment of environments) {
    await store.create({
      id: environment.id,
      craftingSystemId: environment.systemId,
      name: environment.name,
      description: `${environment.name}, for ${purpose}.`,
      img: 'icons/magic/nature/tree-spirit-green.webp',
      enabled: true,
      selectionMode: 'targeted',
      compositionMode: 'manual',
      enabledTaskIds: environment.taskIds,
    });
  }
  return environments.map((environment) => environment.id);
}

/**
 * In-page: switch realms on for `systemId` and create `environment` (`{ id, name, taskIds }`),
 * which requires `realmName`, a realm no party is in; answers what `removeRealmLockedEnvironment`
 * needs to put the world back.
 */
export async function createRealmLockedEnvironment({ systemId, realmName, environment }) {
  const systems = game.fabricate.getCraftingSystemManager();
  const realms = game.fabricate.getGatheringRealmStore();
  const environments = game.fabricate.getGatheringEnvironmentStore();
  const previous = structuredClone(systems.getSystem(systemId).gatheringRealmSettings ?? {});
  const made = { systemId, realmId: null, environmentId: null, previous };
  try {
    await systems.updateSystem(systemId, {
      gatheringRealmSettings: { ...previous, enabled: true },
    });
    made.realmId = (await realms.create({ name: realmName, enabled: true })).id;
    await environments.create({
      id: environment.id,
      craftingSystemId: systemId,
      name: environment.name,
      description: `${environment.name}, for the gathering rows.`,
      img: 'icons/magic/nature/tree-spirit-green.webp',
      enabled: true,
      selectionMode: 'targeted',
      compositionMode: 'manual',
      enabledTaskIds: environment.taskIds,
      includedRealmIds: [made.realmId],
    });
    made.environmentId = environment.id;
    return made;
  } catch (error) {
    // Put back what was written before the failure, then report the failure itself.
    if (made.realmId) await realms.delete(made.realmId, { environmentStore: environments });
    await systems.updateSystem(systemId, { gatheringRealmSettings: previous });
    throw error;
  }
}

/** In-page: undo `createRealmLockedEnvironment` from the `made` it answered. */
export async function removeRealmLockedEnvironment({ systemId, realmId, environmentId, previous }) {
  const environments = game.fabricate.getGatheringEnvironmentStore();
  if (environmentId) await environments.delete(environmentId);
  await game.fabricate.getGatheringRealmStore().delete(realmId, { environmentStore: environments });
  await game.fabricate
    .getCraftingSystemManager()
    .updateSystem(systemId, { gatheringRealmSettings: previous });
}

/**
 * In-page: start `taskId` in `environmentId` for `actorId`, through the public attempt, and answer
 * its run id once it waits; a given `completionMode` is passed and checked as stored. Throws,
 * naming the refusal, when the start is refused or the run does not wait.
 */
export async function startTimedRun({ actorId, environmentId, taskId, completionMode }) {
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const started = await game.fabricate.startGatheringAttempt({
    rememberedActorId: actorId,
    environmentId,
    taskId,
    ...(completionMode && { completionMode }),
  });
  const runs = game.fabricate.getGatheringRunManager();
  const waiting = started?.runId && runs.getActiveRun(game.actors.get(actorId), started.runId);
  if (started?.accepted !== true || waiting?.status !== 'waitingTime') {
    const reason = started?.blockedReasons?.[0]?.code ?? started?.code ?? started?.state;
    throw new Error(`the timed run of ${taskId} did not start waiting: ${JSON.stringify(reason)}`);
  }
  if (completionMode && (waiting.completionMode ?? 'manual') !== completionMode) {
    throw new Error(
      `the timed run of ${taskId} stores completion ${waiting.completionMode}, not ${completionMode}`
    );
  }
  return started.runId;
}
