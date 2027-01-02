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

/** The library's filter tags with each component term's tag named as the By component page names it. */
export const withTermLabels = (tags, shape, localize) =>
  tags.map((tag) =>
    tag.kind === 'term' ? { ...tag, label: termTags(shape, [tag.term], localize)[0].label } : tag
  );

/** A `groupByTerms` group's heading and glyph. */
export function groupHeading(relation, localize) {
  if (relation.kind === 'gone') return { title: localize(`${K}.Group.Gone`), icon: 'fas fa-clock' };
  if (relation.kind === 'makes') {
    return {
      title: localize(relation.one ? `${K}.Group.MakesIt` : `${K}.Group.MakesAny`),
      icon: 'fas fa-seedling',
    };
  }
  if (relation.kind === 'instead') {
    return {
      title: localize(relation.one ? `${K}.Group.Instead` : `${K}.Group.InsteadAny`),
      icon: 'fas fa-right-left',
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

/** "A", "A and B", "A, B and C". */
function listOf(names, localize) {
  if (names.length < 2) return names.join('');
  return localize(`${K}.And`, { first: names.slice(0, -1).join(', '), last: names.at(-1) });
}

/** An option spelled out, "2 Beeswax and 1 Salt", or null where the listing could not. */
function optionWords(parts, name, localize) {
  if (!parts || parts.some((part) => part.quantity === null)) return null;
  const each = parts.map((part) =>
    localize(`${K}.Amount`, { count: part.quantity, name: name(part.id) })
  );
  return listOf(each, localize);
}

/**
 * A first choice with one component ticked: "Uses 2", then " with" the rest of its option, then
 * ", or" its one alternative or ", or N alternatives". A phrase the listing cannot spell out, as
 * where a row asks by tag, is left off.
 */
function firstChoiceWords(how, name, localize) {
  const count = how.quantity;
  const along = how.with?.length ? optionWords(how.with, name, localize) : null;
  const said = along
    ? localize(`${K}.UsesWith`, { count, parts: along })
    : localize(`${K}.UsesCount`, { count });
  if (how.or.length > 1) return localize(`${K}.OrMany`, { text: said, count: how.or.length });
  const option = how.or.length === 1 ? optionWords(how.or[0], name, localize) : null;
  return option ? localize(`${K}.OrOne`, { text: said, option }) : said;
}

/**
 * How a recipe asks for one ticked component. With `one` component ticked its name goes
 * without saying: "Uses 2 with 1 Salt, or 3 Ash", "Uses 2 for Steel Ingot" on a route, or
 * "Instead of Ash and Salt"; with more it leads: "2 Beeswax", or "2 Beeswax for Ash". A
 * component with no amount of its own, such as one met by an essence, is named with none.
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
  if (how.alternativeTo) return localize(`${K}.UsesCount`, { count });
  return firstChoiceWords(how, name, localize);
}

/**
 * What a recipe makes of the terms: "Makes" what every craft gives, "Can make" what a check, a
 * route, a choice or an outcome decides, with its amount; with `one` component ticked, "Makes 2",
 * else "Makes 2 Spring Water". An amount that is not a fixed number is left off, and the
 * component named.
 */
function givenWords(shape, how, one, localize) {
  const name = shape.components.get(how.id)?.name ?? how.id;
  const verb = how.always ? 'Makes' : 'CanMake';
  if (how.quantity === null) return localize(`${K}.${verb}`, { name });
  return one
    ? localize(`${K}.${verb}Count`, { count: how.quantity })
    : localize(`${K}.${verb}Amount`, { count: how.quantity, name });
}

/**
 * What a recipe has of the terms: how it asks for each ticked component it uses, then how it
 * makes each it makes. `one` is whether a single component, not a category, is ticked.
 */
export function relationNote(shape, relation, one, localize) {
  return [
    ...relation.asked.map((how) => askedWords(shape, how, one, localize)),
    ...relation.given.map((how) => givenWords(shape, how, one, localize)),
  ].join(' · ');
}
