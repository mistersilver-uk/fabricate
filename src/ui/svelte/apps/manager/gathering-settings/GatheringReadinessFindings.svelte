<!-- Svelte 5 runes mode -->
<!--
  Gathering settings' Readiness findings: a `Readiness` kicker with a count chip per severity, then
  one toned `Callout` per gathering finding of the system validation report, drawn from
  `gatheringReadinessFindings`: its sentence, where it lives and, when this screen can open its
  record, an Open button.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `validation` | the system validation report | `null` | The same report System Overview › Validation draws. |
  | `opens` | record kinds | `[]` | The kinds the host can open; another finding draws no Open. |

  Callbacks:
  - `onOpen({ kind, id })` — a finding's Open: `kind` is `environment` or `task`.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import Chip from '../../../components/Chip.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { gatheringReadinessFindings } from './gatheringReadinessFindings.js';

  let { validation = null, opens = [], onOpen = () => {} } = $props();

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
  const model = $derived(gatheringReadinessFindings(validation, localizeOr));
  const chips = $derived(
    CHIPS.map(([severity, tone, icon, one, other]) => {
      const count = model.counts[severity];
      const [key, fallback] = count === 1 ? one : other;
      return { severity, tone, icon, label: localizeOr(key, `{count} ${fallback}`, { count }) };
    })
  );
</script>

<section class="gathering-readiness-findings" aria-label={title} data-gathering-readiness-findings>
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
            onclick={() => onOpen({ kind: finding.open.kind, id: finding.open.id })}
            data-gathering-readiness-open={finding.open.kind}
            >{finding.open.label}<i class="fas fa-arrow-right" aria-hidden="true"></i></Button
          >
        {/snippet}
        <div role="listitem">
          <Callout
            tone={finding.tone}
            title={finding.title}
            items={[finding.where]}
            actions={opens.includes(finding.open?.kind) ? action : undefined}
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

  .gathering-readiness-findings-title {
    flex: 1;
  }

  .gathering-readiness-findings-counts {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
  }
</style>
