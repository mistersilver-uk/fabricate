/**
 * What the By component page has ticked, for the crafting store: the terms, whether a recipe must
 * use any or all of them, whether the tree shows only what is held, its search and which of its
 * categories are closed. Session state per window, never saved, and started over for another
 * character.
 */
import { TERM_MODES } from '../../model/componentTerms.js';

export function createComponentPicks() {
  let terms = $state.raw([]);
  let mode = $state('any');
  let owned = $state(true);
  let query = $state('');
  let closed = $state.raw([]);

  return {
    get terms() {
      return terms;
    },
    get mode() {
      return mode;
    },
    get owned() {
      return owned;
    },
    get query() {
      return query;
    },
    /** The closed category ids; every other category draws open. */
    get closed() {
      return closed;
    },
    setTerms: (next) => {
      terms = Array.isArray(next) ? next : [];
    },
    setMode: (next) => {
      mode = TERM_MODES.includes(next) ? next : 'any';
    },
    setOwned: (next) => {
      owned = Boolean(next);
    },
    setQuery: (next) => {
      query = typeof next === 'string' ? next : '';
    },
    setOpen: (ids, open) => {
      const list = (Array.isArray(ids) ? ids : [ids]).map(String);
      closed = open
        ? closed.filter((id) => !list.includes(id))
        : [...new Set([...closed, ...list])];
    },
    /** Starts over with only component `id` ticked, the tree showing all of them unless it is held. */
    tickOnly: (id, held) => {
      terms = [{ kind: 'component', id }];
      mode = 'any';
      owned = held > 0;
      query = '';
      closed = [];
    },
    reset: () => {
      terms = [];
      mode = 'any';
      owned = true;
      query = '';
      closed = [];
    },
  };
}
