/**
 * @module componentIndex
 *
 * The player-safe component index of a crafting listing: which components the recipes a viewer
 * may read in full use and make, each named once however many systems share it.
 *
 * - A recipe summary carries `usesComponentIds` and `makesComponentIds`, across every step and
 *   alternative, and a redacted summary carries neither key. A result hidden from the viewer is
 *   left out of `makesComponentIds`, read through the same veil the detail model applies.
 * - A component asking for a tag or an essence is not named by it: a tag or an essence matches
 *   whatever the character holds, so it is a requirement on items and not a use of a component.
 * - `build()` lists only components a shown recipe uses or makes, so a component reached only
 *   through a redacted recipe is never named. Recipe counts are left to the screen, which
 *   recounts them under its own filters.
 */
import { resolvedComponentsFor } from '../../systems/scopedEntityReads.js';
import { resultLeaves } from '../../utils/choiceGroupShape.js';
import {
  getComponentCategoryLabel,
  normalizeComponentCategory,
} from '../../utils/componentCategories.js';
import { findById, getDefinitionIndex } from '../../utils/definitionIndex.js';
import { optionLeaves } from '../../utils/ingredientOptionLeaves.js';
import { arrayOrEmpty, normalizeTag, trimStringOrNull } from '../../utils/scalars.js';
import {
  COMPONENT_CATEGORY_FIELDS,
  createCategoryPlacement,
} from '../model/recipeCategoryPlacement.js';

import { resultVeil } from './resultIdentity.js';

/** The two keys an unredacted recipe summary gains. */
export const RECIPE_COMPONENT_FIELDS = Object.freeze(['usesComponentIds', 'makesComponentIds']);

/** The component an ingredient row names; a tag, essence or currency row names none. */
function ingredientComponentId(row) {
  const type = row?.match?.type;
  if (type && type !== 'component') return null;
  return row?.match?.componentId ?? row?.componentId ?? null;
}

function resultComponentId(result) {
  if (result?.kind && result.kind !== 'component') return null;
  return result?.componentId ?? null;
}

/** The recipe itself and each of its steps, each holding its own sets and result groups. */
function sectionsOf(recipe) {
  const steps =
    typeof recipe?.getExecutionSteps === 'function' ? recipe.getExecutionSteps() : recipe?.steps;
  return [recipe, ...arrayOrEmpty(steps)];
}

function groupsOf(set) {
  if (Array.isArray(set?.ingredientGroups) && set.ingredientGroups.length > 0) {
    return set.ingredientGroups;
  }
  return arrayOrEmpty(set?.ingredients).map((option) => ({ options: [option] }));
}

const addId = (into, id) => {
  if (id != null && String(id).trim()) into.add(String(id));
};

/**
 * The component ids `recipe` uses and can make, each once, in the order first met.
 * `veiled` is the result veil: a result it names is not read.
 */
export function recipeComponentIds(recipe, veiled) {
  const uses = new Set();
  const makes = new Set();
  for (const section of sectionsOf(recipe)) {
    for (const set of arrayOrEmpty(section?.ingredientSets)) {
      for (const group of groupsOf(set)) {
        for (const option of arrayOrEmpty(group?.options)) {
          for (const row of optionLeaves(option)) addId(uses, ingredientComponentId(row));
        }
      }
    }
    for (const group of arrayOrEmpty(section?.resultGroups)) {
      for (const result of arrayOrEmpty(group?.results)) {
        for (const leaf of resultLeaves(result)) {
          if (!veiled(leaf)) addId(makes, resultComponentId(leaf));
        }
      }
    }
  }
  return { uses: [...uses], makes: [...makes] };
}

const bySystemId = (a, b) => (String(a.system.id) < String(b.system.id) ? -1 : 1);

// ratchet-exempt(benchmark): craftingListing.buildListing.bookResidue, craftingListing.buildListing.corpusAxis@100, craftingListing.buildListing.corpusAxis@25, craftingListing.buildListing.corpusAxis@50, craftingListing.buildListing.library@1000, craftingListing.buildListing.library@10000, craftingListing.buildListing.library@5000, craftingListing.buildListing@100, craftingListing.buildListing@1000 and craftingListing.buildListing@500: the listing now names the components its recipes use and make, which is one indexed lookup per distinct component and no second walk of a library.
/**
 * Accumulates a listing pass: `annotate` gives each shown summary its ids, and `build` answers
 * the index once the pass is done.
 *
 * @param {object} input
 * @param {object|null} input.snapshot The pass snapshot; held stock is read from its tallies, so
 *   no second walk of the inventory is made.
 * @param {object|null} input.identity The pass's `resultIdentityReader`.
 * @param {Function|null} input.localize `(key) => string`, for the category label.
 */
export function createComponentIndex({ snapshot = null, identity = null, localize = null } = {}) {
  const placement = createCategoryPlacement(COMPONENT_CATEGORY_FIELDS);
  /** @type {Map<string, Map<string, {system: object, component: object}>>} by component id. */
  const systemsById = new Map();

  const note = (system, ids) => {
    const systemId = String(system.id);
    // The shared index the inventory tallies already built, so no library is walked again.
    const library = getDefinitionIndex(resolvedComponentsFor(system));
    return ids.filter((id) => {
      const readings = systemsById.get(id) ?? new Map();
      if (readings.has(systemId)) return true;
      const component = findById(library, id);
      if (!component) return false;
      systemsById.set(id, readings.set(systemId, { system, component }));
      return true;
    });
  };

  /** One component's placement in each system reading it, by system id so recipe order is moot. */
  const placementsOf = (readings) =>
    [...readings.values()].toSorted(bySystemId).map(({ system, component }) => {
      const category = normalizeComponentCategory(component.category);
      return { system, component, category, ...placement(system, category) };
    });

  return {
    /** `summary` with its component ids, or unchanged when it is redacted. */
    annotate(summary, recipe, system) {
      if (summary?.redaction?.redacted !== false || !system) return summary;
      const { uses, makes } = recipeComponentIds(recipe, resultVeil(identity, recipe, system));
      return {
        ...summary,
        usesComponentIds: note(system, uses),
        makesComponentIds: note(system, makes),
      };
    },

    /**
     * `{ id, name, img, held, category, categoryLabel, categoryParent, categoryRank }` per
     * component, by name. A component read by systems that file it differently sits under the
     * first one's category, by system id, and under a parent only where every system placing that category
     * agrees on it. `held` is that same system's tally: the same items are
     * resolved against the one shared component in each, so summing would count them twice.
     */
    build() {
      const all = [...systemsById].map(([id, readings]) => [id, placementsOf(readings)]);
      const parents = new Map();
      for (const [, placed] of all) {
        for (const { category, categoryParent } of placed) {
          const key = normalizeTag(category);
          parents.set(key, (parents.get(key) ?? new Set()).add(normalizeTag(categoryParent)));
        }
      }
      return all
        .map(([id, [first]]) => {
          const agreed = parents.get(normalizeTag(first.category)).size === 1;
          const tallies = snapshot?.componentTallies?.(first.system);
          return {
            id,
            name: trimStringOrNull(first.component?.name) ?? id,
            img: trimStringOrNull(first.component?.img),
            held: tallies?.quantityByComponentId?.get(id) ?? 0,
            category: first.category,
            categoryLabel: getComponentCategoryLabel(first.category, localize),
            categoryParent: agreed ? first.categoryParent : '',
            categoryRank: first.categoryRank,
          };
        })
        .toSorted((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    },
  };
}
