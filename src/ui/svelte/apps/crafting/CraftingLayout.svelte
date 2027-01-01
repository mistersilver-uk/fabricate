<!-- Svelte 5 runes mode -->
<!--
  CraftingLayout arranges the crafting view's three regions: a left column, a main page and a
  details pane. At a content width of 960px or less one pane shows at a time: an open recipe's
  details replace the page, and the column becomes a drawer opened from a Browse button.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `element` | bindable element | `null` | the layout's root, for the view's focus and Escape helpers |
  | `showPane` | boolean | `false` | whether the details pane is drawn |
  | `onkeydown` | function | `null` | the view's own key handler, run after the drawer has had its Escape |

  Snippets:
  - `column(closeDrawer)` — the left column's body; `closeDrawer()` closes the drawer after a page is chosen.
  - `page` — the main page.
  - `pane(narrow)` — the details pane's body, told whether one pane shows at a time.
  - `notice` — optional; drawn at the foot of the page column, over it and never over the details
    pane, and inert with the rest of the window while the drawer is open.

  Invariants:
  - The page keeps its layout box while the details replace it, so its scroll position and focus survive.
  - While the drawer is open everything but the drawer is inert, and Escape closes it first.
  - The query width and `CRAFTING_NARROW_MAX` are the same figure.
-->
<script>
  import { tick } from 'svelte';
  import Button from '../../components/Button.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { isNarrow } from './craftingLayout.js';
  import { escapeIsFree } from './detailPaneDismiss.js';

  let {
    element = $bindable(null),
    showPane = false,
    onkeydown = null,
    column,
    page,
    pane,
    notice = null,
  } = $props();

  let width = $state(0);
  let drawerOpen = $state(false);
  let browse = $state(null);
  let columnNode = $state(null);

  const narrow = $derived(isNarrow(width));
  const drawerShown = $derived(narrow && drawerOpen);
  const pageHidden = $derived(narrow && showPane);

  $effect(() => {
    if (!element) return undefined;
    // The query compares the content box's fractional width, so script reads it the same way: a
    // rounded `clientWidth` would call a 960.3px box narrow while the query still draws it wide.
    width = element.getBoundingClientRect().width || element.clientWidth;
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((entries) => {
      const entry = entries?.[entries.length - 1];
      width =
        entry?.contentBoxSize?.[0]?.inlineSize ?? entry?.contentRect?.width ?? element.clientWidth;
    });
    observer.observe(element);
    return () => observer.disconnect();
  });

  $effect(() => {
    if (!narrow) drawerOpen = false;
  });

  async function openDrawer() {
    drawerOpen = true;
    await tick();
    columnNode?.querySelector('button:not([disabled])')?.focus();
  }
  // Browse is out of reach while details replace the page, so focus goes to the pane's close control.
  async function closeDrawer() {
    const toPane = pageHidden;
    drawerOpen = false;
    await tick();
    const close = element?.querySelector(
      ':scope [data-crafting-detail] [data-crafting-detail-close]'
    );
    (toPane && close ? close : browse)?.focus();
  }
  // Foundry listens for Escape on the window, so a key the drawer takes must not travel on.
  function onRootKeydown(event) {
    if (drawerShown && escapeIsFree(event, { root: element })) {
      event.preventDefault();
      event.stopPropagation();
      void closeDrawer();
      return;
    }
    onkeydown?.(event);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="crafting-view-container" bind:this={element} onkeydown={onRootKeydown}>
  <div
    class="crafting-view-grid"
    class:has-pane={showPane}
    class:is-drawer-open={drawerShown}
    data-crafting-state="populated"
  >
    <div
      class="crafting-view-column crafting-view-column-left"
      data-crafting-column
      bind:this={columnNode}
      inert={narrow && !drawerOpen}
    >
      {@render column(closeDrawer)}
    </div>

    <div
      class="crafting-view-column crafting-view-page"
      data-crafting-page
      inert={drawerShown || pageHidden}
    >
      <div class="crafting-view-bar">
        <Button
          bind:element={browse}
          role="ghost"
          icon="fas fa-bars"
          aria-expanded={drawerShown}
          data-crafting-browse=""
          onclick={openDrawer}
        >
          {localize('FABRICATE.App.Crafting.Column.Browse')}
        </Button>
      </div>
      {@render page()}
    </div>

    {#if showPane}
      <section
        class="crafting-view-column crafting-view-pane"
        data-crafting-detail
        inert={drawerShown}
      >
        {@render pane(narrow)}
      </section>
    {/if}

    {#if notice}
      <div class="crafting-view-notice" inert={drawerShown}>{@render notice()}</div>
    {/if}

    {#if drawerShown}
      <button
        type="button"
        class="crafting-view-scrim"
        data-crafting-scrim
        data-keyboard-focus="true"
        aria-label={localize('FABRICATE.App.Crafting.Column.CloseMenu')}
        onclick={closeDrawer}
      ></button>
    {/if}
  </div>
</div>

<style>
  /* The grid wrapper is the size container, so the panes reflow against the Fabricate window's
     width (the app docks and resizes at any width) and not the viewport's. */
  .crafting-view-container {
    container-type: inline-size;
    container-name: fabricate-crafting;
    height: 100%;
    min-height: 0;
  }

  /* No padding or gap of its own: each region carries its own inset, and the page and pane run
     flush to the content area's edges so the recipe pager can close the page on the pane's rule. */
  .crafting-view-grid {
    position: relative;
    display: grid;
    grid-template-columns: minmax(220px, 260px) minmax(280px, 1fr);
    height: 100%;
    min-height: 0;
    box-sizing: border-box;
    background: var(--fab-surface);
    color: var(--fab-text);
  }

  .crafting-view-grid.has-pane {
    grid-template-columns: minmax(220px, 260px) minmax(260px, 1fr) minmax(320px, 1.2fr);
  }

  .crafting-view-column {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .crafting-view-column-left {
    grid-area: 1 / 1;
    overflow-y: auto;
    border-right: 1px solid var(--fab-border);
    background: var(--fab-bg-1);
  }

  /* Each region names its cell, because the notice shares the page's and would otherwise push
     the next region down a row. */
  .crafting-view-page {
    grid-area: 1 / 2;
    padding: var(--fab-space-4);
  }

  /* The pager bleeds through the page's padding to the column rule, the window's bottom edge and
     the pane's rule; with no bar rendered, the padding stands. */
  .crafting-view-page :global(.crafting-browser-pagination:has(> .fabricate-pagination)) {
    margin: 0 calc(-1 * var(--fab-space-4)) calc(-1 * var(--fab-space-4));
  }

  .crafting-view-pane {
    grid-area: 1 / 3;
    border-left: 1px solid var(--fab-border);
    background: var(--fab-surface-soft);
    overflow: hidden;
  }

  /* Over the page column's foot. The grid gives every child a cell, so this shares the page's. */
  .crafting-view-notice {
    grid-area: 1 / 2;
    align-self: end;
    z-index: 1;
    min-width: 0;
    pointer-events: none;
  }

  .crafting-view-bar,
  .crafting-view-scrim {
    display: none;
  }

  /* At the supported 1024px window floor this container's content box is roughly 938px wide, so
     the shared 960px boundary is deliberately reachable. One pane shows: the page and the details
     share one cell, and the hidden one keeps its box so its scroll position survives. */
  @container fabricate-crafting (max-width: 960px) {
    .crafting-view-grid,
    .crafting-view-grid.has-pane {
      grid-template-columns: minmax(0, 1fr);
    }

    .crafting-view-page,
    .crafting-view-pane,
    .crafting-view-notice {
      grid-area: 1 / 1;
    }

    .crafting-view-grid.has-pane .crafting-view-page {
      visibility: hidden;
    }

    .crafting-view-pane {
      border-left: 0;
    }

    .crafting-view-bar {
      display: flex;
      padding-bottom: var(--fab-space-3);
    }

    .crafting-view-column-left {
      position: absolute;
      inset-block: 0;
      inset-inline-start: 0;
      z-index: 2;
      width: min(280px, 85%);
      visibility: hidden;
    }

    .crafting-view-grid.is-drawer-open .crafting-view-column-left {
      visibility: visible;
    }

    .crafting-view-scrim {
      display: block;
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 1;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: var(--fab-overlay-dark-78);
      cursor: default;
    }
  }
</style>
