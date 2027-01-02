<!--
  THE BAR THAT REPORTS WHAT JUST HAPPENED, OR WHAT IS WRONG RIGHT NOW. `library.html` states the
  routing rule: a CALLOUT is documentation — always true, stays put — while a NOTICE is state. The
  specimen states this component's API in full and it is followed VERBATIM. Its one import is the
  shared focus tooltip.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `tone` | `'danger'` \| `'warning'` \| `'info'` \| `'success'` \| `'accent'` | `'danger'` | Changes the edge, the fill, the glyph's ink and the title's ink, NEVER the geometry or type scale. An unknown tone falls back to `danger`, the unmodified specimen. |
  | `title` / `detail` / `icon` | already-localized strings / Font Awesome classes | `''` | The sentence that names what happened, the optional second line saying what to do next, and a leading glyph whose per-tone default is used when unset. |
  | `action` | `{ label, icon?, onClick?, description?, ariaLabel?, disabled?, disabledReason? }` | `null` | Rendered as one button when its `label` is a string with non-blank text and there is a function to call, its own `onClick` or else `onAction`; an already-localized `description` becomes the button's accessible description, and `icon` (Font Awesome classes) a hidden leading glyph. A non-blank `ariaLabel` is the button's whole accessible name and MUST contain the visible `label` (WCAG 2.5.3). Only `disabled: true` makes it unavailable, as `Button`'s `unavailable` does: `aria-disabled` and `is-unavailable`, never `disabled`, so it keeps focus and its place in the tab order, a press calls nothing, and a non-blank `disabledReason` is described to assistive tech and drawn as the tooltip, on hover and on keyboard focus. An update that flips the state keeps the same button, so focus held on it stays. |
  | `secondAction` | `{ label, onClick?, description?, ariaLabel?, disabled?, disabledReason? }` | `null` | A second button of the same shape, drawn under the same rule with `onSecondAction`, BEFORE the action so the action keeps the trailing edge and takes the primary success face as the main act; with both drawn they are held in one group, which wraps as one and between themselves. |
  | `dismissable` / `dismissLabel` / `blocking` | boolean / string / boolean | `false` / `''` / `false` | An opt-in dismiss control and its accessible name, where dismissal is this component's own state, final for the mount, and the notice leaves the DOM; and `role="alert"` when `blocking`, `role="status"` with `aria-live="polite"` otherwise. |
  | `assertive` | `true` | `false` | The published `role="alert"`: only `true` at the `danger` tone, read once at mount, so an update never swaps the role of a live node. |

  Callbacks:
  - `onAction(event)` — called on each press of the action button when `action.onClick` is not a
    function, which wins when both are. The published seam passes it, because a function inside
    `action` is refused there.
  - `onSecondAction(event)` — the same for the second action's button.
  - `onDismiss()` — called once, with no argument, when the dismiss control is pressed: after
    `dismissed` is set and before the flush, so the control still holds focus and the caller can
    move it before the notice leaves the DOM. Optional, because an internal caller dismisses with
    none.

  Rest spread:
  - `{...rest}` lands on the root, written after `class`, and exists for test and screenshot hooks.
    One shipped caller carries two — its own name and the state it is reporting — and a wrapper
    invented to hold the second would be layout minted for a hook. A value is written as passed,
    per the `data-*` spelling rule in `openspec/specs/design-system/spec.md`.

  Invariants:
  - `dismissLabel` IS REQUIRED OF ANY CALLER THAT PASSES `dismissable`, because the control's only
    visible content is a glyph. It is nevertheless declared with an empty-string default and a
    guarded binding, the shape `IconButton.svelte` uses, for the empty-`aria-label` reason
    `openspec/specs/design-system/spec.md` states; every button this component emits also carries
    `data-keyboard-focus="true"`, per the same spec.
  - THE ROLE IS WHAT ANNOUNCES, NOT `aria-live` ALONE, because both shipped callers INSERT this
    component together with its text — again the same spec's rule. The PAGE-LEVEL arbitration the
    design system requires belongs to a shared region that has not shipped; this prop does not claim
    it.
  - It takes no `class` and no `style`; a caller that needs layout keeps its own wrapper, and a
    hook is not layout. `align-items: flex-start` is declared explicitly, because the specimen declares no
    `align-items` and renders top-aligned only through its glyph's fixed box and top margin.
    A notice with no `detail` and no `evidence` that names an action label or is dismissable takes
    `is-single-line` instead: `align-items: center` with the glyph's top margin dropped, so a
    one-line title and its glyph centre on those controls rather than riding the top of the row
    they set. A title-only notice with no control keeps the top alignment, so a wrapped title
    keeps its glyph on its first line.
  - `.fab-notice-hidden` restates the module's visually hidden set, because a companion's ancestor
    is not `.fabricate` — its clip, and the absence of `.visually-hidden`, are pinned by
    `tests/components/notice-mounted.test.js`.
  - `.fab-notice-button` restates the module's focus pair and three declarations an ApplicationV1
    host's `.app button` rule would otherwise set, for the same reason; the pair is held equal to
    the module ring by `tests/published-component-controls.test.js`.

  Thirteen recorded deviations from the specimen's stated API: `action.description`, for
  an action whose effect its verb alone does not state; the `accent` tone, whose title and glyph
  take `--fab-accent-text` because the accent itself measures 4.48:1 in `ironblood-forge`, under AA;
  `font-variant-numeric: tabular-nums` on the detail; `icon`, load-bearing because two shipped states
  resolve to the same tone; the rest spread, whose hooks carry no behaviour; the body's 12rem
  basis capped at its text, which wraps the action beneath it in a narrow host;
  `onAction`, a top-level callback beside `action.onClick`; the action button's default role at
  every tone, where the danger specimen draws the danger role; and `onDismiss`, because a
  dismissal that removes a focused control without telling the caller breaks the "Fabricate
  moves no focus" contract. The tenth is `assertive`, the eleventh `is-single-line`, the
  twelfth `secondAction`, for a decision a reader settles in one of two ways where it is reported, and
  the thirteenth `action.icon`, for an action whose verb a shared glyph also marks elsewhere.
-->
<script>
  import { getContext, untrack } from 'svelte';

  import { createFocusTooltip } from '../util/focusTooltip.svelte.js';

  let {
    tone = 'danger',
    title = '',
    detail = '',
    icon = '',
    action = null,
    onAction = undefined,
    secondAction = null,
    onSecondAction = undefined,
    onDismiss = undefined,
    dismissable = false,
    dismissLabel = '',
    blocking = false,
    assertive = false,
    evidence = null,
    ...rest
  } = $props();

  const TONES = new Set(['danger', 'warning', 'info', 'success', 'accent']);

  const DEFAULT_ICONS = {
    danger: 'fas fa-triangle-exclamation',
    warning: 'fas fa-triangle-exclamation',
    info: 'fas fa-circle-info',
    success: 'fas fa-circle-check',
    accent: 'fas fa-circle-info',
  };

  const resolvedTone = $derived(TONES.has(tone) ? tone : 'danger');
  const resolvedIcon = $derived(icon || DEFAULT_ICONS[resolvedTone]);

  const alerting = untrack(() => assertive === true && resolvedTone === 'danger');
  const interrupts = $derived(blocking || alerting);

  let dismissed = $state(false);

  const uid = $props.id();
  const descriptionId = `${uid}-action-description`;

  const isLabel = (value) => typeof value === 'string' && value.trim() !== '';

  /** What a press calls: `onClick` when it is a function, else `fallback` when it is one. */
  const pressOf = (onClick, fallback) =>
    [onClick, fallback].find((candidate) => typeof candidate === 'function');

  const labelled = $derived(isLabel(action?.label) || isLabel(secondAction?.label));
  const secondId = `${uid}-second-description`;
  const reasonId = `${uid}-action-reason`;
  const secondReasonId = `${uid}-second-reason`;

  /** `member` is unavailable only for the literal `true`. */
  const off = (member) => member?.disabled === true;
  /** The reason an unavailable `member` states, else `''`: stated alone it describes nothing. */
  const reasonOf = (member) =>
    off(member) && isLabel(member.disabledReason) ? member.disabledReason : '';
  const describedOf = (member, ...ids) => {
    const [described, reasoned] = ids;
    return (
      [member?.description ? described : '', reasonOf(member) ? reasoned : '']
        .filter(Boolean)
        .join(' ') || undefined
    );
  };

  // The `APP_TOOLTIPS` facade, by its registry key (`util/appLocalizer.js`).
  const tooltips = getContext(Symbol.for('fabricate.appTooltips'));
  const nodes = $state({ first: undefined, second: undefined });
  const tip = createFocusTooltip(tooltips, {
    current: (key) => ({ text: reasonOf(key === 'first' ? action : secondAction), off: false }),
    keys: ['first', 'second'],
  });
  const closeOnEscape = (event) => {
    if (event.key === 'Escape') tip.close();
  };

  /** Foundry's tooltip takes `aria-describedby` while open and strips it on close: keep `ids`. */
  const keepReason = (node, member, ...ids) =>
    node && reasonOf(member)
      ? tooltips?.holdDescribedBy?.(node, () => describedOf(member, ...ids), true)
      : undefined;
  $effect(() => keepReason(nodes.first, action, descriptionId, reasonId));
  $effect(() => keepReason(nodes.second, secondAction, secondId, secondReasonId));

  /** A press: nothing when unavailable, else `member.onClick` or the top-level `fallback`. */
  function press(event, member, fallback) {
    tip.close();
    if (off(member)) event.preventDefault();
    else pressOf(member.onClick, fallback)?.(event);
  }

  /** One dismissal per mount: a second press before the flush calls nothing. */
  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    onDismiss?.();
  }
</script>

{#snippet first()}
  {#if isLabel(action?.label) && (typeof action.onClick === 'function' || typeof onAction === 'function')}
    <button
      type="button"
      class="fab-notice-button"
      data-keyboard-focus="true"
      class:is-unavailable={off(action)}
      data-notice-action
      aria-label={isLabel(action.ariaLabel) ? action.ariaLabel : undefined}
      aria-disabled={off(action) ? 'true' : undefined}
      aria-describedby={describedOf(action, descriptionId, reasonId)}
      data-tooltip-text={reasonOf(action) || undefined}
      bind:this={nodes.first}
      onfocus={(event) => tip.open(event, 'first')}
      onblur={() => tip.close()}
      onkeydown={closeOnEscape}
      onclick={(event) => press(event, action, onAction)}
      >{#if isLabel(action.icon)}<i class={action.icon} aria-hidden="true"
        ></i>{/if}{action.label}</button
    >
    {#if action.description}<span class="fab-notice-hidden" id={descriptionId}
        >{action.description}</span
      >{/if}
    {#if reasonOf(action)}<span class="fab-notice-hidden" id={reasonId}>{reasonOf(action)}</span
      >{/if}
  {/if}
{/snippet}

{#snippet second()}
  {#if isLabel(secondAction?.label) && (typeof secondAction.onClick === 'function' || typeof onSecondAction === 'function')}
    <button
      type="button"
      class="fab-notice-button"
      data-keyboard-focus="true"
      class:is-unavailable={off(secondAction)}
      data-notice-second-action
      aria-label={isLabel(secondAction.ariaLabel) ? secondAction.ariaLabel : undefined}
      aria-disabled={off(secondAction) ? 'true' : undefined}
      aria-describedby={describedOf(secondAction, secondId, secondReasonId)}
      data-tooltip-text={reasonOf(secondAction) || undefined}
      bind:this={nodes.second}
      onfocus={(event) => tip.open(event, 'second')}
      onblur={() => tip.close()}
      onkeydown={closeOnEscape}
      onclick={(event) => press(event, secondAction, onSecondAction)}>{secondAction.label}</button
    >
    {#if secondAction.description}<span class="fab-notice-hidden" id={secondId}
        >{secondAction.description}</span
      >{/if}
    {#if reasonOf(secondAction)}<span class="fab-notice-hidden" id={secondReasonId}
        >{reasonOf(secondAction)}</span
      >{/if}
  {/if}
{/snippet}

{#if !dismissed}
  <div
    class="fab-notice is-{resolvedTone}"
    class:is-single-line={!detail && !evidence && (dismissable || labelled)}
    role={interrupts ? 'alert' : 'status'}
    aria-live={interrupts ? undefined : 'polite'}
    data-notice-tone={resolvedTone}
    {...rest}
  >
    <i class={resolvedIcon} aria-hidden="true"></i>
    <div class="fab-notice-body">
      <div class="fab-notice-title">{title}</div>
      {#if detail}<div class="fab-notice-detail">{detail}</div>{/if}
    </div>
    <!-- One parent for one action or two, so a second coming or going never redraws the first. -->
    {#if labelled}
      <span class="fab-notice-actions">{@render second()}{@render first()}</span>
    {/if}
    {#if dismissable}
      <button
        type="button"
        class="fab-notice-button is-dismiss"
        data-keyboard-focus="true"
        data-notice-dismiss
        aria-label={dismissLabel || undefined}
        onclick={dismiss}
      >
        <i class="fas fa-xmark" aria-hidden="true"></i>
      </button>
    {/if}
    {#if evidence}<div class="fab-notice-evidence">{@render evidence()}</div>{/if}
  </div>
{/if}

<style>
  .fab-notice {
    box-sizing: border-box;
    display: flex;
    align-items: flex-start;
    /* Wrapping carries the evidence band, and the action once the body would fall under its
       12rem basis: the glyph and the controls are `flex: none`, so a wide notice keeps one
       row while a narrow one drops its action beneath the body. */
    flex-wrap: wrap;
    gap: var(--fab-space-3);
    /* The specimen's gap is BETWEEN THE COLUMNS, so the band keeps the space-2 it
       shipped with and this moves its left edge and nothing else. */
    row-gap: var(--fab-space-2);
    min-width: 0;
    margin: 0;
    padding: var(--fab-space-3);
    border: 1px solid var(--fab-danger-border);
    border-radius: 11px;
    background: var(--fab-danger-soft);
  }

  .fab-notice > i {
    flex: none;
    width: 13px;
    margin-top: var(--fab-space-2xs);
    color: var(--fab-danger-text);
    font-size: 13px;
    line-height: 1;
    text-align: center;
  }

  .fab-notice.is-single-line {
    align-items: center;
  }

  .fab-notice.is-single-line > i {
    margin-top: 0;
  }

  /* A band, not a column. Evidence is a grid of rows, and inside `.fab-notice-body` it would
     begin after the glyph column and its gap, so a "Run completed" card would indent its
     consumed/produced lists while the stage card beside it did not. It is a flex sibling, with
     a 100% basis that wraps it onto its own line at the notice's own padding box. */
  .fab-notice-evidence {
    display: grid;
    flex: 1 1 100%;
    min-width: 0;
    gap: var(--fab-space-2);
    font-family: var(--fab-font-mono);
    font-size: 11px;
    color: var(--fab-text-secondary);
  }

  /* The basis wraps the action once the body would fall under 12rem, or under its own text when
     that is shorter, so a short title in a shrink-wrapped notice keeps its one row; the action's
     auto margin keeps it at the trailing edge the growing body used to push it to. */
  .fab-notice-body {
    flex: 1 1 12rem;
    min-width: 0;
    max-width: max-content;
  }

  .fab-notice-body + .fab-notice-button,
  .fab-notice-body + .fab-notice-actions:has(> [data-notice-second-action] ~ [data-notice-action]),
  .fab-notice-body
    + .fab-notice-actions:not(:has(> [data-notice-second-action] ~ [data-notice-action]))
    > .fab-notice-button {
    margin-left: auto;
  }

  /* One action is the notice's own flex item, as it always was; the group holds it in place. */
  .fab-notice-actions:not(:has(> [data-notice-second-action] ~ [data-notice-action])) {
    display: contents;
  }

  /* Two actions wrap as one group, the second before the action at the trailing edge, and wrap
     between themselves inside a notice too narrow for both. */
  .fab-notice-actions {
    flex: 0 1 auto;
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  /* Beside a second action, the action is the main act, on the primary button's success face. */
  .fab-notice-actions:has(> [data-notice-second-action] ~ [data-notice-action])
    > .fab-notice-button[data-notice-action],
  .fab-notice-actions:has(> [data-notice-second-action] ~ [data-notice-action])
    > .fab-notice-button[data-notice-action]:hover {
    border-color: var(--fab-success-border);
    color: var(--fab-on-success);
    background: var(--fab-success);
    font-weight: 700;
  }

  .fab-notice-actions:has(> [data-notice-second-action] ~ [data-notice-action])
    > .fab-notice-button[data-notice-action]:hover {
    background: var(--fab-success-strong);
  }

  .fab-notice-title {
    color: var(--fab-danger-text);
    font-size: 12px;
    font-weight: 600;
  }

  .fab-notice-detail {
    margin-top: var(--fab-space-2xs);
    color: var(--fab-text-secondary);
    font-size: 11px;
    font-weight: 400;
    line-height: 1.55;
    font-variant-numeric: tabular-nums;
    white-space: pre-line;
  }

  .fab-notice-button {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--fab-space-chip);
    height: 28px;
    min-height: 28px;
    padding: 0 var(--fab-space-3);
    border: 1px solid transparent;
    border-radius: 7px;
    color: var(--fab-text-secondary);
    background: var(--fab-surface-soft);
    font-size: 12.5px;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    /* An ApplicationV1 host's `.app button` stretches a button and glows it under the pointer. */
    width: auto;
    margin: 0;
    box-shadow: none;
  }

  .fab-notice-button:hover {
    color: var(--fab-text);
    background: var(--fab-surface-raised);
  }

  /* The readable disabled face: dimmed and unclickable-looking, but still focusable and in the tab order. */
  .fab-notice-button.is-unavailable {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .fab-notice-button.is-dismiss {
    width: 28px;
    padding: 0;
  }

  /* The module's focus pair, restated: under no `.fabricate` ancestor the host rings `button:focus`,
     a pointer press included. */
  .fab-notice-button:focus {
    outline: none;
    box-shadow: none;
  }

  .fab-notice-button:focus-visible {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
  }

  .fab-notice-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }

  .fab-notice.is-warning {
    border-color: var(--fab-warning-border);
    background: var(--fab-warning-soft);
  }

  .fab-notice.is-warning > i,
  .fab-notice.is-warning .fab-notice-title {
    color: var(--fab-warning-text);
  }

  .fab-notice.is-info {
    border-color: var(--fab-info-border);
    background: var(--fab-info-soft);
  }

  .fab-notice.is-info > i,
  .fab-notice.is-info .fab-notice-title {
    color: var(--fab-info-text);
  }

  .fab-notice.is-success {
    border-color: var(--fab-success-border);
    background: var(--fab-success-soft);
  }

  .fab-notice.is-success > i,
  .fab-notice.is-success .fab-notice-title {
    color: var(--fab-success-text);
  }

  .fab-notice.is-accent {
    border-color: var(--fab-accent-border);
    background: var(--fab-accent-soft);
  }

  .fab-notice.is-accent > i,
  .fab-notice.is-accent .fab-notice-title {
    color: var(--fab-accent-text);
  }
</style>
