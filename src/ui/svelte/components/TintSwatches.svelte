<!--
  A single-choice strip of tint swatches (the library's `<TintSwatches>`): a radio group whose
  radios are Fabricate's `--fab-tag-*` tints, which `TintPicker`'s `inline` layout and the
  published seam draw. Its `button` form is one square showing the chosen tint that opens the same
  swatches as a panel.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | a tint key | `''` | The checked swatch, matched exactly; any other value checks none. |
  | `tints` | tint keys | all ten | The swatches, in its order, once each; `offeredTintKeys` drops an unknown key. |
  | `labels` | `{ [tint]: string }` | `undefined` | Final display text naming a swatch; a blank or missing one is Fabricate's own name. |
  | `ariaLabel` | string | `''` | The group's name, final display text; required by contract. |
  | `form` | `'strip'` \| `'button'` | `'strip'` | `'button'` draws one square button, named `ariaLabel`, a comma and the chosen tint's name, that opens `tints` as a panel of square tiles; any other value draws the strip. |
  | `noneLabel` / `noneChecked` | string / boolean | `''` / `false` | A leading No-colour radio's name, drawn only beside `onClear`, and whether it is checked. |

  Callbacks:
  - `onChange(token)` — a swatch that is not checked is chosen by a press, Space, Enter or an arrow key; in the button form, a tile of the panel is chosen by a press or Enter and the panel closes.
  - `onClear()` — the No-colour radio is chosen the same way.

  Invariants:
  - One Tab stop, the checked radio or else the first; an arrow, Home or End moves focus and
    chooses, Left and Right swapped under `direction: rtl` (`published-tint-swatches-rendered`).
  - The checked mark is the fill's inset ring, never the focus outline (`tint-picker-ring-contrast`).
  - The button form needs no manager window: its panel is clamped to the nearest scroller the
    Fabricate window states, else to the window, and opens in a dialog or a popout.
-->
<script>
  import { getContext } from 'svelte';

  import { localizeWith } from '../../../utils/localizeWithFallback.js';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import {
    managerColorTokenLabel,
    measureTintPanel,
    offeredTintKeys,
    tintSwatchStyle,
  } from '../util/managerColorTokens.js';
  import SearchablePopover from './SearchablePopover.svelte';

  const localize = getContext(APP_LOCALIZER);

  let {
    value = '',
    tints = undefined,
    labels = undefined,
    form = 'strip',
    ariaLabel = '',
    noneLabel = '',
    noneChecked = false,
    onChange = () => {},
    onClear = null,
  } = $props();

  const named = (text) => typeof text === 'string' && text.trim() !== '';
  const swatches = $derived(
    offeredTintKeys(tints).map((token) => ({
      token,
      label: named(labels?.[token]) ? labels[token] : managerColorTokenLabel(token, localize),
    }))
  );
  const UNSET_SWATCH = '--manager-color-swatch: var(--fab-border-strong)';
  const isButton = $derived(form === 'button');
  const chosen = $derived(swatches.find(({ token }) => token === value));
  const buttonName = $derived(chosen ? `${ariaLabel}, ${chosen.label}` : ariaLabel);
  const panelOptions = $derived(
    swatches.map(({ token, label }) => ({
      id: token,
      label,
      data: { 'data-manager-color-token': token },
    }))
  );
  const searchText = localizeWith(
    localize,
    'FABRICATE.Common.TintPicker.Search',
    undefined,
    'Search colours'
  );
  const countTemplate = localizeWith(
    localize,
    'FABRICATE.Common.TintPicker.Count',
    undefined,
    '{matched} of {total}'
  );
  const noMatchesText = localizeWith(
    localize,
    'FABRICATE.Common.TintPicker.NoMatches',
    undefined,
    'No colours match.'
  );
  const showNone = $derived(named(noneLabel) && typeof onClear === 'function');
  const noneIsChecked = $derived(noneChecked === true);
  // Index 0 is the No-colour radio while it is drawn.
  const offset = $derived(showNone ? 1 : 0);
  const checkedIndex = $derived.by(() => {
    if (showNone && noneIsChecked) return 0;
    const index = swatches.findIndex(({ token }) => token === value);
    return index < 0 ? -1 : index + offset;
  });
  const tabStop = $derived(Math.max(checkedIndex, 0));

  // `null` is the No-colour radio, which only the strip draws.
  function choose(token) {
    if (token === null) {
      if (!noneIsChecked) onClear();
      return;
    }
    if (token !== value) onChange(token);
  }

  const tokenAt = (index) => (index < offset ? null : swatches[index - offset].token);

  const STEPS = Object.freeze({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 });

  function targetIndex(event, index, count) {
    if (event.key === 'Home') return 0;
    if (event.key === 'End') return count - 1;
    const step = STEPS[event.key];
    if (!step) return -1;
    const sideways = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    const flip = sideways && getComputedStyle(event.currentTarget).direction === 'rtl';
    return (index + (flip ? -step : step) + count) % count;
  }

  /** Moves focus for an arrow, Home or End on radio `index`, answering the radio it moved to or -1. */
  function moveFocus(event, index) {
    if (event.altKey || event.ctrlKey || event.metaKey) return -1;
    const radios = event.currentTarget.parentElement?.querySelectorAll('[role="radio"]') ?? [];
    const next = targetIndex(event, index, radios.length);
    if (next < 0) return -1;
    event.preventDefault();
    radios[next]?.focus();
    return next;
  }
</script>

{#if isButton}
  <SearchablePopover
    as="grid"
    columns={4}
    squareTiles
    keyHints
    showFilteredCount
    options={panelOptions}
    {value}
    onSelect={choose}
    panelLabel={ariaLabel}
    searchLabel={searchText}
    searchPlaceholder={searchText}
    filteredCountTemplate={countTemplate}
    noMatchesHint={noMatchesText}
    popoverClass="fabricate-color-picker-popover manager-color-picker-popover"
    measureListMetrics={measureTintPanel}
  >
    {#snippet trigger({ attributes })}
      <button
        type="button"
        class="fabricate-tint-button"
        data-tint-button
        aria-label={buttonName || undefined}
        title={buttonName || undefined}
        data-keyboard-focus="true"
        {...attributes}
      >
        <span
          class="fabricate-tint-swatch-fill"
          aria-hidden="true"
          style={chosen ? tintSwatchStyle(chosen.token, '') : UNSET_SWATCH}
        ></span>
      </button>
    {/snippet}
    {#snippet option(preset)}
      <span class="manager-color-swatch" aria-hidden="true" style={tintSwatchStyle(preset.id, '')}
      ></span>
    {/snippet}
  </SearchablePopover>
{:else}
  <div class="fabricate-tint-swatches" role="radiogroup" aria-label={ariaLabel || undefined}>
    {#if showNone}
      <button
        type="button"
        role="radio"
        class={`fabricate-tint-swatch is-none${noneIsChecked ? ' is-selected' : ''}`}
        aria-checked={noneIsChecked ? 'true' : 'false'}
        aria-label={noneLabel || undefined}
        title={noneLabel}
        tabindex={tabStop === 0 ? 0 : -1}
        data-manager-color-none
        data-keyboard-focus="true"
        onclick={() => choose(null)}
        onkeydown={(event) => {
          const next = moveFocus(event, 0);
          if (next >= 0) choose(tokenAt(next));
        }}
      >
        <span class="fabricate-tint-swatch-fill" aria-hidden="true"
          ><i class="fas fa-slash"></i></span
        >
      </button>
    {/if}
    {#each swatches as swatch, i (swatch.token)}
      {@const index = i + (showNone ? 1 : 0)}
      <button
        type="button"
        role="radio"
        class={`fabricate-tint-swatch${swatch.token === value ? ' is-selected' : ''}`}
        aria-checked={swatch.token === value ? 'true' : 'false'}
        aria-label={swatch.label}
        title={swatch.label}
        tabindex={tabStop === index ? 0 : -1}
        data-manager-color-token={swatch.token}
        data-keyboard-focus="true"
        onclick={() => choose(swatch.token)}
        onkeydown={(event) => {
          const next = moveFocus(event, index);
          if (next >= 0) choose(tokenAt(next));
        }}
      >
        <span
          class="fabricate-tint-swatch-fill"
          aria-hidden="true"
          style={tintSwatchStyle(swatch.token, '')}
        ></span>
      </button>
    {/each}
  </div>
{/if}

<style>
  .fabricate-tint-swatches {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(44px, 1fr));
    gap: var(--fab-space-chip);
    width: 100%;
  }

  /* Foundry core sets `transition: 0.5s`, a height and a shadow on every `button`; a highlight
     appears in the frame its state changes. */
  .fabricate-tint-swatch {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    height: 28px;
    min-height: 28px;
    margin: 0;
    padding: var(--fab-space-2xs);
    border: 1px solid var(--fab-border);
    border-radius: 7px;
    background: transparent;
    position: relative;
    box-shadow: none;
    cursor: pointer;
    transition: none;
  }

  /* Hover is the outset 2px accent ring 1px clear of the 1px edge (`inset` is read from the padding
     box), drawn as a border so the focus ring stays the only outline a published swatch states. */
  .fabricate-tint-swatch:hover::after {
    content: '';
    position: absolute;
    inset: -4px;
    border: 2px solid var(--fab-accent);
    border-radius: 11px;
    pointer-events: none;
  }

  /* The picker's inset cursor, inside the hover ring, so a swatch shows both at once. */
  .fabricate-tint-swatch:focus-visible {
    outline: 2px solid var(--fab-accent);
    outline-offset: -2px;
  }

  /* The button form: a 38px square, as tall as the field beside it, whose fill is the chosen tint. */
  .fabricate-tint-button {
    display: inline-flex;
    box-sizing: border-box;
    flex: none;
    width: 38px;
    height: 38px;
    min-width: 38px;
    min-height: 38px;
    margin: 0;
    padding: var(--fab-space-2xs);
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    background: var(--fab-overlay-light-06);
    box-shadow: none;
    cursor: pointer;
    transition: none;
  }

  .fabricate-tint-button:hover {
    border-color: var(--fab-accent);
  }

  .fabricate-tint-swatch-fill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    border-radius: 6px;
    color: var(--fab-biome-icon-foreground);
    background: var(--manager-color-swatch, var(--fab-tag-sage));
  }

  .fabricate-tint-swatch.is-none .fabricate-tint-swatch-fill {
    color: var(--fab-text-secondary);
    background: var(--fab-bg-3);
    font-size: 0.6rem;
  }

  /* A two-tone ring: the dark inset ring reads on a light tint, the outer text-ink ring, drawn in
     the cell's 2px of padding, reads on the ground, so one of the two clears 3:1 on any tint. */
  .fabricate-tint-swatch.is-selected .fabricate-tint-swatch-fill {
    box-shadow:
      inset 0 0 0 2px var(--fab-biome-icon-foreground),
      0 0 0 2px var(--fab-text);
  }

  .fabricate-tint-swatch.is-none.is-selected .fabricate-tint-swatch-fill {
    box-shadow: inset 0 0 0 2px var(--fab-text);
  }

  /* A tint is the value itself, so its fill and ring keep their colours; the checked edge is
     the system highlight. */
  @media (forced-colors: active) {
    .fabricate-tint-swatch-fill {
      forced-color-adjust: none;
    }

    .fabricate-tint-button {
      border-color: buttontext;
    }

    .fabricate-tint-button:hover {
      border-color: highlight;
    }

    .fabricate-tint-swatch.is-selected {
      border-color: highlight;
    }
  }
</style>
