<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering's editor, one branch per gathering mode, every one of the five tabs with a
  body. Routed and Progressive edit their drafts in the shared editors; d100 has no formula, so
  its roll is read-only and every other tab is a `GatheringD100Callout`; Simple is read-only.

  Props: `mode`, `section`, `keptModifiers` (the selected check modifiers' count); `drafts` and `update` keyed by slot (`routed`,
  `progressive`); `editorProps` (the editors' shared props, with `routed` and `progressive`
  holding each one's own); `kicker`, `configTitle`; the `modifierCard` and `failureCard`
  snippets; `onOpenSettings`, `onOpenTasks`.

  Rest spread:
  - `{...rest}` lands on the editor stack of the two authored modes, carrying `data-*` hooks.
-->
<script>
  import EmptyState from '../../../../components/EmptyState.svelte';
  import { localizeOr } from '../../../../util/localizeOr.js';
  import CraftingCheckEditor from '../CraftingCheckEditor.svelte';
  import GatheringReadOnlyCheck from '../GatheringReadOnlyCheck.svelte';
  import ProgressiveCraftingCheckEditor from '../ProgressiveCraftingCheckEditor.svelte';
  import { subsystemModeLabel } from '../checksActivityCopy.js';
  import GatheringD100Callout from './GatheringD100Callout.svelte';

  let {
    mode = 'd100',
    section = 'roll',
    keptModifiers = 0,
    drafts = {},
    update = {},
    editorProps = {},
    kicker = '',
    configTitle = '',
    modifierCard,
    failureCard,
    onOpenSettings = () => {},
    onOpenTasks = () => {},
    ...rest
  } = $props();

  const SECTION_KEYS = { outcomes: 'Outcomes', triggers: 'Triggers' };
  const shared = $derived.by(() => {
    const { routed: _routed, progressive: _progressive, ...props } = editorProps;
    return props;
  });
  const readOnly = $derived(mode === 'd100' || mode === 'simple');
  // The editors draw nothing on Modifiers or On failure; mounting them there added a stack gap.
  const drawsEditor = $derived(
    section === 'roll' || section === 'outcomes' || section === 'triggers'
  );
</script>

{#if readOnly}
  <GatheringReadOnlyCheck {mode} {section} {kicker} {configTitle}>
    {#if mode === 'd100'}
      <GatheringD100Callout {section} {keptModifiers} {onOpenSettings} {onOpenTasks} />
    {:else if section === 'modifiers'}
      {@render modifierCard?.()}
    {:else if section === 'on-failure'}
      {@render failureCard?.()}
    {:else}
      <EmptyState
        icon="fas fa-circle-minus"
        data-checks-section-empty={section}
        title={localizeOr('FABRICATE.Admin.Manager.Checks.Sections.InapplicableTitle')}
        hint={localizeOr('FABRICATE.Admin.Manager.Checks.Sections.InapplicableHint', undefined, {
          section: localizeOr(`FABRICATE.Admin.Manager.Checks.Sections.${SECTION_KEYS[section]}`),
          mode: subsystemModeLabel('gathering', mode, localizeOr),
        })}
      />
    {/if}
  </GatheringReadOnlyCheck>
{:else}
  <div class="manager-checks-editor-stack" data-checks-panel="gathering" {...rest}>
    {#if !drawsEditor}
      <!-- The section's own card below is its body. -->
    {:else if mode === 'progressive'}
      <ProgressiveCraftingCheckEditor
        {...shared}
        {...editorProps.progressive}
        value={drafts.progressive}
        {section}
        onChange={update.progressive}
      />
    {:else if mode === 'routed'}
      <CraftingCheckEditor
        {...shared}
        {...editorProps.routed}
        value={drafts.routed}
        showTiers={false}
        {section}
        onChange={update.routed}
      />
    {/if}
    {#if section === 'modifiers'}
      {@render modifierCard?.()}
    {/if}
    {#if section === 'on-failure'}
      {@render failureCard?.()}
    {/if}
  </div>
{/if}
