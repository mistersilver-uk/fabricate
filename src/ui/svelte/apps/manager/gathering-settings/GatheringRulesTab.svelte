<!-- Svelte 5 runes mode -->
<!--
  Gathering settings' Rules tab: a note that these rules are system-wide, the rules that apply in
  every mode, and then the saved mode's own rules, `GatheringModeRules`. A system that stores no mode
  keeps today's set, Rewards first in the shared grid, and draws no mode section. While a
  Progressive system's events are off, the Events rule is readonly and says where to turn them on:
  the Roll events switch in its own rules below. A trigger can still force an event, which Event
  outcome and Event visibility decide, so both stay editable and say so.

  Rules are read through `normalizeGatheringRules`, so a system with no stored rules shows the
  defaults; drawing the tab writes nothing, and each control writes one field through `onUpdate`.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rules` | the system's stored rules | `null` | Read through the shared normalizer. |
  | `mode` | the saved gathering mode, or `null` | `null` | `null` is a system that stores no mode. |
  | `failurePolicy` | the gathering check's `failureResultPolicy` | `undefined` | The mode rules' failure switch. |
  | `checkOn` | boolean | `false` | Whether the gathering check is on, which Simple's failure switch needs. |
  | `onUpdate` | `(patch) => void` | no-op | Persists one field. |
  | `onFailurePolicy` | `(policy) => void` | no-op | Persists the gathering check's failure result. |
-->
<script>
  import Callout from '../../../components/Callout.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import { normalizeGatheringRules } from '../../../../../systems/gatheringRules.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { progressiveEventsOn } from './gatheringModeToggles.js';
  import GatheringModeRules from './GatheringModeRules.svelte';
  import GatheringRuleCard from './GatheringRuleCard.svelte';
  import { REWARDS_RULE, SHARED_RULES, localizeRule } from './gatheringRuleDefs.js';

  let {
    rules = null,
    mode = null,
    failurePolicy = undefined,
    checkOn = false,
    onUpdate = () => {},
    onFailurePolicy = () => {},
  } = $props();

  const normalized = $derived(normalizeGatheringRules(rules ?? {}));
  const rewards = localizeRule(REWARDS_RULE, localizeOr);
  const shared = SHARED_RULES.map((rule) => localizeRule(rule, localizeOr));
  const grid = $derived(mode ? shared : [rewards, ...shared]);
  const eventsOff = $derived(mode === 'progressive' && !progressiveEventsOn(normalized));
  const noEvents = localizeOr(
    'FABRICATE.Admin.Manager.Environment.Rules.ProgressiveNoEvents',
    'Not used while Progressive events are off. Turn them on under Progressive rules below.'
  );
  const forcedOnly = localizeOr(
    'FABRICATE.Admin.Manager.Environment.Rules.ProgressiveForcedOnly',
    'While Progressive events are off, this applies to events a check trigger forces.'
  );
</script>

<div class="gathering-rules-tab" data-gathering-rules-tab="">
  <Callout
    icon="fas fa-scale-balanced"
    text={localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.Note',
      "These rules apply system-wide and cannot be overridden per environment or per task. Anything that can vary locally lives on the environment's composition instead."
    )}
    data-gathering-rules-note=""
  />
  <section class="gathering-rules-section" aria-labelledby="gathering-rules-shared">
    <span class="gathering-rules-heading" id="gathering-rules-shared">
      <Kicker as="span">
        {localizeOr(
          'FABRICATE.Admin.Manager.GatheringSettings.Rules.Shared',
          'Applies in every mode'
        )}
      </Kicker>
    </span>
    <div class="gathering-rules-grid" data-gathering-rules-shared="">
      {#each grid as rule (rule.field)}
        <GatheringRuleCard
          {rule}
          rules={normalized}
          reason={eventsOff && rule.rollsEvents ? noEvents : ''}
          scope={eventsOff && rule.forcedEvents ? forcedOnly : ''}
          {onUpdate}
        />
      {/each}
    </div>
  </section>
  <GatheringModeRules
    {mode}
    rules={normalized}
    {failurePolicy}
    {checkOn}
    {onUpdate}
    {onFailurePolicy}
  />
</div>

<style>
  .gathering-rules-tab,
  .gathering-rules-section {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .gathering-rules-heading {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .gathering-rules-heading::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--fab-border);
  }

  .gathering-rules-grid {
    display: grid;
    /* Two columns at most, one where a card would fall under 260px. */
    grid-template-columns: repeat(
      auto-fit,
      minmax(max(260px, calc((100% - var(--fab-space-3)) / 2)), 1fr)
    );
    gap: var(--fab-space-3);
  }
</style>
