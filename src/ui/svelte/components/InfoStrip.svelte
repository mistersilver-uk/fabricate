<!--
  The read-only strip of current values: an optional kicker and badge over glyph-led facts in mono.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `label` | string | `''` | The kicker, already localized; when drawn it names the group. |
  | `facts` | `{ icon, label?, value, detail?, props? }[]` | `[]` | A decorative glyph, an optional body-type label, the caller-formatted value, an optional `detail` (one muted prose line under the value, read with it), and attributes (hooks, `title`) spread on the fact. |
  | `badge` | `{ label, tone, tint? }` \| `null` | `null` | A read-only state beside the kicker, drawn through `Chip`; `tint` is a bare `--fab-tag-*` key forwarded to its `tint`. |
  | `note` | string | `''` | One muted prose line, already localized, drawn between the head and the facts. |
  | `ariaLabelledBy` / `ariaLabel` | string / string | `''` | The group's name when no kicker is drawn, in that order. |

  A detailed strip (any fact has a `detail`) draws each fact that has none as a lead line of mono text over the rest, its `label` read but not drawn, and each fact that has one as a column: the `label` as a kicker, the `value` in body type, then the `detail`. A column's glyph is not drawn.

  Naming: a caller passes one of `label`, `ariaLabelledBy` or `ariaLabel`; with none the group renders
  unnamed rather than throwing.

  Rest spread: `{...rest}` lands on the root, after `class`. Nothing in the strip is focusable.
-->
<script>
  import Chip from './Chip.svelte';
  import Kicker from './Kicker.svelte';

  let {
    label = '',
    facts = [],
    badge = null,
    note = '',
    ariaLabelledBy = '',
    ariaLabel = '',
    class: extraClass = '',
    ...rest
  } = $props();

  const uid = $props.id();
  const kickerId = `${uid}-kicker`;
  const labelledBy = $derived(label ? kickerId : ariaLabelledBy);
  const detailed = $derived(facts.some((fact) => fact.detail));
  const leads = $derived(facts.filter((fact) => !fact.detail));
  const columns = $derived(facts.filter((fact) => fact.detail));
</script>

<div
  class={['fabricate-info-strip', extraClass]}
  role="group"
  aria-labelledby={labelledBy || undefined}
  aria-label={labelledBy ? undefined : ariaLabel || undefined}
  {...rest}
>
  {#if label || badge}
    <div class="fabricate-info-strip-head">
      {#if label}<span id={kickerId}><Kicker as="span">{label}</Kicker></span>{/if}
      {#if badge}<Chip tone={badge.tone} tint={badge.tint}>{badge.label}</Chip>{/if}
    </div>
  {/if}
  {#if note}<p class="fabricate-info-strip-note">{note}</p>{/if}
  {#if detailed}
    {#each leads as fact, index (index)}
      <span {...fact.props} class="fabricate-info-strip-lead">
        {#if fact.label}<span class="fabricate-info-strip-sr">{fact.label}</span>{/if}
        <span class="fabricate-info-strip-value">{fact.value}</span>
      </span>
    {/each}
    <div class="fabricate-info-strip-facts fabricate-info-strip-facts--detailed">
      {#each columns as fact, index (index)}
        <span {...fact.props} class="fabricate-info-strip-fact fabricate-info-strip-fact--detail">
          {#if fact.label}<span class="fabricate-info-strip-label">{fact.label}</span>{/if}
          <span class="fabricate-info-strip-value">{fact.value}</span>
          <span class="fabricate-info-strip-detail">{fact.detail}</span>
        </span>
      {/each}
    </div>
  {:else if facts.length > 0}
    <div class="fabricate-info-strip-facts">
      {#each facts as fact, index (index)}
        <span {...fact.props} class="fabricate-info-strip-fact">
          {#if fact.icon}<i class={fact.icon} aria-hidden="true"></i>{/if}
          {#if fact.label}<span class="fabricate-info-strip-label">{fact.label}</span>{/if}
          <span class="fabricate-info-strip-value">{fact.value}</span>
        </span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .fabricate-info-strip {
    box-sizing: border-box;
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
    padding: var(--fab-space-3);
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    background: var(--fab-bg-1);
  }

  .fabricate-info-strip-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .fabricate-info-strip-note {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--fab-text-muted);
    font-size: 12px;
    line-height: 1.45;
  }

  .fabricate-info-strip-facts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2) var(--fab-space-5);
    min-width: 0;
  }

  .fabricate-info-strip-fact {
    display: inline-flex;
    align-items: baseline;
    gap: var(--fab-space-chip);
    min-width: 0;
    color: var(--fab-text-muted);
    font-size: 12px;
  }

  .fabricate-info-strip-facts--detailed {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: var(--fab-space-3) var(--fab-space-4);
  }

  /* The lead line: the strip's headline value, in mono, its name spoken and not drawn. */
  .fabricate-info-strip-lead {
    min-width: 0;
    color: var(--fab-text);
  }

  .fabricate-info-strip-lead .fabricate-info-strip-value {
    font-size: 12px;
  }

  .fabricate-info-strip-sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }

  .fabricate-info-strip-fact--detail {
    display: grid;
    align-content: start;
    gap: var(--fab-space-2xs);
  }

  .fabricate-info-strip-fact--detail :global(.fabricate-info-strip-label) {
    color: var(--fab-text-subtle);
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .fabricate-info-strip-fact--detail .fabricate-info-strip-value {
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
  }

  .fabricate-info-strip-detail {
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--fab-text-muted);
    font-size: 11px;
    line-height: 1.45;
  }

  .fabricate-info-strip-fact > i {
    flex: none;
    color: var(--fab-text-subtle);
    font-size: 10px;
  }

  .fabricate-info-strip-value {
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--fab-text);
    font-family: var(--fab-font-mono);
    font-size: 13px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
</style>
