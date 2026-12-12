/**
 * The Action Materials lab states, each over the workpiece library: `stoke` uses up
 * the material `fuel` (Coal ×1 or Charcoal ×2) and `normalise` the material `bed` (Charcoal ×1).
 * A state is `{ library, system?, holdings? }`: the library made from the workpiece one it is
 * given, an edit of the seeded Ironworks, and what the crafter carries, by component id.
 * A begun workpiece's terms take the seeded library.
 */
import { component } from './labContent.js';
import { LAB_HEADER_VARIANTS } from './labIterativeHeader.js';
import { LAB_START_INPUT_STATES } from './labIterativeStartInputs.js';
import { isSupplyState } from './labIterativeSupply.js';
import { LAB_STATUS_STATES } from './labWorkpieceStatuses.js';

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

/**
 * The workpiece library with the two materials, `bed` given `bedExtra` options after its own and
 * `fuel` replaced by `fuelOptions` when given.
 */
function withMaterials(workpiece, bedExtra = [], fuelOptions = null) {
  const library = structuredClone(workpiece);
  for (const action of library.actions) {
    const materials = structuredClone(MATERIALS[action.id]);
    if (!materials) continue;
    if (action.id === 'normalise') materials[0].options.push(...structuredClone(bedExtra));
    if (action.id === 'stoke' && fuelOptions) materials[0].options = structuredClone(fuelOptions);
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
  materials: {
    library: (workpiece) => withMaterials(workpiece),
    system: addFuel,
    holdings: HOLDINGS,
  },
  materialsShort: {
    library: (workpiece) => withMaterials(workpiece),
    system: addFuel,
    holdings: { [COAL]: 0, [CHARCOAL]: 0 },
  },
  materialsOneShort: {
    library: (workpiece) => withMaterials(workpiece),
    system: addFuel,
    holdings: { [COAL]: 0, [CHARCOAL]: 4 },
  },
  // Player only: the begun workpiece's `fuel` names a component the catalogue does not hold.
  materialsGone: {
    library: (workpiece) => withMaterials(workpiece, [], [componentOption('gone', 'iw-gone', 1)]),
    system: addFuel,
    holdings: HOLDINGS,
  },
  materialsCurrency: {
    library: (workpiece) => withMaterials(workpiece, [coinOption]),
    system: withCurrency(true),
  },
  materialsCurrencyOff: {
    library: (workpiece) => withMaterials(workpiece, [coinOption]),
    system: withCurrency(false),
  },
  // A component the catalogue lacks, and an option still to be named, so both marks draw.
  materialsFault: {
    library: (workpiece) =>
      withMaterials(workpiece, [
        componentOption('gone', 'iw-gone', 1),
        { id: 'blank', quantity: 1, match: { type: 'component', componentId: null } },
      ]),
    system: addFuel,
  },
  // A step waiting to start, whose states share this shape (see labIterativeStartInputs.js).
  ...LAB_START_INPUT_STATES,
});

/**
 * Whether `state` seeds the workpiece world: `workpiece` itself, or any material, status or player
 * supply state over it.
 */
export const isWorkpieceState = (state) =>
  state === 'workpiece' ||
  Object.hasOwn(LAB_MATERIAL_STATES, state) ||
  Object.hasOwn(LAB_STATUS_STATES, state) ||
  Object.hasOwn(LAB_HEADER_VARIANTS, state) ||
  isSupplyState(state);
