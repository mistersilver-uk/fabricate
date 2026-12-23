<!--
  The manager's inline two-step destructive control: the first press arms it and the second
  confirms. It is a caller of `Button` at `role="danger"`, and its confirm row's confirm is at
  `role="primary"` in `accent` tone; `services.confirmDialog` owns the heavyweight cases.

  Given a `keepLabel`, the armed face is an inline confirm row instead of one button: an optional
  `consequence` sentence, an optional `field`, a ghost keep control and the confirm, all at the 28
  rung. The caller sets the row in its card or well: it draws no ground of its own. The caller drives `armed` and removes nothing: `onDisarm` reports Escape, the keep control
  and focus leaving the row, and `onConfirm` the confirm. A control with no `keepLabel` draws
  exactly as before, and `tone`, `consequence` and `field` are read only by the row.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `token` | `<action>:<documentId>` | `''` | The arm token, keyed on the target document id and never a row index, because a surface that re-projects its rows turns an index into a misfire on another record. |
  | `armed` | boolean | `false` | Whether this control holds the owner's single armed token; mutual exclusion is the owner's invariant. Only `true` arms it. |
  | `idleLabel` / `armedLabel` / `busyLabel` / `idleIcon` / `armedIcon` / `busyIcon` | localized strings / Font Awesome classes | `''` / trash, triangle-exclamation, spinner | Copy and glyph per face; `idleIcon=""` drops the idle glyph only, and no caller may suppress the armed glyph. An empty `armedIcon` draws the warning triangle, except on an `accent` row's confirm, which draws a check, because a warning glyph on a non-destructive confirm misreads it. |
  | `idleAriaLabel` / `armedAriaLabel` / `ariaDescribedBy` | consequence sentences / element id | `''` | Each sentence contains its face's visible label (WCAG 2.5.3 Label in Name), and the busy face's name is `busyLabel`; `ariaDescribedBy` is omitted rather than emitted empty. The single button only, except that the row falls back to `armedAriaLabel` for its group name when it has no `consequence`. |
  | `disabled` | boolean | `false` | Native on the single button, and refuses arming and confirming; the row's confirm is `Button`'s `unavailable` face instead, which stays focusable and swallows the press, and the row can still be put away. Disabling a focused button fires blur in Chromium and Firefox, which disarms an armed control and leaves the keyboard on `document.body`; happy-dom fires no such blur. |
  | `busy` | boolean | `false` | The caller's own in-flight flag, never derived from `armed`. It is `Button`'s `busy`: `aria-busy` and `aria-disabled` and never `disabled`, so the control keeps focus and refuses the press. |
  | `showTitle` | boolean | `true` | The single button only: whether the face's consequence sentence, or its visible label when it has none, is also a hover `title`. |
  | `size` | `''` \| `'38'` \| `'28'` | `''` | `Button`'s rung: `'38'` stands it among the page header's 38px actions, `'28'` is the compact rung (the confirm row always draws it), and anything else draws 34. |
  | `tone` | `'danger'` \| `'accent'` | `'danger'` | The row's confirm colour, and nothing else's: `danger` is `Button` `role="danger"` and `accent` is `role="primary"`, for an ending that is not destructive. Any other value reads `danger`; the single button is always `danger`. |
  | `keepLabel` | string | `''` | The words of the keep control. Stating it draws the armed face as the confirm row; empty keeps the single button. |
  | `consequence` | string | `''` | The row's visible sentence, which names the group; without it the group takes `armedAriaLabel` as its `aria-label`, and with neither it is a plain element with no `role`. Drawn only in the row. |

  Snippets:
  - `field` — one control drawn before the keep control in the row, such as a duration; a panel it
    opens counts as inside the row. Drawn only in the row.

  Callbacks:
  - `onArm(token)` / `onDisarm(token)` / `onConfirm(token)` — `onDisarm` reports only the local
    Escape and blur disarms, and in the row the keep control and focus leaving it, which includes
    focus moving from inside a `field` panel to the page; every other disarm is the owner's.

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
  - Focus can leave from inside a panel opened from `field`, which sits outside the row, so while
    the row is drawn a capture `focusin` on the document disarms it for a target that is not inside.
    One focus move reports once: the row's own `focusout` and that `focusin` share a task flag.
  - A row put away with focus inside it returns focus to the idle face.
  - A press inside the row never disarms it, so a browser that leaves a pressed button unfocused
    does not — pinned by `tests/components/armed-danger-button-row-mounted.test.js`.
-->
<script>
  import { untrack } from 'svelte';

  import { heldBy, overlaysOpenedFrom } from '../util/overlayHost.js';
  import Button from './Button.svelte';

  const ARMED_ICON = 'fas fa-triangle-exclamation';
  const CHECK_ICON = 'fas fa-check';

  let {
    token = '',
    armed = false,
    idleLabel = '',
    armedLabel = '',
    idleIcon = 'fas fa-trash',
    armedIcon = '',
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
  let reported = false;
  let wasRow = false;
  let restoreFocus = false;

  const inFlight = $derived(busy === true);
  const isArmed = $derived(armed === true);

  function faceOf(busyFace, armedFace, idleFace) {
    if (busy === true) return busyFace;
    if (isArmed) return armedFace;
    return idleFace;
  }

  const label = $derived(faceOf(busyLabel, armedLabel, idleLabel));
  const icon = $derived(faceOf(busyIcon, armedIcon || ARMED_ICON, idleIcon));
  const rowIcon = $derived(
    faceOf(busyIcon, armedIcon || (confirmRole === 'primary' ? CHECK_ICON : ARMED_ICON), idleIcon)
  );
  const faceSentence = $derived(faceOf(busyLabel, armedAriaLabel, idleAriaLabel));
  const isInert = $derived(disabled === true || inFlight);
  const rung = $derived(['38', '28'].includes(String(size ?? '')) ? String(size) : '');
  const asRow = $derived(keepLabel !== '' && isArmed);
  const confirmRole = $derived(tone === 'accent' ? 'primary' : 'danger');
  // The sentence names the row; without one `armedAriaLabel` does, and with neither it is no group.
  const groupName = $derived(consequence || armedAriaLabel);

  $effect(() => {
    if (asRow && element) untrack(() => element.focus());
  });

  // Focus inside the row when it is put away goes back to the idle face, which takes its place.
  $effect.pre(() => {
    if (!asRow && wasRow) {
      restoreFocus = row?.contains(row.ownerDocument.activeElement) === true;
    }
    wasRow = asRow;
  });

  $effect(() => {
    if (asRow || !restoreFocus || !element) return;
    restoreFocus = false;
    untrack(() => element.focus());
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

  // The row replaces the pressed button, and the browser blurs a focused button as it is removed:
  // that blur is the press arming the row, not focus leaving it.
  function handleBlur() {
    if (inFlight || asRow) return;
    if (isArmed) onDisarm(token);
  }

  const inside = (node) =>
    heldBy(row, node) || overlaysOpenedFrom(row).some((overlay) => heldBy(overlay, node));

  function pressConfirm() {
    onConfirm(token);
  }

  function keep() {
    onDisarm(token);
  }

  function handleRowKeydown(event) {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || inFlight) return;
    event.preventDefault();
    event.stopPropagation();
    onDisarm(token);
  }

  // One focus move is a `focusout` and a `focusin` in one task: the first reports, the rest wait.
  function handleRowFocusout(event) {
    if (reported || inFlight || pressing) return;
    const next = event.relatedTarget;
    if (next ? inside(next) : overlaysOpenedFrom(row).length > 0) return;
    reported = true;
    setTimeout(() => {
      reported = false;
    }, 0);
    onDisarm(token);
  }

  // The document's capture `focusin` reports a move as the row's `focusout` does, to the node it lands on.
  function handleDocumentFocusin(event) {
    handleRowFocusout({ relatedTarget: event.target });
  }

  // A panel opened from `field` is outside the row, so focus leaving it never reaches the row's
  // own `focusout`; the document hears every focus move while the row is drawn.
  function watchDocumentFocus(node) {
    const doc = node.ownerDocument;
    doc.addEventListener('focusin', handleDocumentFocusin, true);
    return { destroy: () => doc.removeEventListener('focusin', handleDocumentFocusin, true) };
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
  <div
    bind:this={row}
    class="fab-armed-row"
    use:watchDocumentFocus
    role={groupName ? 'group' : undefined}
    aria-labelledby={consequence ? consequenceId : undefined}
    aria-label={consequence ? undefined : groupName || undefined}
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
      <span class="fab-armed-row-pair">
        <Button role="ghost" size="28" disabled={inFlight} onclick={keep}>{keepLabel}</Button>
        <Button
          role={confirmRole}
          size="28"
          icon={rowIcon}
          busy={inFlight}
          unavailable={disabled === true}
          bind:element
          aria-describedby={ariaDescribedBy || undefined}
          onclick={pressConfirm}>{label}</Button
        >
      </span>
    </div>
  </div>
{:else}
  <Button
    role="danger"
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

  /* The field drops to its own line before the keep control and the confirm part. */
  .fab-armed-row-controls {
    display: flex;
    flex: 0 1 auto;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--fab-space-2);
    min-width: 0;
    margin-inline-start: auto;
  }

  /* One line while the row can hold both; under that they stack inside it. */
  .fab-armed-row-pair {
    display: inline-flex;
    flex: 0 1 auto;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    min-width: 0;
    gap: var(--fab-space-2);
  }

  .fab-armed-row-field {
    display: inline-flex;
    align-items: center;
    min-width: 0;
  }
</style>
