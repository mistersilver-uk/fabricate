import { bundleTools } from '../models/toolAlternatives.js';

import { CraftingLifecycleExecutionError } from './CraftingLifecycleExecutor.js';

/**
 * The `{ state, tool }` of each Tool a validated stage uses, from its states and the `tools` they
 * answer: a chosen all-of bundle is each of its Tools, so usage and breakage reach them all.
 */
export const validatedToolEntries = (states, tools) =>
  states.flatMap((state, index) =>
    Array.isArray(state?.members)
      ? state.members.map((member) => ({ state: member, tool: member?.contributionInput?.tool }))
      : [{ state, tool: state?.contributionInput?.tool ?? tools[index] }]
  );

const openSlot = (candidates) => ({ candidates, tool: null, item: null });

/**
 * Rebuilds a resumed stage's `{ tool, item }` pairs in Tool order: each planned item
 * pairs with the first unpaired Tool it matches, and a Tool left without one was planned as the
 * virtual station Tool. An item matching a Tool of an all-of bundle chooses that bundle, whose
 * other Tools then wait for their own items. Unless the tool effect is `applied` (replayed from its
 * receipt), a missing or unmatched item refuses the resume rather than lending its usage or
 * breakage to another Tool.
 */
export function pairPlannedTools(recipeManager, recipe, ingredientSet, { items, applied }) {
  const matches = (tool, item) =>
    recipeManager?.toolMatchesItemByIdentity?.(recipe, tool, item) === true ||
    recipeManager?.toolMatchesItem?.(recipe, tool, item) === true;
  const tools = recipeManager?.getToolsForSet?.(recipe, ingredientSet) ?? [];
  const slots = tools.map((tool) => openSlot(tool?.alternatives ?? [tool]));
  const place = (item) => {
    if (!item) return false;
    for (const [at, slot] of slots.entries()) {
      if (slot.item) continue;
      for (const candidate of slot.candidates) {
        const members = bundleTools(candidate);
        const tool = members.find((member) => matches(member, item));
        if (!tool) continue;
        const rest = members.filter((member) => member !== tool).map((m) => openSlot([m]));
        slots.splice(at, 1, { candidates: [tool], tool, item }, ...rest);
        return true;
      }
    }
    return false;
  };
  for (const item of items) {
    if (!place(item) && !applied) {
      throw new CraftingLifecycleExecutionError(
        'A planned crafting tool is no longer available',
        'STAGE_RECONSTRUCTION_FAILED'
      );
    }
  }
  return slots.flatMap((slot) =>
    slot.item
      ? [{ tool: slot.tool, item: slot.item }]
      : bundleTools(slot.candidates[0]).map((tool) => ({ tool, item: null, virtual: true }))
  );
}
