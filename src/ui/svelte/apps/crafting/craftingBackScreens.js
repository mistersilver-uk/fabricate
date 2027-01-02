import { localize } from '../../util/foundryBridge.js';

import { focusPaneControl } from './detailPaneDismiss.js';

const SCREEN_LABELS = Object.freeze({
  workshop: 'FABRICATE.App.Crafting.Column.Workshop',
  newly: 'FABRICATE.App.Crafting.Column.Newly',
  search: 'FABRICATE.App.Crafting.Workshop.SearchResults',
  library: 'FABRICATE.App.Crafting.Column.AllRecipes',
  favourites: 'FABRICATE.App.Crafting.Column.Favourites',
  shopping: 'FABRICATE.App.Crafting.Column.ShoppingList',
});

const CRAFTING_TAB = 'crafting';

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
    screenExists: (tab, screen) => tab !== CRAFTING_TAB || Object.hasOwn(SCREEN_LABELS, screen),
    screenLabel: (tab, screen) =>
      tab === CRAFTING_TAB && Object.hasOwn(SCREEN_LABELS, screen)
        ? localize(SCREEN_LABELS[screen])
        : '',
    // A recipe whose details are open takes focus back, as it does after its summary closes.
    returnFocus: (tab, shell) =>
      tab === CRAFTING_TAB && Boolean(store?.selectedRecipeId) && focusPaneControl(shell),
  };
}
