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
      key: 'FABRICATE.App.Crafting.Status.MissingMaterials',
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

const ROW_KIND = Object.freeze({
  CRAFTABLE: 'craftable',
  TOOL: 'tool',
  NEAR: 'near',
  SHORT: 'short',
  IN_PROGRESS: 'in-progress',
  REDACTED: 'redacted',
});

const ROW_KIND_PRESENTATION = Object.freeze({
  [ROW_KIND.CRAFTABLE]: Object.freeze({ tone: 'success', icon: 'fa-solid fa-circle-check' }),
  [ROW_KIND.TOOL]: Object.freeze({ tone: 'danger', icon: 'fa-solid fa-wrench' }),
  [ROW_KIND.NEAR]: Object.freeze({ tone: 'warning', icon: 'fa-solid fa-puzzle-piece' }),
  [ROW_KIND.SHORT]: Object.freeze({ tone: 'neutral', icon: 'fa-solid fa-cube' }),
  [ROW_KIND.IN_PROGRESS]: Object.freeze({ tone: 'info', icon: 'fa-solid fa-hourglass-half' }),
  [ROW_KIND.REDACTED]: Object.freeze({ tone: 'info', icon: 'fa-solid fa-circle-question' }),
});

const TOOL_GAPS = new Set([REQUIREMENT_GAP_KIND.TOOL, REQUIREMENT_GAP_KIND.TOOLS]);

function rowKindOf(recipe) {
  if (recipe?.redaction?.redacted === true) return ROW_KIND.REDACTED;
  if (recipe?.inProgress === true) return ROW_KIND.IN_PROGRESS;
  const status = recipe?.browseStatus;
  if (status === CRAFTING_BROWSE_STATUS.AVAILABLE) return ROW_KIND.CRAFTABLE;
  if (status !== CRAFTING_BROWSE_STATUS.MISSING_MATERIALS) return null;
  const gap = recipe?.requirementGap;
  if (TOOL_GAPS.has(gap?.kind)) return ROW_KIND.TOOL;
  return gap?.almost === true ? ROW_KIND.NEAR : ROW_KIND.SHORT;
}

/**
 * The tone and glyph a library row states its status with, and the kind that chose them. A
 * craftable row is success, a missing Tool danger, exactly one component group short warning and
 * any other shortfall muted; in progress and redacted rows have their own, and every other status
 * keeps its presentation's. A redacted row reads the same whatever it hides.
 */
export function craftingRowStatus(recipe) {
  const kind = rowKindOf(recipe);
  if (kind) return { kind, ...ROW_KIND_PRESENTATION[kind] };
  const { tone, icon } = craftingRecipeStatus(recipe?.browseStatus);
  return { kind: String(recipe?.browseStatus ?? ''), tone, icon };
}

/**
 * The details pane's sentence for what a recipe short of materials lacks, or `null` where the gap
 * names nothing more than "missing materials" already says.
 */
export function craftingShortfallLabel(gap) {
  const { kind, count, name, quantity } = gap ?? {};
  if (kind === REQUIREMENT_GAP_KIND.COMPONENT && name)
    return { key: 'FABRICATE.App.Crafting.Shortfall.Component', data: { quantity, name } };
  if (kind === REQUIREMENT_GAP_KIND.COMPONENTS)
    return { key: 'FABRICATE.App.Crafting.Shortfall.Components', data: { count } };
  if (kind === REQUIREMENT_GAP_KIND.ESSENCE && count === 1 && name)
    return { key: 'FABRICATE.App.Crafting.Shortfall.Essence', data: { name } };
  if (kind === REQUIREMENT_GAP_KIND.TOOL)
    return name
      ? { key: 'FABRICATE.App.Crafting.Shortfall.Tool', data: { name } }
      : { key: 'FABRICATE.App.Crafting.Shortfall.ToolAnyOf' };
  if (kind === REQUIREMENT_GAP_KIND.TOOLS) return { key: 'FABRICATE.App.Crafting.Shortfall.Tools' };
  return null;
}

/** Whether a shortfall is one the shopping list can plan for: a missing Tool is found or borrowed. */
export const shortfallOffersShopping = (gap) => !TOOL_GAPS.has(gap?.kind);

export { STATUS_PRESENTATION as CRAFTING_RECIPE_STATUS_PRESENTATION };
