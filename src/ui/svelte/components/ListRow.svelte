<!-- ListRow: the dense read-only row and its selectable form. The caller
     supplies entitled display strings. With no form prop the dense output is unchanged; `onOpen`
     makes the content one native button, `openProps` alone an inert div, and `trailing` and
     `aside` sit beside it. `inset="row"` gives the dense selectable form the dense row's inset,
     and `detailAlign="end"` holds the detail at the trailing edge. `wholeDetail` (unpublished) keeps
     an untruncated detail's longest word whole, within half the row. `bodyBasis="fill"`
     gives a form's body `flex: 1 1 0`, so text under the name wraps inside it and the trailing
     figures keep the first flex line. `class` and a rest spread land on the root;
     `data-list-row` wins. One root holds every form; `aside` has one render tag, `leading`, `badges`
     and `meta` sit in `content`, which one of three exclusive branches renders, and `trailing` has
     a wrapped tag and a bare one, so the published seam can fill each.
     `markSize` is a rung of Medallion's art ladder, drawn by a literal tag each; `0` draws no mark,
     no leading wrapper and no gap, so the name starts at the row's edge, though a busy row still
     shows its spinner and `leading` still wins.
     `selectionMark="bar"` adds a 3px start bar to a `selected` row, for a single-select list only;
     the default `'none'` draws none. A mark without its tile is a glyph in `leading`.
     Without `onOpen`, `selected` draws the face alone; `current` and `busy` write their ARIA on the
     button, else on the root, and `busy` swaps the mark or `leading` for a spinner.
     `chevron` (with `onOpen`, unpublished) ends the open button with a hidden chevron, a mark and not a
     control, so a press on it opens the row.
     `ariaLabel` names the open button in place of its content, which keeps the visible `name`;
     blank, `openProps['aria-label']` stands. `tooltip` is the open button's plain-text tooltip, opened on hover and on keyboard focus, and it
     keeps the button's description while Foundry's tooltip rewrites it.
     `asideControls` lifts the aside's own controls, and the whole box of a radiogroup, above the
     open control, so a click between two radios presses neither while the rest of the aside still
     opens the row; unpublished. `frame="none"` (dense only, published) drops the
     row's own border, radius and fill, for rows a caller frames as one list; `flush` drops the
     side inset too, for rows that line up with a card's heading. -->
<script>
  import { getContext } from 'svelte';

  import { APP_TOOLTIPS } from '../util/appLocalizer.js';
  import { createFocusTooltip } from '../util/focusTooltip.svelte.js';
  import Medallion from './Medallion.svelte';

  const MARK_SIZES = new Set([22, 26, 28, 30, 34, 38]);
  const CURRENT_TOKENS = new Map([
    [true, 'true'],
    ['step', 'step'],
  ]);
  const SPINNER = 'fas fa-spinner fa-spin';
  // The control's own attributes: an `openProps` key naming one, or any click handler, is
  // dropped, so the row's win.
  const OWNED_KEYS = new Set([
    'type',
    'role',
    'tabindex',
    'aria-pressed',
    'disabled',
    'data-keyboard-focus',
    'onclick',
    'class',
    'aria-describedby',
    'aria-current',
    'aria-busy',
    'aria-disabled',
  ]);

  let {
    name = '',
    art = '',
    icon = 'fas fa-box',
    tint = '',
    quantity = null,
    detail = '',
    tone = 'neutral',
    muted = false,
    truncateName = false,
    density = 'dense',
    layout = 'row',
    markSize = 22,
    inset = 'form',
    detailAlign = 'start',
    wholeDetail = false,
    bodyBasis = 'auto',
    selected = undefined,
    current = undefined,
    busy = false,
    disabled = false,
    onOpen = null,
    chevron = false,
    openProps = null,
    tooltip = '',
    ariaLabel = '',
    asideControls = false,
    frame = 'box',
    selectionMark = 'none',
    nameClass = '',
    leading = null,
    badges = null,
    meta = null,
    children = null,
    aside = null,
    trailing = null,
    class: extraClass = '',
    ...rest
  } = $props();

  const uid = $props.id();
  const isDefault = $derived(density === 'default');
  const isCard = $derived(layout === 'card');
  const shaped = $derived(
    Boolean(openProps || leading || badges || meta || children || aside) || isDefault || isCard
  );
  // `onOpen` is only tested here, so the published callback gate admits it.
  const form = $derived(shaped || Boolean(onOpen));
  const rowClass = $derived([
    'fabricate-list-row',
    extraClass,
    {
      'is-positive': tone === 'positive',
      'is-muted': muted,
      'is-truncated': truncateName,
      'is-form': form,
      'is-default': isDefault,
      'is-card': isCard,
      'is-row-inset': inset === 'row' && form && !isDefault && !isCard,
      'is-detail-end': detailAlign === 'end',
      'is-whole-detail': wholeDetail === true,
      'is-body-fill': bodyBasis === 'fill' && form,
      'is-danger': tone === 'danger',
      'is-accent': tone === 'accent',
      'is-selected-face': selected === true && !onOpen,
      'is-busy': Boolean(busy),
      'is-frameless': (frame === 'none' || frame === 'flush') && !isDefault && !isCard,
      'is-flush': frame === 'flush' && !isDefault && !isCard,
      'is-aside-controls': asideControls === true && Boolean(aside),
      'is-selection-bar': selectionMark === 'bar' && selected === true,
    },
  ]);
  const markless = $derived(markSize === 0 && !busy);
  const mark = $derived(MARK_SIZES.has(markSize) ? markSize : 22);
  const describedBy = $derived(
    [
      meta && `${uid}-meta`,
      children && `${uid}-children`,
      aside && `${uid}-aside`,
      openProps?.['aria-describedby'],
    ]
      .filter(Boolean)
      .join(' ') || undefined
  );
  const passed = $derived(
    Object.fromEntries(
      Object.entries(openProps ?? {}).filter(
        ([key]) => !OWNED_KEYS.has(key) && !/^onclick/i.test(key)
      )
    )
  );
  const labelled = $derived(
    typeof ariaLabel === 'string' && ariaLabel.trim() ? ariaLabel : undefined
  );
  const pressed = $derived(selected == null ? undefined : String(selected === true));
  const currentToken = $derived(CURRENT_TOKENS.get(current));
  const busyToken = $derived(busy ? 'true' : undefined);
  const markArt = $derived(busy ? '' : art);
  const markIcon = $derived(busy ? SPINNER : icon);
  const markTint = $derived(busy ? '' : tint);

  $effect(() => {
    if (MARK_SIZES.has(markSize) || markSize === 0) return;
    console.warn(
      `Fabricate | ListRow: \`markSize\` must be one of ${[...MARK_SIZES].join(', ')}; got ` +
        `${JSON.stringify(markSize)}. Drew the 22px mark.`
    );
  });

  const tooltips = getContext(APP_TOOLTIPS);
  let openElement = $state(null);
  const tooltipText = $derived(typeof tooltip === 'string' ? tooltip : '');
  const tip = createFocusTooltip(tooltips, {
    current: () => ({
      text: tooltipText,
      off: disabled,
      cssClass: openProps?.['data-tooltip-class'],
    }),
    rest: () => openElement,
  });

  $effect(() => {
    if (tooltipText && openElement && describedBy) {
      return tooltips?.holdDescribedBy?.(openElement, () => describedBy);
    }
  });

  function open(event) {
    tip.close();
    if (!disabled && !busy) onOpen?.(event);
  }

  function closeOnEscape(event) {
    if (event.key === 'Escape') tip.close();
  }
</script>

{#snippet content(form)}
  {#if leading && !busy}<span class="fabricate-list-row-leading">{@render leading()}</span>
  {:else if markless}
    <!-- `markSize` 0 draws no mark, and no wrapper, so the body starts at the row's edge. -->
  {:else if mark === 38}<Medallion art={markArt} icon={markIcon} tint={markTint} alt="" size={38} />
  {:else if mark === 34}<Medallion art={markArt} icon={markIcon} tint={markTint} alt="" size={34} />
  {:else if mark === 30}<Medallion art={markArt} icon={markIcon} tint={markTint} alt="" size={30} />
  {:else if mark === 28}<Medallion art={markArt} icon={markIcon} tint={markTint} alt="" size={28} />
  {:else if mark === 26}<Medallion art={markArt} icon={markIcon} tint={markTint} alt="" size={26} />
  {:else}<Medallion art={markArt} icon={markIcon} tint={markTint} alt="" size={22} />{/if}
  {#if form}
    <span class="fabricate-list-row-body">
      <span class="fabricate-list-row-head">
        <span class={['fabricate-list-row-name', nameClass]} title={name}>{name}</span>
        {#if badges}<span class="fabricate-list-row-badges">{@render badges()}</span>{/if}
      </span>
      {#if meta}<span class="fabricate-list-row-meta" id={`${uid}-meta`}>{@render meta()}</span
        >{/if}
      {#if children}<span class="fabricate-list-row-children" id={`${uid}-children`}
          >{@render children()}</span
        >{/if}
    </span>
  {:else}
    <span class={['fabricate-list-row-name', nameClass]} title={name}>{name}</span>
  {/if}
  {#if detail}<span class="fabricate-list-row-detail" title={truncateName ? detail : undefined}
      >{detail}</span
    >{/if}
  {#if quantity != null}<span class="fabricate-list-row-quantity">{quantity}</span>{/if}
{/snippet}

<div
  class={rowClass}
  aria-current={onOpen ? undefined : currentToken}
  aria-busy={onOpen ? undefined : busyToken}
  {...rest}
  data-list-row={isDefault ? 'default' : 'dense'}
>
  {#if onOpen}
    <button
      bind:this={openElement}
      {...passed}
      class={['fabricate-list-row-open', openProps?.class]}
      aria-describedby={describedBy}
      data-tooltip-text={tooltipText || passed['data-tooltip-text']}
      aria-label={labelled || passed['aria-label']}
      type="button"
      aria-pressed={pressed}
      aria-current={currentToken}
      aria-busy={busyToken}
      aria-disabled={busy && !disabled ? 'true' : undefined}
      {disabled}
      data-keyboard-focus="true"
      onfocus={(event) => {
        passed.onfocus?.(event);
        tip.open(event);
      }}
      onblur={(event) => {
        passed.onblur?.(event);
        tip.close();
      }}
      onkeydown={(event) => {
        passed.onkeydown?.(event);
        closeOnEscape(event);
      }}
      onclick={open}
      >{@render content(true)}{#if chevron === true}<i
          class="fas fa-chevron-right fabricate-list-row-chevron"
          aria-hidden="true"
          data-list-row-chevron=""
        ></i>{/if}</button
    >
  {:else if openProps}
    <div
      {...passed}
      class={['fabricate-list-row-open', openProps.class]}
      aria-describedby={describedBy}
    >
      {@render content(form)}
    </div>
  {:else}
    {@render content(form)}
  {/if}
  {#if trailing && form}<span class="fabricate-list-row-trailing">{@render trailing()}</span>
  {:else if trailing}{@render trailing()}{/if}
  {#if aside}<div class="fabricate-list-row-aside" id={`${uid}-aside`}>
      {@render aside()}
    </div>{/if}
</div>
