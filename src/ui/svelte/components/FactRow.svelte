<!-- Svelte 5 runes mode -->
<!--
  One fact as a row (`<FactRow>`, `library.html`): a muted glyph, a muted label and its value, the
  `.k-fact` atom set as a list row. Stack rows in a `<FactList>`. Every word is the caller's.
  A `danger` flag tints the value with the danger token, a `null` icon draws none, and `inline`
  sets the label and value side by side. `keyed` sets the label as a key column
  (`--fact-row-key-width`, default 120px) beside a left-aligned, wrapping 13px value, and a keyed
  `prose` value is a sentence, set in the body face at 12px so it wraps by word. An array `value`
  renders its segments with a `<wbr>` break opportunity between them, and a `children` snippet is
  drawn in the value's place, for a value that is a set of chips. `class` joins the row's own, and
  the rest spread lands on it, for a caller's test or screenshot hook.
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
    class: className = '',
    ...rest
  } = $props();
</script>

<div
  class={['fact-row', className]}
  class:is-danger={danger}
  class:is-inline={inline}
  class:is-keyed={keyed}
  class:is-prose={keyed && prose}
  data-fact-row=""
  {...rest}
>
  {#if icon}<i class={`fas ${icon} fact-row-icon`} aria-hidden="true"></i>{/if}
  <span class="fact-row-label">{label}</span>
  <span class="fact-row-value"
    >{#if children}{@render children()}{:else if Array.isArray(value)}{#each value as segment, index (index)}{#if index > 0}<wbr
          />{/if}{segment}{/each}{:else}{value}{/if}</span
  >
</div>

<style>
  .fact-row {
    display: grid;
    grid-template-columns: auto auto 1fr;
    align-items: baseline;
    gap: var(--fab-space-2);
    padding: var(--fab-space-1) 0;
    font-size: 10.5px;
    min-width: 0;
  }

  .fact-row-icon {
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  .fact-row-label {
    color: var(--fact-row-key-ink, var(--fab-text-muted));
  }

  .fact-row-value {
    font-family: var(--fab-font-mono);
    font-weight: 500;
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--fab-text);
    text-align: right;
  }

  .fact-row.is-danger .fact-row-value {
    color: var(--fab-danger-text);
  }
  .fact-row.is-inline {
    display: inline-flex;
    gap: var(--fab-space-1);
    font-size: 10.5px;
  }
  .fact-row.is-keyed {
    grid-template-columns: var(--fact-row-key-width, 120px) minmax(0, 1fr);
    padding: 0;
  }
  /* The keyed value takes the `.k-fact` atom's 13px mono (design system), as the inline form does. */
  .fact-row.is-keyed .fact-row-value {
    font-size: 13px;
    line-height: 1.45;
    /* A typed path breaks at a space first, and only mid-word when a word alone overflows. */
    overflow-wrap: break-word;
    text-align: left;
  }
  .fact-row.is-prose .fact-row-value {
    font-family: inherit;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .fact-row.is-inline .fact-row-value {
    margin-left: var(--fab-space-1);
    font-family: var(--fab-font-mono);
    font-size: 13px;
    font-weight: 500;
    text-align: left;
  }
</style>
