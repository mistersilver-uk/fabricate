<!-- Svelte 5 runes mode -->
<!--
  Gathering settings' resolution mode: the four system mode cards, Simple's check-off note, the
  "Shared by every mode" callout, and, while a mode other than the saved one is staged, the
  `ModeChangePanel` confirmation under the card. Pressing a card only stages it; nothing is written
  until the confirmation's Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `systemName` | string | `''` | Drawn raw in the intro and the confirmation title. |
  | `savedMode` | a `GATHERING_SYSTEM_MODES` token or `null` | `'d100'` | The stored mode, badged Current; `null`, in a world that has not finished its upgrade, draws the not-upgraded callout in place of the cards. |
  | `stagedMode` | a mode token or `null` | `null` | The pressed mode, badged Selected and confirmed when it differs from `savedMode`. |
  | `change` | `gatheringModeChangeWarning`'s plain input, less the modes, name and `text` | `{}` | Counts and task names for the staged mode. |
  | `saving` | boolean | `false` | Disables the cards; Save reads "Switching…". |

  Callbacks:
  - `onStage(mode)` — a card was chosen, by a press or the keys the platform gives a radio group.
  - `onKeep()` — discards the staged mode.
  - `onSave()` — writes it, answering whether the write landed.

  Rest spread: `{...rest}` lands on the root and carries the host's `data-*` hook.

  Invariants:
  - Keep, and a Save after which nothing is staged, move focus to the saved card's radio; a
    refused Save keeps it on Save.
-->
<script>
  import { tick } from 'svelte';

  import { fill } from '../../../../../utils/fillPlaceholders.js';
  import Callout from '../../../components/Callout.svelte';
  import Caption from '../../../components/Caption.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import RadioCardGroup from '../../../components/RadioCardGroup.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { localizeGatheringModeOptions } from '../gatheringModeOptions.js';
  import { withModeBadges } from '../modeCardBadges.js';
  import ModeChangePanel from '../ModeChangePanel.svelte';
  import { gatheringModeChangeWarning } from './gatheringModeChangeWarning.js';

  let {
    systemName = '',
    savedMode = 'd100',
    stagedMode = null,
    change = {},
    saving = false,
    onStage = () => {},
    onKeep = () => {},
    onSave = async () => false,
    ...rest
  } = $props();

  const staged = $derived(stagedMode && stagedMode !== savedMode ? stagedMode : null);
  const options = $derived(
    withModeBadges(
      localizeGatheringModeOptions(localizeOr),
      { saved: savedMode, staged },
      localizeOr
    )
  );
  const warning = $derived(
    staged
      ? gatheringModeChangeWarning({
          ...change,
          fromMode: savedMode,
          toMode: staged,
          systemName,
          text: localizeOr,
        })
      : null
  );

  let root = $state(null);
  const focusSavedRadio = () =>
    root?.querySelector(`[data-gathering-mode-option="${savedMode}"] input`)?.focus();

  async function keep() {
    onKeep();
    await tick();
    focusSavedRadio();
  }

  async function save() {
    const written = await onSave();
    await tick();
    if (root?.isConnected && !staged) focusSavedRadio();
    return written;
  }
</script>

{#snippet title()}{localizeOr('FABRICATE.Admin.Manager.GatheringMode.Section.Title')}{/snippet}
<!-- The glyph Crafting settings leads its resolution mode heading with. -->
{#snippet glyph()}<i class="gathering-mode-glyph fas fa-diagram-project" aria-hidden="true"
  ></i>{/snippet}
{#snippet intro()}{fill(localizeOr('FABRICATE.Admin.Manager.GatheringMode.Section.Intro'), {
    system: systemName,
  })}{/snippet}
{#snippet simpleNote(option)}
  {#if option.value === 'simple'}
    <Caption
      text={localizeOr('FABRICATE.Admin.Manager.GatheringMode.Section.SimpleNote')}
      data-gathering-mode-simple-note=""
    />
  {/if}
{/snippet}

<div class="gathering-mode-section" bind:this={root} {...rest}>
  <InspectorCard {title} leading={glyph} note={intro} data-gathering-mode-card="">
    <div class="gathering-mode-body">
      {#if !savedMode}
        <Callout
          icon="fas fa-circle-exclamation"
          text={localizeOr('FABRICATE.Admin.Manager.GatheringMode.NotUpgraded')}
          data-gathering-not-upgraded=""
        />
      {:else}
        <RadioCardGroup
          legend={localizeOr('FABRICATE.Admin.Manager.GatheringMode.Section.Title')}
          {options}
          value={staged ?? savedMode}
          disabled={saving}
          layout="row"
          columns={2}
          groupName="manager-gathering-resolution-mode"
          data-gathering-mode-cards=""
          optionDataAttr="data-gathering-mode-option"
          optionBody={simpleNote}
          onChange={onStage}
        />
        <Callout
          icon="fas fa-shuffle"
          title={localizeOr('FABRICATE.Admin.Manager.GatheringMode.Section.SharedTitle')}
          text={localizeOr('FABRICATE.Admin.Manager.GatheringMode.Section.SharedText')}
          data-gathering-mode-shared=""
        />
      {/if}
    </div>
  </InspectorCard>

  {#if warning}
    <ModeChangePanel
      {warning}
      {saving}
      onKeep={keep}
      onApply={save}
      data-gathering-mode-change={staged}
    />
  {/if}
</div>

<style>
  .gathering-mode-section {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-5);
    min-width: 0;
  }

  .gathering-mode-glyph {
    color: var(--fab-text-secondary);
    font-size: 0.75rem;
  }

  /* The cards reflow against this card's width, not the manager's. */
  .gathering-mode-body {
    container: fabricate-option-host / inline-size;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
  }
</style>
