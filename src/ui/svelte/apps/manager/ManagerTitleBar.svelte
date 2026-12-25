<!-- Svelte 5 runes mode -->
<!--
  The manager's title band above the page header, on every route including the Tool routes: the
  PREMIUM mark and the selected system's summary: on a gathering screen its enabled tasks and its
  environments, elsewhere its resolution mode, recipe count and name.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `premiumInstalled` | `boolean` | `false` | a companion is registered on any surface; the shell derives it |
  | `selectedSystem` | the selected system or `null` | `null` | no system draws no status line |
  | `recipeCount` | `number` | `0` | the selected system's recipe count |
  | `gathering` | the gathering route model's `systemSnapshot`, or `null` | `null` | set on a gathering screen only |

  Invariants:
  - The only caller is `CraftingSystemManagerRoot.svelte`, which renders none of this markup —
    pinned by `tests/components/manager-title-bar-mounted.test.js`.
  - Renders `AppTitleBar` and none of its markup — pinned by
    `tests/components/manager-title-bar-mounted.test.js`.
-->
<script>
  import AppTitleBar from '../../components/AppTitleBar.svelte';
  import { localizeOr } from '../../util/localizeOr.js';
  import { gatheringSystemCounts } from './gathering-settings/gatheringSystemCounts.js';
  import { resolutionModeLabel } from './resolutionModeOptions.js';

  let {
    premiumInstalled = false,
    selectedSystem = null,
    recipeCount = 0,
    gathering = null,
  } = $props();

  /** The `one` or `other` form, each `[key, fallback]`, filled with `count` and `data`. */
  function counted(count, one, other, data = {}) {
    const [key, fallback] = count === 1 ? one : other;
    return localizeOr(key, fallback, { ...data, count: String(count) });
  }

  function gatheringStatus() {
    const { tasks, environments } = gatheringSystemCounts(gathering);
    return [
      counted(
        tasks,
        ['FABRICATE.Admin.Manager.Titlebar.GatheringTasksOne', '{count} task'],
        ['FABRICATE.Admin.Manager.Titlebar.GatheringTasksOther', '{count} tasks']
      ),
      counted(
        environments,
        ['FABRICATE.Admin.Manager.Titlebar.GatheringEnvironmentsOne', '{count} environment served'],
        [
          'FABRICATE.Admin.Manager.Titlebar.GatheringEnvironmentsOther',
          '{count} environments served',
        ]
      ),
    ].join(' · ');
  }

  function craftingStatus() {
    const recipes = counted(
      recipeCount,
      ['FABRICATE.Admin.Manager.Titlebar.RecipesInSystemOne', '{count} recipe in {system}'],
      ['FABRICATE.Admin.Manager.Titlebar.RecipesInSystemOther', '{count} recipes in {system}'],
      { system: selectedSystem.name ?? '' }
    );
    return `${resolutionModeLabel(selectedSystem.resolutionMode, localizeOr)} · ${recipes}`;
  }

  const statusLabel = $derived.by(() => {
    if (!selectedSystem) return '';
    return gathering ? gatheringStatus() : craftingStatus();
  });
</script>

<!-- A gathering screen's caption takes the nav's Gathering sprout. -->
<AppTitleBar
  {premiumInstalled}
  {statusLabel}
  statusIcon={gathering ? 'fas fa-seedling' : 'fas fa-circle-info'}
/>
