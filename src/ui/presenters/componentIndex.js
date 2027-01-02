/**
 * @module componentIndex
 *
 * The player-safe component index of a crafting listing: which components the recipes a viewer
 * may read in full use and make, each named once however many systems share it.
 *
 * - A recipe summary carries `usesComponentIds` and `makesComponentIds`, across every step and
 *   alternative, and `componentUses`, how each used component is asked for; a redacted summary
 *   carries none of the three keys. A result hidden from the viewer is
 *   left out of `makesComponentIds`, read through the same veil the detail model applies.
 * - A tag or essence requirement is met by the components carrying it, by the rule crafting
 *   itself uses. Only a component the character holds, or one a shown recipe names outright, is
 *   answered: a player is never told of another that happens to carry the tag.
 * - `build()` lists only components a shown recipe uses or makes, so a component reached only
 *   through a redacted recipe is never named. Recipe counts are left to the screen, which
 *   recounts them under its own filters.
 */
import { getMatchHandler } from '../../models/match/matchTypes.js';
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

/** The keys an unredacted recipe summary gains. */
export const RECIPE_COMPONENT_FIELDS = Object.freeze([
  'usesComponentIds',
  'makesComponentIds',
  'componentUses',
]);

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

/** Whether `system` lets `match` be met by any component carrying its tag or essence. */
function isOpenMatch(match, system) {
  if (match?.type === 'tags') return true;
  return match?.type === 'essence' && system?.features?.essences === true;
}

const addId = (into, id) => {
  if (id != null && String(id).trim()) into.add(String(id));
};

const positiveOrNull = (value) => (Number.isFinite(value) && value > 0 ? value : null);

/**
 * What a route is named by: the first result of the group a set leads to, where the recipe has
 * more than one set to choose from and that result is a component the viewer may see.
 */
function routeOf(section, set, veiled) {
  if (arrayOrEmpty(section?.ingredientSets).length < 2 || !set?.resultGroupId) return null;
  const group = arrayOrEmpty(section?.resultGroups).find(
    (entry) => entry?.id === set.resultGroupId
  );
  const [first] = resultLeaves(arrayOrEmpty(group?.results)[0]);
  return first && !veiled(first) ? resultComponentId(first) : null;
}

/**
 * The component ids `recipe` names as used and can make, each once, in the order first met, and
 * the `matches` of its tag and essence rows. `asked` holds, by component id, how the first row
 * naming it asks for it, and each match carries the same for the components it is met by:
 * `{ order, quantity, alternativeTo, routeId }`, where `alternativeTo` is null for a first
 * choice and otherwise the components the group's first option names. `veiled` is the result
 * veil: a result it names is not read, nor named as a route.
 */
export function recipeComponentIds(recipe, veiled) {
  const uses = new Set();
  const makes = new Set();
  const matches = [];
  const asked = new Map();
  let order = 0;
  for (const section of sectionsOf(recipe)) {
    for (const set of arrayOrEmpty(section?.ingredientSets)) {
      const routeId = routeOf(section, set, veiled);
      for (const [essenceId, amount] of Object.entries(set?.essences ?? {})) {
        const how = { order: order++, quantity: null, alternativeTo: null, routeId };
        matches.push({ match: { type: 'essence', essenceId, amount }, how });
      }
      for (const group of groupsOf(set)) {
        const options = arrayOrEmpty(group?.options);
        const first = optionLeaves(options[0]).map(ingredientComponentId).filter(Boolean);
        for (const [index, option] of options.entries()) {
          const alternativeTo = index === 0 ? null : first.map(String);
          for (const row of optionLeaves(option)) {
            const id = ingredientComponentId(row);
            const quantity = row?.match?.type === 'essence' ? null : positiveOrNull(row?.quantity);
            const how = { order: order++, quantity, alternativeTo, routeId };
            addId(uses, id);
            if (id != null && !asked.has(String(id))) asked.set(String(id), how);
            if (row?.match && id == null) matches.push({ match: row.match, how });
          }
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
  return { uses: [...uses], makes: [...makes], matches, asked };
}

/** `asked` as a summary's `componentUses`, naming only components the listing names. */
function usesOf(asked, named) {
  const keep = (ids) => ids.filter((id) => named.has(id));
  return Object.fromEntries(
    [...asked]
      .filter(([id]) => named.has(id))
      .map(([id, { quantity, alternativeTo, routeId }]) => [
        id,
        {
          quantity,
          alternativeTo: alternativeTo && keep(alternativeTo),
          routeId: routeId != null && named.has(String(routeId)) ? String(routeId) : null,
        },
      ])
  );
}

const bySystemId = (a, b) => (String(a.system.id) < String(b.system.id) ? -1 : 1);

/** `(system) => components`: those of `named` and of the held stock that the system defines. */
function candidateReader(named, snapshot) {
  return (system) => {
    const library = getDefinitionIndex(resolvedComponentsFor(system));
    const held = snapshot?.componentTallies?.(system)?.quantityByComponentId?.keys() ?? [];
    return [...new Set([...named, ...held])].map((id) => findById(library, id)).filter(Boolean);
  };
}

/** Adds the candidates meeting each tag and essence row, and how each is asked for, to the recipes that hold one. */
function completeOpenMatches(open, candidatesOf, note) {
  /** @type {Map<string, {components: object[], idsBySignature: Map<string, string[]>}>} */
  const bySystem = new Map();
  for (const { summary, system, matches, asked, named } of open) {
    const key = String(system.id);
    if (!bySystem.has(key)) {
      bySystem.set(key, { components: candidatesOf(system), idsBySignature: new Map() });
    }
    const { components, idsBySignature } = bySystem.get(key);
    const ids = new Set(summary.usesComponentIds);
    for (const { match, how } of matches) {
      const handler = getMatchHandler(match);
      const signature = handler.signature(match);
      if (!signature) continue;
      if (!idsBySignature.has(signature)) {
        const met = handler.expandToComponentIds(match, components);
        idsBySignature.set(signature, note(system, [...met]));
      }
      for (const id of idsBySignature.get(signature)) {
        ids.add(id);
        const before = asked.get(id);
        if (!before || before.order > how.order) asked.set(id, how);
      }
    }
    summary.usesComponentIds = [...ids];
    summary.componentUses = usesOf(asked, new Set([...ids, ...named]));
  }
}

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
  /** The shown recipes with tag or essence rows, which `build` completes. */
  const open = [];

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
    /**
     * `summary` with its component ids, or unchanged when it is redacted. What its tag and
     * essence rows match is added by `build`, once every named component is known.
     */
    annotate(summary, recipe, system) {
      if (summary?.redaction?.redacted !== false || !system) return summary;
      const veil = resultVeil(identity, recipe, system);
      const { uses, makes, matches, asked } = recipeComponentIds(recipe, veil);
      const usesComponentIds = note(system, uses);
      const makesComponentIds = note(system, makes);
      const annotated = { ...summary, usesComponentIds, makesComponentIds, componentUses: {} };
      const named = new Set([...usesComponentIds, ...makesComponentIds]);
      const openMatches = matches.filter(({ match }) => isOpenMatch(match, system));
      if (openMatches.length > 0) {
        open.push({ summary: annotated, system, matches: openMatches, asked, named });
      } else {
        annotated.componentUses = usesOf(asked, named);
      }
      return annotated;
    },

    /**
     * `{ id, name, img, held, category, categoryLabel, categoryParent, categoryRank }` per
     * component, by name. A component read by systems that file it differently sits under the
     * first one's category, by system id, and under a parent only where every system placing that category
     * agrees on it. `held` is that same system's tally: the same items are
     * resolved against the one shared component in each, so summing would count them twice.
     */
    build() {
      completeOpenMatches(open, candidateReader([...systemsById.keys()], snapshot), note);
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
