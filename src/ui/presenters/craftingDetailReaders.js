/**
 * What the Crafting detail phase reads its result rows through: the taught-recipe namer, the
 * viewer's veiled predicate for this recipe and, on a full model in a mode that reads disclosures,
 * the `itemDetails` the rows open and the `detailsKey` each opens by. A teaser carries none.
 */
import { readsDisclosure } from '../../models/disclosure.js';
import { stringOrEmpty } from '../../utils/scalars.js';

import { buildItemDetails } from './itemDetailsProjection.js';
import { resultIdentityReader } from './resultIdentity.js';

/**
 * `{ readers, itemDetails }` for one recipe detail. `owned()` answers the character's held count
 * by component id and is called only when item details are built; `itemDetails` is `null` when
 * the model carries none.
 */
export function craftingDetailReaders({
  recipe,
  system,
  steps,
  isGM,
  craftingActor,
  access,
  taughtName,
  owned,
  localize,
}) {
  const identity = resultIdentityReader({ isGM, actor: craftingActor });
  const veiled = identity.forRecipe(recipe?.id, system?.resolutionMode);
  const redacted = !isGM && stringOrEmpty(access?.reason) === 'teaser';
  if (redacted || !readsDisclosure(system?.resolutionMode || 'simple')) {
    return { readers: { taughtName, veiled }, itemDetails: null };
  }
  const discovered = (componentId) => identity.discovered(recipe?.id, componentId);
  const { itemDetails, keyOf } = buildItemDetails({
    recipe,
    system,
    steps,
    veiled,
    discovered,
    owned: owned(),
    localize,
  });
  return { readers: { taughtName, veiled, detailsKey: keyOf }, itemDetails };
}

/** `model` with its `itemDetails`, unchanged when it carries none. */
export const withItemDetails = (model, itemDetails) =>
  model && itemDetails ? { ...model, itemDetails } : model;

// ratchet-exempt(benchmark): craftingListing.buildRecipeDetail.library@1000, craftingListing.buildRecipeDetail.library@5000 and craftingListing.buildRecipeDetail.library@10000: one opened recipe tallies the held Items once more, for the count each item's details state
/** The held count of each component id in a snapshot's `componentTallies(system)`. */
export const ownedCounter = (tallies) => (componentId) =>
  tallies?.quantityByComponentId?.get(String(componentId)) ?? 0;
