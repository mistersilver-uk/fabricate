<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the crafting view's Sort and group panel, a Popover over two OptionCards groups shared by the library and the scope pages; it is not a primitive for other screens -->
<!--
  RecipeArrangePanel is the "Sort and group" panel of a recipe page: a Popover under its button
  holding a Sort by and a Group by radio group. It stays open while options are tried.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `open`, `anchorId` | boolean, id | | the Popover's, over the page's button |
  | `sorts` | sort ids | | the sorts offered, in order |
  | `sort`, `group` | ids | | the chosen sort and grouping |
  | `systemCount` | number | `0` | Crafting system is offered only for more than one |

  Callbacks:
  - `onSort(id)`, `onGroup(id)` — an option was chosen.
  - `onClose()` — the Popover asks to close. A close from inside the panel, as by Escape, puts
    focus back on the button.
-->
<script>
  import { resolveAnchor } from '../../actions/followAnchor.js';
  import Popover from '../../components/Popover.svelte';
  import RadioCardGroup from '../../components/RadioCardGroup.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { LIBRARY_GROUPS } from '../../../model/craftingLibraryOrder.js';

  let {
    open = false,
    anchorId,
    sorts = [],
    sort,
    group,
    systemCount = 0,
    onSort = null,
    onGroup = null,
    onClose = null,
  } = $props();

  const SORT_LABELS = {
    manual: 'FABRICATE.App.Crafting.Scope.Sort.Manual',
    recent: 'FABRICATE.App.Crafting.Scope.Sort.Recent',
    name: 'FABRICATE.App.Crafting.Scope.Sort.Name',
    craftable: 'FABRICATE.App.Crafting.Scope.Sort.Craftable',
    favourites: 'FABRICATE.App.Crafting.Scope.Sort.Favourites',
    shortest: 'FABRICATE.App.Crafting.Scope.Sort.Shortest',
  };
  const GROUP_LABELS = {
    auto: 'FABRICATE.App.Crafting.Scope.Group.Auto',
    category: 'FABRICATE.App.Crafting.Scope.Group.Category',
    system: 'FABRICATE.App.Crafting.Scope.Group.System',
    readiness: 'FABRICATE.App.Crafting.Scope.Group.Readiness.Label',
    none: 'FABRICATE.App.Crafting.Scope.Group.None',
  };

  const uid = $props.id();
  let panel = $state(null);

  // Focus inside the panel would go with it, so it goes back to the button that opened it.
  function close() {
    const inside = Boolean(panel?.contains(panel.getRootNode?.().activeElement ?? null));
    const anchor = inside ? resolveAnchor(panel, anchorId) : null;
    onClose?.();
    anchor?.focus();
  }
  const sortOptions = $derived(
    sorts.map((value) => ({ value, label: localize(SORT_LABELS[value]) }))
  );
  const groupOptions = $derived(
    LIBRARY_GROUPS.filter((value) => value !== 'system' || systemCount > 1).map((value) => ({
      value,
      label: localize(GROUP_LABELS[value]),
    }))
  );
</script>

<Popover
  {open}
  {anchorId}
  placement="bottom-end"
  ariaLabel={localize('FABRICATE.App.Crafting.Scope.Arrange')}
  onClose={close}
>
  {#snippet body()}
    <div class="crafting-arrange-panel" data-crafting-arrange-panel bind:this={panel}>
      <RadioCardGroup
        legend={localize('FABRICATE.App.Crafting.Scope.Sort.Legend')}
        legendVisible
        groupName={`${uid}-sort`}
        columns={1}
        density="compact"
        options={sortOptions}
        value={sort}
        data-crafting-arrange-sort=""
        onChange={(value) => onSort?.(value)}
      />
      <RadioCardGroup
        legend={localize('FABRICATE.App.Crafting.Scope.Group.Legend')}
        legendVisible
        groupName={`${uid}-group`}
        columns={1}
        density="compact"
        options={groupOptions}
        value={group}
        data-crafting-arrange-group=""
        onChange={(value) => onGroup?.(value)}
      />
    </div>
  {/snippet}
</Popover>

<style>
  .crafting-arrange-panel {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    width: 240px;
    max-width: 100%;
  }
</style>
