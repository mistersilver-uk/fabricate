<!--
  The gathering task editor's tab strip: a thin caller of `EditorTabs` drawing `taskTabsFor(mode)`,
  where the Results tab takes its mode's name and icon and counts `resultCount`, and a d100 task's
  Drops is followed by Failure while it shows, with the `data-gathering-task-tab` hook and the
  `gathering-task-tab-*` / `gathering-task-panel-*` id stem whose one panel `GatheringTaskEditView`
  renders. The selection and the `badges` marks (`data-gathering-task-tab-badge`) are the caller's.
-->
<script>
  import EditorTabs from '../../../components/EditorTabs.svelte';
  import { localizeOr, localizeTabs } from '../../../util/localizeOr.js';
  import { taskTabsFor } from './gatheringTaskTabs.js';

  let {
    activeTab = 'overview',
    mode = null,
    // What the Results tab counts, from `resultTabCount`; null draws no count.
    resultCount = null,
    // A number while a d100 task's Failure tab shows: what it holds.
    failureCount = null,
    badges = {},
    onSelect = () => {},
  } = $props();
</script>

<EditorTabs
  tabs={localizeTabs(taskTabsFor(mode, resultCount, failureCount))}
  {activeTab}
  {badges}
  {onSelect}
  ariaLabel={localizeOr(
    'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Label',
    'Gathering task sections'
  )}
  idStem="gathering-task"
  tabDataAttr="data-gathering-task-tab"
  badgeDataAttr="data-gathering-task-tab-badge"
  activePanelOnly
/>
