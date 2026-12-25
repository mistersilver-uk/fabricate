<!--
  A `Kicker` and an optional hint on one baseline row: the heading of a region whose kicker needs a
  line of explanation beside it. Every word is the caller's.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `label` | localized string | `''` | The kicker's text; a blank label draws no `Kicker`. |
  | `hint` | localized string | `''` | The line beside the kicker; without one a label draws a bare `<p>` `Kicker` and no row, and neither draws nothing. |
  | `tone` | `'default'` \| `'accent'` | `'default'` | Forwarded to the `Kicker`. |

  Rest spread:
  - `{...rest}` lands on the row's `div`, or on a bare `Kicker`'s host, for a test or screenshot
    hook, so a hook is drawn with or without a hint. Like `Kicker`, it takes no `class`.

  Invariants:
  - The hint inks the first of `--fab-text-muted` and `--fab-text-secondary` that clears 4.5:1 on
    every pane ground in all seven palettes (`tests/components/choice-band-text-contrast.test.js`).
-->
<script>
  import Kicker from './Kicker.svelte';

  let { label = '', hint = '', tone = 'default', ...rest } = $props();
</script>

{#if hint}
  <div class="fab-region-heading" {...rest}>
    {#if label}<Kicker as="span" {tone}>{label}</Kicker>{/if}
    <span class="fab-region-heading-hint">{hint}</span>
  </div>
{:else if label}
  <!-- ratchet-exempt(design-system): the spread is this primitive's own rest, forwarded to the Kicker it composes when no row is drawn -->
  <Kicker {tone} {...rest}>{label}</Kicker>
{/if}

<style>
  .fab-region-heading {
    display: flex;
    align-items: baseline;
    gap: var(--fab-space-2);
    min-height: 20px;
  }

  .fab-region-heading-hint {
    color: var(--fab-text-muted);
    font-size: 10.5px;
    line-height: 1.5;
  }
</style>
