<!--
  The manager's inline two-step destructive control: the first press arms it and the second
  confirms. It is a caller of `Button` at `role="danger"`; `services.confirmDialog` owns the
  heavyweight cases.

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
  | `size` | `''` \| `'38'` | `''` | `Button`'s rung: `'38'` stands it among the page header's 38px actions, and anything else draws 34. |

  Callbacks:
  - `onArm(token)` / `onDisarm(token)` / `onConfirm(token)` — `onDisarm` reports only the local
    Escape and blur disarms; every other disarm is the owner's.

  Exports:
  - `focus()` — puts the keyboard back on the control when the caller's native `disabled`
    dropped it to the document body.

  Invariants:
  - The glyph swaps with the label, so the armed face survives greyscale.
  - `faceOf` reads `busy` first, and Escape and blur disarm only while armed and not busy, so a
    blur during the write cannot clear the owner's token — pinned by
    `tests/components/bulk-delete-card-mounted.test.js`.
  - The busy face carries `data-busy` and never `is-armed` — pinned by
    `tests/components/armed-danger-button-mounted.test.js`.
-->
<script>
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
    onArm = () => {},
    onDisarm = () => {},
    onConfirm = () => {},
  } = $props();

  let element = $state(null);

  const inFlight = $derived(busy === true);
  const isArmed = $derived(armed === true);

  function faceOf(busyFace, armedFace, idleFace) {
    if (busy === true) return busyFace;
    if (isArmed) return armedFace;
    return idleFace;
  }

  const label = $derived(faceOf(busyLabel, armedLabel, idleLabel));
  const icon = $derived(faceOf(busyIcon, armedIcon || ARMED_ICON, idleIcon));
  const consequence = $derived(faceOf(busyLabel, armedAriaLabel, idleAriaLabel));
  const isInert = $derived(disabled === true || inFlight);
  const atRung38 = $derived(String(size ?? '') === '38');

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

  export function focus() {
    element?.focus?.();
  }
</script>

<Button
  role="danger"
  size={atRung38 ? '38' : ''}
  {icon}
  busy={inFlight}
  disabled={disabled === true}
  class={isArmed && !inFlight ? 'is-armed' : ''}
  bind:element
  data-armed={isArmed ? 'true' : 'false'}
  data-busy={inFlight ? 'true' : 'false'}
  data-arm-token={token}
  ariaLabel={consequence}
  aria-describedby={ariaDescribedBy || undefined}
  title={showTitle ? consequence || label : undefined}
  onclick={handleClick}
  onkeydown={handleKeydown}
  onblur={handleBlur}><span>{label}</span></Button
>
