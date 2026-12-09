/**
 * The lab states for an Iterative step waiting to start, each over the workpiece library: the
 * longsword's second step given a second route, the Tools it needs, or an any-one-of pair of
 * Tools, beside the Ironworks Tools and stock the crafter holds. A state is
 * `{ library, system, holdings }`, as a material state is, and the `iterative-start-inputs` run
 * takes the recipe its `system` edit leaves as its terms.
 */
import { component, ICON_BASE } from './labContent.js';

const LONGSWORD = 'iw-r-longsword';
const STEEL_BAR = 'iw-steel-bar';
const CRACKED_TONGS = 'iw-cracked-tongs';
const SMITHING_ICONS = `${ICON_BASE}/tools/smithing`;

const tool = (id, name, icon, extra = {}) => ({
  id,
  name,
  registeredItemUuid: `Item.${id}`,
  originItemUuid: `Item.${id}`,
  img: `${SMITHING_ICONS}/${icon}`,
  aliasItemUuids: [],
  breakage: { mode: 'limitedUses', maxUses: null },
  ...extra,
});

/**
 * The Ironworks Tools: the Hammer and the Top Fuller held, the Tongs broken into the Cracked tongs
 * the crafter holds in their place, and the Swage Block and the Flatter held by nobody.
 */
const TOOLS = Object.freeze([
  tool('iw-tool-hammer', 'Cross-pein Hammer', 'hammer-maul-steel-grey.webp'),
  tool('iw-tool-tongs', 'Bolt Tongs', 'tongs-steel-grey.webp', {
    onBreak: { mode: 'replaceWith', replacementComponentId: CRACKED_TONGS },
  }),
  tool('iw-tool-swage', 'Swage Block', 'plate-steel-grey.webp'),
  tool('iw-tool-fuller', 'Top Fuller', 'hammer-sledge-steel-grey.webp'),
  tool('iw-tool-flatter', 'Flatter', 'anvil.webp'),
]);

const STOCK = Object.freeze([
  component(STEEL_BAR, 'Steel bar', 'commodities/metal/ingot-plain-steel.webp', {
    categories: ['Stock'],
  }),
  component(CRACKED_TONGS, 'Cracked tongs', 'tools/smithing/pincers.webp', {
    categories: ['Stock'],
  }),
]);

/** The iron bar the step already takes, named, and a steel bar as the second route. */
const twoRoutes = ([iron]) => [
  { ...iron, name: 'Iron stock' },
  {
    id: 's2',
    name: 'Steel stock',
    ingredientGroups: [{ id: 's2-g1', options: [{ componentId: STEEL_BAR, quantity: 1 }] }],
  },
];

/** One state: the step's second route when `routes`, and its `toolIds` and `toolAlternatives`. */
function startState({ routes = false, toolIds = [], toolAlternatives = [] }) {
  return {
    library: (workpiece) => structuredClone(workpiece),
    system: (system, content) => {
      system.components.push(...structuredClone(STOCK));
      content.components.push(...structuredClone(STOCK));
      system.tools = [...(system.tools ?? []), ...structuredClone(TOOLS)];
      const edge = content.recipes.find((entry) => entry.id === LONGSWORD).steps[1];
      if (routes) edge.ingredientSets = twoRoutes(edge.ingredientSets);
      Object.assign(edge, { toolIds, toolAlternatives });
    },
    holdings: { [STEEL_BAR]: 2, [CRACKED_TONGS]: 1, 'iw-tool-hammer': 1, 'iw-tool-fuller': 1 },
  };
}

export const LAB_START_INPUT_STATES = Object.freeze({
  // Two routes and no Tools.
  startRoutes: startState({ routes: true }),
  // Two routes and the one Tool the crafter holds.
  startRoutesTools: startState({ routes: true, toolIds: ['iw-tool-hammer'] }),
  // One route and a Tool in each state: held, needing repair, and held by nobody.
  startTools: startState({ toolIds: ['iw-tool-hammer', 'iw-tool-tongs', 'iw-tool-swage'] }),
  // One route, the Hammer, and either the Top Fuller (held) or the Flatter (not held).
  startAnyOneOf: startState({
    toolIds: ['iw-tool-hammer'],
    toolAlternatives: [{ id: 'iw-edge-drawer', toolIds: ['iw-tool-fuller', 'iw-tool-flatter'] }],
  }),
});
