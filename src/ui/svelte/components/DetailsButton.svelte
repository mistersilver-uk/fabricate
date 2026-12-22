<!-- Svelte 5 runes mode -->
<!--
  The unstyled button that makes one row's whole identity open its details. It draws nothing of its
  own: the caller's art, name and amount keep the layout they had, so a row that gains this control
  keeps its geometry.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `label` | already-localized string | `''` | The accessible name: the row's visible name, its state and the verb that opens it. |
  | `stretch` | boolean | `false` | Extends the press target over the nearest positioned ancestor, so a row or chip with no other control opens on a press anywhere in it; the caller makes that ancestor `position: relative`. |
  | `onclick` | function | `undefined` | Called with the click event; the caller opens its modal from it. |
  | `children` | snippet | `undefined` | The row's identity. |
  | `class` | class string | `''` | An extra class, appended to the button's own. |

  Invariants:
  - It renders a real `<button>`, so it is never placed inside another one.
  - It declares `data-keyboard-focus="true"`, so Foundry's `KeyboardManager#hasFocus` holds while it
    has focus, and the module's focus ring draws on `:focus-visible`.
  - `{...rest}` lands on the button, after `class`, for a test or screenshot hook.
-->
<script>
  let {
    label = '',
    stretch = false,
    onclick = undefined,
    children = undefined,
    class: extraClass = '',
    ...rest
  } = $props();
</script>

<button
  type="button"
  class={['fab-details-button', stretch && 'is-stretched', extraClass]}
  aria-label={label || undefined}
  data-keyboard-focus="true"
  {onclick}
  {...rest}
>
  {@render children?.()}
</button>

<style>
  /* Foundry core's `button` rule fixes a height and width, centres and clips its content and
     forbids wrapping; each is released here so the row's own identity keeps its geometry. */
  .fab-details-button {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: flex-start;
    gap: var(--fab-space-2);
    width: auto;
    height: auto;
    min-width: 0;
    max-width: 100%;
    margin: 0;
    padding: 0;
    overflow: visible;
    border: 0;
    border-radius: inherit;
    background: none;
    box-shadow: none;
    color: inherit;
    font: inherit;
    line-height: inherit;
    white-space: inherit;
    text-align: start;
    cursor: pointer;
  }

  /* A stretched button's target is its row, so only an inline one keeps the 24px floor. */
  .fab-details-button:not(.is-stretched) {
    min-height: 24px;
  }

  .fab-details-button.is-stretched::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }

  /* Hover raises the press target's ground, the row's for a stretched one; nothing moves. */
  .fab-details-button:not(.is-stretched):hover,
  .fab-details-button.is-stretched:hover::after {
    background: var(--fab-surface-raised);
  }
</style>
