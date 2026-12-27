/**
 * The switched-off rows' world: six systems of their own, which store a mode the way the mode
 * election leaves them, each switched-off task stored as a conversion stores it (`enabled: false`
 * and its `modeSwitchOff` marker), and one marked task added to Hedgerow, which stores no mode.
 * `switchedOffSeedSpec` is the Node-side data; the seed and restores write it through the shared
 * gathering writes (`gatheringWrites.mjs`).
 */

import { gatheringSeedSpec, storeCheckEnabled } from './gatheringSeed.mjs';
import {
  PARITY_ROUTED,
  createGatheringSystem,
  patchGatheringSlice,
  storeGatheringSlices,
  storedSlice,
  withComponents,
} from './gatheringWrites.mjs';

const ITEMS = gatheringSeedSpec().items;
const LONG_SYSTEM =
  'Saltmarsh Reedcutting of the Grey Estuary, the Drowned Fens and the Long Southern Shore';
const LONG_TASK = 'Cut Sea-Lavender from the Tidal Flats below the Salt-White Southern Cliffs';

const drop = (id, item, dropRate) => ({ id, item, quantity: 1, dropRate, enabled: true });
// A Success set listing the routed check's Success tier, so a Routed task routes to it.
const success = (id, item) => [
  { id, name: 'Success', checkOutcomeIds: ['success'], results: [{ item, quantity: 1 }] },
];
/** `img` is relative to core Foundry's `icons/`: every path is one the 14.365 release ships. */
const task = (id, name, img, extra) => ({
  id,
  name,
  description: `${name}, for the switched-off rows.`,
  img: `icons/${img}`,
  enabled: true,
  itemSelectionMode: 'highestRankedDrop',
  ...extra,
});
/** A task the conversion switched off, as it stores one. */
const marked = (id, name, img, marker, extra) =>
  task(id, name, img, { ...extra, enabled: false, modeSwitchOff: marker });

/**
 * Each system: its stored `mode`, its check switch and tasks. `waiting` is d100 with a task whose
 * Success group d100 cannot read; `ready` is d100 with one whose drops sit under the legacy
 * `itemDrops` key; `long` draws the longest names and reason; `simple` stores Simple; `routedOff`
 * and `d100Off` store a mode that needs the check, switched off.
 */
export function switchedOffSeedSpec() {
  const plain = (id, name, img, item) =>
    task(id, name, img, { dropRows: [drop(`${id}-drop`, item, 60)] });
  return {
    items: ITEMS,
    systems: {
      waiting: {
        name: 'Fernbrake Cutting',
        mode: 'd100',
        check: true,
        markedTaskId: 'parity-fern-frond',
        tasks: [
          plain(
            'parity-fern-shoot',
            'Pick Fern Shoots',
            'consumables/plants/leaf-herb-green.webp',
            'herb'
          ),
          plain(
            'parity-fern-bark',
            'Strip Alder Bark',
            'consumables/plants/dried-herb-bundle-brown.webp',
            'root'
          ),
          marked(
            'parity-fern-frond',
            'Cut Frost Fronds',
            'consumables/plants/fern-sprig-stem-leaf-herb-green.webp',
            { mode: 'routed', reason: 'otherMode' },
            { resultGroups: success('parity-fern-frond-success', 'frond') }
          ),
        ],
      },
      long: {
        name: LONG_SYSTEM,
        mode: 'd100',
        check: true,
        markedTaskId: 'parity-salt-lavender',
        tasks: [
          plain(
            'parity-salt-reed',
            'Cut Marsh Reeds',
            'consumables/plants/grass-leaves-green.webp',
            'moss'
          ),
          marked(
            'parity-salt-lavender',
            LONG_TASK,
            'commodities/flowers/lily-bloom.webp',
            { mode: 'straight', reason: 'limitedRewards' },
            { resultGroups: success('parity-salt-lavender-success', 'herb') }
          ),
        ],
      },
      ready: {
        name: 'Thornbank Picking',
        mode: 'd100',
        check: true,
        markedTaskId: 'parity-thorn-sloe',
        tasks: [
          plain(
            'parity-thorn-haw',
            'Pick Hawthorn Berries',
            'consumables/plants/thorned-stem-brown.webp',
            'herb'
          ),
          // Its drops stored under the legacy `itemDrops` key, which d100 reads once normalized.
          marked(
            'parity-thorn-sloe',
            'Pick Sloes',
            'consumables/plants/herb-tied-bundle-green.webp',
            { mode: 'routed', reason: 'otherMode' },
            {
              itemDrops: [drop('parity-thorn-sloe-drop', 'root', 55)],
              resultGroups: success('parity-thorn-sloe-success', 'root'),
            }
          ),
        ],
      },
      simple: {
        name: 'Rushford Gathering',
        mode: 'simple',
        check: false,
        tasks: [
          task('parity-rush-reed', 'Pull Rushes', 'consumables/plants/grass-leaves-green.webp', {
            resultGroups: success('parity-rush-reed-success', 'moss'),
          }),
        ],
      },
      routedOff: {
        name: 'Brackenmoor Digging',
        mode: 'routed',
        check: false,
        tasks: [
          task(
            'parity-bracken-peat',
            'Cut Bog Peat',
            'consumables/plants/grass-leaves-green.webp',
            {
              resultGroups: success('parity-bracken-peat-success', 'moss'),
            }
          ),
        ],
      },
      d100Off: {
        name: 'Cinderfell Sifting',
        mode: 'd100',
        check: false,
        tasks: [
          plain(
            'parity-cinder-ash',
            'Sift Cinder Ash',
            'consumables/plants/dried-herb-bundle-brown.webp',
            'root'
          ),
        ],
      },
    },
    legacyTask: marked(
      'parity-glean-burdock',
      'Glean Burdock',
      'consumables/plants/grass-leaves-green.webp',
      { mode: 'routed', reason: 'otherMode' },
      { resultGroups: success('parity-glean-burdock-success', 'root') }
    ),
    routed: PARITY_ROUTED,
  };
}

/**
 * Create each system with its components, check and slice, and add the marked task to Hedgerow
 * (`legacyId`), under the component its seeded task already names; answers each system key's
 * `{ id, name }`. Every task's `item` names an `items` key.
 */
export async function seedSwitchedOff(page, { spec, legacyId }) {
  const systems = {};
  const slices = {};
  for (const [key, entry] of Object.entries(spec.systems)) {
    const system = await page.evaluate(createGatheringSystem, {
      name: entry.name,
      description: `${entry.name}, for the switched-off rows.`,
      items: spec.items,
      update: {
        features: { gathering: true },
        gatheringCraftingCheck: { enabled: entry.check, routed: spec.routed },
      },
    });
    slices[system.id] = {
      resolutionMode: entry.mode,
      tasks: entry.tasks.map((value) => withComponents(value, system.components)),
    };
    systems[key] = { id: system.id, name: entry.name };
  }
  await page.evaluate(storeGatheringSlices, { slices });
  const hedgerow = await page.evaluate(storedSlice, { systemId: legacyId });
  const componentId = hedgerow?.tasks?.[0]?.dropRows?.[0]?.componentId;
  if (!componentId) throw new Error('Hedgerow has no seeded component to mark a task with');
  const ids = Object.fromEntries(Object.keys(spec.items).map((item) => [item, componentId]));
  await page.evaluate(patchGatheringSlice, {
    systemId: legacyId,
    append: [withComponents(spec.legacyTask, ids)],
  });
  return systems;
}

/** Store `taskId` of `systemId` as `stored` holds it again: its marker and its switch. */
export const restoreTask = (page, { systemId, taskId, stored }) =>
  page.evaluate(patchGatheringSlice, {
    systemId,
    tasks: { [taskId]: { enabled: stored.enabled, modeSwitchOff: stored.marker } },
  });

/** Switch `systemId`'s gathering check to `enabled` again. */
export const restoreCheck = (page, { systemId, enabled }) =>
  page.evaluate(storeCheckEnabled, { systemId, enabled });

/** In-page: `taskId`'s stored switch and marker, as `{ enabled, marker }`, or null. */
export function storedTask({ systemId, taskId }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  const found = slice?.tasks?.find((entry) => entry.id === taskId);
  return found ? { enabled: found.enabled !== false, marker: found.modeSwitchOff ?? null } : null;
}
