/**
 * @module craftingBrowseStatus
 *
 * The browse-status vocabulary a crafting row is labelled with, and the ONE precedence
 * rule that derives it (issue 1091, under the performance programme issue 1070).
 *
 * ## Why this is a leaf module of its own
 *
 * The vocabulary was declared inside `CraftingListingBuilder` (1,058 lines, a dozen
 * transitive imports), so every consumer that wanted the token set but not the builder
 * kept a private copy instead — `craftingStore.svelte.js` says so in as many words:
 * "a local copy keeps the store free of the builder import". A vocabulary with copies is
 * a vocabulary that drifts, and issue 1091 exists precisely to stop the player and GM surfaces
 * evolving separate answers to the same question.
 *
 * So the vocabulary and its precedence rule live here, in an import-free leaf any surface
 * can take without dragging a builder behind it. `CraftingListingBuilder` re-exports
 * {@link CRAFTING_BROWSE_STATUS} unchanged, so nothing that imported it from there has to
 * move.
 */

/**
 * The browse-status vocabulary a crafting row is keyed on.
 *
 * `incomplete` is intentionally absent — a recipe is either visible (and thus projected)
 * or filtered out upstream by the visibility service.
 */
export const CRAFTING_BROWSE_STATUS = Object.freeze({
  AVAILABLE: 'available',
  LOCKED: 'locked',
  UNKNOWN: 'unknown',
  EXHAUSTED: 'exhausted',
  MISSING_MATERIALS: 'missingMaterials',
  DISCOVERY: 'discovery',
  CHECK_UNROLLABLE: 'checkUnrollable',
  PREREQUISITES_UNMET: 'requirementsUnmet',
});

/** Localization keys for a recipe's primary blocking reason; `available` has none. */
export const BROWSE_BLOCKING_REASON_KEYS = Object.freeze({
  [CRAFTING_BROWSE_STATUS.LOCKED]: 'FABRICATE.App.Crafting.Blocking.Locked',
  [CRAFTING_BROWSE_STATUS.UNKNOWN]: 'FABRICATE.App.Crafting.Blocking.Unknown',
  [CRAFTING_BROWSE_STATUS.EXHAUSTED]: 'FABRICATE.App.Crafting.Blocking.Exhausted',
  [CRAFTING_BROWSE_STATUS.DISCOVERY]: 'FABRICATE.App.Crafting.Blocking.Discovery',
  [CRAFTING_BROWSE_STATUS.MISSING_MATERIALS]: 'FABRICATE.App.Crafting.Blocking.MissingMaterials',
  [CRAFTING_BROWSE_STATUS.CHECK_UNROLLABLE]: 'FABRICATE.App.Crafting.Blocking.CheckUnrollable',
  [CRAFTING_BROWSE_STATUS.PREREQUISITES_UNMET]: 'FABRICATE.App.Crafting.Blocking.RequirementsUnmet',
});

/**
 * Browse-status precedence, highest first:
 *
 *   teaser → discovery, locked → locked, knowledge → unknown,
 *   recipe-item exhausted → exhausted, a check that refuses this character → checkUnrollable
 *   (issue 2139, which gathering cannot clear), materials missing → missingMaterials, an
 *   iterative recipe Character Prerequisite the character fails → requirementsUnmet (issue 3088,
 *   after materials, as the start refuses them), otherwise available.
 *
 * `materialsAvailable` is deliberately a TRISTATE read: `false` means a material check ran
 * and came back short, while `null`/`undefined` means no check ran at all. Only the first
 * yields `missingMaterials`. A surface with no inventory in hand — the GM browser, which
 * projects definitions rather than one actor's view of them — must not therefore paint
 * every row as short of materials, which is what a plain falsy test would do.
 *
 * The optimism of the cheap availability projection is carried, not laundered: an
 * `available` derived from it means "nothing rules this out", never "this will craft".
 * See `projectRecipeAvailability`'s contract in `inventorySnapshot.js`.
 *
 * @param {object} input
 * @param {string} [input.reason] The visibility service's `access.reason`.
 * @param {boolean|null} [input.materialsAvailable] Whether a material check passed, or
 *   `null` when none ran.
 * @param {boolean} [input.exhausted] Whether every owned copy of the recipe's book has
 *   reached its cap. This rule takes no audience and never branches on one: a GM row reads
 *   `exhausted` as `false` because the knowledge gate that produces exhaustion is bypassed
 *   for a GM upstream, not because this function treats a GM caller differently.
 * @param {boolean} [input.checkRefused] Whether the recipe's check refuses the character.
 * @param {boolean} [input.prerequisitesUnmet] Whether the character fails a recipe prerequisite.
 * @returns {string} A {@link CRAFTING_BROWSE_STATUS} value.
 */
export function deriveBrowseStatus({
  reason = '',
  materialsAvailable = null,
  exhausted = false,
  checkRefused = false,
  prerequisitesUnmet = false,
} = {}) {
  if (reason === 'teaser') return CRAFTING_BROWSE_STATUS.DISCOVERY;
  if (reason === 'locked') return CRAFTING_BROWSE_STATUS.LOCKED;
  if (reason === 'knowledge') return CRAFTING_BROWSE_STATUS.UNKNOWN;
  if (exhausted === true) return CRAFTING_BROWSE_STATUS.EXHAUSTED;
  if (checkRefused === true) return CRAFTING_BROWSE_STATUS.CHECK_UNROLLABLE;
  if (materialsAvailable === false) return CRAFTING_BROWSE_STATUS.MISSING_MATERIALS;
  if (prerequisitesUnmet === true) return CRAFTING_BROWSE_STATUS.PREREQUISITES_UNMET;
  return CRAFTING_BROWSE_STATUS.AVAILABLE;
}
