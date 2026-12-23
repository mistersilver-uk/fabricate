/**
 * The All-of Alternative's glyph and its joined name over a caller's `localizeOr(key, fallback,
 * data)`, so a published closure reads no host; `allOfLabel.js` binds the join to the host's.
 */

/** The fixed glyph that stands for an All-of Alternative wherever it is drawn as one entry. */
export const ALL_OF_GLYPH = 'fas fa-layer-group';

const JOINS = {
  visible: ['FABRICATE.Labels.AllOfJoin', '{left} + {right}'],
  spoken: ['FABRICATE.Labels.AllOfJoinSpoken', '{left} and {right}'],
};

/** The parts' names joined pairwise in `form` (`visible` "A + B", `spoken` "A and B"), `''` when
 *  no part has a name. */
export function joinAllOfNames(names, localizeOr, form = 'visible') {
  const [key, fallback] = JOINS[form];
  const [first = '', ...rest] = (Array.isArray(names) ? names : [])
    .map((name) => String(name ?? ''))
    .filter(Boolean);
  return rest.reduce((left, right) => localizeOr(key, fallback, { left, right }), first);
}
