<!-- Svelte 5 runes mode -->
<!--
  One mode rule that is a switch, a local composite in the rule cards' frame: a divided
  `InspectorCard` whose head is the glyph and title with the switch after them, over the help, and
  whose body is a `Caption` saying what the switch does now, under the rule a divided card draws
  between its control and its caption.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rule` | `{ id, field, icon, title, help, on, off }` | required | The ids, glyph and localized copy; `on` and `off` are the two effective lines. |
  | `on` | boolean | `false` | The switch's state. |
  | `reason` | localized string | `''` | When given, the switch is unavailable: it keeps its tab stop and refuses the press, and the caption gives this reason. |
  | `onToggle` | `(on) => void` | no-op | Called with the new state. |

  Invariants:
  - The switch writes at once, so it announces `role="switch"`; it is named by the title and
    described by the help and the caption.
-->
<script>
  import Caption from '../../../components/Caption.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import StatusToggle from '../../../components/StatusToggle.svelte';

  let { rule, on = false, reason = '', onToggle = () => {} } = $props();
</script>

<InspectorCard class="gathering-rule-card" data-gathering-mode-toggle={rule.field}>
  {#snippet title()}
    <span class="gathering-mode-toggle-title" id={`${rule.id}-caption`}>
      <i class={`${rule.icon} gathering-mode-toggle-icon`} aria-hidden="true"></i>{rule.title}
    </span>
  {/snippet}
  {#snippet note()}
    <span id={`${rule.id}-help`}>{rule.help}</span>
  {/snippet}
  {#snippet trailing()}
    <StatusToggle
      id={rule.id}
      {on}
      semantics="switch"
      unavailable={Boolean(reason)}
      aria-labelledby={`${rule.id}-caption`}
      aria-describedby={`${rule.id}-help ${rule.id}-effect`}
      onclick={() => onToggle(!on)}
    />
  {/snippet}
  <!-- The card's one body child, so the rule is this box's own; Caption's zero margin is unlayered. -->
  <div class="gathering-mode-toggle-effect">
    <Caption
      id={`${rule.id}-effect`}
      icon="fas fa-arrow-turn-up fa-rotate-90"
      text={reason || (on ? rule.on : rule.off)}
      data-gathering-rule-effect=""
    />
  </div>
</InspectorCard>

<style>
  .gathering-mode-toggle-title {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .gathering-mode-toggle-effect {
    padding-top: var(--fab-space-3);
    border-top: 1px solid var(--fab-border);
  }

  @media (forced-colors: active) {
    .gathering-mode-toggle-effect {
      border-top-color: canvastext;
    }
  }

  .gathering-mode-toggle-icon {
    color: var(--fab-accent);
    font-size: 11px;
  }
</style>
