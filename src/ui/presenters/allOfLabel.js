/**
 * The name of an All-of Alternative, built from its parts' names through lang keys so each locale
 * owns its joiner. `allOfName` is the visible "A + B" form; `allOfSpokenName` the "A and B" form
 * for accessible names, both through the host's localizer. Shared by the rail, the run journal
 * and the read-side presenters; a published closure joins through `allOfJoin.js` instead.
 */
import { localize } from '../svelte/util/foundryLocalize.js';

import { joinAllOfNames } from './allOfJoin.js';

export { ALL_OF_GLYPH } from './allOfJoin.js';

const hostLocalizeOr = (key, _fallback, data) => localize(key, data);

/** The visible joined name, `''` when no part has a name. */
export const allOfName = (names) => joinAllOfNames(names, hostLocalizeOr);

/** A credit named with its amount. An unlabelled one is named by its unit, which its amount already
 * says, so it reads "50 gp" and never "gp 50 gp". */
export const creditWithAmount = (name, amount) =>
  amount.endsWith(` ${name}`) ? amount : `${name} ${amount}`.trim();

/** The screen-reader joined name. */
export const allOfSpokenName = (names) => joinAllOfNames(names, hostLocalizeOr, 'spoken');
