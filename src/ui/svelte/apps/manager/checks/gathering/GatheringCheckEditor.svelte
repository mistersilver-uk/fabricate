<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering's editor, one branch per gathering mode, every one of the five tabs with a
  body. Routed, Progressive and Simple edit their drafts in the shared editors, Progressive's award
  cards and comparison in `GatheringAwardMode` and `GatheringAwardComparison`; d100 has no formula,
  so The roll sets its failure rule and Modifier mode (`GatheringD100Roll`), Outcomes reads each
  task's odds (`GatheringD100Odds`) and every other tab is a `GatheringD100Callout`. Simple's and
  Routed's Difficulty card opens with the difficulty source (`GatheringDcScope`), names its number
  by it, and has no number source, since gathering runs no DC macro; Routed's fixed bands read no
  DC, so its The roll draws a note in place of the card. While each task's own difficulty is read,
  both draw the tier list a task picks from (`gatheringTierListCopy`).

  Props: `mode`, `section`, `keptModifiers` (the selected check modifiers' count); `drafts` and
  `update` keyed by slot (`routed`, `progressive`, `simple`, `d100`, `dropModifierMode`);
  `editorProps` (the editors' shared props, each slot's own under its key); `odds` (d100's tasks,
  components and gathering rules, for `GatheringD100Odds`); `failurePolicy`, which
  Simple's failed outcome reads; the `modifierCard` and `failureCard` snippets; `onOpenSection(section)`,
  `onOpenTasks`.

  Rest spread:
  - `{...rest}` lands on the editor stack of every mode, carrying `data-*` hooks.
-->
<script>
  import Callout from '../../../../components/Callout.svelte';
  import { localizeOr } from '../../../../util/localizeOr.js';
  import { permitsFailureResults } from '../../../../../../utils/failureResultPolicy.js';
  import { readDcScope, withDcScope } from '../../../../../../systems/gatheringCheckTarget.js';
  import CraftingCheckEditor from '../CraftingCheckEditor.svelte';
  import ProgressiveCraftingCheckEditor from '../ProgressiveCraftingCheckEditor.svelte';
  import SimpleCraftingCheckEditor from '../SimpleCraftingCheckEditor.svelte';
  import GatheringAwardComparison from './GatheringAwardComparison.svelte';
  import GatheringAwardMode from './GatheringAwardMode.svelte';
  import GatheringD100Callout from './GatheringD100Callout.svelte';
  import GatheringD100Odds from './GatheringD100Odds.svelte';
  import GatheringD100Roll from './GatheringD100Roll.svelte';
  import GatheringDcScope from './GatheringDcScope.svelte';
  import { gatheringTierListCopy } from './gatheringTierListCopy.js';

  let {
    mode = 'd100',
    section = 'roll',
    keptModifiers = 0,
    drafts = {},
    update = {},
    editorProps = {},
    odds = {},
    failurePolicy = undefined,
    modifierCard,
    failureCard,
    onOpenSection = () => {},
    onOpenTasks = () => {},
    ...rest
  } = $props();

  const shared = $derived.by(() => {
    const { routed: _routed, progressive: _progressive, simple: _simple, ...props } = editorProps;
    return props;
  });
  // A failed Simple attempt awards the task's Failure set only where the failure result permits.
  const simpleOutcomeCopy = $derived({
    success: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleOutcome.Success'),
    failure: permitsFailureResults(failurePolicy)
      ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleOutcome.FailureAwarded')
      : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleOutcome.FailureNothing'),
  });
  // Simple's and Routed's slots with `dcScope` read in, which tells the shared editors they are
  // gathering's: they name the number by it and draw no number-source group.
  const scoped = $derived({
    simple: drafts.simple && withDcScope(drafts.simple, drafts.simple),
    routed: drafts.routed && withDcScope(drafts.routed, drafts.routed),
  });
  // A task picks a tier only while the check reads each task's own difficulty.
  const tiersShown = $derived({
    simple: readDcScope(drafts.simple) === 'task',
    routed: readDcScope(drafts.routed) === 'task',
  });
  // The editors draw nothing on Modifiers or On failure; mounting them there added a stack gap.
  const drawsEditor = $derived(
    section === 'roll' || section === 'outcomes' || section === 'triggers'
  );
</script>

{#snippet simpleSource()}
  <GatheringDcScope value={drafts.simple} onChange={update.simple} />
{/snippet}
{#snippet routedSource()}
  <GatheringDcScope value={drafts.routed} onChange={update.routed} />
{/snippet}

{#if mode === 'd100'}
  <div
    class="manager-checks-page"
    data-checks-panel="gathering"
    data-gathering-percentile
    {...rest}
  >
    {#if section === 'roll'}
      <GatheringD100Roll
        rule={drafts.d100}
        modifierMode={drafts.dropModifierMode}
        onRule={update.d100}
        onModifierMode={update.dropModifierMode}
      />
    {:else if section === 'outcomes'}
      <GatheringD100Odds
        rule={drafts.d100}
        tasks={odds.tasks}
        components={odds.components}
        rules={odds.rules}
        {onOpenTasks}
      />
    {:else}
      <GatheringD100Callout {section} {keptModifiers} onOpenRoll={() => onOpenSection('roll')} />
    {/if}
  </div>
{:else}
  <div class="manager-checks-editor-stack" data-checks-panel="gathering" {...rest}>
    {#if !drawsEditor}
      <!-- The section's own card below is its body. -->
    {:else if mode === 'progressive' && section === 'outcomes'}
      <GatheringAwardMode value={drafts.progressive} onChange={update.progressive} />
    {:else if mode === 'progressive'}
      <ProgressiveCraftingCheckEditor
        {...shared}
        {...editorProps.progressive}
        value={drafts.progressive}
        {section}
        onChange={update.progressive}
      />
      {#if section === 'roll'}
        <GatheringAwardComparison value={drafts.progressive} onChange={update.progressive} />
      {/if}
    {:else if mode === 'simple'}
      <SimpleCraftingCheckEditor
        {...shared}
        {...editorProps.simple}
        value={scoped.simple}
        difficultySource={simpleSource}
        showDcSource={false}
        showTiers={tiersShown.simple}
        tierListCopy={gatheringTierListCopy(drafts.simple)}
        strictTrack
        outcomeCopy={simpleOutcomeCopy}
        {section}
        onChange={update.simple}
      />
    {:else if mode === 'routed'}
      <CraftingCheckEditor
        {...shared}
        {...editorProps.routed}
        value={scoped.routed}
        difficultySource={routedSource}
        resolutionMode="routedByCheck"
        showTiers={tiersShown.routed}
        tierListCopy={gatheringTierListCopy(drafts.routed)}
        {section}
        onChange={update.routed}
      />
      {#if section === 'roll' && drafts.routed?.type === 'fixed'}
        <Callout
          icon="fas fa-ruler-horizontal"
          text={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.DcScope.FixedBands')}
          data-gathering-fixed-bands
        />
      {/if}
    {/if}
    {#if section === 'modifiers'}
      {@render modifierCard?.()}
    {/if}
    {#if section === 'on-failure'}
      {@render failureCard?.()}
    {/if}
  </div>
{/if}
