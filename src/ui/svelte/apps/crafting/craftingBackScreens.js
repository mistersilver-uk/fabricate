import { collectionIdOf } from '../../../model/craftingScreens.js';
import { localize } from '../../util/foundryBridge.js';

import { focusPaneClose } from './detailPaneDismiss.js';

const SCREEN_LABELS = Object.freeze({
  workshop: 'FABRICATE.App.Crafting.Column.Workshop',
  newly: 'FABRICATE.App.Crafting.Column.Newly',
  crafted: 'FABRICATE.App.Crafting.Column.Crafted',
  components: 'FABRICATE.App.Crafting.Column.ByComponent',
  search: 'FABRICATE.App.Crafting.Workshop.SearchResults',
  library: 'FABRICATE.App.Crafting.Column.AllRecipes',
  favourites: 'FABRICATE.App.Crafting.Column.Favourites',
  shopping: 'FABRICATE.App.Crafting.Column.ShoppingList',
});

const CRAFTING_TAB = 'crafting';

// A collection's page is remembered only while the collection is, and is named for it.
const collectionOf = (store, screen) => {
  const id = collectionIdOf(screen);
  return id ? (store?.collections?.list ?? []).find((entry) => entry.id === id) : undefined;
};
const screenName = (store, screen) =>
  Object.hasOwn(SCREEN_LABELS, screen)
    ? localize(SCREEN_LABELS[screen])
    : (collectionOf(store, screen)?.name ?? '');

/**
 * The Crafting tab's screens as the player window's Back reads them: the fields a host adds to
 * `createPlayerBackNavigation`'s host, for the active tab and the crafting store.
 *
 * @param {{ screen?: string, setScreen?: (screen: string) => void }|null} store
 * @param {string} activeTab
 */
export function craftingBackScreens(store, activeTab) {
  return {
    screen: activeTab === CRAFTING_TAB ? (store?.screen ?? null) : null,
    selectScreen: (tab, screen) => {
      if (tab === CRAFTING_TAB) store?.setScreen?.(screen);
    },
    screenExists: (tab, screen) =>
      tab !== CRAFTING_TAB ||
      Object.hasOwn(SCREEN_LABELS, screen) ||
      Boolean(collectionOf(store, screen)),
    screenLabel: (tab, screen) => (tab === CRAFTING_TAB ? screenName(store, screen) : ''),
    // Open details take focus back, on their close button: Enter held on Back must not craft.
    returnFocus: (tab, shell) =>
      tab === CRAFTING_TAB && Boolean(store?.selectedRecipeId) && focusPaneClose(shell),
  };
}
