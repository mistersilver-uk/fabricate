/**
 * The player window's props held reactive, as `SvelteApplicationMixin` holds them, with a tab
 * select that writes the new tab back the way `SvelteFabricateApp._selectTab` does.
 *
 * @param {object} initial The player window's props bag.
 * @param {object} app The window, whose own services switch tabs through `_selectTab`.
 * @returns {object} The same props, reactive, with `onSelectTab` switching `activeTab`.
 */
export function switchableTabs(initial, app) {
  const props = $state({});
  const select = (tab) => {
    props.activeTab = tab;
  };
  Object.assign(props, initial, { onSelectTab: select });
  app._selectTab = select;
  return props;
}
