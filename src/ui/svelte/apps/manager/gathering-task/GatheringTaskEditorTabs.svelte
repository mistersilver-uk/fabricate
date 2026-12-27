<!--
  The gathering task editor's tab strip: a thin caller of `EditorTabs` drawing `taskTabsFor(mode)`,
  where a d100 task's Results tab is Drops with its rule count, then Failure while it shows, with
  the `data-gathering-task-tab` hook and the `gathering-task-tab-*` / `gathering-task-panel-*` id
  stem whose one panel `GatheringTaskEditView` renders. The selection and the `badges` marks
  (`data-gathering-task-tab-badge`) are the caller's.
-->
<script>
  import EditorTabs from '../../../components/EditorTabs.svelte';
  import { localizeOr, localizeTabs } from '../../../util/localizeOr.js';
  import { taskTabsFor } from './gatheringTaskTabs.js';

  let {
    activeTab = 'overview',
    mode = null,
    dropCount = 0,
    // A number while a d100 task's Failure tab shows: what it holds.
    failureCount = null,
    badges = {},
    onSelect = () => {},
  } = $props();
</script>

<EditorTabs
  tabs={localizeTabs(taskTabsFor(mode, dropCount, failureCount))}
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
