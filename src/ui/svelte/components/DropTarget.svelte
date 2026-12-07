<!--
  The dashed surface whose drop the caller resolves into an action or a choice from its own list:
  create, import or choose. A drop that links a game-world document, which the record keeps, is a
  `<LinkField>`, never this.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `title` / `hint` | strings | `''` | The prompt and the line under it, already localized; each drawn only where passed. |
  | `icon` | Font Awesome classes | `'fas fa-download'` | The idle glyph; `rejected` draws the alert glyph in its place. |
  | `layout` | `'banner'` \| `'stack'` | `'banner'` | A glyph tile beside the copy, or a centred glyph over the copy over `children`. |
  | `rejected` | boolean | `false` | The caller's verdict on its last drop; the caller's `hint` then says why. |
  | `disabled` | boolean | `false` | Refuses drops, draws no drag-over face and dims the surface. |
  | `ariaLabel` | string | `''` | Names the surface as a region; unset leaves it unnamed. |
  | `hintProps` | attribute object | `{}` | Hooks on the hint line. |
  | `class` | string | `''` | An extra class, appended to `fab-drop-target`. |

  Snippets:
  - `children` — controls under the copy, such as a picker offering the same choice: spanning the
    banner's width, centred at their own width in a stack.

  Callbacks:
  - `onDrop(data)` — the raw drag payload; the caller guards and resolves it.
  - `onActiveChange(active)` — a drag entered or left the surface.

  Rest spread:
  - `{...rest}` lands on the root `<section>`, after the state attributes.

  Invariants:
  - `data-drop-target` reads `idle`, `over` or `rejected`; over turns the dashed edge solid and
    rejected draws the alert glyph, so neither rests on colour alone — pinned by
    `tests/components/drop-target-mounted.test.js`.
-->
<script>
  import { dragDrop } from '../actions/dragDrop.js';
  import Medallion from './Medallion.svelte';

  let {
    title = '',
    hint = '',
    icon = 'fas fa-download',
    layout = 'banner',
    rejected = false,
    disabled = false,
    ariaLabel = '',
    hintProps = {},
    class: extraClass = '',
    children = undefined,
    onDrop = () => {},
    onActiveChange = () => {},
    ...rest
  } = $props();

  const GLYPH_INK = { idle: '', over: 'accent', rejected: 'warning' };

  let over = $state(false);

  const stack = $derived(layout === 'stack');
  const face = $derived.by(() => {
    if (over) return 'over';
    return rejected ? 'rejected' : 'idle';
  });
  const glyph = $derived(rejected && !over ? 'fas fa-triangle-exclamation' : icon);
  const classes = $derived(['fab-drop-target', extraClass].filter(Boolean).join(' '));

  function setActive(active) {
    if (over === active) return;
    over = active;
    onActiveChange(active);
  }
</script>

<section
  class={classes}
  class:is-stack={stack}
  class:is-drop-active={over}
  class:is-rejected={face === 'rejected'}
  class:is-disabled={disabled}
  data-drop-target={face}
  aria-label={ariaLabel || undefined}
  {...rest}
  use:dragDrop={{
    disabled,
    activeClass: 'is-drop-active',
    onActiveChange: setActive,
    onDrop: (data) => onDrop(data),
  }}
>
  {#if stack}
    <i class={`fab-drop-target-glyph ${glyph}`} aria-hidden="true"></i>
  {:else}
    <Medallion size={34} variant="glyph-chip" icon={glyph} ink={GLYPH_INK[face]} />
  {/if}
  <span class="fab-drop-target-copy">
    {#if title}<strong class="fab-drop-target-title">{title}</strong>{/if}
    {#if hint}<small class="fab-drop-target-hint" {...hintProps}>{hint}</small>{/if}
  </span>
  {@render children?.()}
</section>

<style>
  .fab-drop-target {
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr);
    align-items: center;
    gap: var(--fab-space-3);
    box-sizing: border-box;
    min-width: 0;
    padding: var(--fab-space-3);
    border: 1px dashed var(--fab-border-strong);
    border-radius: 9px;
    background: var(--fab-surface-soft);
  }

  .fab-drop-target > :global(:nth-child(n + 3)) {
    grid-column: 1 / -1;
  }

  .fab-drop-target.is-stack {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--fab-space-2);
    padding: var(--fab-space-4) var(--fab-space-3);
    text-align: center;
  }

  /* Over turns the dashed edge solid and doubles it with an inset ring, without moving the box. */
  .fab-drop-target.is-drop-active {
    border-style: solid;
    border-color: var(--fab-accent-border);
    box-shadow: inset 0 0 0 1px var(--fab-accent-border);
    background: var(--fab-accent-soft);
  }

  /* Rejected swaps the glyph for the alert and says why in the hint. */
  .fab-drop-target.is-rejected {
    border-color: var(--fab-warning-border);
    background: var(--fab-warning-soft);
  }

  .fab-drop-target.is-disabled {
    opacity: 0.55;
  }

  .fab-drop-target-glyph {
    color: var(--fab-text-subtle);
    font-size: 18px;
  }

  .fab-drop-target.is-drop-active .fab-drop-target-glyph {
    color: var(--fab-accent-text);
  }

  .fab-drop-target.is-rejected .fab-drop-target-glyph {
    color: var(--fab-warning-text);
  }

  .fab-drop-target-copy {
    display: grid;
    gap: var(--fab-space-2xs);
    min-width: 0;
  }

  .fab-drop-target-title {
    color: var(--fab-text-secondary);
    font-size: 12px;
    font-weight: 600;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .fab-drop-target-hint {
    color: var(--fab-text-muted);
    font-size: 0.68rem;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }

  .fab-drop-target.is-rejected .fab-drop-target-hint {
    color: var(--fab-warning-text);
  }
</style>
