<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Chip and the row's name and usage text for a library row on the Counters screen and the Sessions screen's Statuses card rather than offered as a vocabulary member -->
<!--
  The collapsed summary of a library row: its name, a danger chip when another row holds the name,
  an optional neutral fact chip and where the row is used. Counters and Statuses share it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `label` / `labelClass` | string | — / `''` | the row's name, ellipsised, with its full text as the title, and an extra class for the caller's hook |
  | `duplicate` / `duplicateText` | boolean / string | `false` / `''` | whether to draw the "Duplicate name" chip, and its words |
  | `chip` | string | `''` | the neutral fact chip, drawn when set |
  | `usage` | string | — | the usage sentence |
  | `kind` | `'counter'` / `'status'` | — | which library's row this is, naming the DOM hooks on the chip and the usage sentence |
-->
<script>
  import Chip from '../../../components/Chip.svelte';

  let {
    label,
    duplicate = false,
    duplicateText = '',
    chip = '',
    usage,
    kind,
    labelClass = '',
  } = $props();
</script>

<span class="manager-iterative-row-label {labelClass}" title={label}>{label}</span>
{#if duplicate}
  <Chip tone="danger" data-iterative-duplicate-chip>{duplicateText}</Chip>
{/if}
<span class="manager-iterative-row-facts">
  {#if chip}
    <Chip
      tone="neutral"
      data-iterative-counter-limit={kind === 'counter' ? '' : undefined}
      data-iterative-status-stacks-chip={kind === 'status' ? '' : undefined}>{chip}</Chip
    >
  {/if}
  <span
    class="manager-iterative-row-usage"
    data-iterative-counter-usage={kind === 'counter' ? '' : undefined}
    data-iterative-status-usage={kind === 'status' ? '' : undefined}>{usage}</span
  >
</span>

<style>
  .manager-iterative-row-label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    color: var(--fab-text);
    font-size: 0.8rem;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .manager-iterative-row-facts {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--fab-space-3);
    margin-left: auto;
  }

  .manager-iterative-row-usage {
    color: var(--fab-text-subtle);
    font-size: 0.66rem;
    white-space: nowrap;
  }
</style>
