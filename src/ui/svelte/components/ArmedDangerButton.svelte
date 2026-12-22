<!--
  The manager's inline two-step destructive control: the first press arms it and the second
  confirms. It is a caller of `Button` at `role="danger"`, or at `role="primary"` in `accent` tone;
  `services.confirmDialog` owns the heavyweight cases.

  Given a `keepLabel`, the armed face is an inline confirm row instead of one button: an optional
  `consequence` sentence, an optional `field`, a ghost keep control and the confirm, all at the 28
  rung. The caller drives `armed` and removes nothing: `onDisarm` reports Escape, the keep control
  and focus leaving the row, and `onConfirm` the confirm. A control with no `keepLabel` draws
  exactly as before.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `token` | `<action>:<documentId>` | `''` | The arm token, keyed on the target document id and never a row index, because a surface that re-projects its rows turns an index into a misfire on another record. |
  | `armed` | boolean | `false` | Whether this control holds the owner's single armed token; mutual exclusion is the owner's invariant. Only `true` arms it. |
  | `idleLabel` / `armedLabel` / `busyLabel` / `idleIcon` / `armedIcon` / `busyIcon` | localized strings / Font Awesome classes | `''` / trash, triangle-exclamation, spinner | Copy and glyph per face; `idleIcon=""` drops the idle glyph only, and no caller may suppress the armed glyph. |
  | `idleAriaLabel` / `armedAriaLabel` / `ariaDescribedBy` | consequence sentences / element id | `''` | Each sentence contains its face's visible label (WCAG 2.5.3 Label in Name), and the busy face's name is `busyLabel`; `ariaDescribedBy` is omitted rather than emitted empty. |
  | `disabled` | boolean | `false` | Native, and refuses arming and confirming. Disabling a focused button fires blur in Chromium and Firefox, which disarms an armed control and leaves the keyboard on `document.body`; happy-dom fires no such blur. |
  | `busy` | boolean | `false` | The caller's own in-flight flag, never derived from `armed`. It is `Button`'s `busy`: `aria-busy` and `aria-disabled` and never `disabled`, so the control keeps focus and refuses the press. |
  | `showTitle` | boolean | `true` | Whether the face's consequence sentence, or its visible label when it has none, is also a hover `title`. |
  | `size` | `''` \| `'38'` \| `'28'` | `''` | `Button`'s rung: `'38'` stands it among the page header's 38px actions, `'28'` is the compact rung (the confirm row always draws it), and anything else draws 34. |
  | `tone` | `'danger'` \| `'accent'` | `'danger'` | The confirm's colour: `danger` is `Button` `role="danger"` and `accent` is `role="primary"`, for an ending that is not destructive. Any other value reads `danger`. |
  | `keepLabel` | string | `''` | The words of the keep control. Stating it draws the armed face as the confirm row; empty keeps the single button. |
  | `consequence` | string | `''` | The row's visible sentence, naming the row, which a caller states beside the controls it describes. Drawn only in the row. |

  Snippets:
  - `field` — one control drawn before the keep control in the row, such as a duration; a panel it
    opens counts as inside the row. Drawn only in the row.

  Callbacks:
  - `onArm(token)` / `onDisarm(token)` / `onConfirm(token)` — `onDisarm` reports only the local
    Escape and blur disarms, and in the row the keep control; every other disarm is the owner's.

  Exports:
  - `focus()` — puts the keyboard back on the control (the row's confirm) when the caller's native
    `disabled` dropped it to the document body.

  Invariants:
  - The glyph swaps with the label, so the armed face survives greyscale.
  - `faceOf` reads `busy` first, and Escape and blur disarm only while armed and not busy, so a
    blur during the write cannot clear the owner's token — pinned by
    `tests/components/bulk-delete-card-mounted.test.js`.
  - The busy face carries `data-busy` and never `is-armed` — pinned by
    `tests/components/armed-danger-button-mounted.test.js`.
  - In the row, focus moves to the confirm when it arms, and the row keeps the single-button
    contract: busy refuses the press and every disarm, and `disabled` is the confirm's
    `unavailable` face, never native, which would drop focus and disarm the row.
  - Inside the row means its own nodes and every overlay opened from them (`overlaysOpenedFrom`).
    An Escape an overlay consumes is `defaultPrevented` or stopped before the row hears it.
  - A press inside the row never disarms it, so a browser that leaves a pressed button unfocused
    does not — pinned by `tests/components/armed-danger-button-row-mounted.test.js`.
-->
<script>
  import { untrack } from 'svelte';

  import { heldBy, overlaysOpenedFrom } from '../util/overlayHost.js';
  import Button from './Button.svelte';

  const ARMED_ICON = 'fas fa-triangle-exclamation';

  let {
    token = '',
    armed = false,
    idleLabel = '',
    armedLabel = '',
    idleIcon = 'fas fa-trash',
    armedIcon = ARMED_ICON,
    idleAriaLabel = '',
    armedAriaLabel = '',
    ariaDescribedBy = '',
    disabled = false,
    busy = false,
    busyLabel = '',
    busyIcon = 'fas fa-spinner fa-spin',
    showTitle = true,
    size = '',
    tone = 'danger',
    keepLabel = '',
    consequence = '',
    field = undefined,
    onArm = () => {},
    onDisarm = () => {},
    onConfirm = () => {},
  } = $props();

  const consequenceId = $props.id();

  let element = $state(null);
  let row = $state(null);
  let pressing = false;

  const inFlight = $derived(busy === true);
  const isArmed = $derived(armed === true);

  function faceOf(busyFace, armedFace, idleFace) {
    if (busy === true) return busyFace;
    if (isArmed) return armedFace;
    return idleFace;
  }

  const label = $derived(faceOf(busyLabel, armedLabel, idleLabel));
  const icon = $derived(faceOf(busyIcon, armedIcon || ARMED_ICON, idleIcon));
  const faceSentence = $derived(faceOf(busyLabel, armedAriaLabel, idleAriaLabel));
  const isInert = $derived(disabled === true || inFlight);
  const rung = $derived(['38', '28'].includes(String(size ?? '')) ? String(size) : '');
  const asRow = $derived(keepLabel !== '' && isArmed);
  const confirmRole = $derived(tone === 'accent' ? 'primary' : 'danger');

  $effect(() => {
    if (asRow && element) untrack(() => element.focus());
  });

  function handleClick() {
    if (isInert) return;
    if (isArmed) {
      onConfirm(token);
      return;
    }
    onArm(token);
  }

  function handleKeydown(event) {
    if (event.key !== 'Escape' || !isArmed || inFlight) return;
    event.preventDefault();
    event.stopPropagation();
    onDisarm(token);
  }

  function handleBlur() {
    if (inFlight) return;
    if (isArmed) onDisarm(token);
  }

  const inside = (node) =>
    heldBy(row, node) || overlaysOpenedFrom(row).some((overlay) => heldBy(overlay, node));

  function pressConfirm() {
    onConfirm(token);
  }

  function keep() {
    if (!inFlight) onDisarm(token);
  }

  function handleRowKeydown(event) {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || inFlight) return;
    event.preventDefault();
    event.stopPropagation();
    onDisarm(token);
  }

  function handleRowFocusout(event) {
    if (inFlight || pressing) return;
    const next = event.relatedTarget;
    if (next ? inside(next) : overlaysOpenedFrom(row).length > 0) return;
    onDisarm(token);
  }

  function markPress() {
    pressing = true;
    setTimeout(() => {
      pressing = false;
    }, 0);
  }

  export function focus() {
    element?.focus?.();
  }
</script>

{#if asRow}
  <!-- The group only listens for the keys and focus moves that bubble out of the controls it holds. -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    bind:this={row}
    class="fab-armed-row"
    role="group"
    aria-labelledby={consequence ? consequenceId : undefined}
    data-tone={tone === 'accent' ? 'accent' : 'danger'}
    data-arm-token={token}
    onkeydown={handleRowKeydown}
    onfocusout={handleRowFocusout}
    onpointerdown={markPress}
  >
    {#if consequence}<span id={consequenceId} class="fab-armed-row-consequence">{consequence}</span
      >{/if}
    <div class="fab-armed-row-controls">
      {#if field}<span class="fab-armed-row-field">{@render field()}</span>{/if}
      <Button role="ghost" size="28" disabled={inFlight} onclick={keep}>{keepLabel}</Button>
      <Button
        role={confirmRole}
        size="28"
        {icon}
        busy={inFlight}
        unavailable={disabled === true}
        bind:element
        aria-describedby={ariaDescribedBy || undefined}
        onclick={pressConfirm}>{label}</Button
      >
    </div>
  </div>
{:else}
  <Button
    role={confirmRole}
    size={rung}
    {icon}
    busy={inFlight}
    disabled={disabled === true}
    class={isArmed && !inFlight ? 'is-armed' : ''}
    bind:element
    data-armed={isArmed ? 'true' : 'false'}
    data-busy={inFlight ? 'true' : 'false'}
    data-arm-token={token}
    ariaLabel={faceSentence}
    aria-describedby={ariaDescribedBy || undefined}
    title={showTitle ? faceSentence || label : undefined}
    onclick={handleClick}
    onkeydown={handleKeydown}
    onblur={handleBlur}><span>{label}</span></Button
  >
{/if}

<style>
  .fab-armed-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-1) var(--fab-space-2);
    min-width: 0;
    font-family: inherit;
  }

  .fab-armed-row-consequence {
    flex: 1 1 12rem;
    min-width: 0;
    color: var(--fab-text-muted);
    font-size: 10.5px;
    line-height: 1.5;
  }

  .fab-armed-row-controls {
    display: flex;
    flex: 0 0 auto;
    flex-wrap: nowrap;
    align-items: center;
    gap: var(--fab-space-1);
    margin-inline-start: auto;
  }

  .fab-armed-row-field {
    display: inline-flex;
    align-items: center;
    min-width: 0;
  }
</style>
