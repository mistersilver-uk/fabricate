<!-- Svelte 5 runes mode -->
<!--
  ComponentSourcesBar is the Crafting tab's right-slot content in the shared
  ActorSelectTopBar. It shows the actors whose inventories the listing pulls
  ingredients from (services.craftingSources.sources) as a row of focusable avatar
  buttons, plus an add/edit picker listing every owned actor to toggle.

  A11y: each avatar is a <button> with an always-present aria-label (the actor
  name); the visible name reveals on :hover AND :focus-visible; removal uses a
  visible + keyboard "×" (shown on hover/focus) and right-click as an additive
  shortcut. The required (non-removable) crafting actor renders with a lock badge,
  aria-disabled, and an "always included" aria suffix, and exposes no "×".

  The picker is the shared `SetPicker` in its `choose` form, the session control
  `openspec/specs/design-system/spec.md` exempts from staging and bounding: it commits on choose,
  one `store.toggle` per choice, because the inventory view and the open recipe's rail and pool
  re-derive from the selection live. The portrait row above and the dashed `+` trigger stay this
  file's own markup; the panel, its search, its count and its Avatar rows are the primitive's.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import Avatar from '../../components/Avatar.svelte';
  import SetPicker from '../../components/SetPicker.svelte';

  let { services = null } = $props();

  const store = $derived(services?.craftingSources ?? null);
  const sources = $derived(store?.sources ?? []);
  const available = $derived(store?.available ?? []);
  const selectedSourceIds = $derived(store?.selectedSourceIds ?? []);

  // The owned actors, in the picker's own option shape: `img` draws the row's square `Avatar`, and
  // an actor with none falls back to its initials inside it.
  const sourceOptions = $derived(
    available.map((actor) => ({ id: actor.id, label: actor.name, img: actor.img }))
  );

  function hasImg(actor) {
    return typeof actor?.img === 'string' && actor.img.trim() !== '';
  }

  function ariaLabelFor(source) {
    return source.removable === false
      ? `${source.name} — ${localize('FABRICATE.App.Crafting.Sources.AlwaysIncluded')}`
      : source.name;
  }

  function removeSource(id, event) {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    store?.remove(id);
  }

  // Right-click a removable avatar as an additive removal shortcut.
  function onAvatarContext(source, event) {
    if (source.removable === false) return;
    event.preventDefault();
    store?.remove(source.id);
  }

  // Commit on choose: the one id a choice moved, straight to `store.toggle`.
  function toggleSource(next, { added, removed }) {
    store?.toggle(added[0] ?? removed[0]);
  }
</script>

<div class="crafting-sources-bar" data-crafting-sources>
  <span class="crafting-sources-label">{localize('FABRICATE.App.Crafting.Sources.Label')}</span>

  <div
    class="crafting-sources-avatars"
    role="group"
    aria-label={localize('FABRICATE.App.Crafting.Sources.Label')}
  >
    {#each sources as source (source.id)}
      <span
        class="crafting-source"
        data-source-id={source.id}
        data-source-removable={source.removable === false ? 'false' : 'true'}
      >
        <button
          type="button"
          class="crafting-source-avatar"
          class:is-required={source.removable === false}
          aria-label={ariaLabelFor(source)}
          aria-disabled={source.removable === false ? 'true' : null}
          title={source.name}
          oncontextmenu={(event) => onAvatarContext(source, event)}
        >
          <!-- The shared `Avatar`. `shape` is not optional: the component defaults to `round`,
               which draws a 999px person mark, and this well draws a rounded square. `alt=""`
               because the button's own `aria-label` already carries the actor's name, so alt
               text would announce it twice. `name` is what makes the no-artwork state initials
               rather than a glyph. The button draws no edge of its own, because that would
               render two concentric hairlines, and the required actor's accent ring is an
               inset `outline` that paints over this tile's own border rather than beside it. -->
          <Avatar
            art={hasImg(source) ? source.img : ''}
            name={source.name}
            alt=""
            shape="square"
            size={32}
          />
          {#if source.removable === false}
            <span class="crafting-source-lock" aria-hidden="true">
              <i class="fas fa-lock"></i>
            </span>
          {/if}
        </button>
        {#if source.removable !== false}
          <button
            type="button"
            class="crafting-source-remove"
            data-source-remove={source.id}
            aria-label={localize('FABRICATE.App.Crafting.Sources.Remove', { name: source.name })}
            title={localize('FABRICATE.App.Crafting.Sources.Remove', { name: source.name })}
            onclick={(event) => removeSource(source.id, event)}
          >
            <i class="fas fa-xmark" aria-hidden="true"></i>
          </button>
        {/if}
      </span>
    {/each}

    <SetPicker
      commit="choose"
      options={sourceOptions}
      value={selectedSourceIds}
      ariaLabel={localize('FABRICATE.App.Crafting.Sources.Edit')}
      searchLabel={localize('FABRICATE.App.Crafting.Sources.SearchCharacters')}
      emptyLabel={localize('FABRICATE.App.Crafting.Sources.Empty')}
      onChange={toggleSource}
    >
      <!-- The dashed `+` well is a 34px control beside the 32px portraits, so it is this
           file's own button; `aria-label` and `title` come before the spread, which omits
           undefined keys. -->
      {#snippet trigger({ attributes })}
        <button
          class="crafting-sources-add"
          data-crafting-sources-add
          aria-label={localize('FABRICATE.App.Crafting.Sources.Edit')}
          title={localize('FABRICATE.App.Crafting.Sources.Edit')}
          {...attributes}
        >
          <i class="fas fa-plus" aria-hidden="true"></i>
        </button>
      {/snippet}
    </SetPicker>
  </div>
</div>

<style>
  .crafting-sources-bar {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .crafting-sources-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--fab-text-muted);
    white-space: nowrap;
  }

  .crafting-sources-avatars {
    display: flex;
    align-items: center;
    gap: var(--fab-space-chip);
    min-width: 0;
  }

  .crafting-source {
    position: relative;
    display: inline-flex;
    align-items: center;
  }

  /* The portrait dims on hover/focus so the centered remove "×" reads clearly over it.
     The name is exposed via the avatar's title tooltip + aria-label, not an inline
     label that would reflow the row.

     It dims the button, not the image. The `<img>` is inside `Avatar`, and a caller's scoped
     block cannot reach a child component's element at all, so the dim sits on the button that wraps it,
     which this file owns. It is scoped to the removable row by its own published hook rather than
     applied to every source: the required actor renders no "×" to reveal, and dimming it would
     be a hover state for a control that is not there. Everything the filter covers is the tile
     itself; the "×" is a sibling of this button, so it stays at full brightness over it. */
  .crafting-source[data-source-removable='true']:hover .crafting-source-avatar,
  .crafting-source[data-source-removable='true']:focus-within .crafting-source-avatar {
    filter: brightness(0.5);
  }

  /* The button is a hit target, not a tile. The nested `Avatar` draws a 1px `var(--fab-border)`
     edge of its own that cannot be turned off, so a button edge as well would render two
     concentric hairlines where the design draws one. The edge, the ground and the corner are
     the tile's; `border-radius` is here only to match the tile's own 9px, so no sliver of
     button shows outside its corner. The box matches the tile's 32px, so the button and the
     portrait it wraps are one box. */
  .crafting-source-avatar {
    box-sizing: border-box;
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    /* ratchet-exempt(design-system): an actor portrait, the portrait ladder's 32 single mark, not a control */
    height: 32px;
    /* ratchet-exempt(design-system): an actor portrait, the portrait ladder's 32 single mark, not a control */
    min-height: 32px;
    padding: 0;
    border: 0;
    border-radius: 9px;
    background: transparent;
    color: var(--fab-text-muted);
    cursor: pointer;
  }

  /* An `outline` at a NEGATIVE offset, which paints exactly over the tile's own 1px border
     rather than beside it — so the required actor still reads as one accent ring and the
     portrait still measures 32px. */
  .crafting-source-avatar.is-required {
    outline: 1px solid var(--fab-accent);
    outline-offset: -1px;
    cursor: default;
  }

  /* The row draws the focus ring, because the button is inside a filter.

     The dim above is `filter: brightness(0.5)` on the button. A CSS `filter` renders its
     element as a group and dims everything the group paints, the outline included: the accent
     ring measures 10.17:1 over `--fab-surface` and 2.84:1 at half brightness, under the 3:1
     SC 1.4.11 floor a focus indicator owes. This is the only keyboard affordance on the row.

     The wrapper is outside the filter, so its ring paints at full brightness over the
     undimmed row. `:has()` is what lets it draw on the child's state, and both elements are in
     this template, so the compiler keeps the rule (`ShoppingList.svelte` records the boundary
     it would prune across). The corner matches the tile's own 9px so the ring traces the
     portrait rather than a square around it.

     `:not(:focus-visible)` on the filter is not used: it would kill the dim at exactly the
     moment the "×" becomes keyboard-reachable, which is the moment the dim exists for. */
  .crafting-source:has(.crafting-source-avatar:focus-visible) {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
    border-radius: 9px;
  }

  /* SUPPRESSED, not deleted. Without this the button still matches
     `.fabricate button:focus-visible` in `styles/fabricate.css`, which paints the same accent
     ring on the same element — inside the same filter — and the dimmed ring comes straight
     back beside the wrapper's. Scoped, the compiler appends `.svelte-<hash>` to the selector,
     so this is (0,3,0) — two classes and a pseudo-class — against that rule's (0,2,1), which
     is the same shape and the same figure `ShoppingList.svelte` already records for
     `.crafting-shopping-entry-main:focus-visible`. It wins on LAYER either way, and that is the
     load-bearing half: `styles/fabricate.css` ships in `@layer modules` and a scoped block is
     emitted unlayered, which beats a layered rule whatever the specificity.
     `.crafting-shopping-entry-main:focus-visible` in `ShoppingList.svelte` is the same
     pattern for the same reason. */
  .crafting-source-avatar:focus-visible {
    outline: none;
  }

  .crafting-source-lock {
    position: absolute;
    right: -4px;
    bottom: -4px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    border-radius: 999px;
    background: var(--fab-accent);
    color: var(--fab-on-accent, var(--fab-surface));
    font-size: 8px;
  }

  /* The remove control is a centered overlay covering the avatar; on hover/focus a
     "×" appears over the (dimmed) image. Hidden otherwise so the row stays calm.
     Foundry's global `button` rule pins height/min-height to --button-size, which
     overconstrains an inset-0 absolute box (the used `bottom` is discarded), leaving
     a short overlay pinned to the top and the "×" above centre; height:auto +
     min-height:0 hand sizing back to `inset`. */
  .crafting-source-remove {
    box-sizing: border-box;
    position: absolute;
    inset: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: auto;
    min-height: 0;
    padding: 0;
    border: none;
    /* ratchet-exempt(design-system): the remove overlay covering a 32 portrait tile, drawn at the tile's 9 so no corner of the portrait shows past it */
    border-radius: 9px;
    background: var(--fab-overlay-dark-24);
    color: var(--fab-text);
    font-size: 15px;
    opacity: 0;
    cursor: pointer;
  }

  .crafting-source:hover .crafting-source-remove,
  .crafting-source:focus-within .crafting-source-remove,
  .crafting-source-remove:focus-visible {
    opacity: 1;
  }

  .crafting-source-remove:focus-visible {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
  }

  .crafting-sources-add {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    min-height: 34px;
    padding: 0;
    border: 1px dashed var(--fab-border);
    border-radius: 9px;
    background: transparent;
    color: var(--fab-text-muted);
    cursor: pointer;
  }

  .crafting-sources-add:hover {
    background: var(--fab-surface-raised);
    color: var(--fab-text);
  }

  .crafting-sources-add:focus-visible {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
  }
</style>
