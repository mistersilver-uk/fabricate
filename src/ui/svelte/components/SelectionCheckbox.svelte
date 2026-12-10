<!--
  The manager's ONE selection control: a square custom box with a checked, unchecked and
  indeterminate state, at the sizes its host row needs. A host-supplied `<input type="checkbox">`
  wearing Foundry's default control chrome is a SECOND selection design, not a cheaper version.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `checked` / `indeterminate` / `disabled` | booleans | `false` | The three input states. `indeterminate` is a DOM PROPERTY, not an attribute, so it is applied through an effect rather than markup — written in markup it would do nothing at all, silently. |
  | `density` | `'compact'` \| `'default'` \| `'comfortable'` | `'default'` | 16px, 20px and 22px border-box squares, all at radius 6. Each box is declared, never derived: a scale that multiplied one number would make the shipped 16px box a function of the new ones. An unrecognised value falls back rather than emitting an unstyled class. |
  | `decorative` | boolean | `false` | Only `true` draws the box alone, `aria-hidden` and with no input, for a host element that already carries the checked state itself: a multi-select picker row announces it with `aria-selected`, a companion's pressable row with `aria-pressed`, and an input inside that row would nest one control in another. `wrapper`, `label`, `ariaLabel`, `disabled`, `onChange` and the rest spread do nothing in this form. |
  | `tone` | `'default'` \| `'success'` | `'default'` | `success` fills a ticked box that is not mixed with the success family, for a done row; any other value draws the accent. The tick, not the colour, carries the state. |
  | `wrapper` | `'label'` \| `'contents'` | `'label'` | `label` renders a `<label>` around the input and box, for a host whose action group would otherwise leave the visible box with no label association and no click target. `contents` renders the two as bare siblings, for a host whose OWN root is a `<label>` — nesting labels is invalid HTML and an ambiguous click target. |
  | `ariaLabel` / `element` | already-localized string / bindable | `''` / `null` | The accessible name — this is an import-free leaf — and the real input, exposed so a host can manage focus, since it is visually hidden and cannot be reached by query without reaching through this component's internals. |
  | `label` | snippet | `undefined` | Visible text drawn after the box inside the `label` wrapper, wrapping beside it, which names the input; `contents` and `decorative` ignore it. |
  | `onChange(checked)` | function | no-op | The state a press asks for; the input keeps showing `checked` until the caller passes the new one. |

  Rest spread:
  - `{...rest}` lands on the INPUT, because the input is what a caller clicks and what a test drives.

  Invariants:
  - IT MUST NOT RENDER A `<button>`: the Foundry smoke walk reaches a row's Edit action through
    `.manager-component-row button` selectors, and a selection control matching them would start
    intercepting those clicks.
  - THE INDETERMINATE GLYPH IS A MINUS, mirroring the tri-state page box: "some of these", not "none
    of these". A box that is BOTH checked and indeterminate reads as indeterminate, which is what
    the DOM property does too.
  - Under forced colours an unticked box draws no glyph and a ticked or mixed one fills with
    Highlight — pinned by `tests/components/selection-checkbox-rendered.test.js`.
-->
<script>
  let {
    checked = false,
    indeterminate = false,
    disabled = false,
    density = 'default',
    wrapper = 'label',
    decorative = false,
    tone = 'default',
    ariaLabel = '',
    label = undefined,
    onChange = () => {},
    input = $bindable(null),
    ...rest
  } = $props();

  const DENSITY_CLASSES = Object.freeze({
    compact: 'is-sm',
    default: 'is-md',
    comfortable: 'is-lg',
  });
  const sizeClass = $derived(
    Object.hasOwn(DENSITY_CLASSES, density) ? DENSITY_CLASSES[density] : 'is-md'
  );

  const mixed = $derived(indeterminate === true);
  const glyph = $derived(mixed ? 'fas fa-minus' : 'fas fa-check');
  const done = $derived(tone === 'success' && Boolean(checked) && !mixed);

  $effect(() => {
    if (input) input.indeterminate = mixed;
  });

  /** Reports the asked-for state and puts the input back on the props until they change. */
  function report(event) {
    const control = event.currentTarget;
    const next = control.checked;
    control.checked = checked;
    control.indeterminate = mixed;
    onChange(next);
  }
</script>

{#snippet control()}
  <input
    bind:this={input}
    class="fab-selection-input"
    type="checkbox"
    {checked}
    {disabled}
    aria-label={ariaLabel || undefined}
    onchange={report}
    {...rest}
  />
  {@render box()}
{/snippet}

{#snippet box()}
  <span
    class="fab-selection-check {sizeClass}"
    class:is-checked={checked}
    class:is-indeterminate={mixed}
    class:is-success={done}
    aria-hidden="true"><i class={glyph}></i></span
  >
{/snippet}

{#if decorative === true}
  {@render box()}
{:else if wrapper === 'contents'}
  {@render control()}
{:else}
  <label class="fab-selection-checkbox" class:is-disabled={disabled} class:has-label={label}
    >{@render control()}{#if label}<span class="fab-selection-label">{@render label()}</span
      >{/if}</label
  >
{/if}

<style>
  .fab-selection-checkbox {
    box-sizing: border-box;
    position: relative;
    display: inline-flex;
    align-items: center;
    flex: 0 0 auto;
    cursor: pointer;
  }

  /* The 24px pointer target (WCAG 2.2 §2.5.8) around a 16-22px box: an invisible inset on the label,
     so the box and its neighbours do not move. */
  .fab-selection-checkbox::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    width: max(100%, 24px);
    height: max(100%, 24px);
    transform: translate(-50%, -50%);
  }

  .fab-selection-checkbox.is-disabled {
    cursor: not-allowed;
  }

  .fab-selection-input {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    opacity: 0;
  }

  .fab-selection-input::before,
  .fab-selection-input::after {
    display: none;
  }

  .fab-selection-check {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
    border: 1px solid var(--fab-control-outline);
    color: transparent;
  }

  .fab-selection-check.is-sm {
    width: 16px;
    height: 16px;
    border-radius: 6px;
    font-size: 8px;
  }

  .fab-selection-check.is-md {
    width: 20px;
    height: 20px;
    border-radius: 6px;
    background: var(--fab-bg-0);
    background-clip: padding-box;
    font-size: 10px;
  }

  .fab-selection-check.is-lg {
    width: 22px;
    height: 22px;
    border-radius: 6px;
    background: var(--fab-bg-0);
    background-clip: padding-box;
    font-size: 10px;
  }

  .fab-selection-check.is-checked {
    border-color: var(--fab-accent);
    background: var(--fab-accent);
    color: var(--fab-on-accent);
  }

  .fab-selection-check.is-sm.is-checked {
    color: var(--fab-on-accent);
  }

  .fab-selection-check.is-checked.is-success {
    border-color: var(--fab-success-strong);
    background: var(--fab-success);
    color: var(--fab-on-success);
  }

  .fab-selection-check.is-indeterminate {
    border-color: var(--fab-accent);
    background: var(--fab-accent-soft);
    color: var(--fab-accent);
  }

  /* A compact box that is `checked` and mixed keeps the mixed ink, which reads on the soft fill:
     `.is-sm.is-checked`'s on-accent ink is for the solid fill and outranks the rule above, so this
     restates the mixed ink one class heavier, `.is-success` excepted. */
  .fab-selection-check.is-sm.is-indeterminate:not(.is-success) {
    color: var(--fab-accent);
  }

  .fab-selection-checkbox:has(.fab-selection-input:focus-visible) .fab-selection-check {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
  }

  /* The labelled form: a 16px line, the box centred on the first, which the larger boxes reach by
     padding the label down; a quieter edge raises under the pointer, and a disabled box dims. */
  .fab-selection-checkbox.has-label {
    align-items: flex-start;
    gap: var(--fab-space-2);
    max-width: 100%;
  }

  .fab-selection-label {
    min-width: 0;
    color: var(--fab-text-secondary);
    font-size: 0.72rem;
    font-weight: 500;
    line-height: 16px;
    overflow-wrap: break-word;
  }

  .fab-selection-checkbox:has(> .is-md) .fab-selection-label {
    padding-block-start: var(--fab-space-2xs);
  }

  .fab-selection-checkbox:has(> .is-lg) .fab-selection-label {
    padding-block-start: var(--fab-space-2xs);
    line-height: 18px;
  }

  .fab-selection-checkbox:not(.is-disabled):hover
    .fab-selection-check:not(.is-checked, .is-indeterminate) {
    /* ratchet-exempt(design-system): hover lifts the unchecked edge from the control outline's subtle ink to the next ink rung */
    border-color: var(--fab-text-muted);
  }

  .fab-selection-checkbox.is-disabled .fab-selection-check {
    opacity: 0.5;
  }

  .fab-selection-checkbox.is-disabled .fab-selection-label {
    color: var(--fab-text-muted);
  }

  /* Forced colours: the reader's system colours paint the box, so a clear tick would show as ink.
     An unticked box hides its glyph, and a ticked or mixed one takes Highlight, written one class
     above the size and state rules it replaces; the glyph opts out of the forced backplate, which
     would paint it as a block. The ring keeps the forced CanvasText, and a disabled box GrayText,
     undimmed, keyed on the input so every form with one takes it. */
  @media (forced-colors: active) {
    .fab-selection-check > i {
      forced-color-adjust: none;
    }

    .fab-selection-check:not(.is-checked, .is-indeterminate) > i {
      visibility: hidden;
    }

    .fab-selection-check:is(.is-sm, .is-md, .is-lg):is(.is-checked, .is-indeterminate) {
      border-color: highlight;
      background-color: highlight;
    }

    .fab-selection-check:is(.is-checked, .is-indeterminate) > i {
      color: highlighttext;
    }

    .fab-selection-input:disabled + .fab-selection-check {
      border-color: graytext;
      opacity: 1;
    }

    .fab-selection-input:disabled
      + .fab-selection-check:is(.is-sm, .is-md, .is-lg):is(.is-checked, .is-indeterminate) {
      background-color: graytext;
    }

    .fab-selection-input:disabled + .fab-selection-check:is(.is-checked, .is-indeterminate) > i {
      color: canvas;
    }

    .fab-selection-checkbox.is-disabled .fab-selection-label {
      color: graytext;
    }
  }
</style>
