<!-- Svelte 5 runes mode -->
<!--
  Gathering settings' tabs: Readiness (the narrow-window headline, the resolution mode cards and
  the Readiness findings), Economy (`GatheringEconomyView`) and Conditions (a neutral note above
  the caller's condition panels, its `children`, in the conditions grid). This view owns the mode
  route, so a staged mode survives a tab switch and only the confirmation's Save writes it; a
  system switch shows Readiness again and the route discards the staged mode.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `services` / `store` / `systemId` | the manager's | `null` / `null` / `''` | The economy's endpoints; the mode route's store, which also gates the mode cards; the selected system. |
  | `snapshot` | the route model's `systemSnapshot` | `null` | The headline's input; its `validation` is the findings' report. |
  | `openers` | `{ environment(id), task(id) }` | `{}` | A finding's Open, by the kind of record it opens; a kind with no opener draws no Open. |
  | `children` | snippet | `undefined` | The Conditions tab's panels. |
-->
<script>
  import Callout from '../../../components/Callout.svelte';
  import EditorTabs from '../../../components/EditorTabs.svelte';
  import { localizeOr, localizeTabs } from '../../../util/localizeOr.js';
  import GatheringEconomyView from '../GatheringEconomyView.svelte';
  import GatheringReadinessFindings from './GatheringReadinessFindings.svelte';
  import GatheringResolutionModeSection from './GatheringResolutionModeSection.svelte';
  import GatheringSnapshotHeadline from './GatheringSnapshotHeadline.svelte';
  import { createGatheringModeRoute } from './gatheringModeRoute.svelte.js';
  import { gatheringSnapshotHeadline } from './gatheringSystemSnapshot.js';

  let {
    services = null,
    store = null,
    systemId = '',
    snapshot = null,
    openers = {},
    children = undefined,
  } = $props();

  const TABS = Object.freeze([
    {
      id: 'readiness',
      icon: 'fas fa-clipboard-check',
      labelKey: 'FABRICATE.Admin.Manager.GatheringSettings.Tabs.Readiness',
    },
    {
      id: 'economy',
      icon: 'fas fa-coins',
      labelKey: 'FABRICATE.Admin.Manager.GatheringSettings.Tabs.Economy',
    },
    {
      id: 'conditions',
      icon: 'fas fa-cloud-sun',
      labelKey: 'FABRICATE.Admin.Manager.GatheringSettings.Tabs.Conditions',
    },
  ]);
  const LABELS = { readiness: 'Readiness', economy: 'Economy', conditions: 'Conditions' };
  const tabs = localizeTabs(TABS.map((tab) => ({ ...tab, label: LABELS[tab.id] })));

  const mode = createGatheringModeRoute({ store: () => store, systemId: () => systemId });

  // A system switch shows Readiness at once, and forgets the old system's tab.
  let chosen = $state({ systemId: null, tab: 'readiness' });
  const activeTab = $derived(chosen.systemId === systemId ? chosen.tab : 'readiness');
  $effect(() => {
    if (chosen.systemId !== systemId) chosen = { systemId, tab: 'readiness' };
  });
  const headline = $derived(
    snapshot ? gatheringSnapshotHeadline({ ...snapshot, text: localizeOr }) : null
  );
</script>

<div
  class="manager-gathering-panel gathering-settings"
  id="manager-gathering-panel-settings"
  role="tabpanel"
  aria-labelledby="manager-gathering-nav-settings"
  data-gathering-settings
>
  <EditorTabs
    {tabs}
    {activeTab}
    onSelect={(tab) => (chosen = { systemId, tab })}
    ariaLabel={localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Tabs.Label',
      'Gathering settings sections'
    )}
    buttonIdStem="manager-gathering-settings-tab"
    panelIdStem="manager-gathering-settings-panel"
    activePanelOnly
    tabDataAttr="data-gathering-settings-tab"
    data-gathering-settings-tabs=""
  />
  <div
    class="gathering-settings-panel"
    class:is-conditions={activeTab === 'conditions'}
    id={`manager-gathering-settings-panel-${activeTab}`}
    role="tabpanel"
    aria-labelledby={`manager-gathering-settings-tab-${activeTab}`}
    tabindex="-1"
    data-keyboard-focus="true"
    data-gathering-settings-panel={activeTab}
  >
    {#if activeTab === 'readiness'}
      {#if headline}<GatheringSnapshotHeadline {headline} placement="page" />{/if}
      {#if store}
        <GatheringResolutionModeSection
          systemName={mode.systemName}
          savedMode={mode.saved}
          stagedMode={mode.staged}
          change={mode.change}
          saving={mode.saving}
          onStage={mode.stage}
          onKeep={mode.keep}
          onSave={mode.save}
          data-gathering-mode-section=""
        />
      {/if}
      <GatheringReadinessFindings
        validation={snapshot?.validation ?? null}
        opens={Object.keys(openers)}
        onOpen={({ kind, id }) => openers[kind]?.(id)}
      />
    {:else if activeTab === 'economy'}
      <GatheringEconomyView {services} {systemId} />
    {:else}
      <Callout
        text={localizeOr(
          'FABRICATE.Admin.Manager.GatheringSettings.ConditionsNote',
          'Times of day, weather and biomes are set per crafting system for now. They will move to world settings.'
        )}
        data-gathering-conditions-note=""
      />
      <div class="manager-gathering-settings">{@render children?.()}</div>
    {/if}
  </div>
</div>

<style>
  .gathering-settings {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: var(--fab-space-3);
    min-width: 0;
    min-height: 0;
  }

  .gathering-settings-panel {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-4);
    min-width: 0;
    min-height: 0;
    overflow: auto;
    padding: 0 var(--fab-space-3) var(--fab-space-3);
  }

  .gathering-settings-panel.is-conditions {
    gap: 0;
    padding: 0;
  }

  .gathering-settings-panel.is-conditions > :global(.manager-callout) {
    margin: 0 var(--fab-space-3);
  }
</style>
