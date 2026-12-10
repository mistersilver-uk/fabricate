<!-- Svelte 5 runes mode -->
<!--
  The Preview's ended face: the end notice, what the step produces, its result rows and macro
  lines, then Next or the finish line. It renders its nodes with no wrapper, so they stay direct
  children of the step card's grid.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `end` | `iterativePreviewModel().end` | required | The ended step; the caller renders this only while it is not `null`. |

  Callbacks:
  - `onNext()` — Next, the following step's ready face.

  Invariants:
  - The end notice takes focus after a step-ending press with no Next, so it sits in a wrapper
    with `tabindex="-1"` that declares `data-keyboard-focus` — pinned by
    `tests/components/recipe-preview-iterative-ended-mounted.test.js`.
-->
<script>
  import Button from '../../../../../components/Button.svelte';
  import ListRow from '../../../../../components/ListRow.svelte';
  import Notice from '../../../../../components/Notice.svelte';
  import PreviewMacroLines from './PreviewMacroLines.svelte';

  let { end, onNext = () => {} } = $props();
</script>

<div
  class="iterative-preview-end"
  tabindex="-1"
  data-keyboard-focus="true"
  data-iterative-preview-end={end.kind}
>
  <Notice
    tone={end.kind === 'success' ? 'success' : 'danger'}
    icon={end.kind === 'success' ? 'fas fa-flag-checkered' : 'fas fa-heart-crack'}
    title={end.title}
    detail={end.detail}
    data-iterative-preview-rest={end.rest ? '' : undefined}
  />
</div>
<p class="iterative-preview-produce">{end.produce}</p>
{#if end.items.length > 0}
  <div class="iterative-preview-end-items" data-iterative-preview-end-items="">
    {#each end.items as item (item.id)}
      <ListRow
        name={item.text}
        art={item.img ?? ''}
        icon={item.glyph || 'fas fa-box'}
        quantity={item.quantity}
        detail={(item.members ?? []).map((member) => member.text).join(' · ')}
      />
    {/each}
  </div>
{/if}
<PreviewMacroLines lines={end.macros} />
{#if end.next}
  <div class="iterative-preview-next">
    <Button
      role="primary"
      icon="fas fa-forward-step"
      onclick={onNext}
      data-iterative-preview-next="">{end.next.label}</Button
    >
  </div>
{:else if end.finish}
  <p class="iterative-preview-finish">{end.finish}</p>
{/if}

<style>
  .iterative-preview-end-items {
    display: grid;
    gap: var(--fab-space-1);
  }
  .iterative-preview-produce,
  .iterative-preview-finish {
    margin: 0;
  }
  .iterative-preview-produce {
    font-size: 12px;
    font-weight: 600;
    color: var(--fab-text);
  }
  .iterative-preview-finish {
    font-size: 10.5px;
    line-height: 1.5;
    color: var(--fab-text-muted);
  }
  .iterative-preview-next {
    justify-self: start;
  }
</style>
