/**
 * The By component page's words for its terms: a term's name, the page title, a term's tag, a
 * group's heading and what a recipe row has of the terms. Each takes the localizer.
 */
import { termKey } from '../../../model/componentTerms.js';

const K = 'FABRICATE.App.Crafting.Components';

/** A term's name: a component's, or a category's with "you own" and what it leaves out. */
export function termName(shape, term, localize) {
  if (term.kind !== 'category') return shape.components.get(term.id)?.name ?? term.id;
  const category = shape.nodes.get(term.id)?.name ?? '';
  const name = term.own ? localize(`${K}.TermOwned`, { name: category }) : category;
  const except = term.except ?? [];
  if (except.length === 0) return name;
  if (except.length > 1) return localize(`${K}.TermExceptMany`, { name, count: except.length });
  return localize(`${K}.TermExcept`, {
    name,
    except: shape.components.get(except[0])?.name ?? except[0],
  });
}

/** "Every component" with nothing ticked, the term's name with one, else "Chosen components". */
export function pageTitle(shape, terms, localize) {
  if (terms.length === 0) return localize(`${K}.PageEvery`);
  return terms.length === 1 ? termName(shape, terms[0], localize) : localize(`${K}.PageChosen`);
}

/** The removable tags, one per term: `{ kind: 'term', id, label, term }`. */
export const termTags = (shape, terms, localize) =>
  terms.map((term) => ({
    kind: 'term',
    id: termKey(term),
    term,
    label: localize(term.kind === 'category' ? `${K}.TagCategory` : `${K}.TagComponent`, {
      name: termName(shape, term, localize),
    }),
  }));

/** A `groupByTerms` group's heading and glyph. */
export function groupHeading(relation, localize) {
  if (relation.kind === 'makes') {
    return {
      title: localize(relation.one ? `${K}.Group.MakesIt` : `${K}.Group.MakesAny`),
      icon: 'fas fa-seedling',
    };
  }
  if (relation.kind === 'instead') {
    return { title: localize(`${K}.Group.Instead`), icon: 'fas fa-right-left' };
  }
  if (relation.kind === 'uses') {
    return {
      title: localize(relation.one ? `${K}.Group.UsesIt` : `${K}.Group.UsesAny`),
      icon: 'fas fa-cubes',
    };
  }
  const { met, total } = relation;
  const title =
    met < total
      ? localize(`${K}.Group.UsesSome`, { met, total })
      : total === 2
        ? localize(`${K}.Group.UsesBoth`)
        : localize(`${K}.Group.UsesAll`, { count: total });
  return { title, icon: 'fas fa-cubes' };
}

/** "A", "A and B", "A, B and C". */
function listOf(names, localize) {
  if (names.length < 2) return names.join('');
  return localize(`${K}.And`, { first: names.slice(0, -1).join(', '), last: names.at(-1) });
}

/**
 * How a recipe asks for one ticked component. With `one` component ticked its name goes
 * without saying: "Uses 2", "Uses 2 for Steel Ingot" on a route, or "Instead of Ash and Salt";
 * with more it leads: "2 Beeswax", or "2 Beeswax for Ash". A component with no amount of its
 * own, such as one met by an essence, is named with none.
 */
function askedWords(shape, how, one, localize) {
  const name = (id) => shape.components.get(id)?.name ?? id;
  const count = how.quantity;
  const firsts = how.routeId ? [] : (how.alternativeTo ?? []).map(name);
  if (count === null) return name(how.id);
  if (!one) {
    return firsts.length > 0
      ? localize(`${K}.AmountFor`, { count, name: name(how.id), names: listOf(firsts, localize) })
      : localize(`${K}.Amount`, { count, name: name(how.id) });
  }
  if (how.routeId) return localize(`${K}.UsesFor`, { count, route: name(how.routeId) });
  if (firsts.length > 0) return localize(`${K}.InsteadOf`, { names: listOf(firsts, localize) });
  return localize(`${K}.UsesCount`, { count });
}

/**
 * What a recipe has of the terms: how it asks for each ticked component it uses, then "Makes"
 * each it makes. `one` is whether a single component, not a category, is ticked.
 */
export function relationNote(shape, relation, one, localize) {
  const name = (id) => shape.components.get(id)?.name ?? id;
  return [
    ...relation.asked.map((how) => askedWords(shape, how, one, localize)),
    ...relation.made.map((id) => localize(`${K}.Makes`, { name: name(id) })),
  ].join(' · ');
}
