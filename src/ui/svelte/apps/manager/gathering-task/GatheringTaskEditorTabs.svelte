<!--
  The gathering task editor's tab strip: a thin caller of `EditorTabs` drawing `TASK_TABS`, with
  the `data-gathering-task-tab` hook and the `gathering-task-tab-*` / `gathering-task-panel-*` id
  stem whose one panel `GatheringTaskEditView` renders. The selection and the `badges` marks
  (`data-gathering-task-tab-badge`) are the caller's.
-->
<script>
  import EditorTabs from '../../../components/EditorTabs.svelte';
  import { localizeOr, localizeTabs } from '../../../util/localizeOr.js';
  import { TASK_TABS } from './gatheringTaskTabs.js';

  let { activeTab = 'overview', badges = {}, onSelect = () => {} } = $props();
</script>

<EditorTabs
  tabs={localizeTabs(TASK_TABS)}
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
