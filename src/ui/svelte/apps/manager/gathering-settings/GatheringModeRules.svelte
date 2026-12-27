<!-- Svelte 5 runes mode -->
<!--
  The Rules tab's section for the saved mode's own rules, under a "{mode} rules" heading: d100's
  Rewards and results on failure, Routed's Map failure tiers, Progressive's Events and Component
  complications, and Simple's results on failure. Map failure tiers and both results-on-failure
  switches are the gathering check's failure result, which Checks › Gathering also sets. Simple's
  switch is unavailable while the gathering check is off, when no attempt can fail; d100's reads no
  check, since its failure rule, triggers and events fail an attempt with the check on or off.
  `gatheringModeToggles.js` says what each switch reads and writes.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `mode` | the saved gathering mode, or `null` | `null` | Picks the rules drawn; `null`, a system that stores no mode, draws nothing. |
  | `rules` | normalized gathering rules | `{}` | Rewards' value and limit, and the events and complications switches. |
  | `failurePolicy` | the stored `failureResultPolicy` | `undefined` | Read as Checks reads it. |
  | `checkOn` | boolean | `false` | Whether the gathering check is on; Simple's switch needs it. |
  | `onUpdate` | `(patch) => void` | no-op | Persists one rules field. |
  | `onFailurePolicy` | `(policy) => void` | no-op | Persists the gathering check's failure result. |
-->
<script>
  import KickerHeading from '../../../components/KickerHeading.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { gatheringModeLabel } from '../gatheringModeOptions.js';
  import GatheringModeToggleCard from './GatheringModeToggleCard.svelte';
  import GatheringRuleCard from './GatheringRuleCard.svelte';
  import { REWARDS_RULE, localizeRule } from './gatheringRuleDefs.js';
  import {
    complicationsOn,
    complicationsPatch,
    failurePolicyAfter,
    failureResultsOn,
    progressiveEventsOn,
    progressiveEventsPatch,
  } from './gatheringModeToggles.js';

  let {
    mode = null,
    rules = {},
    failurePolicy = undefined,
    checkOn = false,
    onUpdate = () => {},
    onFailurePolicy = () => {},
  } = $props();

  const rewards = localizeRule(REWARDS_RULE, localizeOr);
  const sameAsChecks = localizeOr(
    'FABRICATE.Admin.Manager.GatheringSettings.Rules.SameAsChecks',
    'This is the same setting as the failure result in Checks › Gathering.'
  );
  const FAILURE_TIERS = {
    id: 'manager-gathering-rule-failure-tiers',
    field: 'failureResultPolicy',
    icon: 'fas fa-circle-xmark',
    title: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.FailureTiers',
      'Map failure tiers'
    ),
    help: `${localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.FailureTiersHelp',
      'Whether outcome tiers marked as failure can be mapped to a result set at all.'
    )} ${sameAsChecks}`,
    on: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.FailureTiersOn',
      'Failure tiers appear in every task’s mapping and can award a result set.'
    ),
    off: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.FailureTiersOff',
      'Failure tiers are left out of the mapping, and a failed check produces nothing.'
    ),
  };
  const SIMPLE_FAILURE = {
    id: 'manager-gathering-rule-simple-failure',
    field: 'failureResultPolicy',
    icon: 'fas fa-dice',
    title: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.FailureResults',
      'Award gathering results on failure?'
    ),
    help: `${localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.SimpleFailureHelp',
      'Off, a failed check produces nothing. On, a failed check awards the task’s Failure set.'
    )} ${sameAsChecks}`,
    on: localizeOr('FABRICATE.Admin.Manager.GatheringSettings.Rules.SimpleFailureOn'),
    off: localizeOr('FABRICATE.Admin.Manager.GatheringSettings.Rules.SimpleFailureOff'),
  };
  const D100_FAILURE = {
    id: 'manager-gathering-rule-d100-failure',
    field: 'failureResultPolicy',
    icon: 'fas fa-dice-d20',
    title: SIMPLE_FAILURE.title,
    help: `${localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.D100FailureHelp',
      'Off, a failed attempt produces nothing. On, a failed attempt awards the task’s Failure set.'
    )} ${sameAsChecks}`,
    on: localizeOr('FABRICATE.Admin.Manager.GatheringSettings.Rules.D100FailureOn'),
    off: localizeOr('FABRICATE.Admin.Manager.GatheringSettings.Rules.D100FailureOff'),
  };
  const COMPLICATIONS = {
    id: 'manager-gathering-rule-complications',
    field: 'progressiveComplications',
    icon: 'fas fa-triangle-exclamation',
    title: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.Complications',
      'Component complications'
    ),
    help: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.ComplicationsHelp',
      'Whether a step that awards a component can fire that component’s complications.'
    ),
    on: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.ComplicationsOn',
      'A component’s complications can fire when a step awards it.'
    ),
    off: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.ComplicationsOff',
      'Steps award their components as authored, and no complication fires.'
    ),
  };
  const EVENTS = {
    id: 'manager-gathering-rule-progressive-events',
    field: 'progressiveEvents',
    icon: 'fas fa-bolt',
    title: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.ProgressiveEvents',
      'Roll events'
    ),
    help: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.ProgressiveEventsHelp',
      'Whether an attempt rolls the environment’s events, as every other mode does.'
    ),
    on: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.ProgressiveEventsOn',
      'Each attempt rolls its environment’s events under the event rules above.'
    ),
    off: localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.ProgressiveEventsOff',
      'No event is rolled; a check trigger that forces an event still fires it.'
    ),
  };
  const simpleReason = $derived(
    checkOn
      ? ''
      : localizeOr('FABRICATE.Admin.Manager.GatheringSettings.Rules.SimpleFailureUnavailable')
  );

  const failureOn = $derived(failureResultsOn(failurePolicy));
  const writeFailure = (on) => onFailurePolicy(failurePolicyAfter(failurePolicy, on));
</script>

{#if ['d100', 'routed', 'progressive', 'simple'].includes(mode)}
  <section class="gathering-mode-rules" data-gathering-mode-rules={mode}>
    <div class="gathering-mode-rules-heading">
      <KickerHeading
        tone="accent"
        label={localizeOr(
          'FABRICATE.Admin.Manager.GatheringSettings.Rules.ModeHeading',
          '{mode} rules',
          { mode: gatheringModeLabel(mode, localizeOr) }
        )}
        hint={localizeOr(
          'FABRICATE.Admin.Manager.GatheringSettings.Rules.ModeHint',
          'Replaced when the mode changes; the rules above stay.'
        )}
      />
    </div>
    <div class="gathering-mode-rules-grid">
      {#if mode === 'd100'}
        <GatheringRuleCard rule={rewards} {rules} {onUpdate} />
        <GatheringModeToggleCard rule={D100_FAILURE} on={failureOn} onToggle={writeFailure} />
      {:else if mode === 'routed'}
        <GatheringModeToggleCard rule={FAILURE_TIERS} on={failureOn} onToggle={writeFailure} />
      {:else if mode === 'progressive'}
        <GatheringModeToggleCard
          rule={EVENTS}
          on={progressiveEventsOn(rules)}
          onToggle={(on) => onUpdate(progressiveEventsPatch(on))}
        />
        <GatheringModeToggleCard
          rule={COMPLICATIONS}
          on={complicationsOn(rules)}
          onToggle={(on) => onUpdate(complicationsPatch(on))}
        />
      {:else}
        <GatheringModeToggleCard
          rule={SIMPLE_FAILURE}
          on={failureOn}
          reason={simpleReason}
          onToggle={writeFailure}
        />
      {/if}
    </div>
  </section>
{/if}

<style>
  .gathering-mode-rules {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  /* The kicker and its hint, then a rule to the edge, as the shared heading draws. */
  .gathering-mode-rules-heading {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .gathering-mode-rules-heading::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--fab-border);
  }

  .gathering-mode-rules-grid {
    display: grid;
    /* The shared grid's two columns at most, one where a card would fall under 260px; a lone
       card keeps its column rather than spanning the row. */
    grid-template-columns: repeat(
      auto-fill,
      minmax(max(260px, calc((100% - var(--fab-space-3)) / 2)), 1fr)
    );
    gap: var(--fab-space-3);
  }
</style>
