/**
 * The Crafting tab's pages. The scope pages list one set of recipes over the shared scope view;
 * each opens on its own sort, and every other page opens as the library.
 */
export const CRAFTING_SCREENS = Object.freeze([
  'workshop',
  'library',
  'favourites',
  'shopping',
  'newly',
  'crafted',
  'search',
]);

export const SCOPE_OPENING_SORT = Object.freeze({
  favourites: 'manual',
  newly: 'recent',
  crafted: 'recent',
  search: 'name',
});

/** The page `screen` names, or the library for a name that is not one. */
export const screenOrLibrary = (screen) => (CRAFTING_SCREENS.includes(screen) ? screen : 'library');

export const isScopeScreen = (screen) => Object.hasOwn(SCOPE_OPENING_SORT, screen);
