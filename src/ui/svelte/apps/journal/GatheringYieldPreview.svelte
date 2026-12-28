<!-- Svelte 5 runes mode -->
<!-- A live gathering run's yield preview: the routed ladder, or the scale personalised to the actor. -->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import Notice from '../../components/Notice.svelte';
  import OutcomeLadder from '../../components/OutcomeLadder.svelte';
  import YieldScale from '../../components/YieldScale.svelte';
  import {
    applyPersonalizedDrops,
    ladderRuleKey,
    previewName,
    previewTiers,
    quantityText,
  } from './runDetailPresentation.js';

  let { run = null, gatheringYield = null, services = null } = $props();

  const yieldEntries = $derived(
    Array.isArray(gatheringYield?.entries) ? gatheringYield.entries : []
  );
  let personalizedYieldEntries = $state(null);
  let yieldPreviewLoading = $state(false);
  let yieldPreviewError = $state(false);
  const displayedYieldEntries = $derived(
    (personalizedYieldEntries ?? yieldEntries).map((item) => ({
      ...item,
      name: previewName(item, localize),
    }))
  );
  // An outcome the engine refuses, shared by several sets or a success none lists, needs setup.
  const outcomeTiers = $derived(
    previewTiers(gatheringYield?.tiers, localize).map((tier) =>
      tier.refused
        ? { ...tier, emptyText: localize('FABRICATE.App.Gathering.Detail.OutcomeNeedsSetup') }
        : tier
    )
  );

  $effect(() => {
    const entries = yieldEntries;
    const canPersonalize =
      run?.redacted !== true &&
      run?.blindSecretPreview !== true &&
      run?.activityKind === 'gathering' &&
      gatheringYield?.mode === 'd100' &&
      Boolean(run?.environmentId) &&
      Boolean(run?.taskId) &&
      typeof services?.getGatheringDropBreakdown === 'function';
    if (!canPersonalize) {
      personalizedYieldEntries = null;
      yieldPreviewLoading = false;
      yieldPreviewError = false;
      return;
    }
    let cancelled = false;
    personalizedYieldEntries = null;
    yieldPreviewLoading = true;
    yieldPreviewError = false;
    Promise.resolve()
      .then(() =>
        services.getGatheringDropBreakdown({
          environmentId: run.environmentId,
          taskId: run.taskId,
          rememberedActorId: services?.actorBar?.selectedActorId ?? null,
        })
      )
      .then((breakdown) => {
        if (cancelled) return;
        personalizedYieldEntries = applyPersonalizedDrops(entries, breakdown);
        yieldPreviewLoading = false;
      })
      .catch(() => {
        if (cancelled) return;
        personalizedYieldEntries = null;
        yieldPreviewLoading = false;
        yieldPreviewError = true;
      });
    return () => {
      cancelled = true;
    };
  });
</script>

{#if gatheringYield?.mode === 'routed' && outcomeTiers.length > 0}
  <OutcomeLadder
    tiers={outcomeTiers}
    emptyTierText={localize('FABRICATE.App.Journal.Yields.None')}
    label={localize('FABRICATE.App.Journal.Yields.PreviewTitle')}
    hint={localize(ladderRuleKey(gatheringYield.ladderRule))}
    successLabel={localize('FABRICATE.Check.Evidence.Success')}
    failureLabel={localize('FABRICATE.Check.Evidence.Failure')}
  />
{:else if gatheringYield && displayedYieldEntries.length > 0}
  {#if yieldPreviewLoading}
    <Notice
      tone="info"
      title={localize('FABRICATE.App.Journal.Yields.LoadingPreview')}
      data-journal-yield-loading="true"
    />
  {:else if yieldPreviewError}
    <Notice
      tone="warning"
      title={localize('FABRICATE.App.Journal.Yields.PreviewError')}
      data-journal-yield-error="true"
    />
  {/if}
  <YieldScale
    entries={displayedYieldEntries}
    roll={gatheringYield.roll}
    label={localize('FABRICATE.App.Journal.Yields.PreviewTitle')}
    labels={{
      // A rolled Simple run's set can still be lost to its check, so it claims no chance.
      threshold: (entry) =>
        entry.chance == null
          ? ''
          : localize(
              gatheringYield.mode === 'd100' && Number.isFinite(entry.threshold)
                ? 'FABRICATE.App.Journal.Yields.HighRollThreshold'
                : 'FABRICATE.App.Journal.Yields.Chance',
              { chance: entry.chance, threshold: entry.threshold }
            ),
      cleared: (entry) =>
        localize('FABRICATE.App.Journal.Yields.Awarded', { chance: entry.chance }),
      missed: (entry) => localize('FABRICATE.App.Journal.Yields.Missed', { chance: entry.chance }),
      // An authored dice amount shows its expression; no roll has been made for it yet. A choice
      // group names its members there instead.
      quantity: (entry) => {
        if (entry.kind === 'group') return entry.detail;
        if (entry.amountLabel)
          return localize('FABRICATE.App.Journal.Quantity', { n: entry.amountLabel });
        return quantityText(entry.qty, localize);
      },
      chance: (entry) => (entry.chance == null ? '' : `${entry.chance}%`),
      cut: (roll) => String(roll),
    }}
  />
{/if}
