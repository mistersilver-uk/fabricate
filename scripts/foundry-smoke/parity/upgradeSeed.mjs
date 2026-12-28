/**
 * The upgrade rows' worlds, stored as a 1.37.0 world holds them: each slice stores no mode, each
 * task its own `resolutionMode` (none read as d100), each system's gathering check the switch
 * 1.37.0's normalizer wrote (an untouched one stored `false`), and `migrationVersion` `1.37.0`.
 * Nothing here runs the migration: the rows reload the GM client and the module runs it on boot.
 * `upgradeSeedSpec` is the Node-side data; `seedUpgradeWorld` writes it through the shared
 * gathering writes (`gatheringWrites.mjs`), and the rest are `page.evaluate` bodies writing only
 * through the module's own managers, run store and world settings.
 */

import { parityId } from './determinism.mjs';
import { gatheringSeedSpec } from './gatheringSeed.mjs';
import {
  PARITY_ROUTED,
  createGatheringEnvironments,
  createGatheringSystem,
  createParityItems,
  storeGatheringSlices,
  withComponents,
} from './gatheringWrites.mjs';

/** The version the rows store before each reload, and the one the upgrade must leave. */
export const OLD_VERSION = '1.37.0';
/** The version a reload stores: the last registered migration's. */
export const UPGRADED_VERSION = '1.40.0';

const drop = (id, item, dropRate) => ({ id, item, quantity: 1, dropRate, enabled: true });
const success = (id, resultId, item) => [
  { id, name: 'Success', results: [{ id: resultId, item, quantity: 1 }] },
];
const HOUR = { minutes: 0, hours: 1, days: 0, months: 0, years: 0 };
/** `img` is relative to core Foundry's `icons/`: every path is one the 14.365 release ships. */
const task = (id, name, img, extra) => ({
  id,
  name,
  description: `${name}, for the upgrade rows.`,
  img: `icons/${img}`,
  enabled: true,
  itemSelectionMode: 'highestRankedDrop',
  ...extra,
});

/** The row id the election gives the converted task's one result: `<task>-drop-<result id>`. */
export const convertedRowId = (taskId, resultId) => `${taskId}-drop-${resultId}`;

/**
 * Two worlds, seeded one after the other with a reload between. `d100` holds only d100 tasks, one
 * naming its mode and one naming none, so its upgrade changes no task. `mixed` holds three systems
 * each of whose tasks mostly use one mode: Ashgrove elects d100 and converts its no-roll task and
 * switches off its routed one; Brindle elects Routed and switches off its timed d100 task, whose
 * run starts before the reload; Millbrook's no-roll tasks elect Simple. Each `item` names an
 * `items` key; `eel` is the upgrade rows' own item.
 */
export function upgradeSeedSpec() {
  const gathering = gatheringSeedSpec().items;
  return {
    items: { ...gathering, eel: parityId('item', 'upgrade:eel') },
    ownItems: {
      eel: { name: 'Fen Eel', img: 'icons/consumables/meat/fillet-fish-pink-teal.webp' },
    },
    routed: PARITY_ROUTED,
    d100: {
      copperleaf: {
        name: 'Copperleaf Foraging',
        check: false,
        tasks: [
          task(
            'parity-copper-acorn',
            'Gather Acorns',
            'consumables/nuts/acorn-glowing-brown.webp',
            {
              resolutionMode: 'd100',
              dropRows: [drop('parity-copper-acorn-drop', 'herb', 70)],
            }
          ),
          task('parity-copper-bark', 'Peel Copper Bark', 'commodities/wood/bark-brown-red.webp', {
            dropRows: [drop('parity-copper-bark-drop', 'root', 40)],
          }),
        ],
      },
    },
    mixed: {
      ashgrove: {
        name: 'Ashgrove Gathering',
        elects: 'd100',
        check: false,
        tasks: [
          task('parity-ash-keys', 'Gather Ash Keys', 'commodities/wood/bark-beige.webp', {
            resolutionMode: 'd100',
            dropRows: [drop('parity-ash-keys-drop', 'herb', 60)],
          }),
          task('parity-ash-bark', 'Strip Ash Bark', 'commodities/wood/bamboo-brown.webp', {
            dropRows: [drop('parity-ash-bark-drop', 'root', 45)],
          }),
          task(
            'parity-ash-rowan',
            'Pick Rowan Berries',
            'consumables/fruit/berries-hanging-red.webp',
            {
              resolutionMode: 'straight',
              resultGroups: success('parity-ash-rowan-success', 'rowan', 'herb'),
            }
          ),
          task('parity-ash-signs', 'Read the Ash Signs', 'tools/scribal/ink-quill-red.webp', {
            resolutionMode: 'routed',
            resultGroups: success('parity-ash-signs-success', 'sign', 'moss'),
          }),
        ],
        convertedTaskId: 'parity-ash-rowan',
        convertedResultId: 'rowan',
        switchedOffTaskId: 'parity-ash-signs',
      },
      brindle: {
        name: 'Brindle Fen Trapping',
        elects: 'routed',
        check: true,
        tasks: [
          task('parity-fen-reeds', 'Cut Fen Reeds', 'consumables/plants/grass-leaves-green.webp', {
            resolutionMode: 'routed',
            resultGroups: success('parity-fen-reeds-success', 'reed', 'moss'),
          }),
          task(
            'parity-fen-peat',
            'Lift Fen Peat',
            'consumables/plants/dried-herb-bundle-brown.webp',
            {
              resolutionMode: 'routed',
              resultGroups: success('parity-fen-peat-success', 'peat', 'root'),
            }
          ),
          task('parity-fen-eels', 'Set Eel Traps', 'tools/fishing/basket-blue-tan.webp', {
            resolutionMode: 'd100',
            dropRows: [drop('parity-fen-eels-drop', 'eel', 100)],
            timeRequirement: HOUR,
          }),
        ],
        timedTaskId: 'parity-fen-eels',
      },
      millbrook: {
        name: 'Millbrook Picking',
        elects: 'simple',
        check: false,
        tasks: [
          task('parity-mill-cress', 'Pick Watercress', 'consumables/plants/leaf-herb-green.webp', {
            resolutionMode: 'straight',
            resultGroups: success('parity-mill-cress-success', 'cress', 'herb'),
            timeRequirement: HOUR,
          }),
          task(
            'parity-mill-sorrel',
            'Pick Sorrel',
            'consumables/plants/herb-tied-bundle-green.webp',
            {
              resolutionMode: 'straight',
              resultGroups: success('parity-mill-sorrel-success', 'sorrel', 'root'),
              timeRequirement: HOUR,
            }
          ),
          // Outvoted by the Simple tasks, so the upgrade switches it off, marked d100.
          task(
            'parity-mill-mint',
            'Pick Water Mint',
            'consumables/plants/grass-leaves-green.webp',
            {
              resolutionMode: 'd100',
              dropRows: [drop('parity-mill-mint-drop', 'herb', 100)],
              timeRequirement: HOUR,
            }
          ),
        ],
        simpleTaskId: 'parity-mill-cress',
        /** Started before the reload to finish by world time alone, awarding its `root` item. */
        automaticTaskId: 'parity-mill-sorrel',
        automaticItem: 'root',
        /**
         * Started before the reload with no start snapshot, to finish by world time alone once the
         * upgrade has switched it off: resolved from the library in its marker's mode, d100,
         * awarding its `herb` item.
         */
        switchedOffTaskId: 'parity-mill-mint',
        switchedOffItem: 'herb',
      },
    },
    // The d100 world's own environment, where its player meets the world awaiting the upgrade.
    d100Environments: {
      copperleaf: { id: parityId('environment', 'upgrade:copper'), name: 'Copperleaf Hollow' },
    },
    environments: {
      brindle: { id: parityId('environment', 'upgrade:fen'), name: 'Brindle Sedge Margin' },
      millbrook: { id: parityId('environment', 'upgrade:mill'), name: 'Millbrook Weir Bank' },
    },
  };
}

/** In-page: store `version` as the world's `migrationVersion`. */
export async function storeMigrationVersion({ version }) {
  await game.settings.set('fabricate', 'migrationVersion', version);
  return game.settings.get('fabricate', 'migrationVersion');
}

/**
 * Create each system of `systems` (a spec world), its components, check switch and mode-less
 * slice, and an environment for each key of `environments`; answers each key's `{ id, name }`.
 * Items in `ownItems` are created first; every other item already exists.
 */
export async function seedUpgradeWorld(page, { spec, systems, environments = {} }) {
  await page.evaluate(createParityItems, {
    items: Object.entries(spec.ownItems).map(([key, item]) => ({ _id: spec.items[key], ...item })),
  });
  const made = {};
  const slices = {};
  for (const [key, entry] of Object.entries(systems)) {
    const system = await page.evaluate(createGatheringSystem, {
      name: entry.name,
      description: `${entry.name}, for the upgrade rows.`,
      items: spec.items,
      update: {
        features: { gathering: true },
        gatheringCraftingCheck: { enabled: entry.check, routed: spec.routed },
      },
    });
    // A 1.37.0 slice: no mode of its own; each task keeps the mode it was authored for.
    slices[system.id] = {
      tasks: entry.tasks.map((value) => withComponents(value, system.components)),
    };
    made[key] = { id: system.id, name: entry.name };
  }
  await page.evaluate(storeGatheringSlices, { slices });
  await page.evaluate(createGatheringEnvironments, {
    purpose: 'the upgrade rows',
    environments: Object.entries(environments).map(([key, environment]) => ({
      ...environment,
      systemId: made[key].id,
      taskIds: systems[key].tasks.map((entry) => entry.id),
    })),
  });
  return made;
}

/**
 * In-page: ask to start `taskId` in `environmentId` for `actorId`, as the player's client does;
 * answers whether it was accepted, its refusal codes and any run id. A refusal is the answer, not
 * an error: the row asserts it.
 */
export async function attemptStart({ actorId, environmentId, taskId }) {
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const started = await game.fabricate.startGatheringAttempt({
    rememberedActorId: actorId,
    environmentId,
    taskId,
  });
  return {
    accepted: started?.accepted === true,
    codes: [...(started?.blockedReasons ?? []).map((reason) => reason?.code), started?.code].filter(
      (code) => typeof code === 'string'
    ),
    runId: started?.runId ?? null,
  };
}

/**
 * The start snapshot a released Fabricate stored, as v1.16.0 (tag commit 0fcd2186) wrote it for a
 * run in a world below the mode upgrade: `takeRunSnapshot`'s keys but `routing`, its `task` the
 * runtime task with its own authored `resolutionMode` and no `checkEnabled`, which only a stored
 * system mode stamps. Every other field but the four `1.41.0` retired is the shape 1.40.0 writes.
 */
export const RELEASED_SNAPSHOT_KEYS = Object.freeze([
  'task',
  'check',
  'events',
  'rules',
  'useLegacyTaskItemSelectionMode',
  'eventSelectionMode',
  'eventLimit',
  'eventPolicy',
  'conditions',
]);

/**
 * `snapshot`, a start snapshot the current build stored, as v1.16.0 stored it for a task authored
 * `mode`. A release stored no system rules in this world, so it recorded that the task's own
 * reward selection was used and the place's own event values, which `1.41.0` no longer writes:
 * the defaults the place stored, which its `rules` read as too. Its task held its own reward
 * selection, after its mode: the default, as no parity task stores one.
 */
export function releasedRunSnapshot(snapshot, mode) {
  const { checkEnabled: _stamped, itemSelectionMode: _own, ...task } = snapshot.task;
  const rules = snapshot.rules ?? {};
  const released = {
    ...snapshot,
    task: withOwnRewardSelection({ ...task, resolutionMode: mode }),
    useLegacyTaskItemSelectionMode: true,
    eventSelectionMode: rules.eventSelectionMode ?? 'allDrops',
    eventLimit: rules.eventLimit ?? 1,
    eventPolicy: rules.eventPolicy ?? 'successWithEvent',
  };
  return Object.fromEntries(RELEASED_SNAPSHOT_KEYS.map((key) => [key, released[key]]));
}

/** `task` with the reward selection a released build stored after its `resolutionMode`. */
function withOwnRewardSelection(task) {
  return Object.fromEntries(
    Object.entries(task).flatMap((entry) =>
      entry[0] === 'resolutionMode' ? [entry, ['itemSelectionMode', 'highestRankedDrop']] : [entry]
    )
  );
}

/** In-page: `runId`'s stored start snapshot for `actorId`, or null for a run that stores none. */
export function storedRunSnapshot({ actorId, runId }) {
  const run = game.fabricate.getGatheringRunManager().getRun(game.actors.get(actorId), runId);
  if (!run) throw new Error(`no stored run ${runId}`);
  return run.economyEvidence?.runtimeSnapshot ?? null;
}

/**
 * In-page: store `snapshot` as `runId`'s start snapshot, or none for null, as a released Fabricate
 * left it in the actor's run flag. The run store's own write merges into the stored run, so it can
 * neither drop the snapshot nor a key a release never wrote, and a write that drops only keys
 * changes nothing and is refused as unacknowledged. So the stored snapshot is deleted outright
 * (`-=`) and the new one written in its place; then the flag, and the run as the store reads it
 * afresh, are read back, and must agree. Answers the snapshot as stored.
 */
export async function storeRunSnapshot({ actorId, runId, snapshot }) {
  const actor = game.actors.get(actorId);
  const runs = game.fabricate.getGatheringRunManager();
  const storedRun = () => actor.getFlag('fabricate', 'gatheringRuns')?.active?.[runId] ?? null;
  if (!storedRun())
    throw Object.assign(new Error(`no stored active run ${runId}`), { missingRun: runId });
  const evidence = `flags.fabricate.gatheringRuns.active.${runId}.economyEvidence`;
  if (storedRun().economyEvidence?.runtimeSnapshot) {
    await actor.update({ [`${evidence}.-=runtimeSnapshot`]: null });
  }
  if (snapshot) await actor.update({ [`${evidence}.runtimeSnapshot`]: snapshot });
  runs.invalidateCache(actor);
  const stored = storedRun()?.economyEvidence?.runtimeSnapshot ?? null;
  const read = runs.getRun(actor, runId)?.economyEvidence?.runtimeSnapshot ?? null;
  if (JSON.stringify(stored) !== JSON.stringify(read)) {
    throw Object.assign(
      new Error(
        `PRODUCT DEFECT? the run store reads ${runId}'s start snapshot as ${JSON.stringify(read)}, not as stored: ${JSON.stringify(stored)}`
      ),
      { misreadRun: runId, stored, read }
    );
  }
  return stored;
}

/** In-page: remove `runId` from `actorId`'s active runs, leaving no history of it. */
export async function clearRun({ actorId, runId }) {
  const removed = await game.fabricate
    .getGatheringRunManager()
    .clearActiveRun(game.actors.get(actorId), runId);
  return Boolean(removed);
}

/**
 * In-page: every Fabricate world setting as stored, by key: its raw stored value and the time its
 * document was last written. Two readings differ when anything wrote a setting between them, even
 * the same value again.
 */
export function fabricateWorldSettings() {
  const stored = [...(game.settings.storage.get('world')?.values?.() ?? [])];
  return stored
    .filter((setting) => setting.key?.startsWith('fabricate.'))
    .map((setting) => ({
      key: setting.key,
      value: JSON.stringify(setting._source?.value ?? setting.value ?? null),
      written: setting._stats?.modifiedTime ?? null,
    }))
    .toSorted((a, b) => a.key.localeCompare(b.key));
}

/**
 * In-page: the stored world as the migration reads it, deep-cloned: `migrationVersion`, the
 * crafting systems and the gathering config.
 */
export function worldSnapshot() {
  const clone = (value) => JSON.parse(JSON.stringify(value ?? null));
  return {
    version: game.settings.get('fabricate', 'migrationVersion'),
    systems: clone(game.settings.get('fabricate', 'craftingSystems')),
    gatheringConfig: clone(game.settings.get('fabricate', 'gatheringConfig')),
  };
}

/** In-page: delete every crafting system not in `keep`; answers the deleted ids. */
export async function deleteSystemsExcept({ keep }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const kept = new Set(keep);
  const deleted = [];
  for (const system of csm.getSystems()) {
    if (kept.has(system.id)) continue;
    await csm.deleteSystem(system.id);
    deleted.push(system.id);
  }
  return deleted;
}

/**
 * A bundle as 1.37.0 exported `systemId` of `snapshot` (a {@link worldSnapshot} taken before the
 * upgrade): schema 6, which 1.38.0 kept, the system record and its mode-less slice.
 */
export function legacyBundle(snapshot, systemId) {
  const system = snapshot.systems.find((entry) => entry.id === systemId);
  const slice = snapshot.gatheringConfig?.systems?.[systemId];
  if (!system || !slice) throw new Error(`the snapshot holds no system ${systemId}`);
  return {
    schemaVersion: 6,
    fabricateVersion: OLD_VERSION,
    exportedAt: '2026-12-01T12:00:00.000Z',
    runtimeStateIncluded: false,
    system,
    recipes: [],
    gatheringEnvironments: [],
    gatheringConfig: { system: slice, shared: {} },
  };
}
