<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): one screen's card, not a shared control: its two callers are the Rules tab and that tab's own mode section, and it draws the design system's Select and Caption -->
<!--
  One Rules tab card, a local composite rather than a design-system primitive: a divided
  `InspectorCard` whose head is the rule's glyph and title over its help, and whose body is the
  rule's `Select`, the limit stepper its limited modes reveal, and a `Caption` saying what the
  chosen value does.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rule` | a `localizeRule` entry of `gatheringRuleDefs.js` | required | The field, trigger id, glyph, copy, options and effective lines. |
  | `rules` | normalized gathering rules | `{}` | The value shown, and its limit's. |
  | `reason` | localized string | `''` | When given, the rule has nothing to decide in the system's mode: the select is readonly, so it keeps focus and shows the stored value, the stepper is off, and the caption gives this reason instead. |
  | `scope` | localized string | `''` | A sentence after the value's effect, saying what the rule still decides in the system's mode. |
  | `onUpdate` | `(patch) => void` | no-op | Persists one field. |

  Invariants:
  - The trigger keeps its `manager-gathering-rule-*` id, is named by the title, whose id is that
    stem plus `-caption`, and is described by the help and the caption.
-->
<script>
  import Caption from '../../../components/Caption.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Select from '../../../components/Select.svelte';
  import { LIMITED_MODES } from '../../../../../systems/gatheringRules.js';
  import GatheringRuleLimitStepper from './GatheringRuleLimitStepper.svelte';

  let { rule, rules = {}, reason = '', scope = '', onUpdate = () => {} } = $props();

  const value = $derived(rules[rule.field] ?? null);
  const chosen = $derived(rule.options.find((option) => option.value === value)?.label ?? '');
  const effect = $derived([rule.effective[value], scope].filter(Boolean).join(' '));
  const limited = $derived(Boolean(rule.limit) && LIMITED_MODES.has(value));
</script>

<InspectorCard class="gathering-rule-card" divided data-gathering-rule={rule.field}>
  {#snippet title()}
    <!-- Select's caption is no hit target, so the title's click focuses its trigger, a pointer
      convenience; the trigger is the keyboard path. -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <span
      class="gathering-rule-title"
      id={`${rule.id}-caption`}
      onclick={() => document.getElementById(rule.id)?.focus()}
    >
      <i class={`${rule.icon} gathering-rule-icon`} aria-hidden="true"></i>{rule.title}
    </span>
  {/snippet}
  {#snippet note()}
    <span id={`${rule.id}-help`}>{rule.help}</span>
  {/snippet}
  <div class="gathering-rule-control">
    <Select
      id={rule.id}
      fill
      {value}
      options={rule.options}
      triggerTitle={chosen}
      readonly={Boolean(reason)}
      ariaLabelledBy={`${rule.id}-caption`}
      ariaDescribedBy={`${rule.id}-help ${rule.id}-effect`}
      onChange={(next) => onUpdate({ [rule.field]: next })}
    />
    {#if limited}
      <GatheringRuleLimitStepper
        rule={rule.limit}
        value={rules[rule.limit]}
        disabled={Boolean(reason)}
        onChange={(next) => onUpdate({ [rule.limit]: next })}
      />
    {/if}
  </div>
  <!-- The divided rule's margin is layered, and Caption's own zero margin is not, so a plain box carries it. -->
  <div>
    <Caption
      id={`${rule.id}-effect`}
      icon="fas fa-arrow-turn-up fa-rotate-90"
      text={reason || effect}
      data-gathering-rule-effect=""
    />
  </div>
</InspectorCard>

<style>
  .gathering-rule-title {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .gathering-rule-icon {
    color: var(--fab-accent);
    font-size: 11px;
  }

  .gathering-rule-control {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    min-width: 0;
  }
</style>
