import { bundleTools, firstPerTool } from '../models/toolAlternatives.js';

import { CraftingLifecycleExecutionError } from './CraftingLifecycleExecutor.js';

/**
 * The `{ state, tool }` of each Tool a validated stage uses, from its states and the `tools` they
 * answer: a chosen all-of bundle is each of its Tools, so usage and breakage reach them all, and a
 * Tool named twice, alone and in the chosen alternative, is used once.
 */
export const validatedToolEntries = (states, tools) =>
  firstPerTool(
    states.flatMap((state, index) =>
      Array.isArray(state?.members)
        ? state.members.map((member) => ({ state: member, tool: member?.contributionInput?.tool }))
        : [{ state, tool: state?.contributionInput?.tool ?? tools[index] }]
    ),
    (entry) => entry.tool?.id
  );

/**
 * Rebuilds a resumed stage's `{ tool, item }` pairs in Tool order. Each requirement takes the first
 * alternative, in stored order, under which the most planned items pair with a Tool they match,
 * each item once; a Tool of the chosen alternative left without an item was planned as the virtual
 * station Tool, and a Tool named twice is paired once. Unless the tool effect is `applied` (replayed from its receipt), a missing or
 * unmatched item refuses the resume rather than lending its usage or breakage to another Tool.
 */
export function pairPlannedTools(recipeManager, recipe, ingredientSet, { items, applied }) {
  const matches = (tool, item) =>
    recipeManager?.toolMatchesItemByIdentity?.(recipe, tool, item) === true ||
    recipeManager?.toolMatchesItem?.(recipe, tool, item) === true;
  const tools = recipeManager?.getToolsForSet?.(recipe, ingredientSet) ?? [];
  const members = tools.map((tool) => (tool?.alternatives ?? [tool]).map(bundleTools));
  const found = bestPairing(members, items, matches);
  if (found.placed < items.length && !applied) {
    throw new CraftingLifecycleExecutionError(
      'A planned crafting tool is no longer available',
      'STAGE_RECONSTRUCTION_FAILED'
    );
  }
  return firstPerTool(found.pairs, (entry) => entry.tool?.id);
}

/**
 * The pairing of `requirements` (each a list of alternatives, each a list of Tools) with `items`
 * that places the most items, the earliest in order on a tie: a Tool takes an unused item it
 * matches, else none.
 */
function bestPairing(requirements, items, matches) {
  let best = null;
  const used = new Set();
  const visit = (pairs, at, member, alternative, placed) => {
    if (best?.placed === items.length) return;
    if (at === requirements.length) {
      if (!best || placed > best.placed) best = { pairs: [...pairs], placed };
      return;
    }
    const tools = alternative === null ? null : requirements[at][alternative];
    if (tools === null) {
      for (const index of requirements[at].keys()) visit(pairs, at, 0, index, placed);
      return;
    }
    if (member === tools.length) {
      visit(pairs, at + 1, 0, null, placed);
      return;
    }
    const tool = tools[member];
    for (const [index, item] of items.entries()) {
      if (used.has(index) || !item || !matches(tool, item)) continue;
      used.add(index);
      visit([...pairs, { tool, item }], at, member + 1, alternative, placed + 1);
      used.delete(index);
    }
    visit([...pairs, { tool, item: null, virtual: true }], at, member + 1, alternative, placed);
  };
  visit([], 0, 0, null, 0);
  return best;
}
