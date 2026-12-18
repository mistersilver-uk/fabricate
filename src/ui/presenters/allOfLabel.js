/**
 * The name of an All-of Alternative, built from its parts' names through lang keys so each locale
 * owns its joiner. `allOfName` is the visible "A + B" form; `allOfSpokenName` the "A and B" form
 * for accessible names. Shared by the rail, the run journal and the editors.
 */
import { localize } from '../svelte/util/foundryLocalize.js';

/** The fixed glyph that stands for an All-of Alternative wherever it is drawn as one entry. */
export const ALL_OF_GLYPH = 'fas fa-layer-group';

const JOIN_KEY = 'FABRICATE.Labels.AllOfJoin';
const SPOKEN_JOIN_KEY = 'FABRICATE.Labels.AllOfJoinSpoken';

function joinNames(key, names) {
  const [first = '', ...rest] = (Array.isArray(names) ? names : [])
    .map((name) => String(name ?? ''))
    .filter(Boolean);
  return rest.reduce((left, right) => localize(key, { left, right }), first);
}

/** The visible joined name, `''` when no part has a name. */
export const allOfName = (names) => joinNames(JOIN_KEY, names);

/** The screen-reader joined name. */
export const allOfSpokenName = (names) => joinNames(SPOKEN_JOIN_KEY, names);
