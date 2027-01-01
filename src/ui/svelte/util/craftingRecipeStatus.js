// The player Crafting list's callout descriptor per browse status. Keyed by the
// `CRAFTING_BROWSE_STATUS` vocabulary `CraftingListingBuilder` emits, so the UI never branches on a
// raw token, and `tone` is a semantic token CSS resolves — never a colour literal.

import { CRAFTING_BROWSE_STATUS } from '../../presenters/CraftingListingBuilder.js';
import { REQUIREMENT_GAP_KIND } from '../../presenters/craftingRequirementGap.js';

const STATUS_PRESENTATION = Object.freeze({
  [CRAFTING_BROWSE_STATUS.AVAILABLE]: Object.freeze({
    tone: 'success',
    icon: 'fa-solid fa-circle-check',
    labelKey: 'FABRICATE.App.Crafting.Status.Available',
  }),
  [CRAFTING_BROWSE_STATUS.LOCKED]: Object.freeze({
    tone: 'neutral',
    icon: 'fa-solid fa-lock',
    labelKey: 'FABRICATE.App.Crafting.Status.Locked',
  }),
  [CRAFTING_BROWSE_STATUS.UNKNOWN]: Object.freeze({
    tone: 'info',
    icon: 'fa-solid fa-circle-question',
    labelKey: 'FABRICATE.App.Crafting.Status.Unknown',
  }),
  [CRAFTING_BROWSE_STATUS.EXHAUSTED]: Object.freeze({
    tone: 'warning',
    icon: 'fa-solid fa-hourglass-end',
    labelKey: 'FABRICATE.App.Crafting.Status.Exhausted',
  }),
  [CRAFTING_BROWSE_STATUS.MISSING_MATERIALS]: Object.freeze({
    tone: 'danger',
    icon: 'fa-solid fa-triangle-exclamation',
    labelKey: 'FABRICATE.App.Crafting.Status.MissingMaterials',
  }),
  [CRAFTING_BROWSE_STATUS.DISCOVERY]: Object.freeze({
    tone: 'info',
    icon: 'fa-solid fa-magnifying-glass',
    labelKey: 'FABRICATE.App.Crafting.Status.Discovery',
  }),
  [CRAFTING_BROWSE_STATUS.CHECK_UNROLLABLE]: Object.freeze({
    tone: 'danger',
    icon: 'fa-solid fa-ban',
    labelKey: 'FABRICATE.App.Crafting.Status.CheckUnrollable',
  }),
  [CRAFTING_BROWSE_STATUS.PREREQUISITES_UNMET]: Object.freeze({
    tone: 'warning',
    icon: 'fa-solid fa-user-lock',
    labelKey: 'FABRICATE.App.Crafting.Status.RequirementsUnmet',
  }),
});

const FALLBACK_PRESENTATION = STATUS_PRESENTATION[CRAFTING_BROWSE_STATUS.UNKNOWN];

// An unrecognized status falls back to "unknown", so the list never renders a bare callout.
export function craftingRecipeStatus(status) {
  return STATUS_PRESENTATION[status] ?? FALLBACK_PRESENTATION;
}

const named = (name, withName, withoutName) => (name ? withName : withoutName);

/** The row's wording for what a missing-materials recipe lacks, from its `requirementGap` tokens. */
function gapLabel(gap) {
  const { kind, count, name, quantity } = gap ?? {};
  const labels = {
    [REQUIREMENT_GAP_KIND.COMPONENT]: named(
      name,
      { key: 'FABRICATE.App.Crafting.RequirementGap.NeedsComponent', data: { quantity, name } },
      { key: 'FABRICATE.App.Crafting.RequirementGap.NeedsOneMoreComponent' }
    ),
    [REQUIREMENT_GAP_KIND.COMPONENTS]: {
      key: 'FABRICATE.App.Crafting.RequirementGap.NeedsComponents',
      data: { count },
    },
    [REQUIREMENT_GAP_KIND.MIXED]: {
      key: 'FABRICATE.App.Crafting.RequirementGap.MissingRequirements',
      data: { count },
    },
    [REQUIREMENT_GAP_KIND.ESSENCE]: named(
      name,
      { key: 'FABRICATE.App.Crafting.RequirementGap.NeedsEssence', data: { name } },
      { key: 'FABRICATE.App.Crafting.RequirementGap.NeedsMoreEssence' }
    ),
    [REQUIREMENT_GAP_KIND.TOOL]: named(
      name,
      { key: 'FABRICATE.App.Crafting.RequirementGap.NeedsTool', data: { name } },
      { key: 'FABRICATE.App.Crafting.RequirementGap.MissingToolAnyOf' }
    ),
    [REQUIREMENT_GAP_KIND.TOOLS]: {
      key: 'FABRICATE.App.Crafting.RequirementGap.NeedsTools',
      data: { count },
    },
  };
  return labels[kind] ?? null;
}

/**
 * The localization key and data a recipe row states its status with. A craftable row says
 * Craftable, a teaser says to check with the GM, and a row short of materials names what it lacks;
 * every other status keeps its own wording.
 */
export function craftingRowStatusLabel(recipe) {
  const status = recipe?.browseStatus;
  if (status === CRAFTING_BROWSE_STATUS.AVAILABLE)
    return { key: 'FABRICATE.App.Crafting.RequirementGap.Craftable' };
  if (status === CRAFTING_BROWSE_STATUS.DISCOVERY)
    return { key: 'FABRICATE.App.Crafting.RequirementGap.CheckWithGm' };
  const gapWording =
    status === CRAFTING_BROWSE_STATUS.MISSING_MATERIALS ? gapLabel(recipe?.requirementGap) : null;
  return gapWording ?? { key: craftingRecipeStatus(status).labelKey };
}

export { STATUS_PRESENTATION as CRAFTING_RECIPE_STATUS_PRESENTATION };
