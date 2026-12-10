/**
 * The lab states for an Iterative step waiting to start, each over the workpiece library: the
 * longsword's second step given a choice of stock, the Tools it needs, or an any-one-of pair of
 * Tools, beside the Ironworks Tools and stock the crafter holds. An iterative step has exactly one
 * ingredient set, so its choice is a requirement's options, never a second route. A state is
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

/** One state: a steel bar as the iron bar's alternative when `choice`, and the step's Tools. */
function startState({ choice = false, toolIds = [], toolAlternatives = [] }) {
  return {
    library: (workpiece) => structuredClone(workpiece),
    system: (system, content) => {
      system.components.push(...structuredClone(STOCK));
      content.components.push(...structuredClone(STOCK));
      system.tools = [...(system.tools ?? []), ...structuredClone(TOOLS)];
      const edge = content.recipes.find((entry) => entry.id === LONGSWORD).steps[1];
      const [bar] = edge.ingredientSets[0].ingredientGroups;
      if (choice) bar.options.push({ componentId: STEEL_BAR, quantity: 1 });
      Object.assign(edge, { toolIds, toolAlternatives });
    },
    holdings: { [STEEL_BAR]: 2, [CRACKED_TONGS]: 1, 'iw-tool-hammer': 1, 'iw-tool-fuller': 1 },
  };
}

export const LAB_START_INPUT_STATES = Object.freeze({
  // Iron or steel stock, and no Tools.
  startChoice: startState({ choice: true }),
  // Iron or steel stock, and the one Tool the crafter holds.
  startChoiceTools: startState({ choice: true, toolIds: ['iw-tool-hammer'] }),
  // Iron stock and a Tool in each state: held, needing repair, and held by nobody.
  startTools: startState({ toolIds: ['iw-tool-hammer', 'iw-tool-tongs', 'iw-tool-swage'] }),
  // Iron stock, the Hammer, and either the Top Fuller (held) or the Flatter (not held).
  startAnyOneOf: startState({
    toolIds: ['iw-tool-hammer'],
    toolAlternatives: [{ id: 'iw-edge-drawer', toolIds: ['iw-tool-fuller', 'iw-tool-flatter'] }],
  }),
});
