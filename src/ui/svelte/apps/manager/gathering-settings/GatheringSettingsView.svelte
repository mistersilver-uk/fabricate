<!-- Svelte 5 runes mode -->
<!--
  Gathering settings' tabs: Readiness (the resolution mode cards and the Readiness findings),
  Rules (`GatheringRulesTab`, written through the store at once), Economy (a note that the two
  limits are independent, the Stamina card `GatheringEconomyView` and `GatheringNodeEconomyCard`)
  and Conditions (a neutral note above the caller's condition panels, its `children`, in the
  conditions grid). At the stacking width the snapshot headline
  leads every tab, its copy and Show findings following the open tab. This view owns the mode
  route, so a staged mode survives a tab switch, marked on the Readiness tab while another is open,
  and only the confirmation's Save writes it; a system switch shows Readiness again and the route
  discards the staged mode. The open tab is the snapshot's `settings`, shared with the rail, else
  the view's own; Show findings opens Readiness and focuses its first finding, and the events-off
  finding's Open opens Rules and focuses Progressive's Roll events switch, writing nothing.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `services` / `store` / `systemId` | the manager's | `null` / `null` / `''` | The economy's endpoints; the mode route's store, which also gates the mode cards; the selected system. |
  | `snapshot` | the route model's `systemSnapshot` | `null` | The headline's input; its `validation` is the findings' report, its `environments` name what they open, its `rules` and `failurePolicy` are the Rules tab's, its `slice` tasks and `openEnvironments` are the Resource nodes card's, and its `settings` is the open tab. |
  | `onOpenIssue` | `(issue) => void` or `null` | `null` | A finding's Open: the System Overview deep link for its issue; without it no finding draws an Open. |
  | `children` | snippet | `undefined` | The Conditions tab's panels. |
-->
<script>
  import { tick, untrack } from 'svelte';

  import Callout from '../../../components/Callout.svelte';
  import EditorTabs from '../../../components/EditorTabs.svelte';
  import { localizeOr, localizeTabs } from '../../../util/localizeOr.js';
  import GatheringEconomyView from '../GatheringEconomyView.svelte';
  import GatheringNodeEconomyCard from './GatheringNodeEconomyCard.svelte';
  import GatheringReadinessFindings from './GatheringReadinessFindings.svelte';
  import GatheringResolutionModeSection from './GatheringResolutionModeSection.svelte';
  import GatheringRulesTab from './GatheringRulesTab.svelte';
  import GatheringSnapshotHeadline from './GatheringSnapshotHeadline.svelte';
  import { createGatheringModeRoute } from './gatheringModeRoute.svelte.js';
  import { createGatheringSettingsTab } from './gatheringSettingsTab.svelte.js';
  import { gatheringSnapshotHeadline } from './gatheringSystemSnapshot.js';

  let {
    services = null,
    store = null,
    systemId = '',
    snapshot = null,
    onOpenIssue = null,
    children = undefined,
  } = $props();

  const TABS = Object.freeze([
    {
      id: 'readiness',
      icon: 'fas fa-clipboard-check',
      labelKey: 'FABRICATE.Admin.Manager.GatheringSettings.Tabs.Readiness',
      label: 'Readiness',
    },
    {
      id: 'rules',
      icon: 'fas fa-scale-balanced',
      labelKey: 'FABRICATE.Admin.Manager.GatheringSettings.Tabs.Rules',
      label: 'Rules',
    },
    {
      id: 'economy',
      icon: 'fas fa-coins',
      labelKey: 'FABRICATE.Admin.Manager.GatheringSettings.Tabs.Economy',
      label: 'Economy',
    },
    {
      id: 'conditions',
      icon: 'fas fa-cloud-sun',
      labelKey: 'FABRICATE.Admin.Manager.GatheringSettings.Tabs.Conditions',
      label: 'Conditions',
    },
  ]);

  const mode = createGatheringModeRoute({ store: () => store, systemId: () => systemId });

  /** Awaits one write for the selected system; a write that fails or is refused keeps the stored
   * value and tells the GM. The Rules tab's rules and the gathering check's failure result, which
   * Checks › Gathering writes through the same store method, both land here. */
  async function report(written) {
    if ((await Promise.resolve(written).catch(() => false)) !== false) return;
    const key = 'FABRICATE.Admin.Manager.GatheringSettings.Rules.SaveFailed';
    services?.notify?.error?.(localizeOr(key, 'The rule was not saved. Try again.'));
  }
  const updateRules = (patch) => report(store?.updateGatheringRules?.(systemId, patch));
  const updateFailurePolicy = (policy) =>
    report(store?.saveGatheringCheckFailureResultPolicy?.(policy));

  // A system switch shows Readiness at once, and forgets the old system's tab.
  const ownTab = createGatheringSettingsTab(() => systemId);
  const settings = $derived(snapshot?.settings ?? ownTab);
  const activeTab = $derived(settings.tab);
  $effect(() => settings.sync());
  const headline = $derived(
    snapshot
      ? gatheringSnapshotHeadline({
          ...snapshot,
          onReadiness: activeTab === 'readiness',
          text: localizeOr,
        })
      : null
  );
  const marks = $derived(
    mode.staged && activeTab !== 'readiness'
      ? {
          readiness: {
            vehicle: 'dot',
            name: localizeOr(
              'FABRICATE.Admin.Manager.GatheringSettings.Tabs.StagedMode',
              'A mode change is waiting on this tab'
            ),
          },
        }
      : {}
  );

  // The events-off finding opens its own switch here, rather than the Rules tab alone.
  const EVENTS_SWITCH = 'manager-gathering-rule-progressive-events';
  const openIssue = $derived(
    onOpenIssue &&
      ((issue) =>
        issue?.entityKind === 'gatheringRules'
          ? settings.showControl(EVENTS_SWITCH)
          : onOpenIssue(issue))
  );

  // Show findings: once Readiness is drawn, focus its first finding, else the findings section;
  // a control's request focuses that control on the tab it opened.
  let panel = $state(null);
  let handled = untrack(() => settings.focusRequest);
  $effect(() => {
    const request = settings.focusRequest;
    if (request === handled) return;
    handled = request;
    const id = settings.focusId;
    tick().then(() => {
      const target = id
        ? panel?.querySelector(`#${id}`)
        : (panel?.querySelector('[data-gathering-readiness-item]') ??
          panel?.querySelector('[data-gathering-readiness-findings]'));
      target?.focus({ preventScroll: true });
      // A control is centred, so its card's help and effect show around it.
      target?.scrollIntoView?.({ block: id ? 'center' : 'nearest' });
    });
  });
</script>

<div
  class="manager-gathering-panel gathering-settings"
  id="manager-gathering-panel-settings"
  role="tabpanel"
  aria-labelledby="manager-gathering-nav-settings"
  data-gathering-settings
>
  <EditorTabs
    tabs={localizeTabs(TABS)}
    {activeTab}
    badges={marks}
    onSelect={(tab) => settings.select(tab)}
    ariaLabel={localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Tabs.Label',
      'Gathering settings sections'
    )}
    buttonIdStem="manager-gathering-settings-tab"
    panelIdStem="manager-gathering-settings-panel"
    activePanelOnly
    tabDataAttr="data-gathering-settings-tab"
    dotDataAttr="data-gathering-settings-tab-dot"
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
    bind:this={panel}
  >
    {#if headline}
      <GatheringSnapshotHeadline
        {headline}
        placement="page"
        onShowFindings={() => settings.showFindings()}
      />
    {/if}
    {#if activeTab === 'readiness'}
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
        environments={snapshot?.environments ?? []}
        onOpenIssue={openIssue}
      />
    {:else if activeTab === 'rules'}
      <GatheringRulesTab
        rules={snapshot?.rules ?? null}
        mode={mode.saved}
        failurePolicy={snapshot?.failurePolicy}
        checkOn={snapshot?.checkOn === true}
        onUpdate={updateRules}
        onFailurePolicy={updateFailurePolicy}
      />
    {:else if activeTab === 'economy'}
      <Callout
        text={localizeOr(
          'FABRICATE.Admin.Manager.Economy.Independent',
          'Stamina and resource nodes are independent. Use either, both or neither.'
        )}
        data-economy-independent-note=""
      />
      <GatheringEconomyView {services} {systemId} />
      <GatheringNodeEconomyCard
        {services}
        {systemId}
        tasks={snapshot?.slice?.tasks ?? []}
        environments={snapshot?.environments ?? []}
        onOpenEnvironments={snapshot?.openEnvironments ?? null}
      />
    {:else}
      <Callout
        text={localizeOr(
          'FABRICATE.Admin.Manager.GatheringSettings.ConditionsNote',
          'Times of day, weather and biomes are set per crafting system.'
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
    gap: var(--fab-space-3);
    padding-bottom: 0;
  }

  .gathering-settings-panel.is-conditions > .manager-gathering-settings {
    padding: 0 0 var(--fab-space-3);
  }
</style>
