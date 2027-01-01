/**
 * What the crafting actor and its component-source actors hold, resolved once per read pass
 * instead of once per recipe: the per-recipe re-read was `recipes x items`, and
 * `definitionIndex` never hit because callers handed it a fresh array each call.
 * Invalidation rule: a snapshot is never retained across a call boundary nor cached beyond the
 * pass that built it, so it cannot observe a document mutation. Revision tokens describe
 * definitions, not `actor.items`, so the item half is per-pass; the definition half is retained
 * in `definitionIndex`, which this module feeds a stable array.
 * The recipe-item prefilter cannot change an answer: each recipe's definitions `D_R` are a
 * subset of the system-wide candidate set `U`, and `matchRecipeItemDefinition` only matches from
 * its set (durable and source-reference tiers alike), so the filter only ever keeps too much. `U`
 * includes a synthetic entry per legacy `linkedRecipeItemUuid`, or legacy books vanish (a named
 * test pins it). `projectRecipeAvailability` is an optimistic upper bound.
 */

import { getFabricateFlag } from '../config/flags.js';
import { essencesOfItem } from '../utils/itemEssences.js';

import { readStackQuantity } from './itemStackQuantity.js';
import { resolvedComponentsFor } from './scopedEntityReads.js';

/**
 * The deduped actor set, crafting actor first, by `actor.id`, as
 * `RecipeVisibilityService._collectCandidateItems` orders it: `_selectDeterministic` sorts on the
 * recorded `actorOrder`/`itemOrder` to choose which book copy a learn consumes.
 */
function orderedActors(craftingActor, componentSourceActors) {
  const actors = [];
  if (craftingActor) actors.push(craftingActor);
  for (const actor of componentSourceActors || []) {
    if (!actor) continue;
    if (actors.some((existing) => existing.id === actor.id)) continue;
    actors.push(actor);
  }
  return actors;
}

/** Every held document once, with its position pair; the only read of `actor.items`. */
function enumerateHeldItems(actors) {
  const held = [];
  for (const [actorOrder, actor] of actors.entries()) {
    const items = [...(actor.items || [])];
    for (const [itemOrder, item] of items.entries()) {
      held.push({ actor, item, actorOrder, itemOrder });
    }
  }
  return held;
}

/** A document's deduped tags: the `RecipeManager._matchesTagIngredient` union of both sources. */
function tagsOf(item, component) {
  const flagTags = getFabricateFlag(item, 'tags', []);
  const componentTags = Array.isArray(component?.tags) ? component.tags : [];
  return new Set([...(Array.isArray(flagTags) ? flagTags : []), ...componentTags].map(String));
}

/**
 * A snapshot of one actor set: a closure over precomputed state (an immutable derived value with
 * a small read API). Per-system work is lazy and memoised on the system object, so an unowned
 * system costs nothing. `resolveComponent` and `matchesRecipeItem` are injected.
 */
export function buildInventorySnapshot({
  craftingActor = null,
  componentSourceActors = [],
  resolveComponent = null,
  matchesRecipeItem = null,
} = {}) {
  const actors = orderedActors(craftingActor, componentSourceActors);

  // The item walk is lazy: most systems answer visibility without inventory, and an eager walk
  // would add a full read to the `global`-mode pass (`held-inventory`'s counters catch it).
  let walked = null;
  const heldItems = () => (walked ??= enumerateHeldItems(actors));

  /** @type {Map<object, Array<object>>} system -> the prefiltered book candidates. */
  const candidateCache = new Map();
  /** @type {Map<object, object>} system -> component/essence tallies. */
  const tallyCache = new Map();

  /** The superset `U`: authored definitions plus one synthetic entry per legacy book link. */
  function supersetDefinitions(system, legacySourceUuids) {
    const authored = Array.isArray(system?.recipeItemDefinitions)
      ? system.recipeItemDefinitions
      : [];
    const known = new Set(
      authored.map((definition) => String(definition?.originItemUuid || '').trim())
    );
    const synthetic = [];
    for (const uuid of legacySourceUuids || []) {
      const trimmed = String(uuid || '').trim();
      if (!trimmed || known.has(trimmed)) continue;
      known.add(trimmed);
      // Id-less like `_recipeItemMatchDefinitions`' own, so only the source-uuid tiers match it.
      synthetic.push({ id: null, originItemUuid: trimmed });
    }
    return synthetic.length === 0 ? authored : [...authored, ...synthetic];
  }

  return {
    heldItems,
    actors,

    /**
     * Held documents that could be one of `system`'s books, a sound superset (see the module
     * header); omitting a pass recipe's legacy uuid makes it a subset.
     */
    recipeItemCandidates(system, legacySourceUuids = []) {
      if (!system || typeof matchesRecipeItem !== 'function') return heldItems();
      const cached = candidateCache.get(system);
      if (cached) return cached;
      const definitions = supersetDefinitions(system, legacySourceUuids);
      // No definitions and no legacy link: no candidates, and no inventory walk.
      const candidates =
        definitions.length === 0
          ? []
          : heldItems().filter((entry) => matchesRecipeItem(entry.item, definitions, system.id));
      candidateCache.set(system, candidates);
      return candidates;
    },

    /**
     * Per-component quantity and stack count, implied essence totals and per-tag quantity for one
     * system, one component resolution per held document. Tags are the union of component tags
     * and the item's flag, deduped: Fabricate never stamps item tag flags, so a
     * flag-only tally is empty and every tag option would read unavailable. Every held document
     * counts towards tags, component or not.
     */
    componentTallies(system) {
      const cached = tallyCache.get(system);
      if (cached) return cached;

      const quantityByComponentId = new Map();
      const stacksByComponentId = new Map();
      const essenceTotals = new Map();
      const quantityByTag = new Map();
      const components = resolvedComponentsFor(system);
      const canResolve = typeof resolveComponent === 'function' && components.length > 0;

      for (const { item } of heldItems()) {
        const quantity = readStackQuantity(item);
        // Resolved first: the tag tally needs the component's tags.
        const component = canResolve ? resolveComponent(item, components, system?.id) : null;

        for (const tag of tagsOf(item, component)) {
          quantityByTag.set(tag, (quantityByTag.get(tag) ?? 0) + quantity);
        }

        // The engine's own rule (`resolveItemEssences`), so a flag-only carrier counts too.
        for (const [essenceId, per] of Object.entries(essencesOfItem(item, () => component))) {
          essenceTotals.set(essenceId, (essenceTotals.get(essenceId) ?? 0) + per * quantity);
        }

        const componentId = component?.id;
        if (componentId == null) continue;
        const key = String(componentId);
        quantityByComponentId.set(key, (quantityByComponentId.get(key) ?? 0) + quantity);
        stacksByComponentId.set(key, (stacksByComponentId.get(key) ?? 0) + 1);
      }

      const tallies = {
        quantityByComponentId,
        stacksByComponentId,
        essenceTotals,
        quantityByTag,
      };
      tallyCache.set(system, tallies);
      return tallies;
    },
  };
}

/**
 * A set's ingredient groups, tolerating the legacy flat `ingredients` alias; reading only the
 * alias would make a two-option group require its first option and answer a false no.
 */
function groupsOf(set) {
  if (Array.isArray(set?.ingredientGroups) && set.ingredientGroups.length > 0) {
    return set.ingredientGroups;
  }
  return (Array.isArray(set?.ingredients) ? set.ingredients : []).map((option) => ({
    options: [option],
  }));
}

/** The most units a tag match can draw on, or `null` when it names no tag. */
function heldForTags(match, tallies) {
  const tags = Array.isArray(match?.tags) ? match.tags : [];
  if (tags.length === 0) return null;
  const held = tags.map((tag) => tallies.quantityByTag.get(String(tag)) ?? 0);
  return match?.tagMatch === 'all' ? Math.min(...held) : held.reduce((a, b) => a + b, 0);
}

/**
 * Whether one option is plausibly covered, always an upper bound: component by exact quantity,
 * `any` tags by the sum, `all` tags by the minimum, an essence option by the held essence total
 * against its `amount`; currency and anything else are plausible, since currency is read live at
 * craft time.
 */
function optionIsPlausible(option, tallies) {
  const match = option?.match;
  const type = match?.type;

  if (type === 'essence') {
    const essenceId = String(match?.essenceId ?? '').trim();
    const need = Number(match?.amount) || 0;
    if (!essenceId || need <= 0) return true;
    return (tallies.essenceTotals.get(essenceId) ?? 0) >= need;
  }

  const required = Number(option?.quantity) || 0;
  if (required <= 0) return true;

  if (type === 'component' || (type == null && option?.componentId != null)) {
    const componentId = match?.componentId ?? option?.componentId;
    if (componentId == null) return true;
    return (tallies.quantityByComponentId.get(String(componentId)) ?? 0) >= required;
  }

  if (type === 'tags') {
    const bound = heldForTags(match, tallies);
    return bound === null || bound >= required;
  }

  return true;
}

/** The component id an option names, or `null` for an essence or tag option. */
function componentIdOfOption(option) {
  const match = option?.match;
  const type = match?.type;
  if (type !== 'component' && !(type == null && option?.componentId != null)) return null;
  const componentId = match?.componentId ?? option?.componentId;
  return componentId == null ? null : String(componentId);
}

/** What a short group is about: a component, an essence or a tag. */
function groupKind(options) {
  if (options.some((option) => componentIdOfOption(option) !== null)) return 'component';
  return options.every((option) => option?.match?.type === 'essence') ? 'essence' : 'tag';
}

/** How many more units one implausible option needs, net of what is held. */
function optionShortfall(option, tallies) {
  const match = option?.match;
  if (match?.type === 'essence') {
    const held = tallies.essenceTotals.get(String(match.essenceId ?? '').trim()) ?? 0;
    return (Number(match.amount) || 0) - held;
  }
  const required = Number(option?.quantity) || 0;
  if (match?.type === 'tags') return required - (heldForTags(match, tallies) ?? 0);
  return required - (tallies.quantityByComponentId.get(componentIdOfOption(option)) ?? 0);
}

/** A short group of several options, a tag option or an essence option, as a gap entry. */
function groupShortage(group, options, tallies) {
  const kind = groupKind(options);
  const essenceOption = options.find((option) => option?.match?.type === 'essence');
  return {
    kind,
    componentId: null,
    essenceId: kind === 'essence' ? String(essenceOption?.match?.essenceId ?? '') || null : null,
    quantity: Math.min(...options.map((option) => optionShortfall(option, tallies))),
    description: typeof group?.description === 'string' ? group.description.trim() : '',
  };
}

/**
 * What one set is short of. A group of one component option adds to a per-component demand that
 * is totalled over the whole set before it meets what is held, so stock shared by two groups is
 * never counted twice. Any other group is short only when no option is plausible.
 */
function shortagesOfSet(set, tallies) {
  const demand = new Map();
  const shortages = [];
  for (const group of groupsOf(set)) {
    const options = Array.isArray(group?.options) ? group.options : [];
    if (options.length === 0) continue;
    const componentId = options.length === 1 ? componentIdOfOption(options[0]) : null;
    const required = Number(options[0]?.quantity) || 0;
    if (componentId !== null && required > 0) {
      demand.set(componentId, (demand.get(componentId) ?? 0) + required);
    } else if (options.every((option) => !optionIsPlausible(option, tallies))) {
      shortages.push(groupShortage(group, options, tallies));
    }
  }
  for (const [componentId, need] of demand) {
    const held = tallies.quantityByComponentId.get(componentId) ?? 0;
    if (need > held) {
      shortages.push({
        kind: 'component',
        componentId,
        essenceId: null,
        quantity: need - held,
        description: '',
      });
    }
  }
  return shortages;
}

/** The set's own essence requirements the held totals cannot cover. */
function essenceShortagesOfSet(set, tallies) {
  const shortages = [];
  const essences = set?.essences && typeof set.essences === 'object' ? set.essences : {};
  for (const [essenceId, required] of Object.entries(essences)) {
    const amount = Number(required) || 0;
    if (amount <= 0) continue;
    const held = tallies.essenceTotals.get(String(essenceId)) ?? 0;
    if (held < amount) {
      shortages.push({
        kind: 'essence',
        componentId: null,
        essenceId: String(essenceId),
        quantity: amount - held,
        description: '',
      });
    }
  }
  return shortages;
}

const unitsOf = (shortages) => shortages.reduce((sum, entry) => sum + entry.quantity, 0);

/**
 * The Cheap Availability Projection: whether an actor plausibly has the materials,
 * from the tallies alone, never calling `evaluateCraftability` or `resolveIngredientSelection`.
 * Demand for one component is totalled across a set's single-option groups, so `false` is
 * definitive; `true` still means "looks makeable", since a multi-option group and a tag or essence
 * option may draw on stock another group holds. Tools, checks, knowledge and currency are not
 * consulted. Any set suffices; a set needs every group plausible and its essences covered.
 * `shortage` lists what the closest set lacks (fewest short groups, then fewest units), as
 * `{ kind: component|essence|tag, componentId, essenceId, quantity, description }`.
 * `optimistic: true` is part of the shape so no consumer reads the result as exact.
 */
export function projectRecipeAvailability(tallies, recipe) {
  const sets = Array.isArray(recipe?.ingredientSets) ? recipe.ingredientSets : [];
  const satisfied = { available: true, optimistic: true, missingEssenceIds: [], shortage: [] };
  if (sets.length === 0) return { ...satisfied, unsatisfiedGroupCount: 0 };

  let best = null;

  for (const set of sets) {
    const groupShortages = shortagesOfSet(set, tallies);
    const essenceShortages = essenceShortagesOfSet(set, tallies);
    const shortage = [...groupShortages, ...essenceShortages];
    if (shortage.length === 0) return { ...satisfied, unsatisfiedGroupCount: 0 };
    const units = unitsOf(shortage);
    if (
      best === null ||
      shortage.length < best.shortage.length ||
      (shortage.length === best.shortage.length && units < best.units)
    ) {
      best = { shortage, units, groupCount: groupShortages.length, essenceShortages };
    }
  }

  return {
    available: false,
    optimistic: true,
    missingEssenceIds: best.essenceShortages.map((entry) => entry.essenceId),
    unsatisfiedGroupCount: best.groupCount,
    shortage: best.shortage,
  };
}
