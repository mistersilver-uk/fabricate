<!--
  The standing statement: a leading semantic glyph beside a note that is always true, in a rounded
  strip. A callout is documentation — always true, stays put — while a notice is state that just
  happened and goes away; `components/Notice.svelte` is the other one. Two tabs of one screen
  share one callout rather than drawing two.

  `tone` (`neutral` by default, plus `info`, `accent`, `warning`, `success`, `danger`) repaints the
  edge, the fill, the GLYPH's ink and the TITLE's ink, and nothing else; an unknown value falls back
  to neutral. `info` is reserved for a note about LIVE state and `warning` for a hazard the reader
  can still avoid, since a screen that paints its permanent hint in `warning` has spent the colour
  meant to make the hazard stand out. At `accent` the ink is `--fab-accent-text`, not `--fab-accent`,
  which measures 4.48:1 in `ironblood-forge` and fails AA. `title`, `text`, `icon`, an `actions`
  snippet drawn inside the strip so a note and the control answering it are one object, and an
  extra `class` are the rest; `text` may be omitted when `items` carry the body. `actionsPlacement`
  (`'inline'` by default, or `'below'`) stacks the actions in a full-width column
  beneath the glyph and body; any other value draws `'inline'`, where the glyph and the body's first
  line share the button label's baseline. `items`
  (`[{ icon, lead, text }]`) lists glyph-led points under the body, each glyph inked as the leading
  one; every field of an item is optional and renders only when non-empty, and a member that is not
  an object is skipped. An `icon` of `null` draws no leading glyph, for a list whose items each
  carry their own: the items then open the body with no gap above them.

  Rest spread:
  - `{...rest}` lands on the root, written after `class`, and carries a caller's `data-*` hook.

  The geometry is the specimen's and the quiet treatment is the default, with
  `tone="info"` opt-in; there is deliberately no `quiet` prop, because a second geometry is the drift
  this component removes. Its CSS is scoped here rather than in `styles/fabricate.css`, so
  `VIEW_RECIPES` in `scripts/ui-pr-screenshot-evidence.mjs` maps a change to the views that render it.
-->
<script>
  let {
    tone = 'neutral',
    title = '',
    text = '',
    icon = '',
    actions = undefined,
    actionsPlacement = 'inline',
    items = [],
    class: extraClass = '',
    ...rest
  } = $props();

  const TONES = new Set(['neutral', 'info', 'accent', 'warning', 'success', 'danger']);

  const DEFAULT_ICONS = {
    neutral: 'fas fa-circle-info',
    info: 'fas fa-circle-info',
    accent: 'fas fa-circle-info',
    warning: 'fas fa-triangle-exclamation',
    success: 'fas fa-circle-check',
    danger: 'fas fa-circle-exclamation',
  };

  const resolvedTone = $derived(TONES.has(tone) ? tone : 'neutral');
  const resolvedIcon = $derived(icon || DEFAULT_ICONS[resolvedTone]);

  const points = $derived(
    Array.isArray(items) ? items.filter((item) => item !== null && typeof item === 'object') : []
  );

  // A `<p>` cannot legally contain a heading-shaped child, a button or a list, so the root follows
  // content.
  const structured = $derived(Boolean(title) || Boolean(actions) || points.length > 0);
</script>

<svelte:element
  this={structured ? 'div' : 'p'}
  role={structured ? 'note' : undefined}
  class={['manager-callout', extraClass]}
  class:is-info={resolvedTone === 'info'}
  class:is-accent={resolvedTone === 'accent'}
  class:is-warning={resolvedTone === 'warning'}
  class:is-success={resolvedTone === 'success'}
  class:is-danger={resolvedTone === 'danger'}
  class:is-actions-below={actionsPlacement === 'below'}
  class:is-actions-inline={Boolean(actions) && actionsPlacement !== 'below'}
  data-callout-tone={resolvedTone}
  {...rest}
>
  {#if icon !== null}<i class={resolvedIcon} aria-hidden="true"></i>{/if}
  <span class="manager-callout-body">
    {#if title}<span class="manager-callout-title">{title}</span>{/if}
    {#if text}<span class="manager-callout-text">{text}</span>{/if}
    {#if points.length > 0}
      <!-- Spans with list roles: the body is a `<span>`, which cannot hold a `<ul>`. -->
      <span class="manager-callout-items" role="list">
        {#each points as point, index (index)}
          <span class="manager-callout-item" role="listitem">
            {#if point.icon}<i class={point.icon} aria-hidden="true"></i>{/if}
            <span
              >{#if point.lead}<span class="manager-callout-item-lead">{point.lead}</span>{/if}
              {#if point.text}<span class="manager-callout-item-text">{point.text}</span>{/if}</span
            >
          </span>
        {/each}
      </span>
    {/if}
  </span>
  {#if actions}<span class="manager-callout-actions">{@render actions()}</span>{/if}
</svelte:element>

<style>
  /* Theme-root tokens ONLY, per `openspec/specs/design-system/spec.md`'s "The token namespace is
     one generation and names its purpose": a scoped `<style>` may not reach an area-scoped property. */
  .manager-callout {
    /* Area-agnostic, so the padding model is declared rather than inherited from the manager. */
    box-sizing: border-box;
    display: flex;
    /* DECLARED: the specimen's glyph is a fixed box, so attributing this to it would be wrong. */
    align-items: flex-start;
    gap: var(--fab-space-3);
    min-width: 0;
    margin: 0;
    padding: var(--fab-space-3);
    border: 1px solid var(--fab-border);
    border-radius: 11px;
    color: var(--fab-text-muted);
    background: var(--fab-surface-soft);
    font-size: 11.5px;
    font-weight: 400;
    line-height: 1.6;
  }

  /* `.k-callout .i`'s fixed 13px box, so a wide glyph cannot widen the leading column. */
  .manager-callout > i,
  .manager-callout-item > i {
    flex: none;
    width: 13px;
    margin-top: var(--fab-space-2xs);
    color: var(--fab-text-subtle);
    font-size: 13px;
    line-height: 1;
    text-align: center;
  }

  .manager-callout-body {
    flex: 1;
    min-width: 0;
  }

  /* `.k-notice .ttl`'s own metrics — see the header for why the title borrows them whole. */
  .manager-callout-title {
    display: block;
    color: var(--fab-text);
    font-size: 12px;
    font-weight: 600;
  }

  .manager-callout-text {
    display: block;
    overflow-wrap: break-word;
  }

  /* `.k-notice .det`'s 2px, and only where there is a title for the body to sit under. */
  .manager-callout-title + .manager-callout-text {
    margin-top: var(--fab-space-2xs);
  }

  .manager-callout-items {
    display: grid;
    gap: var(--fab-space-2);
    margin-top: var(--fab-space-2);
  }

  /* Items with no title or text above them open the body. */
  .manager-callout-items:first-child {
    margin-top: 0;
  }

  .manager-callout-item {
    display: flex;
    align-items: flex-start;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-callout-item > span {
    min-width: 0;
    overflow-wrap: break-word;
  }

  .manager-callout-item-lead {
    color: var(--fab-text);
    font-weight: 600;
  }

  .manager-callout-actions {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  /* Inline actions are taller than a line, so the glyph, the body's first line and the button's
     label share one baseline: a one-line note sits centred on its button, a longer one reads down
     from it. */
  .manager-callout.is-actions-inline {
    align-items: first baseline;
  }

  /* Below: the actions wrap onto their own row, a column as wide as the strip. */
  .manager-callout.is-actions-below {
    flex-wrap: wrap;
  }

  .manager-callout.is-actions-below > .manager-callout-actions {
    flex: 1 1 100%;
    flex-direction: column;
    align-items: stretch;
  }

  /* The body stays `--fab-text-muted` at every tone but danger, where muted is under 4.5:1 on the fill. */
  .manager-callout.is-info {
    border-color: var(--fab-info-border);
    background: var(--fab-info-soft);
  }

  .manager-callout.is-info > i,
  .manager-callout.is-info .manager-callout-item > i,
  .manager-callout.is-info .manager-callout-title {
    color: var(--fab-info-text);
  }

  /* `--fab-accent-text`, not `--fab-accent` — see the header for the contrast measurement. */
  .manager-callout.is-accent {
    border-color: var(--fab-accent-border);
    background: var(--fab-accent-soft);
  }

  .manager-callout.is-accent > i,
  .manager-callout.is-accent .manager-callout-item > i,
  .manager-callout.is-accent .manager-callout-title {
    color: var(--fab-accent-text);
  }

  .manager-callout.is-warning {
    border-color: var(--fab-warning-border);
    background: var(--fab-warning-soft);
  }

  .manager-callout.is-warning > i,
  .manager-callout.is-warning .manager-callout-item > i,
  .manager-callout.is-warning .manager-callout-title {
    color: var(--fab-warning-text);
  }

  .manager-callout.is-success {
    border-color: var(--fab-success-border);
    background: var(--fab-success-soft);
  }

  .manager-callout.is-success > i,
  .manager-callout.is-success .manager-callout-item > i,
  .manager-callout.is-success .manager-callout-title {
    color: var(--fab-success-text);
  }

  .manager-callout.is-danger {
    border-color: var(--fab-danger-border);
    color: var(--fab-text-secondary);
    background: var(--fab-danger-soft);
  }

  .manager-callout.is-danger > i,
  .manager-callout.is-danger .manager-callout-item > i,
  .manager-callout.is-danger .manager-callout-title {
    color: var(--fab-danger-text);
  }
</style>
