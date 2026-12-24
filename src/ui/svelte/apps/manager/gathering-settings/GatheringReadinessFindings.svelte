<!-- Svelte 5 runes mode -->
<!--
  Gathering settings' Readiness findings: a `Readiness` kicker with a count chip per severity, then
  one toned `Callout` per gathering finding of the system validation report, drawn from
  `gatheringReadinessFindings`: its record's name over its sentence (the sentence alone where it
  names no record), the kind of place it lives in, and an Open button, the same deep link System
  Overview › Validation follows, unless that link has no record to open. A count chip is neutral at
  zero and takes its severity's tone above it. Each finding is a focus target (`tabindex="-1"`), so
  the headline's Show findings can move focus to the first.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `validation` | the system validation report | `null` | The same report System Overview › Validation draws. |
  | `environments` | the system's environments | `[]` | Names the environment a task or event finding opens. |
  | `onOpenIssue` | `(issue) => void` or `null` | `null` | Follows an issue's deep link; without it no finding draws an Open. |
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import Chip from '../../../components/Chip.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { gatheringReadinessFindings } from './gatheringReadinessFindings.js';

  let { validation = null, environments = [], onOpenIssue = null } = $props();

  const CHIPS = [
    [
      'critical',
      'danger',
      'fas fa-circle-exclamation',
      ['FABRICATE.Admin.Manager.GatheringSettings.Findings.CriticalOne', 'Critical'],
      ['FABRICATE.Admin.Manager.GatheringSettings.Findings.CriticalOther', 'Critical'],
    ],
    [
      'warning',
      'warning',
      'fas fa-triangle-exclamation',
      ['FABRICATE.Admin.Manager.GatheringSettings.Findings.WarningOne', 'Warning'],
      ['FABRICATE.Admin.Manager.GatheringSettings.Findings.WarningOther', 'Warnings'],
    ],
    [
      'info',
      'info',
      'fas fa-circle-info',
      ['FABRICATE.Admin.Manager.GatheringSettings.Findings.OptionalOne', 'Optional'],
      ['FABRICATE.Admin.Manager.GatheringSettings.Findings.OptionalOther', 'Optional'],
    ],
  ];

  const title = localizeOr('FABRICATE.Admin.Manager.GatheringSettings.Findings.Title', 'Readiness');
  const model = $derived(gatheringReadinessFindings(validation, localizeOr, environments));
  const chips = $derived(
    CHIPS.map(([severity, tone, icon, one, other]) => {
      const count = model.counts[severity];
      const [key, fallback] = count === 1 ? one : other;
      const label = localizeOr(key, `{count} ${fallback}`, { count });
      return { severity, tone: count > 0 ? tone : 'neutral', icon, label };
    })
  );
</script>

<section
  class="gathering-readiness-findings"
  aria-label={title}
  tabindex="-1"
  data-keyboard-focus="true"
  data-gathering-readiness-findings
>
  <div class="gathering-readiness-findings-head">
    <div class="gathering-readiness-findings-title"><Kicker as="h3">{title}</Kicker></div>
    <span class="gathering-readiness-findings-counts">
      {#each chips as chip (chip.severity)}
        <Chip tone={chip.tone} icon={chip.icon} data-gathering-readiness-count={chip.severity}
          >{chip.label}</Chip
        >
      {/each}
    </span>
  </div>
  {#if model.findings.length === 0}
    <Callout
      tone="success"
      text={localizeOr(
        'FABRICATE.Admin.Manager.GatheringSettings.Findings.None',
        'No gathering findings: nothing here needs a look.'
      )}
      data-gathering-readiness-none
    />
  {:else}
    <div class="gathering-readiness-findings-list" role="list">
      {#each model.findings as finding (finding.id)}
        {#snippet action()}
          <Button
            size="28"
            ariaLabel={finding.open.ariaLabel}
            onclick={() => onOpenIssue(finding.issue)}
            data-gathering-readiness-open={finding.open.kind}
            >{finding.open.label}<i class="fas fa-arrow-right" aria-hidden="true"></i></Button
          >
        {/snippet}
        <div role="listitem" tabindex="-1" data-keyboard-focus="true" data-gathering-readiness-item>
          <Callout
            tone={finding.tone}
            title={finding.title}
            text={finding.text}
            items={finding.where ? [finding.where] : []}
            actions={onOpenIssue && finding.open ? action : undefined}
            data-gathering-readiness-finding={finding.code}
            data-gathering-readiness-severity={finding.severity}
          />
        </div>
      {/each}
    </div>
  {/if}
</section>

<style>
  .gathering-readiness-findings,
  .gathering-readiness-findings-list {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .gathering-readiness-findings-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .gathering-readiness-findings:focus-visible,
  [data-gathering-readiness-item]:focus-visible {
    border-radius: 9px;
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
  }

  .gathering-readiness-findings-title {
    flex: 1;
  }

  .gathering-readiness-findings-counts {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
  }
</style>
