/**
 * @module summaryProjection
 *
 * The canonical recipe and component summary projections — the one cheap row shape the
 * player crafting listing and the GM manager browsers both consume.
 *
 * ## Why a shared contract needs an owner
 *
 * The player listing is split into summary and detail phases, and the GM browsers into cheap
 * summary data, page rows and an inspector. Both draw on the per-system indexes and on the
 * snapshot with its cheap availability projection. Neither defines the summary itself, and a
 * contract with no owner does not get written once — it gets written twice, differently, with
 * overlapping-but-unequal fields and two separately evolving availability rules.
 * Reconciling those later costs more than agreeing them now.
 *
 * ## The contract is "one derivation per shared field", not "one identical DTO"
 *
 * The two surfaces legitimately differ. A player summary is redacted and teaser-aware and
 * carries that viewer's favourite state; a GM summary is neither and carries authoring
 * state instead. So the contract cannot be a single DTO, and pretending otherwise would
 * force one surface to carry a field it must not have (a leak) or lose one it needs.
 *
 * What it CAN be, and is, is: **every field the two share is derived here, once**, and the
 * field-level differences are enumerated rather than discovered. {@link RECIPE_SUMMARY_FIELDS}
 * is that enumeration in executable form — `shared`, `gmOnly`, `playerOnly` — and the
 * projection emits exactly `shared ∪ <audience>`, no more and no less. A test asserts the
 * emitted key set against it, so a field added to one surface and not the manifest fails
 * rather than quietly forking the shape.
 *
 * The component summary has NO audience split, and that is a finding rather than an
 * omission: a component carries no teaser gate, no knowledge gate and no per-viewer
 * favourite, so there is nothing for the two surfaces to disagree about. Recording it as
 * one shape is what stops a later surface inventing an audience axis it does not need.
 *
 * ## What the projection does not decide: WHO gets a summary
 *
 * This module answers "given this recipe and this caller-supplied access result, what is
 * its summary?", once per recipe. It never asks "which recipes may this viewer see?" — that
 * is `RecipeVisibilityService`'s one candidate collection, and duplicating it here would
 * give recipe-visibility/spec.md's gate a second, independently-driftable copy instead of a
 * single owner.
 *
 * The consequence of skipping that upstream gate is not a crash, which is why it is written
 * down rather than left to be discovered: {@link projectRecipeSummary} called with no
 * `access` for a recipe the viewer cannot actually see produces an UNREDACTED summary
 * reporting the `available` browse status — correct for a recipe the caller already knows
 * is visible, and a disclosure of an undiscovered recipe's identity and category for one
 * that is not. Nothing downstream of this module can catch that, because an omitted access
 * result and "nothing to redact" are the same input here. A surface building player-audience
 * summaries must therefore project only recipes the visibility evaluation already made
 * visible, and must pass each one's own access result — see
 * `recipe-visibility/spec.md` § Summary Projection Disclosure.
 *
 * ## What a summary MUST NOT contain
 *
 * - **No exact craftability.** No `evaluateCraftability()` result, no ingredient
 *   assignment, no per-set solve, no tool/currency/check resolution. Availability is the
 *   cheap indexed projection below and nothing else.
 * - **No redacted content.** A summary crossing to a player client carries no field a
 *   teaser's `hiddenFields` covers, and no signal DERIVED from one — see the redaction
 *   rule below, which is why `availability` is withheld rather than merely blanked.
 * - **No localized text, with ONE enumerated exception.** Summaries carry tokens
 *   (`category`, `browseStatus`); the consuming surface localizes. A summary that localized
 *   wholesale would need a `localize` seam in every caller and would key a GM row's sort on
 *   the active language.
 *
 *   The exception is {@link RECIPE_SUMMARY_FIELDS}' `categoryLabel`, and it is written down
 *   here rather than left as an inconsistency to be discovered. It is admitted because it
 *   breaks neither of the two things the rule protects. The seam is OPTIONAL — `localize`
 *   defaults to `null` and the shared helper answers `'General'` — so no caller is forced to
 *   acquire i18n. And no sort keys on it: `getRecipeCategoryLabel` localizes ONLY the
 *   reserved `general` bucket, surfacing every GM-authored category verbatim, and the one
 *   consumer that sorts category labels (`craftingStore.availableCategories`) pins `general`
 *   LAST outside the comparator — so the ordering is over author-supplied tokens and is
 *   language-independent by construction.
 *
 *   It is served here rather than re-derived per surface for the contract's own reason: the
 *   player list row and the category filter both need the token AND its display form, and
 *   `category`/`categoryLabel` are one field with two facets. Deriving the second facet in
 *   each surface is the divergence this module exists to foreclose, not an exception to it.
 * - **No Foundry documents.** Only ids, plain strings, numbers, booleans and arrays of
 *   those, so a summary is serializable and cheap to hold by the page.
 *
 * ## What it MUST NOT CALL to be built
 *
 * `evaluateCraftability()` and `resolveIngredientSelection()`, zero times, for any number
 * of summaries. That is stated as a counter-asserted invariant rather than a review-taste
 * guideline because it is the property both consuming issues actually depend on and the
 * one most likely to erode silently — a helpfully-named private method that "just resolves
 * the first set" reintroduces the whole cost while reading as a summary.
 *
 * It is also enforced STRUCTURALLY, which is the stronger half: these functions take
 * VALUES — a recipe, a system, a snapshot, an access result — and never a `RecipeManager`
 * or a listing builder. There is no collaborator here to call either function ON, so the
 * counter test pins a property the module has no way to violate by accident.
 *
 * ## The cheap-availability rule, defined once
 *
 * {@link projectSummaryAvailability} IS the rule. Both surfaces call it rather than
 * wiring snapshot → tallies → projection themselves, so neither can drift into a second
 * interpretation of "does this actor plausibly have the materials?".
 *
 * "Cheap availability" here and the "indexed availability projection" are the same
 * rule with the same implementation, `projectRecipeAvailability` in `inventorySnapshot.js`,
 * reached only through {@link projectSummaryAvailability} below and never re-derived. The
 * two phrasings exist because the rule is named at the tallies and again at the summary that
 * consumes it — a second name for one rule, not a second rule authored twice.
 * Treating them as two things is exactly the drift this module exists to foreclose.
 *
 * It carries forward the projection's documented optimism verbatim: the answer is an upper bound.
 * A `true` means "nothing rules this out" and must be presented as "looks makeable", never
 * as "you can make this"; a `false` is definitive. The `optimistic: true` key rides along
 * in the result so a consumer cannot read it as exact by accident. Exactness stays at
 * craft time, where it already is and must remain.
 */

import { projectRecipeAvailability } from '../../systems/inventorySnapshot.js';
import { buildStepRecipeView } from '../../systems/stepRecipeView.js';
import { normalizeComponentCategory } from '../../utils/componentCategories.js';
import { getRecipeCategoryLabel, normalizeRecipeCategory } from '../../utils/recipeCategories.js';
import { createCategoryPlacement } from '../model/recipeCategoryPlacement.js';
import { resolveRecipeImage } from '../svelte/util/craftingImageDefaults.js';

import { CRAFTING_BROWSE_STATUS, deriveBrowseStatus } from './craftingBrowseStatus.js';
import { deriveRequirementGap } from './craftingRequirementGap.js';
import { recipeDurationMinutes } from './recipeDuration.js';

/**
 * Who a summary is being built for. The value rides on the summary itself so a consumer
 * holding a page of rows can assert which contract it holds without inferring it from
 * which optional fields happen to be present.
 */
export const SUMMARY_AUDIENCE = Object.freeze({
  GM: 'gm',
  PLAYER: 'player',
});

/**
 * The teaser fields a redacted player summary is defined against, matching
 * `CraftingListingBuilder`'s default for a recipe whose teaser config names none. Held
 * here as well so the summary's redaction decision does not depend on the builder.
 */
const DEFAULT_TEASER_HIDDEN_FIELDS = Object.freeze(['ingredients', 'results', 'description']);

/**
 * The recipe summary's field manifest — the executable form of "one documented shape per
 * entity, with an explicit field-level difference list".
 *
 * `shared` fields are derived identically for both audiences; that is the invariant this
 * module exists to hold. The two difference lists are short on purpose: every entry is a
 * field one surface genuinely cannot carry, not merely one the other happens not to use.
 *
 * - `favourite` is `playerOnly` because it is a per-VIEWER preference read from that
 *   player's own stored favourites. The GM manager has no viewer to read it for, and a
 *   `false` there would assert something untrue rather than something absent.
 * - `locked` and `enabled` are `gmOnly` because both are authoring state — whether the GM
 *   pinned the recipe against edits, and the GM's own on/off toggle. Neither says anything
 *   a player can act on, and shipping authoring state to a player client is the habit this
 *   contract exists to prevent. `enabled` in particular would be a constant `true` on a
 *   player summary, since the visibility service never surfaces a disabled recipe to one.
 *
 * ## Known gap: the GM browsers' SORT keys are not served yet
 *
 * The issue that defines this contract scoped the GM half to "counts and filtering", and
 * that is what the manifest serves: `enabled`, `locked` and `category` cover the recipe
 * browser's filters, and `category` plus `essences` cover the component browser's.
 *
 * Its SORT keys are deliberately NOT served, and the gap is written down here rather than
 * discovered later. `recipeBrowserModel`'s `attention`, `dc`, `ingredients` and `results`
 * sort on `enableBlocked`, `checkSummary.dc`, `ingredientCount` and `resultItemCount`;
 * `componentBrowserModel`'s `salvage` sorts on `salvageSummary.resultGroupCount`. Sorting
 * runs over the whole FILTERED cohort before pagination, so those cannot be deferred to
 * the page-row tier — a browser built on summaries alone would render name order under a
 * "DC" label, silently.
 *
 * They are omitted rather than guessed because none can be validated against a real
 * consumer yet, and two of them are owned elsewhere: `enableBlocked` comes from the cached
 * alchemy signature report, and `checkSummary` from the check-resolution path. Adding a
 * caller-supplied field for each is the intended amendment, and it belongs in the PR that
 * can prove the shape — the whole point of an enumerated manifest is that the amendment is
 * cheap and visible rather than a fork.
 */
export const RECIPE_SUMMARY_FIELDS = Object.freeze({
  shared: Object.freeze([
    'audience',
    'availability',
    'browseStatus',
    'category',
    'categoryLabel',
    'categoryParent',
    'categoryRank',
    'description',
    'durationMinutes',
    'id',
    'img',
    'inProgress',
    'learnedAtWorld',
    'name',
    'redaction',
    'requirementGap',
    'systemId',
    'systemName',
    'tags',
  ]),
  gmOnly: Object.freeze(['enabled', 'locked']),
  playerOnly: Object.freeze(['favourite']),
});

/**
 * The component summary's field manifest. There is deliberately no audience split — see
 * the module header.
 */
export const COMPONENT_SUMMARY_FIELDS = Object.freeze({
  shared: Object.freeze([
    'category',
    'essences',
    'held',
    'id',
    'img',
    'name',
    'salvageEnabled',
    'systemId',
    'tags',
  ]),
  gmOnly: Object.freeze([]),
  playerOnly: Object.freeze([]),
});

/**
 * The key set a summary of this audience must carry, exactly.
 *
 * @param {{shared: readonly string[], gmOnly: readonly string[], playerOnly: readonly string[]}} manifest
 * @param {string} audience
 * @returns {string[]} sorted, so a caller comparing key sets gets a stable diff.
 */
export function summaryFieldsFor(manifest, audience) {
  const extra = audience === SUMMARY_AUDIENCE.GM ? manifest.gmOnly : manifest.playerOnly;
  return [...manifest.shared, ...extra].sort((left, right) => left.localeCompare(right));
}

/**
 * A string, or `''` for absent. Deliberately does NOT trim: a display name is surfaced as
 * the GM authored it, and silently trimming here would make the summary and the editor
 * disagree about what the name is.
 */
function text(value) {
  if (typeof value === 'string') return value;
  return value == null ? '' : String(value);
}

/** A trimmed non-empty string, or `null`. */
function idOrNull(value) {
  const out = text(value).trim();
  return out.length > 0 ? out : null;
}

/** Deduped, order-preserving string tags. */
function tagList(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const tags = [];
  for (const raw of value) {
    const tag = text(raw).trim();
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
  }
  return tags;
}

/**
 * The single cheap-availability rule, for one recipe against one snapshot.
 *
 * This is the only sanctioned way for a summary to answer "does this actor plausibly have
 * the materials?". It resolves the snapshot's per-system tallies — memoised there, so
 * asking for N recipes of one system walks the inventory once, not N times — and hands
 * them to the availability projection.
 *
 * ## The answer is an UPPER BOUND, and consumers must say so
 *
 * `available: true` means nothing in the tallies rules the recipe out; contended sets that
 * draw on the same held stacks are counted for both, so exact evaluation may still refuse.
 * `available: false` is definitive — a requirement the totals cannot cover cannot be
 * covered by any assignment of them either. `optimistic` is always `true` and is part of
 * the returned shape so this cannot be read as exact by accident.
 *
 * Tools, checks, knowledge and currency are not consulted, which is what keeps the result
 * an upper bound: each of those can only ever make a recipe LESS craftable.
 *
 * @param {object} input
 * @param {object|null} input.snapshot An `buildInventorySnapshot()` result, or `null` when
 *   the surface has no actor in view (the GM browser projects definitions, not one
 *   actor's view of them).
 * @param {object|null} input.system The owning crafting system, for the per-system tallies.
 * @param {object|null} input.recipe
 * @returns {{available: boolean, optimistic: true, missingEssenceIds: string[],
 *   unsatisfiedGroupCount: number}|null} `null` when no usable snapshot or no recipe was
 *   supplied — which is "not asked", NOT "unavailable", in every case. {@link
 *   deriveBrowseStatus} reads the distinction.
 */
export function projectSummaryAvailability({ snapshot = null, system = null, recipe = null } = {}) {
  if (!snapshot || typeof snapshot.componentTallies !== 'function' || !recipe) return null;
  return projectRecipeAvailability(
    snapshot.componentTallies(system),
    stepNarrowedRecipe(recipe) ?? recipe
  );
}

/**
 * The recipe narrowed to its FIRST execution step, or `null` when it has no explicit
 * steps and its own top-level arrays are already the answer.
 *
 * ## Why this exists, and what breaks without it
 *
 * An explicit multi-step recipe stores its requirements on `steps[].ingredientSets` and
 * leaves the raw top-level `ingredientSets` **empty**. `projectRecipeAvailability` reads
 * `recipe.ingredientSets` and treats an empty list as "no requirements", so a stepped
 * recipe projected raw answers `available: true` **against an empty inventory** — every
 * stepped recipe reads "looks makeable" forever, and a craftable-only filter retains all
 * of them. That is not the documented optimism: optimism is being wrong about CONTENTION,
 * not being blind to a whole recipe class.
 *
 * The FIRST step is the right one, and deliberately not the actor's active step. It is
 * what the detail model's requirement rail shows (`CraftingListingBuilder._firstStep`), and
 * re-pointing a summary at a mid-run step would make the row disagree with the inspector
 * the player opens from it — the exact divergence this contract exists to prevent.
 *
 * That equivalence with `_firstStep` holds exactly for `Recipe` INSTANCES, which is all the
 * builder is ever handed: it resolves steps through `ResolutionModeService`, which answers
 * `[]` for anything lacking a `getExecutionSteps` method, so a plain object carrying
 * `steps[]` would fall back to its empty top level there while narrowing correctly here.
 * The difference favours this projection and no shipped surface hits it, but the two are
 * not literally the same read.
 *
 * Tolerates both shapes a caller may hold: a `Recipe` instance, which answers
 * `getExecutionSteps()`, and a plain deserialized object, which does not. Narrowing runs
 * through the SAME `buildStepRecipeView` the engine and the listing builder use, so the
 * step's tool-id union and result groups cannot drift from theirs.
 *
 * @param {object} recipe
 * @returns {object|null}
 */
function stepNarrowedRecipe(recipe) {
  const authored = Array.isArray(recipe?.steps) ? recipe.steps : [];
  const steps =
    typeof recipe?.getExecutionSteps === 'function' ? recipe.getExecutionSteps() : authored;
  const first = Array.isArray(steps) ? steps[0] : null;
  return first ? buildStepRecipeView(recipe, first) : null;
}

/**
 * Whether this projection is a redacted one, and which fields the teaser hides.
 *
 * Deliberately the SAME test `CraftingListingBuilder` applies (`!isGM && reason ===
 * 'teaser'`), because the summary and the detail model must agree about whether a recipe
 * is undiscovered — a row that is a teaser in the list and not in the inspector, or the
 * reverse, is a leak either way round.
 */
function redactionOf(audience, access) {
  const redacted = audience !== SUMMARY_AUDIENCE.GM && text(access?.reason) === 'teaser';
  if (!redacted) return { redacted: false, hiddenFields: [] };
  const authored = access?.teaserState?.hiddenFields;
  return {
    redacted: true,
    hiddenFields: Array.isArray(authored) ? [...authored] : [...DEFAULT_TEASER_HIDDEN_FIELDS],
  };
}

const NO_TOOL_READY_SET = Object.freeze({ available: false, optimistic: true, shortage: [] });

/**
 * The materials read of a row once Tools are known: one set must hold both its Tools and its
 * materials, as exact craftability requires, so a set whose Tools are missing cannot lend its
 * materials to the row. No Tool-ready set is a shortfall, as the detail model reports it.
 * The browse status and the requirement gap both read this one answer, so they cannot disagree.
 */
function materialsWithTools({ availability, toolReadySets, snapshot, system }) {
  if (!Array.isArray(toolReadySets)) return availability;
  if (toolReadySets.length === 0) return NO_TOOL_READY_SET;
  return projectSummaryAvailability({
    snapshot,
    system,
    recipe: { ingredientSets: toolReadySets },
  });
}

/** The gap of a row whose status is known; only a materials shortfall can be almost craftable. */
function requirementGapOf({ materials, toolReadySets, missingTools, system, browseStatus, unmet }) {
  const derived = deriveRequirementGap({
    materials,
    toolsBlocked: Array.isArray(toolReadySets) && toolReadySets.length === 0,
    missingToolsBySet: missingTools,
    system,
  });
  const almost =
    derived.almost && browseStatus === CRAFTING_BROWSE_STATUS.MISSING_MATERIALS && !unmet;
  return almost === derived.almost ? derived : { ...derived, almost };
}

/**
 * Project ONE recipe into its canonical summary.
 *
 * ## Redaction: availability is WITHHELD, not blanked
 *
 * When the summary is redacted, availability is not computed at all — the snapshot is
 * never consulted for that recipe. Blanking a computed value would be equivalent for this
 * shape today and wrong the first time a consumer added a "why not?" field beside it, so
 * the guard is placed where the derivation happens rather than where it is written out.
 *
 * The leak this closes is not obvious from the field list, which is why it is written
 * down: availability is derived from the recipe's INGREDIENTS, and `ingredients` is one of
 * the three fields a teaser hides by default. A summary that answered "you have the
 * materials for this" for an undiscovered recipe would leak the shape of a requirement the
 * player is not meant to see yet — one probe per inventory change, over a whole corpus.
 *
 * `name`, `img` and `category` are NOT redacted: a teaser is shown to the player
 * deliberately, so its identity and its grouping metadata are the part they are meant to
 * see. `CraftingListingBuilder` records that decision for `category` in as many words.
 *
 * `categoryLabel` is NOT redacted either, and that needs no separate judgement: it is a
 * total function of `category` and of the active language, so it can disclose nothing
 * `category` does not already. A redacted `categoryLabel` beside an unredacted `category`
 * would be strictly worse than useless — the row would render a blank chip for a bucket the
 * player can still filter by. The shipped `RecipeListingModel` carries both on its redacted
 * teaser projection for the same reason.
 *
 * `tags` is NOT redacted either, and that is a NEW decision rather than an inherited one —
 * the shipped `RecipeListingModel` carries no `tags` field at all, so no player-facing
 * surface has disclosed recipe tags before. It is taken deliberately: a tag is GM grouping
 * metadata of exactly the same kind as `category`, it is not one of the fields
 * `teaserState.hiddenFields` can name (the authored vocabulary is ingredients, results,
 * description, tools, essences), and withholding it would break the filtering a summary
 * exists to serve. Recorded here and in `recipe-visibility/spec.md` so it is a choice on
 * the record rather than a precedent borrowed from a field it does not cover.
 *
 * @param {object} input
 * @param {object} input.recipe The authored recipe. Source of `id`, `name`, `img`,
 *   `category`, `tags`, `enabled`, `locked` and `systemId`.
 * @param {object|null} [input.system] The owning crafting system, resolved through
 *   the per-system read (source of `systemName`), and the tallies key for availability.
 * @param {string} [input.audience] A {@link SUMMARY_AUDIENCE} value; defaults to `player`,
 *   the redacting one, so an omitted audience fails safe rather than open.
 * @param {object|null} [input.access] The visibility service's access result for this
 *   (recipe, viewer) — source of `browseStatus`'s reason and of the teaser redaction.
 * @param {object|null} [input.snapshot] An inventory snapshot, or `null`.
 * @param {boolean} [input.exhausted] Whether every owned copy of the recipe's book has
 *   reached its cap, as already established by the knowledge access evaluation. NOT
 *   recomputed here — recipe-visibility/spec.md forbids a second candidate collection.
 *   Ignored for the GM audience, which bypasses the knowledge gate.
 * @param {boolean} [input.checkRefused] Whether the recipe's check refuses the acting character.
 * @param {boolean} [input.prerequisitesUnmet] Whether the acting character fails an iterative
 *   recipe's prerequisites while holding no workpiece of it.
 * @param {object[]|null} [input.toolReadySets] The first step's sets whose Tools are all
 *   available, or `null` when Tools rule nothing out. The cheap rule consults no Tool, so the
 *   caller asks the Tool owner; materials are then judged over these sets alone.
 * @param {object[][]|null} [input.missingTools] The Tools each of those sets lacks, read only when
 *   no set has all its Tools.
 * @param {boolean} [input.inProgress] Whether the acting character holds an iterative workpiece
 *   of the recipe, as the caller read it from that character's active runs. A teaser reads false.
 * @param {number|null} [input.learnedAtWorld] The acting character's learned entry's world
 *   time. A teaser, or a non-finite value, reads `null`.
 * @param {boolean} [input.favourite] Whether this viewer has favourited the recipe, from
 *   the player's stored favourites. Ignored for the GM audience.
 * @param {Function|null} [input.localize] `(key) => string`, for `categoryLabel` alone —
 *   the single enumerated exception to the no-localized-text rule (see the module header).
 *   Optional: omitted, the shared helper answers its own `'General'` default, so no caller
 *   is forced to acquire i18n to build a summary.
 * @param {Function} [input.categoryPlacement] A {@link createCategoryPlacement} reader, source of
 *   `categoryParent` and `categoryRank`; a listing passes one per pass so each system's tree is
 *   read once. Like `category`, both are grouping metadata and never redacted.
 * @returns {object} A summary carrying exactly {@link summaryFieldsFor}'s keys.
 */
export function projectRecipeSummary({
  recipe,
  system = null,
  audience = SUMMARY_AUDIENCE.PLAYER,
  access = null,
  snapshot = null,
  exhausted = false,
  checkRefused = false,
  prerequisitesUnmet = false,
  toolReadySets = null,
  missingTools = null,
  favourite = false,
  learnedAtWorld = null,
  inProgress = false,
  localize = null,
  categoryPlacement = createCategoryPlacement(),
} = {}) {
  const isGM = audience === SUMMARY_AUDIENCE.GM;
  const redaction = redactionOf(audience, access);

  const availability = redaction.redacted
    ? null
    : projectSummaryAvailability({ snapshot, system, recipe });

  const materials = redaction.redacted
    ? null
    : materialsWithTools({ availability, toolReadySets, snapshot, system });
  const unmet = !redaction.redacted && prerequisitesUnmet === true;
  const browseStatus = deriveBrowseStatus({
    reason: text(access?.reason),
    // `null` rather than `false` when nothing was asked, so a surface holding no
    // snapshot does not paint every row `missingMaterials`.
    materialsAvailable: materials === null ? null : materials.available,
    // `!isGM &&` narrows the INPUT, not the shared rule: `deriveBrowseStatus` takes no audience.
    // A GM row is never `exhausted` because the knowledge gate that produces exhaustion is
    // bypassed for a GM entirely; this guards against a stale `exhausted=true` from a caller.
    exhausted: !isGM && exhausted === true,
    checkRefused: checkRefused === true,
    prerequisitesUnmet: unmet,
  });

  const summary = {
    audience: isGM ? SUMMARY_AUDIENCE.GM : SUMMARY_AUDIENCE.PLAYER,
    availability,
    browseStatus,
    category: normalizeRecipeCategory(recipe?.category),
    // The display facet of `category`, through the SAME helper the shipped listing model
    // and the GM manager already call. A second `category === 'general' ? … : …` here would
    // be a fork of a one-line rule that has to agree with two other surfaces.
    categoryLabel: getRecipeCategoryLabel(recipe?.category, localize),
    ...categoryPlacement(system, normalizeRecipeCategory(recipe?.category)),
    // A teaser states its description only when its hidden fields leave it out.
    description: redaction.hiddenFields.includes('description')
      ? ''
      : text(recipe?.description).trim(),
    // A teaser's detail never states its time, so its summary withholds it whatever it hides.
    durationMinutes: redaction.redacted ? null : recipeDurationMinutes({ recipe, system }),
    id: idOrNull(recipe?.id),
    // The recipe's OWN image, through the shared resolver that treats Foundry's generic
    // item-bag as the "no image" sentinel. Never the containing book's artwork: book
    // membership is many-to-many, so "the containing book" names definition order rather
    // than anything the GM authored.
    img: idOrNull(resolveRecipeImage(recipe ?? {})),
    inProgress: !redaction.redacted && inProgress === true,
    learnedAtWorld: !redaction.redacted && Number.isFinite(learnedAtWorld) ? learnedAtWorld : null,
    name: text(recipe?.name),
    redaction,
    requirementGap: redaction.redacted
      ? null
      : requirementGapOf({ materials, toolReadySets, missingTools, system, browseStatus, unmet }),
    systemId: idOrNull(recipe?.craftingSystemId),
    systemName: text(system?.name),
    tags: tagList(recipe?.tags),
  };

  if (isGM) {
    summary.locked = recipe?.locked === true;
    // `!== false`, matching the GM browser's own filter and `Recipe`'s default-true
    // constructor: absent means enabled, and a summary that read absent as OFF would hide
    // every hand-authored recipe from the `on` filter.
    summary.enabled = recipe?.enabled !== false;
  } else {
    summary.favourite = favourite === true;
  }

  return summary;
}

/**
 * One entry of a definition index, tolerating either shape a caller may hold.
 *
 * The retained runtime indexes are `Map`-backed, but a caller assembling one ad hoc — or
 * deserializing it — reasonably reaches for a plain object. Accepting both is not
 * defensiveness for its own sake: the failure mode of a `Map`-only read is SILENT, since
 * the miss path falls back to the raw id and an id is a valid display name, so the wrong
 * shape would ship green with ids showing in the UI.
 *
 * @param {Map<string, object>|Record<string, object>|null|undefined} index
 * @param {string} key
 * @returns {object|null}
 */
function lookupDefinition(index, key) {
  if (!index) return null;
  if (typeof index.get === 'function') return index.get(key) ?? null;
  return Object.prototype.hasOwnProperty.call(index, key) ? (index[key] ?? null) : null;
}

/**
 * A component's essence requirements as an ordered, serializable list.
 *
 * `Component.essences` is canonically a `{ essenceId: number }` MAP, but the GM browser's
 * projected rows carry an ARRAY of `{ id, name }` and filter on the name. Both surfaces
 * therefore need both facets, and deriving them in two places is exactly the divergence
 * this module exists to prevent — so the list is built here, from the canonical map, with
 * the display name resolved through the system's essence-definition index.
 *
 * Sorted by id so two summaries of the same component compare equal regardless of key
 * insertion order, which matters for any consumer memoising on a summary.
 *
 * The index is read through {@link lookupDefinition}, which accepts a `Map` or a plain
 * object. A `Map`-only read would degrade SILENTLY against a plain object — every display
 * name falling back to its raw id — and ship green, because an id is a valid name here.
 *
 * @param {object|null} component
 * @param {Map<string, object>|Record<string, object>|null} essenceDefinitionsById
 * @returns {Array<{id: string, quantity: number, name: string}>}
 */
function essenceList(component, essenceDefinitionsById) {
  const essences = component?.essences;
  if (!essences || typeof essences !== 'object') return [];
  const entries = [];
  for (const [essenceId, raw] of Object.entries(essences)) {
    const quantity = Number(raw) || 0;
    if (quantity <= 0) continue;
    const id = String(essenceId);
    const definition = lookupDefinition(essenceDefinitionsById, id);
    entries.push({ id, quantity, name: text(definition?.name) || id });
  }
  // An EXPLICIT comparator: a bare `sort()` is lexicographic-by-string and is a
  // SonarCloud finding in its own right (`unicorn/require-array-sort-compare`).
  entries.sort((left, right) => left.id.localeCompare(right.id));
  return entries;
}

/**
 * What the actor set holds of this component, from the SAME snapshot tallies the recipe
 * availability rule reads.
 *
 * This is the component-side counterpart of that rule and it obeys the same boundary: it
 * is a lookup into a tally resolved once per system per snapshot, never a per-component
 * walk of the inventory. `null` means "not asked" — a GM browser projecting definitions
 * has no actor in view — and is deliberately distinct from a held quantity of zero.
 */
function heldOf(component, tallies) {
  if (!tallies) return null;
  const key = String(component?.id ?? '');
  return {
    quantity: tallies.quantityByComponentId?.get?.(key) ?? 0,
    stacks: tallies.stacksByComponentId?.get?.(key) ?? 0,
  };
}

/**
 * Project ONE component into its canonical summary.
 *
 * There is no audience parameter and no redaction: a component carries no teaser gate, no
 * knowledge gate and no per-viewer state, so the GM and player surfaces have nothing to
 * disagree about. If a later surface needs a component field one audience must not see,
 * that is a change to this contract — add it to {@link COMPONENT_SUMMARY_FIELDS} with the
 * audience split it needs — and not a reason to fork the shape.
 *
 * @param {object} input
 * @param {object} input.component The authored component. Source of `id`, `name`, `img`,
 *   `category`, `tags`, `essences` and `salvageEnabled`.
 * @param {string|null} [input.systemId] The owning crafting system's id. Passed rather
 *   than read off the component, which does not carry one: component ids are unique only
 *   WITHIN a system, so a summary that could not name its system would be ambiguous the
 *   moment two systems were browsed together.
 * @param {Map<string, object>|null} [input.essenceDefinitionsById] The per-system
 *   essence-definition index, for essence display names.
 * @param {object|null} [input.tallies] A snapshot's `componentTallies(system)`, or
 *   `null` when the surface has no actor in view.
 * @returns {object} A summary carrying exactly {@link COMPONENT_SUMMARY_FIELDS.shared}.
 */
export function projectComponentSummary({
  component,
  systemId = null,
  essenceDefinitionsById = null,
  tallies = null,
} = {}) {
  return {
    category: normalizeComponentCategory(component?.category),
    essences: essenceList(component, essenceDefinitionsById),
    held: heldOf(component, tallies),
    id: idOrNull(component?.id),
    img: idOrNull(component?.img),
    name: text(component?.name),
    salvageEnabled: component?.salvage?.enabled === true,
    systemId: idOrNull(systemId),
    tags: tagList(component?.tags),
  };
}
