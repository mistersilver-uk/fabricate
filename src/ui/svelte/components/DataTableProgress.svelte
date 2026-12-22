<!--
  `DataTable`'s progress cell: up to three compact `FillBar`s, each a label, a track and a percentage
  on one line, then a muted "+N more" line, drawn inside one cell. An internal part with one caller;
  `DataTable`'s docblock owns the cell's value shape.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | `{ bars: [{ label, value, tone, tag }], more, empty }` | `null` | Read by `progressCell` in `util/dataTableCells.js`: a bar with no label is dropped, a `tag` is `{ label, title, tone }` and is null without a label, `empty` is the text of a cell with no bar, `value` is clamped to 0..1, only three bars draw, and N of "+N more" is `more` plus every bar past the third. |
  | `moreTemplate` | final text with `{count}` | `'+{count} more'` | The words of the "+N more" line, resolved by the caller. |

  Rest spread:
  - `{...rest}` lands on the cell's root, written after `class`.

  Invariants:
  - Each track is a `role="progressbar"` named by `aria-labelledby` its label's own span, with
    `aria-valuemin`, `aria-valuemax` and `aria-valuenow` as the whole-number percentage; the drawn percentage is `aria-hidden`, so the
    value is read once.
  - A bar's `tag` is a `list`-density `Chip` before its label, in a chip cell tone (neutral by default),
    its `title` the chip's tooltip, and the bar's `aria-describedby` names a hidden line of the tag's
    label and title. The label column's floor is the chip, so the track gives way before the chip is
    overlapped at any width.
  - A cell with no bar and an `empty` draws that text as one muted line in the "+N more" line's ink.
  - The cell's min-content is each bar's chip, shortest track and percentage, so a table gives the
    column at least that, or scrolls, and no percentage leaves its cell; the label and track give way first.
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
        {#if bar.tag}
          <span class="fabricate-data-table-progress-tag">
            <Chip
              density="list"
              tone={bar.tag.tone}
              title={bar.tag.title || undefined}
              data-data-table-progress-tag=""
            >
              {bar.tag.label}
            </Chip>
          </span>
        {/if}
        <span
          class="fabricate-data-table-progress-label"
          id={`${stem}-label-${index}`}
          title={bar.label}>{bar.label}</span
        >
        {#if bar.tag}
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
  {#if progress.bars.length === 0 && progress.more === 0 && progress.empty}
    <span
      class="fabricate-data-table-progress-empty fabricate-data-table-progress-note"
      data-data-table-progress-empty="">{progress.empty}</span
    >
  {/if}
  {#if progress.more > 0}
    <span
      class="fabricate-data-table-progress-more fabricate-data-table-progress-note"
      data-data-table-progress-more={progress.more}
      >{moreTemplate.replaceAll('{count}', String(progress.more))}</span
    >
  {/if}
</span>

<style>
  /* No zero minimum on the cell or a bar: each bar's chip, shortest track and figure are the cell's
     min-content, so a table gives the column at least that, or scrolls, and no figure leaves its cell. */
  .fabricate-data-table-progress {
    display: grid;
    gap: var(--fab-space-1);
  }

  .fabricate-data-table-progress-bar {
    display: grid;
    grid-template-columns: minmax(min-content, 9rem) minmax(3.75rem, 1fr) 2rem;
    align-items: center;
    gap: var(--fab-space-2);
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

  /* A zero width keeps the label out of the name's min-content, so the column's floor is the chip and
     the track gives way before the chip is overlapped; the label then takes what the column leaves. */
  .fabricate-data-table-progress-label {
    flex: 1 1 0;
    width: 0;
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

  .fabricate-data-table-progress-note {
    color: var(--fab-text-muted);
    font-size: 11px;
  }
</style>
