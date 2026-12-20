<!--
  A `Kicker` and an optional hint on one baseline row: the heading of a region whose kicker needs a
  line of explanation beside it. Every word is the caller's.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `label` | localized string | `''` | The kicker's text; a blank label draws no `Kicker`. |
  | `hint` | localized string | `''` | The line beside the kicker; a blank hint draws nothing. |
  | `tone` | `'default'` \| `'accent'` | `'default'` | Forwarded to the `Kicker`. |

  Rest spread:
  - `{...rest}` lands on the root `div`, for a test or screenshot hook. Like `Kicker`, it takes no
    `class`: a caller that needs layout keeps its own wrapper.

  Invariants:
  - The hint inks the first of `--fab-text-muted` and `--fab-text-secondary` that clears 4.5:1 on
    every pane ground in all seven palettes (`tests/components/choice-band-text-contrast.test.js`).
-->
<script>
  import Kicker from './Kicker.svelte';

  let { label = '', hint = '', tone = 'default', ...rest } = $props();
</script>

<div class="fab-kicker-heading" {...rest}>
  {#if label}<Kicker as="span" {tone}>{label}</Kicker>{/if}
  {#if hint}<span class="fab-kicker-heading-hint">{hint}</span>{/if}
</div>

<style>
  .fab-kicker-heading {
    display: flex;
    align-items: baseline;
    gap: var(--fab-space-2);
    min-height: 20px;
  }

  .fab-kicker-heading-hint {
    color: var(--fab-text-muted);
    font-size: 10.5px;
    line-height: 1.5;
  }
</style>
