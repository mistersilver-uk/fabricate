/**
 * @module componentIndex
 *
 * The player-safe component index of a crafting listing: which components the recipes a viewer
 * may read in full use and make, each named once however many systems share it.
 *
 * - A recipe summary carries `usesComponentIds` and `makesComponentIds`, across every step and
 *   alternative, `componentUses`, how each used component is asked for, and `componentMakes`,
 *   how many of each made component come and whether they always do; a redacted summary carries
 *   none of the four keys. A result hidden from the viewer is
 *   left out of `makesComponentIds`, read through the same veil the detail model applies.
 * - A tag or essence requirement is met by the components carrying it, by the rule crafting
 *   itself uses. Only a component the character holds, or one a shown recipe names outright, is
 *   answered: a player is never told of another that happens to carry the tag.
 * - `build()` lists only components a shown recipe uses or makes, so a component reached only
 *   through a redacted recipe is never named. Recipe counts are left to the screen, which
 *   recounts them under its own filters.
 */
import { getMatchHandler } from '../../models/match/matchTypes.js';
import { resolveActiveCraftingCheckFormula } from '../../systems/checkModifierResolver.js';
import { resolvedComponentsFor } from '../../systems/scopedEntityReads.js';
import { isChoiceGroup, resultLeaves } from '../../utils/choiceGroupShape.js';
import {
  getComponentCategoryLabel,
  normalizeComponentCategory,
} from '../../utils/componentCategories.js';
import { findById, getDefinitionIndex } from '../../utils/definitionIndex.js';
import { optionLeaves, optionParts } from '../../utils/ingredientOptionLeaves.js';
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
  'componentMakes',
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

/** One row an option spends: its component, if it names one, and its fixed amount, if any. */
const partOf = (row) => ({
  row,
  id: ingredientComponentId(row),
  quantity: row?.match?.type === 'essence' ? null : positiveOrNull(row?.quantity),
});

/** The modes whose result groups no outcome picks, where a craft with no check is certain. */
const CERTAIN_MODES = new Set(['simple', 'routedByIngredients']);

/**
 * The mode whose crafts always give what they award, or null: only a mode that picks no outcome,
 * with no crafting check it might fail, by the check the engine itself would roll. Any check at
 * all counts, a count check included, so "always" is never claimed where a roll might withhold it.
 */
function certainMode(system) {
  const mode = system?.resolutionMode || 'simple';
  if (!CERTAIN_MODES.has(mode)) return null;
  return resolveActiveCraftingCheckFormula(system).checkUsable ? null : mode;
}

/**
 * The result groups every craft of `step` awards in a certain `mode`, by the rule
 * `ResolutionModeService.resolveResultGroups` follows with no check: a step's own groups, else
 * the recipe's; in `simple` the first that is not the failure group; routed by ingredients, the
 * one set's route, its mapping or else the first group, and none where sets route apart.
 */
function awardedGroups(recipe, step, mode) {
  const own = arrayOrEmpty(step?.resultGroups);
  const groups = own.length > 0 ? own : arrayOrEmpty(recipe?.resultGroups);
  if (mode === 'simple') return groups.filter((group) => group?.role !== 'failure').slice(0, 1);
  const sets = arrayOrEmpty(step?.ingredientSets);
  if (sets.length > 1) return [];
  const [set] = sets;
  if (set?.resultGroupId) return groups.filter((group) => group?.id === set.resultGroupId);
  const mapping = arrayOrEmpty(set?.resultMapping);
  if (mapping.length > 0) return groups.filter((group) => mapping.includes(group?.id));
  return groups.slice(0, 1);
}

/** The result groups every craft of `recipe` awards, none outside a certain `mode`. */
function certainGroups(recipe, mode) {
  if (!mode) return new Set();
  const steps =
    typeof recipe?.getExecutionSteps === 'function' ? recipe.getExecutionSteps() : recipe?.steps;
  const list = arrayOrEmpty(steps).length > 0 ? arrayOrEmpty(steps) : [recipe];
  return new Set(list.flatMap((step) => awardedGroups(recipe, step, mode)));
}

/** Whether a result's amount is rolled: its `quantity` is then only the fallback. */
const rolls = (leaf) =>
  typeof leaf?.quantityFormula === 'string' && leaf.quantityFormula.trim() !== '';

/**
 * What a route is named by: the first result of the group a set leads to, where the system routes
 * by ingredients, the recipe has more than one set to choose from and that result is a component
 * the viewer may see. Another mode awards no group by the set, so a set's route is not read.
 */
function routeOf(section, set, veiled, routes) {
  if (!routes || arrayOrEmpty(section?.ingredientSets).length < 2) return null;
  if (!set?.resultGroupId) return null;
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
 * choice and otherwise the components the group's first option names. `given` holds, by made
 * component, `{ quantity, always }`: the first result's fixed amount, or null, and whether any
 * result giving it comes from every craft: one in a group `certainMode` awards each time, not a
 * choice, and with no rolled amount, which may come to nothing. A rolled amount reads as null.
 * `veiled` is the result veil: a result it names is not read, nor named as a route. `system` is
 * the recipe's, whose mode says whether sets route and whether any group is certain.
 */
export function recipeComponentIds(recipe, veiled, system) {
  const certain = certainGroups(recipe, certainMode(system));
  const routes = (system?.resolutionMode || 'simple') === 'routedByIngredients';
  const uses = new Set();
  const makes = new Set();
  const matches = [];
  const asked = new Map();
  const given = new Map();
  let order = 0;
  for (const section of sectionsOf(recipe)) {
    for (const set of arrayOrEmpty(section?.ingredientSets)) {
      const routeId = routeOf(section, set, veiled, routes);
      for (const [essenceId, amount] of Object.entries(set?.essences ?? {})) {
        const how = {
          order: order++,
          quantity: null,
          alternativeTo: null,
          routeId,
          with: null,
          or: null,
        };
        matches.push({ match: { type: 'essence', essenceId, amount }, how });
      }
      for (const group of groupsOf(set)) {
        const options = arrayOrEmpty(group?.options);
        const first = optionLeaves(options[0]).map(ingredientComponentId).filter(Boolean);
        const spelled = options.map((option) => optionParts(option).map(partOf));
        for (const [index, option] of options.entries()) {
          const alternativeTo = index === 0 ? null : first.map(String);
          const or = index === 0 ? spelled.slice(1) : null;
          for (const row of optionLeaves(option)) {
            const id = ingredientComponentId(row);
            const { quantity } = partOf(row);
            const along = index === 0 ? spelled[0].filter((part) => part.row !== row) : null;
            const how = { order: order++, quantity, alternativeTo, routeId, with: along, or };
            addId(uses, id);
            if (id != null && !asked.has(String(id))) asked.set(String(id), how);
            if (row?.match && id == null) matches.push({ match: row.match, how });
          }
        }
      }
    }
    for (const group of arrayOrEmpty(section?.resultGroups)) {
      for (const result of arrayOrEmpty(group?.results)) {
        const sure = certain.has(group) && !isChoiceGroup(result);
        for (const leaf of resultLeaves(result)) {
          const id = veiled(leaf) ? null : resultComponentId(leaf);
          if (id == null) continue;
          addId(makes, id);
          const before = given.get(String(id));
          const quantity = rolls(leaf) ? null : positiveOrNull(leaf?.quantity);
          given.set(String(id), {
            quantity: before ? before.quantity : quantity,
            always: Boolean(before?.always) || (sure && !rolls(leaf)),
          });
        }
      }
    }
  }
  return { uses: [...uses], makes: [...makes], matches, asked, given };
}

/** `asked` as a summary's `componentUses`, naming only components the listing names. */
function usesOf(asked, named) {
  const keep = (ids) => ids.filter((id) => named.has(id));
  // An option is spelled out only when every row of it names a listed component and an amount.
  const spell = (parts) =>
    parts?.every((part) => part.id != null && named.has(String(part.id)) && part.quantity !== null)
      ? parts.map((part) => ({ id: String(part.id), quantity: part.quantity }))
      : null;
  return Object.fromEntries(
    [...asked]
      .filter(([id]) => named.has(id))
      .map(([id, { quantity, alternativeTo, routeId, with: along, or }]) => [
        id,
        {
          quantity,
          alternativeTo: alternativeTo && keep(alternativeTo),
          routeId: routeId != null && named.has(String(routeId)) ? String(routeId) : null,
          with: spell(along),
          or: or && or.map(spell),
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
      const { uses, makes, matches, asked, given } = recipeComponentIds(recipe, veil, system);
      const usesComponentIds = note(system, uses);
      const makesComponentIds = note(system, makes);
      const componentMakes = Object.fromEntries(
        makesComponentIds.map((id) => [id, given.get(id) ?? { quantity: null, always: false }])
      );
      const annotated = {
        ...summary,
        usesComponentIds,
        makesComponentIds,
        componentUses: {},
        componentMakes,
      };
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
