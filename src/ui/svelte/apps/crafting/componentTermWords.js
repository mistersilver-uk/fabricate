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

/** What a recipe has of the terms: the ticked components it uses, then "Makes" each it makes. */
export function relationNote(shape, relation, localize) {
  const name = (id) => shape.components.get(id)?.name ?? id;
  return [
    ...relation.used.map(name),
    ...relation.made.map((id) => localize(`${K}.Makes`, { name: name(id) })),
  ].join(' · ');
}
