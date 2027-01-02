/**
 * The Crafting tab's pages. The scope pages list one set of recipes over the shared scope view;
 * each opens on its own sort, and every other page opens as the library. A collection's page is
 * `collection:<id>`, and every collection page shares the `collection` view.
 */
export const CRAFTING_SCREENS = Object.freeze([
  'workshop',
  'library',
  'favourites',
  'shopping',
  'newly',
  'crafted',
  'components',
  'search',
]);

export const SCOPE_OPENING_SORT = Object.freeze({
  favourites: 'manual',
  newly: 'recent',
  crafted: 'recent',
  components: 'name',
  search: 'name',
  collection: 'manual',
});

const COLLECTION_PREFIX = 'collection:';

/** The page of the collection `id`. */
export const collectionScreen = (id) => `${COLLECTION_PREFIX}${id}`;

/** The collection a page belongs to, or null for any other page. */
export const collectionIdOf = (screen) =>
  typeof screen === 'string' &&
  screen.startsWith(COLLECTION_PREFIX) &&
  screen.length > COLLECTION_PREFIX.length
    ? screen.slice(COLLECTION_PREFIX.length)
    : null;

/** The scope view a page keeps: its own, or the one the collection pages share. */
export const scopeKeyOf = (screen) => (collectionIdOf(screen) ? 'collection' : screen);

/** The page `screen` names, or the library for a name that is not one. */
export const screenOrLibrary = (screen) =>
  CRAFTING_SCREENS.includes(screen) || collectionIdOf(screen) ? screen : 'library';

export const isScopeScreen = (screen) =>
  screen !== 'collection' && Object.hasOwn(SCOPE_OPENING_SORT, scopeKeyOf(screen));
