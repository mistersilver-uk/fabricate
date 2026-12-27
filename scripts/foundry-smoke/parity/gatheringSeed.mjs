/**
 * The gathering rows' world. `gatheringSeedSpec` is the Node-side data; `seedGathering` and
 * `restoreGatheringMode` write it through the shared gathering writes (`gatheringWrites.mjs`),
 * which write only through the module's own managers, store, attempt and settings.
 */

import { parityId } from './determinism.mjs';
import {
  PARITY_ROUTED,
  createGatheringEnvironments,
  createGatheringSystem,
  createParityItems,
  patchGatheringSlice,
  startTimedRun,
  storeGatheringSlices,
  withComponents,
} from './gatheringWrites.mjs';

export const GATHERING_SYSTEM = 'Wildwood Foraging';
export const LEGACY_SYSTEM = 'Hedgerow Gleaning';

const drop = (id, item, dropRate) => ({ id, item, quantity: 1, dropRate, enabled: true });
// A Success set, listing the routed check's Success tier as a GM's pick on the task does.
const group = (id, item) => ({
  id,
  name: 'Success',
  checkOutcomeIds: ['success'],
  results: [{ item, quantity: 1 }],
});
const task = (id, name, img, extra) => ({
  id,
  name,
  description: `${name}, for the gathering rows.`,
  img: `icons/${img}`,
  enabled: true,
  itemSelectionMode: 'highestRankedDrop',
  ...extra,
});

/**
 * The seed: Wildwood stores d100 with its check on, a two-tier routed formula and no progressive
 * one; two tasks hold d100 drops only, two hold a Success group, and the timed one is started so
 * one run waits. Hedgerow stores no mode. Each `item` names an `items` key, made a component.
 */
export function gatheringSeedSpec() {
  const item = (key) => parityId('item', `gathering:${key}`);
  return {
    names: { stored: GATHERING_SYSTEM, legacy: LEGACY_SYSTEM },
    items: { herb: item('herb'), root: item('root'), moss: item('moss'), frond: item('frond') },
    environmentId: parityId('environment', 'gathering:glade'),
    lockedEnvironment: {
      id: parityId('environment', 'gathering:sealed'),
      name: 'Sealed Hollow',
      realmName: 'Sealed Vale',
    },
    timedTaskId: 'parity-gather-herbs',
    routed: PARITY_ROUTED,
    tasks: [
      task(
        'parity-gather-herbs',
        'Forage Wild Herbs',
        'consumables/plants/herb-tied-bundle-green.webp',
        {
          dropRows: [drop('parity-drop-herb', 'herb', 80)],
          timeRequirement: { minutes: 0, hours: 2, days: 0, months: 0, years: 0 },
        }
      ),
      task(
        'parity-gather-root',
        'Dig Bitterroot',
        'consumables/plants/dried-herb-bundle-brown.webp',
        {
          dropRows: [drop('parity-drop-root', 'root', 60)],
        }
      ),
      task(
        'parity-gather-moss',
        'Scrape Ridge Moss',
        'consumables/plants/grass-leaves-green.webp',
        {
          dropRows: [drop('parity-drop-moss', 'moss', 50)],
          resultGroups: [group('parity-moss-success', 'moss')],
        }
      ),
      task(
        'parity-gather-frond',
        'Cut Icecap Fronds',
        'consumables/plants/fern-sprig-stem-leaf-herb-green.webp',
        {
          resultGroups: [group('parity-frond-success', 'frond')],
        }
      ),
    ],
    legacyTask: task(
      'parity-glean-nettle',
      'Glean Nettles',
      'commodities/flowers/lily-bloom.webp',
      {
        dropRows: [drop('parity-drop-nettle', 'root', 70)],
      }
    ),
  };
}

/**
 * Create both systems, their components, slices and the environment, then start the timed task
 * for `actorId`, each write a `page.evaluate` of the shared gathering writes; answers
 * `{ systemId, legacyId, runId }`. Throws when the start is refused.
 */
export async function seedGathering(page, { actorId, spec }) {
  await page.evaluate(createParityItems, {
    items: Object.entries(spec.items).map(([key, id]) => ({
      _id: id,
      name: `Wild ${key}`,
      img: 'icons/svg/item-bag.svg',
    })),
  });
  const create = (name, update) =>
    page.evaluate(createGatheringSystem, {
      name,
      description: `${name}, for the gathering rows.`,
      items: spec.items,
      update,
    });
  const system = await create(spec.names.stored, {
    features: { gathering: true },
    gatheringCraftingCheck: { enabled: true, routed: spec.routed },
  });
  const legacy = await create(spec.names.legacy, { features: { gathering: true } });
  await page.evaluate(storeGatheringSlices, {
    slices: {
      [system.id]: {
        resolutionMode: 'd100',
        tasks: spec.tasks.map((entry) => withComponents(entry, system.components)),
      },
      [legacy.id]: { tasks: [withComponents(spec.legacyTask, legacy.components)] },
    },
  });
  await page.evaluate(createGatheringEnvironments, {
    purpose: 'the gathering rows',
    environments: [
      {
        id: spec.environmentId,
        systemId: system.id,
        name: 'Mossback Glade',
        taskIds: spec.tasks.map((entry) => entry.id),
      },
    ],
  });
  const runId = await page.evaluate(startTimedRun, {
    actorId,
    environmentId: spec.environmentId,
    taskId: spec.timedTaskId,
  });
  return { systemId: system.id, legacyId: legacy.id, runId };
}

/** Store `mode` on the system's slice again and switch its gathering check on. */
export async function restoreGatheringMode(page, { systemId, mode }) {
  await page.evaluate(patchGatheringSlice, { systemId, set: { resolutionMode: mode } });
  await page.evaluate(storeCheckEnabled, { systemId, enabled: true });
}

/** In-page: store `tiers` as `systemId`'s Routed task difficulty tiers, the rest of it kept. */
export async function storeRoutedTiers({ systemId, tiers }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const check = csm.getSystem(systemId).gatheringCraftingCheck;
  await csm.updateSystem(systemId, {
    gatheringCraftingCheck: { ...check, routed: { ...check.routed, tiers } },
  });
  return csm.getSystem(systemId).gatheringCraftingCheck.routed.tiers;
}

/** In-page: switch `systemId`'s gathering check to `enabled`, the rest of it kept. */
export async function storeCheckEnabled({ systemId, enabled }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const check = csm.getSystem(systemId).gatheringCraftingCheck;
  await csm.updateSystem(systemId, { gatheringCraftingCheck: { ...check, enabled } });
  return csm.getSystem(systemId).gatheringCraftingCheck.enabled;
}
