<!--
  `DataTable`'s progress cell: up to three compact `FillBar`s, each a label, a track and a percentage
  on one line, then a muted "+N more" line, drawn inside one cell. An internal part with one caller;
  `DataTable`'s docblock owns the cell's value shape.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | `{ bars: [{ label, value, tone, tag }], more }` | `null` | Read by `progressCell` in `util/dataTableCells.js`: a bar with no label is dropped, a `tag` is `{ label, title }` and is null without a label, `value` is clamped to 0..1, only three bars draw, and N of "+N more" is `more` plus every bar past the third. |
  | `moreTemplate` | final text with `{count}` | `'+{count} more'` | The words of the "+N more" line, resolved by the caller. |

  Rest spread:
  - `{...rest}` lands on the cell's root, written after `class`.

  Invariants:
  - Each track is a `role="progressbar"` named by `aria-labelledby` its label's own span, with
    `aria-valuemin`, `aria-valuemax` and `aria-valuenow` as the whole-number percentage; the drawn percentage is `aria-hidden`, so the
    value is read once.
  - A bar's `tag` is a neutral `list`-density `Chip` after its label, its `title` the chip's tooltip,
    and the bar's `aria-describedby` names a hidden line of the tag's label and title.
  - Every part may shrink, so the cell holds in a narrow column and wherever its row is laid out.
-->
<script>
  import Chip from './Chip.svelte';
  import FillBar from './FillBar.svelte';
  import { progressCell } from '../util/dataTableCells.js';

  let { value = null, moreTemplate = '+{count} more', class: extraClass = '', ...rest } = $props();

  const stem = $props.id();
  const progress = $derived(progressCell(value));
</script>

<span class={['fabricate-data-table-progress', extraClass]} data-data-table-progress="" {...rest}>
  {#each progress.bars as bar, index (index)}
    <span class="fabricate-data-table-progress-bar" data-data-table-progress-bar="">
      <span class="fabricate-data-table-progress-name">
        <span
          class="fabricate-data-table-progress-label"
          id={`${stem}-label-${index}`}
          title={bar.label}>{bar.label}</span
        >
        {#if bar.tag}
          <span class="fabricate-data-table-progress-tag">
            <Chip
              density="list"
              tone="neutral"
              title={bar.tag.title || undefined}
              data-data-table-progress-tag=""
            >
              {bar.tag.label}
            </Chip>
          </span>
          <span id={`${stem}-tag-${index}`} hidden style:display|important="none">
            {bar.tag.title ? `${bar.tag.label}: ${bar.tag.title}` : bar.tag.label}
          </span>
        {/if}
      </span>
      <FillBar
        density="compact"
        tone={bar.tone || undefined}
        value={bar.percent}
        role="progressbar"
        aria-labelledby={`${stem}-label-${index}`}
        aria-describedby={bar.tag ? `${stem}-tag-${index}` : undefined}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow={bar.percent}
      />
      <span class="fabricate-data-table-progress-figure" aria-hidden="true">{bar.percent}%</span>
    </span>
  {/each}
  {#if progress.more > 0}
    <span class="fabricate-data-table-progress-more" data-data-table-progress-more={progress.more}
      >{moreTemplate.replaceAll('{count}', String(progress.more))}</span
    >
  {/if}
</span>

<style>
  .fabricate-data-table-progress {
    display: grid;
    gap: var(--fab-space-1);
    min-width: 0;
  }

  .fabricate-data-table-progress-bar {
    display: grid;
    grid-template-columns: minmax(0, 9rem) minmax(3.75rem, 1fr) 2rem;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .fabricate-data-table-progress-name {
    display: flex;
    align-items: center;
    gap: var(--fab-space-1);
    min-width: 0;
  }

  .fabricate-data-table-progress-tag {
    display: inline-flex;
    flex: none;
  }

  .fabricate-data-table-progress-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--fab-text-secondary);
    font-size: 11px;
  }

  .fabricate-data-table-progress-figure {
    color: var(--fab-text-muted);
    font-family: var(--fab-font-mono);
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
    text-align: end;
  }

  .fabricate-data-table-progress-more {
    color: var(--fab-text-muted);
    font-size: 11px;
  }
</style>
