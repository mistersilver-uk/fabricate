<!-- Renders the builder's entitled historical evidence, with unknowns local to each field. An
     iterative record adds its final workpiece, and on the entry its ending attempt left selected
     its verdict is the one that attempt froze (`journal.iterative.verdictFor`). -->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import Callout from '../../components/Callout.svelte';
  import Caption from '../../components/Caption.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import InspectorCard from '../../components/InspectorCard.svelte';
  import Notice from '../../components/Notice.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import StageCard from '../../components/StageCard.svelte';
  import EssencePool from '../../components/EssencePool.svelte';
  import YieldScale from '../../components/YieldScale.svelte';
  import FactRow from '../../components/FactRow.svelte';
  import CheckEvidenceRows from '../crafting/detail/CheckEvidenceRows.svelte';
  import GatheringHistorySteps from './GatheringHistorySteps.svelte';
  import RecoveryEvidence from './RecoveryEvidence.svelte';
  import ThisRun from './ThisRun.svelte';
  import WorkpieceRecord from './iterative/WorkpieceRecord.svelte';
  import { quantityText } from './runDetailPresentation.js';
  import { presentCurrencySpends, presentHistory } from './historyPresentation.js';
  import { gatheringCauseText, presentGatheringFacts } from './gatheringHistoryFacts.js';

  let { run, services = null, transient = false, journal = null } = $props();
  const account = $derived(presentHistory(run, localize));
  // A gathering record's own facts, null wherever the viewer may not see them.
  const gatheringRecord = $derived(presentGatheringFacts(run?.gatheringFacts, localize));
  const failureDetail = $derived(
    gatheringCauseText(run?.gatheringFacts?.cause, localize) || account.failureDetail
  );
  // A frozen verdict owns the banner, and its yields own the produced rows, so Crafted is not
  // drawn a second time beneath it. Materials used stays. A later open has no frozen yields.
  const frozen = $derived(
    transient && !account.settling ? (journal?.iterative?.verdictFor?.(run) ?? null) : null
  );
  const bannerOwnsYields = $derived((frozen?.yields?.length ?? 0) > 0);
  const showTransient = $derived(transient && !account.settling && !frozen);
  const single = $derived(account.stages[0]);
  const recovery = $derived(run?.recoveryEvidence?.required === true);
  // A run a GM closed shows only its receipts, which stay uncertain rather than read as awarded.
  const gmClosed = $derived(run?.recoveryEvidence?.status === 'gmClosed');
  const text = (key, data) => localize(`FABRICATE.App.Journal.History.${key}`, data);
  // The scale heading may not assert ONE roll over a per-row record: `shared` evidence has a
  // single cut to describe, while `perRow`/`unknown` records carry an independent roll per row.
  const scaleHeadingKey = $derived(
    run?.gatheringYield?.rollModel === 'shared' || run?.gatheringYield?.rollModel == null
      ? 'Scale'
      : 'ScalePerRow'
  );
  const resultHeading = $derived(
    text(run?.runType === 'salvage' ? 'Recovered' : account.gathering ? 'BroughtBack' : 'Crafted')
  );
  function dropEvidence(entry) {
    const evidence = [];
    if (['perRow', 'unknown'].includes(run.gatheringYield.rollModel)) {
      evidence.push(
        entry.rawRoll == null
          ? text('RollNotRecorded')
          : text('RolledValue', { roll: entry.rawRoll })
      );
    }
    if (
      entry.effectiveRoll != null &&
      (run.gatheringYield.rollModel !== 'perRow' || entry.effectiveRoll !== entry.rawRoll)
    ) {
      evidence.push(text('EffectiveRollValue', { roll: entry.effectiveRoll }));
    }
    evidence.push(
      entry.threshold == null
        ? text('ThresholdNotRecorded')
        : text('RecordedThreshold', { threshold: entry.threshold })
    );
    let outcome = 'OutcomeNotRecorded';
    if (entry.cleared === true) outcome = 'CheckCleared';
    else if (entry.cleared === false) outcome = 'MissedRoll';
    evidence.push(text(outcome));
    return evidence.join(' · ');
  }
  function facts(stage) {
    return [
      {
        id: 'resolution',
        label: text(stage.kind === 'check' ? 'Rolled' : 'Resolution'),
        value: stage.resolution,
      },
      ...(stage.route ? [{ id: 'route', label: text('ChosenRoute'), value: stage.route }] : []),
      ...presentCurrencySpends(stage.currencySpends, localize),
      // A stage card states one string per fact, so a reward's wrap segments join back into one.
      ...stage.rewards.map((reward) => ({ ...reward, value: [reward.value].flat().join('') })),
    ];
  }
  // The transient banner's evidence rows, and whether there are any. `Notice` renders its
  // evidence band whenever the prop is supplied, and a supplied snippet that renders nothing
  // still lays out: the band is `flex: 1 1 100%`, so it wraps onto its own line and adds a row
  // gap under a notice whose bottom padding then reads visibly deeper than its top. A
  // multi-stage run reaches exactly that state — its rows belong to the stage cards below, so
  // the banner has nothing of its own to show. The band is withheld rather than emptied, as the
  // empty essence section is.
  const transientRows = $derived(showTransient && !account.multi && account.mode !== 'd100');
  const hasVerdictEvidence = $derived(
    Boolean(account.verdictCheck) ||
      (transientRows &&
        (Boolean(account.summary) ||
          (single?.consumed ?? []).length > 0 ||
          account.results.length > 0))
  );
  function stageIo(stage) {
    return [
      {
        kind: 'consumed',
        label: text('Consumed'),
        items: stage.consumed,
        emptyText: text('NotRecorded'),
      },
      {
        kind: 'produced',
        label: text('Produced'),
        items: stage.produced,
        emptyText: text(stage.createdResultsRecorded ? 'NothingBanked' : 'NotRecorded'),
      },
    ];
  }
</script>

<!-- A gathering tool card that broke wraps its name rather than cut it short (`wrapName`), and
     keeps its "Broken" whole. -->
{#snippet items(label, entries, kind)}
  {#if entries.length}
    <section class="journal-history-items" data-history-items={kind}>
      <Kicker>{label}</Kicker>
      <div class="journal-history-results">
        {#each entries as item (item.id)}<ListRow
            name={item.name}
            art={item.img ?? ''}
            quantity={item.quantityText}
            detail={item.evidence ?? ''}
            truncateName={!item.wrapName}
            wholeDetail={item.wrapName === true}
          />{/each}
      </div>
    </section>
  {/if}
{/snippet}

<!-- A gathering record's award steps, where a Routed record's outcome card sits; a voided award
     names no step, and its banner says why. -->
{#snippet awardSteps(shown)}
  {#if shown.steps.length || shown.stepsNote}
    <section class="journal-history-items" data-history-items="steps">
      <Kicker>{localize('FABRICATE.App.Journal.History.AwardSteps')}</Kicker>
      {#if shown.stepsNote}<Caption text={shown.stepsNote} data-history-steps-voided="" />{:else}
        <GatheringHistorySteps
          steps={shown.steps}
          label={localize('FABRICATE.App.Journal.History.AwardSteps')}
        />{/if}
    </section>
  {/if}
{/snippet}

<!-- What a gathering record spent and its start used up; a run Fabricate closed was not cancelled. -->
{#snippet spentFacts(shown)}
  {#if shown.spent}<div data-history-spent>
      <FactRow
        icon="fa-bolt"
        label={localize('FABRICATE.App.Journal.History.Spent')}
        value={shown.spent}
      />
    </div>{/if}
  {@render items(
    account.cancelled && run?.cleared !== true
      ? text('AlreadySpent')
      : localize('FABRICATE.App.Journal.History.UsedUp'),
    shown.usedUp,
    'used-up'
  )}
{/snippet}

{#snippet frozenYields()}
  {#each frozen?.yields ?? [] as item (item.id)}
    <ListRow
      name={item.name ?? ''}
      art={item.img ?? ''}
      quantity={quantityText(item.quantity, localize)}
    />
  {/each}
{/snippet}

{#snippet verdictEvidence()}
  {#if account.verdictCheck}<span data-history-verdict-check>{account.verdictCheck}</span>{/if}
  {#if transientRows}
    {#if account.summary}<span>{account.summary.value}</span>{/if}
    {@render items(text('Consumed'), single?.consumed ?? [], 'transient-consumed')}
    {@render items(resultHeading, account.results, 'transient-produced')}
    {@render rewardFacts()}
  {/if}
{/snippet}

<!-- Each credit and grant as its own fact row, in the history and in the just-finished banner. -->
{#snippet rewardFacts()}
  {#each account.rewards as reward (reward.id)}
    <FactRow icon={reward.icon} label={reward.label} value={reward.value} />
  {/each}
{/snippet}

{#snippet essenceRecaps()}
  {#each account.stages.filter((stage) => stage.essence?.carriers?.length > 0) as stage (stage.stepId)}
    <EssencePool
      history={stage.essence}
      label={text('EssenceSpent')}
      essenceLabel={() => text('NotRecorded')}
      sourceReading={(_source, contributions) =>
        contributions
          .map(
            (entry) =>
              `+${entry.amount} ${stage.essence.labels[entry.essenceId] || text('NotRecorded')}`
          )
          .join(' · ')}
    />
  {/each}
{/snippet}

<div class="journal-history-detail" data-journal-history-detail>
  {#if gmClosed}<RecoveryEvidence {run} {services} />{:else if !recovery}
    {#if account.settling}
      <Notice tone="info" title={text('SettlementTitle')} data-journal-settling="" />
    {:else if frozen}
      <Notice
        tone={frozen.tone}
        icon={frozen.icon}
        title={frozen.title}
        detail={frozen.detail}
        data-journal-verdict={run.status ?? ''}
        evidence={bannerOwnsYields ? frozenYields : null}
      />
    {:else if showTransient || account.failed}
      <Notice
        tone={account.failed ? 'danger' : 'success'}
        title={localize(`FABRICATE.App.Journal.Verdict.${run.status}`)}
        detail={account.failed ? failureDetail : ''}
        data-journal-verdict={run.status === undefined ? '' : run.status}
        evidence={hasVerdictEvidence ? verdictEvidence : null}
      />
    {/if}
    {#if account.summary && !showTransient}
      <InspectorCard data-history-summary={account.summary.kind}>
        <div class="journal-summary-heading">
          <Medallion
            size={26}
            icon={account.summary.kind === 'check' ? 'fas fa-dice-d20' : 'fas fa-layer-group'}
          />
          <Kicker>{text(account.summary.kind === 'check' ? 'FinalCheck' : 'Resolution')}</Kicker>
        </div>
        <FactRow
          label={text(account.summary.kind === 'check' ? 'Rolled' : 'DecidedBy')}
          value={account.summary.value}
        />
      </InspectorCard>
    {/if}
    {#if account.multi}
      <section class="journal-history-stages" data-history-stages>
        <Kicker>{text('Stages')}</Kicker>
        {#each account.stages as stage, index (stage.stepId ?? index)}
          <StageCard
            presentation="history"
            {stage}
            {index}
            state={stage.status === 'failed' ? 'failed' : 'past'}
            io={stageIo(stage)}
            facts={facts(stage)}
          />
        {/each}
      </section>
      {@render essenceRecaps()}
    {:else if !showTransient && account.mode !== 'd100'}
      {@render items(
        text(account.cancelled ? 'AlreadySpent' : 'MaterialsUsed'),
        single?.consumed ?? account.consumed,
        'consumed'
      )}
      {#if single?.route}<FactRow label={text('ChosenRoute')} value={single.route} />{/if}
      {#each presentCurrencySpends(single?.currencySpends, localize) as spend (spend.id)}
        <FactRow label={spend.label} value={spend.value} />
      {/each}
      {@render essenceRecaps()}
      {#if !bannerOwnsYields}{@render items(resultHeading, account.results, 'produced')}{/if}
      {@render rewardFacts()}
      {#if (single?.historySettlement ?? run.historySettlement)?.consumption === 'notApplicable'}
        <FactRow label={text('MaterialsUsed')} value={text('NotApplicable')} />
      {/if}
    {/if}
    {#if showTransient && !account.multi}{@render essenceRecaps()}{/if}
    {#if account.usableScale}
      <YieldScale
        entries={run.gatheringYield.entries}
        roll={run.gatheringYield.roll}
        rollModel={run.gatheringYield.rollModel ?? 'shared'}
        label={text(scaleHeadingKey)}
        labels={{
          evidence: dropEvidence,
          quantity: (entry) =>
            entry.qty == null
              ? text('NotRecorded')
              : localize('FABRICATE.App.Journal.Quantity', { n: entry.qty }),
          chance: (entry) => (entry.chance == null ? text('NotRecorded') : `${entry.chance}%`),
          cut: (roll) => text('RolledValue', { roll }),
          topCutNote: () => text('TopCut'),
          bottomCutNote: () => text('BottomCut'),
          cutNote: () => text('Cut'),
        }}
      />
      {#if account.failureSetResults.length}
        {@render items(text('FromFailureSet'), account.failureSetResults, 'produced')}
      {/if}
      {#if account.unattributedResults.length}
        <!-- Whole-haul and subset need DIFFERENT copy and different headings: the gate is now
             per-award, and a partial list under "Actual awards are listed once below" with the
             whole haul's own heading reads as the total. -->
        <p data-history-unattributed>
          {text(account.unattributedWholeHaul ? 'UnattributedAwards' : 'UnattributedSome')}
        </p>
        {@render items(
          text(account.unattributedWholeHaul ? 'BroughtBack' : 'UnattributedBroughtBack'),
          account.unattributedResults,
          'produced'
        )}
      {/if}
    {:else if account.mode === 'd100'}
      <FactRow label={text('Scale')} value={text('NotRecorded')} />
      {@render items(text('BroughtBack'), account.results, 'produced')}
    {/if}
    <!-- A d100 run's currency comes only from its Failure set, credited beside its drops. -->
    {#if account.mode === 'd100'}{@render rewardFacts()}{/if}
    {#if account.mode === 'routed'}
      <InspectorCard data-history-outcome-log="">
        <Kicker>{text('OutcomeLog')}</Kicker>
        {#if account.failed}<FactRow
            label={text('Rolled')}
            value={account.gatheringCheck || text('NotRecorded')}
          />{/if}
        <FactRow label={text('Outcome')} value={account.gatheringOutcome} />
        <CheckEvidenceRows check={gatheringRecord?.check ?? null} />
      </InspectorCard>
    {/if}
    {#if gatheringRecord}{@render awardSteps(gatheringRecord)}{@render spentFacts(
        gatheringRecord
      )}{/if}
    {@render items(
      text('ToolsUsed'),
      gatheringRecord?.tools.length ? gatheringRecord.tools : account.tools,
      'tools'
    )}
    {#if gatheringRecord}{@render items(
        localize('FABRICATE.App.Journal.History.EventsFired'),
        gatheringRecord.events,
        'events'
      )}{/if}
    {#if run?.iterative}<WorkpieceRecord
        iterative={run.iterative}
        runKey={String(run.key ?? run.id ?? '')}
      />{/if}
  {/if}
  <ThisRun {run} {services} />
  <Callout tone="neutral" text={account.closed} data-journal-guidance />
</div>

<style>
  .journal-history-detail {
    display: grid;
    gap: var(--fab-space-4);
  }
  .journal-history-stages,
  .journal-history-items {
    display: grid;
    gap: var(--fab-space-2);
  }
  .journal-history-results {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(12rem, 100%), 1fr));
    gap: var(--fab-space-1);
  }
</style>
