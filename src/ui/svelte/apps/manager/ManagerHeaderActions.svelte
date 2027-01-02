<!-- Svelte 5 runes mode -->
<!--
  The page header's trailing action group: the visibility gate, the world routes' own actions, and
  the two family units the crafting and gathering routes dispatch into.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `header` | the `headerModel` instance | — | `actionsLabel` names the group, `actionsFamily` selects the family unit and `premiumIconsAdVisible` draws the advert |
  | `currentView` | the active route token | `''` | selects one branch of the world half |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Every other prop is one branch's own state or handler leg, or is forwarded to a family unit.

  Invariants:
  - The group renders its labelled `role="group"` `<div>` whenever the gate holds, including on
    the four routes whose branch draws nothing; the Premium advert leads it, and holds the world
    Component catalogue's group alone.
  - Branch order and the family dispatch are pinned by `tests/manager-header-families.test.js`.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import ActionMenu from '../../components/ActionMenu.svelte';
  import Button from '../../components/Button.svelte';
  import ManagerHeaderCraftingActions from './ManagerHeaderCraftingActions.svelte';
  import ManagerHeaderGatheringActions from './ManagerHeaderGatheringActions.svelte';
  import ManagerPremiumIconsAd from './ManagerPremiumIconsAd.svelte';
  import ScopedEntryHeaderActions from './scoped/ScopedEntryHeaderActions.svelte';
  import { managerHeaderActionClass } from '../../../managerExtensions.js';
  import { PREMIUM_DOWNTIME_URL } from './premiumLinks.js';

  let {
    header,
    text = () => '',
    currentView = '',
    isWorldRulesRoute = false,
    isWorldScopedRoute = false,
    isWorldTravelRoute = false,
    worldTravelTab = '',
    selectedSystemId = '',
    worldEssenceEntryDirty = false,
    worldEssenceEntrySaving = false,
    backToWorldEssences = () => {},
    saveWorldEssenceEntry = () => {},
    worldToolEntryDirty = false,
    worldToolEntrySaving = false,
    worldToolEntryDelete = false,
    worldToolDeleteAction = null,
    backToWorldTools = () => {},
    saveWorldToolEntry = () => {},
    worldComponentEntryDirty = false,
    worldComponentEntrySaving = false,
    backToWorldComponents = () => {},
    saveWorldComponentEntry = () => {},
    createWorldEssence = () => {},
    downtimeCoreFallback = false,
    downtimeHeaderStatuses = [],
    downtimeHeaderActions = [],
    runDowntimeHeaderAction = () => {},
    travelSaving = false,
    createParty = () => {},
    createTravelRealm = () => {},
    backToSystemsBrowser = () => {},
    importSystem = () => {},
    exportSelectedSystem = () => {},
    publishModuleAvailable = false,
    openPublishModule = () => {},
    createSystem = () => {},
    isChecksRoute = false,
    iterativeRoute = null,
    createRecipe = () => {},
    recipeEditDirty = false,
    recipeEditSaving = false,
    recipeEditSaveLabel = () => '',
    canSaveRecipeEdit = false,
    selectedRecipeId = '',
    backToRecipesBrowse = () => {},
    deleteRecipeFromEdit = () => {},
    saveRecipeDraft = () => {},
    recipeItemDraft = null,
    recipeItemEditDirty = false,
    recipeItemEditSaving = false,
    canSaveRecipeItemEdit = false,
    backToBooksScrolls = () => {},
    deleteRecipeItemFromEdit = () => {},
    saveRecipeItemDraft = () => {},
    openComponentAddFromCatalogue = () => {},
    componentEditCombinedDirty = false,
    componentEditSaving = false,
    componentEditSaveLabel = () => '',
    canSaveComponentEdit = false,
    backToComponentsBrowse = () => {},
    checksDirty = false,
    // A setting held back because it was changed elsewhere, or null.
    checksClash = null,
    checksSaving = false,
    saveChecks = () => {},
    essenceEditDirty = false,
    essenceEditSaving = false,
    essenceEditSaveLabel = () => '',
    canSaveEssenceEdit = false,
    cancelEssenceEdit = () => {},
    displayedGatheringTab = '',
    canShowEnvironments = false,
    createGatheringTaskForSystem = () => {},
    createGatheringEventForSystem = () => {},
    createEnvironment = () => {},
    environmentDraftDirty = false,
    environmentDraftIsNew = false,
    environmentSaving = false,
    backToEnvironmentsBrowse = () => {},
    deleteEnvironmentDraft = () => {},
    saveEnvironmentEdit = () => {},
    gatheringTaskDraftDirty = false,
    gatheringTaskSaving = false,
    gatheringTaskValidation = null,
    gatheringTaskSaveError = '',
    selectedGatheringTaskId = '',
    backToGatheringTaskLibrary = () => {},
    deleteGatheringTaskDraft = () => {},
    saveGatheringTaskDraft = () => {},
    gatheringEventDraftDirty = false,
    gatheringEventSaving = false,
    gatheringEventValidation = null,
    gatheringEventSaveError = '',
    selectedGatheringEventId = '',
    backToGatheringEventLibrary = () => {},
    deleteGatheringEventDraft = () => {},
    saveGatheringEventDraft = () => {},
  } = $props();

  const exportLabel = $derived(text('FABRICATE.Admin.Manager.Export', 'Export'));
  const exportMenuDisabled = $derived(!selectedSystemId && !publishModuleAvailable);
  const exportMenuItems = $derived([
    {
      id: 'export-json',
      label: text('FABRICATE.Admin.Manager.ExportJson', 'Export JSON'),
      icon: 'fas fa-file-code',
      disabled: !selectedSystemId,
      hook: 'export-json',
    },
    {
      id: 'publish-module',
      label: text('FABRICATE.Admin.Manager.PublishModule.Action', 'Publish as module'),
      icon: 'fas fa-box-archive',
      disabled: !publishModuleAvailable,
      hook: 'publish-module',
      title: publishModuleAvailable
        ? undefined
        : text('FABRICATE.Admin.Manager.PublishModule.ActionUnavailable', ''),
    },
  ]);

  // The menu returns focus to its trigger after a choice runs, and the modal records its opener
  // as it mounts, so the open waits for that return and the trigger is the opener.
  function onExportMenuSelect(id) {
    if (id === 'export-json') exportSelectedSystem();
    else if (id === 'publish-module') setTimeout(openPublishModule, 0);
  }
</script>

<!--
  World > Currency and the world scoped-entity routes draw no page-header actions; the four
  world routes the gate names next are back in as a seam, and the world
  Component catalogue only while it carries the Premium advert.
-->
{#if (currentView !== 'tools' && currentView !== 'tool-edit' && !isWorldRulesRoute && !isWorldScopedRoute) || currentView === 'world-essences' || currentView === 'world-essence-entry' || currentView === 'world-tool-entry' || currentView === 'world-component-entry' || (currentView === 'world-components' && header.premiumIconsAdVisible)}
  <div
    class="manager-header-actions"
    class:is-crowded={currentView === 'world-downtime' && downtimeHeaderStatuses.length > 1}
    role="group"
    aria-label={header.actionsLabel}
  >
    {#if header.premiumIconsAdVisible}
      <ManagerPremiumIconsAd {text} onDismiss={header.dismissPremiumIconsAd} />
    {/if}
    {#if currentView === 'world-essence-entry'}
      <!-- The editor action pair, through the shared component. -->
      <ScopedEntryHeaderActions
        backAttribute="data-world-essence-back"
        saveAttribute="data-world-essence-save"
        backLabel={text('FABRICATE.Admin.Manager.Scoped.Essence.BackToCatalogueShort', 'Back')}
        saveLabel={text('FABRICATE.Admin.Manager.Scoped.Essence.Save', 'Save essence')}
        saveDisabled={!worldEssenceEntryDirty}
        saving={worldEssenceEntrySaving}
        onBack={backToWorldEssences}
        onSave={saveWorldEssenceEntry}
      />
    {:else if currentView === 'world-tool-entry'}
      <!-- The same pair, through the same component. -->
      <ScopedEntryHeaderActions
        backAttribute="data-world-tool-back"
        saveAttribute="data-world-tool-save"
        backLabel={text('FABRICATE.Admin.Manager.Scoped.Entry.BackToTools', 'Back to tools')}
        saveLabel={text('FABRICATE.Admin.Manager.Scoped.Tool.Save', 'Save tool')}
        saveDisabled={!worldToolEntryDirty}
        saving={worldToolEntrySaving}
        onBack={backToWorldTools}
        onSave={saveWorldToolEntry}
        danger={worldToolEntryDelete ? worldToolDeleteAction : undefined}
      />
    {:else if currentView === 'world-component-entry'}
      <!-- The third caller of the same pair, led by the unsaved marker the band had nowhere
           else to draw. -->
      {#if worldComponentEntryDirty}
        <span class="manager-header-unsaved" data-world-component-entry-unsaved>
          <span class="manager-header-unsaved-dot" aria-hidden="true"></span>
          {text('FABRICATE.Admin.Manager.Scoped.Component.Entry.Unsaved', 'Unsaved changes')}
        </span>
      {/if}
      <ScopedEntryHeaderActions
        backAttribute="data-world-component-back"
        saveAttribute="data-world-component-save"
        backLabel={text('FABRICATE.Admin.Manager.Scoped.Component.BackToCatalogueShort', 'Back')}
        saveLabel={text('FABRICATE.Admin.Manager.Scoped.Component.Save', 'Save entry')}
        saveDisabled={!worldComponentEntryDirty}
        saving={worldComponentEntrySaving}
        onBack={backToWorldComponents}
        onSave={saveWorldComponentEntry}
      />
    {:else if currentView === 'world-essences'}
      <!-- Create takes no name field. -->
      <Button role="primary" size="38" data-world-essence-create onclick={createWorldEssence}>
        <i class="fas fa-plus" aria-hidden="true"></i>
        <span>{text('FABRICATE.Admin.Manager.Scoped.Essence.New', 'New essence')}</span>
      </Button>
    {:else if currentView === 'world-downtime'}
      {#if downtimeCoreFallback}
        <!-- The promotional pill sits at the top of every Downtime screen. -->
        <Button
          size="38"
          tag="a"
          class="manager-downtime-unlock"
          data-downtime-unlock
          href={PREMIUM_DOWNTIME_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <i class="fas fa-crown" aria-hidden="true"></i>
          <span>{text('FABRICATE.Admin.Manager.World.Downtime.Unlock', 'Explore Premium')}</span>
        </Button>
      {:else}
        <!-- The status chip leads the group, where every core editor puts its own chip. -->
        {#each downtimeHeaderStatuses as status, index (index)}
          <Chip
            tone={status.tone}
            truncate
            density="header"
            data-downtime-chrome-status
            title={status.tooltip ?? status.label}>{status.label}</Chip
          >
        {/each}
        {#each downtimeHeaderActions as action (action.id)}
          {#if action.href}
            <a
              class={managerHeaderActionClass(action)}
              data-manager-header-action={action.id}
              href={action.href}
              title={action.tooltip}
              target="_blank"
              rel="noopener noreferrer"
            >
              {#if action.icon}<i class={action.icon} aria-hidden="true"></i>{/if}
              <span>{action.label}</span>
            </a>
          {:else}
            <button
              type="button"
              class={managerHeaderActionClass(action)}
              data-manager-header-action={action.id}
              title={action.tooltip}
              disabled={action.disabled === true}
              onclick={() => runDowntimeHeaderAction(action)}
            >
              {#if action.icon}<i class={action.icon} aria-hidden="true"></i>{/if}
              <span>{action.label}</span>
            </button>
          {/if}
        {/each}
      {/if}
    {:else if header.actionsFamily === 'crafting'}
      <ManagerHeaderCraftingActions
        {text}
        {currentView}
        {isChecksRoute}
        {iterativeRoute}
        {createRecipe}
        {selectedSystemId}
        {recipeEditDirty}
        {recipeEditSaving}
        {recipeEditSaveLabel}
        {canSaveRecipeEdit}
        {selectedRecipeId}
        {backToRecipesBrowse}
        {deleteRecipeFromEdit}
        {saveRecipeDraft}
        {recipeItemDraft}
        {recipeItemEditDirty}
        {recipeItemEditSaving}
        {canSaveRecipeItemEdit}
        {backToBooksScrolls}
        {deleteRecipeItemFromEdit}
        {saveRecipeItemDraft}
        {openComponentAddFromCatalogue}
        {componentEditCombinedDirty}
        {componentEditSaving}
        {componentEditSaveLabel}
        {canSaveComponentEdit}
        {backToComponentsBrowse}
        {checksDirty}
        {checksClash}
        {checksSaving}
        {saveChecks}
        {essenceEditDirty}
        {essenceEditSaving}
        {essenceEditSaveLabel}
        {canSaveEssenceEdit}
        {cancelEssenceEdit}
      />
    {:else if header.actionsFamily === 'gathering'}
      <ManagerHeaderGatheringActions
        {text}
        {currentView}
        {displayedGatheringTab}
        {canShowEnvironments}
        {createGatheringTaskForSystem}
        {createGatheringEventForSystem}
        {createEnvironment}
        {environmentDraftDirty}
        {environmentDraftIsNew}
        {environmentSaving}
        {backToEnvironmentsBrowse}
        {deleteEnvironmentDraft}
        {saveEnvironmentEdit}
        {gatheringTaskDraftDirty}
        {gatheringTaskSaving}
        {gatheringTaskValidation}
        {gatheringTaskSaveError}
        {selectedGatheringTaskId}
        {backToGatheringTaskLibrary}
        {deleteGatheringTaskDraft}
        {saveGatheringTaskDraft}
        {gatheringEventDraftDirty}
        {gatheringEventSaving}
        {gatheringEventValidation}
        {gatheringEventSaveError}
        {selectedGatheringEventId}
        {backToGatheringEventLibrary}
        {deleteGatheringEventDraft}
        {saveGatheringEventDraft}
      />
    {:else if currentView === 'world'}
      <Button role="primary" size="38" onclick={createParty} disabled={travelSaving}>
        <i class="fas fa-plus" aria-hidden="true"></i>
        <span>{text('FABRICATE.Admin.Manager.World.Parties.CreateAction', 'New party')}</span>
      </Button>
    {:else if isWorldTravelRoute && worldTravelTab === 'realms'}
      <Button role="primary" size="38" onclick={createTravelRealm} disabled={travelSaving}>
        <i class="fas fa-plus" aria-hidden="true"></i>
        <span>{text('FABRICATE.Admin.Manager.Travel.CreateRealm', 'Create realm')}</span>
      </Button>
    {:else if isWorldTravelRoute}
      <!-- Map Region Links has no create action: a Scene Region is authored in Foundry. -->
    {:else if currentView === 'world-components'}
      <!-- The advert above is the group's only content; the systems browser's actions stay out. -->
    {:else if currentView === 'system-edit'}
      <!-- `ghost` here rests on the verb, not on a neighbour. -->
      <Button role="ghost" size="38" data-system-edit-back onclick={backToSystemsBrowser}>
        <i class="fas fa-arrow-left" aria-hidden="true"></i>
        <span>{text('FABRICATE.Admin.Manager.SystemEdit.BackToSystems', 'Back to systems')}</span>
      </Button>
    {:else}
      <!-- `data-manager-import-system` is a zero-behaviour hook: the only other handle on this
           button is `fabricate-button`, which a dozen header controls share. -->
      <Button size="38" data-manager-import-system onclick={importSystem}>
        <i class="fas fa-file-import" aria-hidden="true"></i>
        <span>{text('FABRICATE.Admin.Manager.Import', 'Import')}</span>
      </Button>
      <!-- `data-manager-export` is the trigger's own hook; each item carries the hook of the action it runs. -->
      <ActionMenu
        items={exportMenuItems}
        ariaLabel={exportLabel}
        align="end"
        disabled={exportMenuDisabled}
        onSelect={onExportMenuSelect}
      >
        {#snippet trigger({ attributes })}
          <!-- ratchet-exempt(design-system): the spread is the menu's own trigger contract (ARIA state, handlers, element attachment), never a caller's name -->
          <Button
            size="38"
            data-manager-export
            unavailable={exportMenuDisabled}
            description={exportMenuDisabled
              ? text('FABRICATE.Admin.Manager.PublishModule.ActionUnavailable', '')
              : ''}
            {...attributes}
          >
            <i class="fas fa-file-export" aria-hidden="true"></i>
            <span>{exportLabel}</span>
            <i class="fas fa-chevron-down" aria-hidden="true"></i>
          </Button>
        {/snippet}
      </ActionMenu>
      <Button role="primary" size="38" onclick={createSystem}>
        <i class="fas fa-plus" aria-hidden="true"></i>
        <span>{text('FABRICATE.Admin.Manager.Create', 'Create')}</span>
      </Button>
    {/if}
  </div>
{/if}
