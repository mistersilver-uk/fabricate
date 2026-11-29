/**
 * The Action Materials lab states (issue 3070), each over the workpiece library: `stoke` uses up
 * the material `fuel` (Coal ×1 or Charcoal ×2) and `normalise` the material `bed` (Charcoal ×1).
 * A state is `{ library, system?, holdings? }`: the library, an edit of the seeded Ironworks, and
 * what the crafter carries, by component id.
 */
import { component } from './labContent.js';
import { WORKPIECE_LIBRARY } from './labIterativeRuns.js';

const COAL = 'iw-coal';
const CHARCOAL = 'iw-charcoal';

const componentOption = (id, componentId, quantity) => ({
  id,
  quantity,
  match: { type: 'component', componentId },
});
const coinOption = { id: 'coin', quantity: 1, match: { type: 'currency', unit: 'gp', amount: 5 } };

const MATERIALS = Object.freeze({
  stoke: [
    {
      id: 'fuel',
      options: [componentOption('coal', COAL, 1), componentOption('charcoal', CHARCOAL, 2)],
    },
  ],
  normalise: [{ id: 'bed', options: [componentOption('charcoal', CHARCOAL, 1)] }],
});

/** The workpiece library with the two materials, and `bed` given `extra` options after its own. */
function withMaterials(bedExtra = []) {
  const library = structuredClone(WORKPIECE_LIBRARY);
  for (const action of library.actions) {
    const materials = structuredClone(MATERIALS[action.id]);
    if (!materials) continue;
    if (action.id === 'normalise') materials[0].options.push(...structuredClone(bedExtra));
    action.materials = materials;
  }
  return library;
}

/** Coal and Charcoal in the system and the world catalogue, as the workpiece's own components are. */
function addFuel(system, content) {
  const fuel = [
    component(COAL, 'Coal', 'commodities/stone/ore-chunk-black.webp', { categories: ['Stock'] }),
    component(CHARCOAL, 'Charcoal', 'commodities/wood/kindling-stick-brown.webp', {
      categories: ['Stock'],
    }),
  ];
  system.components.push(...fuel);
  content.components.push(...structuredClone(fuel));
}

const withCurrency = (enabled) => (system, content) => {
  addFuel(system, content);
  system.requirements = { ...system.requirements, currency: { enabled } };
};

const HOLDINGS = Object.freeze({ [COAL]: 2, [CHARCOAL]: 3 });

export const LAB_MATERIAL_STATES = Object.freeze({
  materials: { library: () => withMaterials(), system: addFuel, holdings: HOLDINGS },
  materialsShort: {
    library: () => withMaterials(),
    system: addFuel,
    holdings: { [COAL]: 0, [CHARCOAL]: 0 },
  },
  materialsOneShort: {
    library: () => withMaterials(),
    system: addFuel,
    holdings: { [COAL]: 0, [CHARCOAL]: 4 },
  },
  materialsCurrency: { library: () => withMaterials([coinOption]), system: withCurrency(true) },
  materialsCurrencyOff: { library: () => withMaterials([coinOption]), system: withCurrency(false) },
  // A component the catalogue lacks, and an option still to be named, so both marks draw.
  materialsFault: {
    library: () =>
      withMaterials([
        componentOption('gone', 'iw-gone', 1),
        { id: 'blank', quantity: 1, match: { type: 'component', componentId: null } },
      ]),
    system: addFuel,
  },
});

/** Whether `state` seeds the workpiece world: `workpiece` itself, or any material state over it. */
export const isWorkpieceState = (state) =>
  state === 'workpiece' || Object.hasOwn(LAB_MATERIAL_STATES, state);
