<!-- Svelte 5 runes mode -->
<!--
  JournalFactRow is the shared "fact row" idiom (mirrors the gathering detail's
  icon + muted label + value layout). Factored into one component so StepDetails
  and AboutThisRun reuse the same markup + CSS rather than pasting it (keeping new
  code under the SonarCloud duplication budget). A `danger` flag tints the value
  with the danger token (used for a step's failure copy). A `null` icon draws none, and
  `keyed` sets the label as a key column (`--journal-fact-key-width`, default 120px)
  beside a left-aligned, wrapping 13px value: recorded check evidence (issue 2005). A keyed `prose`
  value is a sentence, set in the body face at 12px so it wraps by word (issue 2134). An array
  `value` renders its segments with a `<wbr>` break opportunity between them, and a `children`
  snippet is drawn in the value's place, for a value that is a set of chips (issue 3011).
-->
<script>
  let {
    icon = 'fa-circle-info',
    label = '',
    value = '',
    danger = false,
    inline = false,
    keyed = false,
    prose = false,
    children = undefined,
  } = $props();
</script>

<div
  class="journal-fact-row"
  class:is-danger={danger}
  class:is-inline={inline}
  class:is-keyed={keyed}
  class:is-prose={keyed && prose}
  data-journal-fact
>
  {#if icon}<i class={`fas ${icon} journal-fact-icon`} aria-hidden="true"></i>{/if}
  <span class="journal-fact-label">{label}</span>
  <span class="journal-fact-value"
    >{#if children}{@render children()}{:else if Array.isArray(value)}{#each value as segment, index (index)}{#if index > 0}<wbr
          />{/if}{segment}{/each}{:else}{value}{/if}</span
  >
</div>

<style>
  .journal-fact-row {
    display: grid;
    grid-template-columns: auto auto 1fr;
    align-items: baseline;
    gap: var(--fab-space-2);
    padding: var(--fab-space-1) 0;
    font-size: 10.5px;
    min-width: 0;
  }

  .journal-fact-icon {
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  .journal-fact-label {
    color: var(--journal-fact-key-ink, var(--fab-text-muted));
  }

  .journal-fact-value {
    font-family: var(--fab-font-mono);
    font-weight: 500;
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--fab-text);
    text-align: right;
  }

  .journal-fact-row.is-danger .journal-fact-value {
    color: var(--fab-danger-text);
  }
  .journal-fact-row.is-inline {
    display: inline-flex;
    gap: var(--fab-space-1);
    font-size: 10.5px;
  }
  .journal-fact-row.is-keyed {
    grid-template-columns: var(--journal-fact-key-width, 120px) minmax(0, 1fr);
    padding: 0;
  }
  /* The keyed value takes the `.k-fact` atom's 13px mono (design system), as the inline form does. */
  .journal-fact-row.is-keyed .journal-fact-value {
    font-size: 13px;
    line-height: 1.45;
    /* A typed path breaks at a space first, and only mid-word when a word alone overflows. */
    overflow-wrap: break-word;
    text-align: left;
  }
  .journal-fact-row.is-prose .journal-fact-value {
    font-family: inherit;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .journal-fact-row.is-inline .journal-fact-value {
    margin-left: var(--fab-space-1);
    font-family: var(--fab-font-mono);
    font-size: 13px;
    font-weight: 500;
    text-align: left;
  }
</style>
