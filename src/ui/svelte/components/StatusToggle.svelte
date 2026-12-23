<!--
  THE manager's on/off switch: a track, a knob and an optional reading beside them. A leaf taking
  already-localized strings, importing only Svelte's `getContext` for the tooltip facade.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `as` | `'button'` \| `'indicator'` \| `'checkbox'` | `'button'` | A CLOSED set, and each is a different THING rather than a variant of the first; see the invariants. An unrecognised value renders the `button` host. |
  | `on` | boolean | `false` | The state. Drives `is-on`/`is-off`, `aria-pressed` (`aria-checked` under `semantics="switch"`) and the knob's travel. |
  | `semantics` | `'pressed'` \| `'switch'` | `'pressed'` | A CLOSED set naming what the `button` host announces: `pressed` is a toggle button (`aria-pressed`), `switch` a press that writes the setting at once (`role="switch"`, `aria-checked`). An unrecognised value renders `pressed`; the other hosts ignore it. |
  | `label` / `ariaLabel` | pre-localized string or snippet / string | `''` | The reading beside the switch and the accessible name, each dropped when empty. A string is the capped reading Fabricate's own rows draw; a snippet, which is what the published `text` key arrives as, is the switch's name, drawn uncapped in `has-name` and naming the button where `ariaLabel` is empty. A site naming its switch through `aria-labelledby` passes that attribute through the rest spread. |
  | `disabled` | boolean | `false` | The `button` host's own attribute and the `checkbox` host's `<input>` attribute; meaningless on `indicator`. |
  | `unavailable` | boolean | `false` | The `button` host's readable disabled form, as `Button`'s: `aria-disabled` and the `is-disabled` face, never `disabled`, so the switch keeps its tab stop and its description, and the press is swallowed. Meaningless on the other hosts. |
  | `description` | pre-localized string | `''` | The `button` host's accessible description, as `Button`'s: drawn hidden inside the button, named after the caller's own `aria-describedby`, and held there beside Foundry's open tooltip unless that tooltip's text, a `data-tooltip-text` or `data-tooltip` the rest spread draws, is the description's. Not a published key, so a published switch draws none and its `aria-describedby` lands as passed. A blank string writes none; the other hosts ignore it. |
  | `onclick` / `onChange(checked)` / `trailing` | functions / snippet | no-op / no-op / `undefined` | The `button` host's handler, forwarded verbatim; the `checkbox` host's, named for the value because the `<input>` is an implementation detail of that host; and content rendered after the label. |
  | `class` | class string | `''` | An EXTRA class, appended to the primitive's own, never a replacement. |

  Rest spread:
  - `{...rest}` lands on THE HOST'S INTERACTIVE ELEMENT — the `<button>`, the indicator `<span>`, or
    the checkbox's `<input>`. The input rather than its `<label>` is not a detail:
    `tests/components/tool-studio-mounted.test.js` resolves a hook there and walks
    `.closest('.fabricate-toggle')`, and `scripts/foundry-test-run.mjs` pointer-hit-tests it
    against the transparent input that receives the click. `class` is a named prop, and
    `data-keyboard-focus="true"` is written on the button host only and before the spread; both
    rules are `openspec/specs/design-system/spec.md`'s.

  Invariants:
  - THE THREE HOSTS ARE THREE THINGS. `button` is the pressable switch: `aria-pressed` on a plain
    `<button>` for a staged edit the caller's own Save applies, `semantics="switch"` for a press
    that writes the setting at once; `indicator` is a locked activation READING, a
    `<span role="img">`, deliberately not a disabled button because there is nothing to press;
    and `checkbox` is a real `<input type="checkbox">` inside a `<label>`, made invisible and laid
    over the track.
  - EACH HOST'S EXTRA CLASS IS EMITTED HERE rather than remembered per call site, because both are
    load-bearing for the HOST: the sheet's hover rule excludes `.is-locked` by name, since
    `:disabled` cannot match a span, and the checkbox host's own class gives the label the box its
    absolutely positioned input is measured against.
  - THE FAMILY ROOT LEADS THE `classes` ARRAY and `HOST_CLASSES` stays a named map outside it:
    `tests/components/searchable-popover-area-scope.test.js` reads the array up to the first `]` and
    through the `classMaps` field, and a parity harness scrapes the array's literals into
    computed-style probes.
  - THE FACE SNIPPET'S WHITESPACE IS LOAD-BEARING: every tag hugs its neighbour and the one space
    sits INSIDE the `{#if label}` block, because written the natural way the compiler emits a
    trailing whitespace text node inside every host. That space is the `SPACE` constant, because a
    literal space starting an `{#if}` block is trimmed by the compiler and `{' '}` is what
    `svelte/no-useless-mustaches` exists to flag.
  - No scoped `<style>`: every rule that paints this switch is rooted at `fabricate-toggle`, and
    this family has no application-rooted residue. The description's `display: none` is inline and
    important, because a host rule that sets `display` beats the UA `[hidden]` rule.
-->
<script>
  import { getContext } from 'svelte';

  let {
    as = 'button',
    on = false,
    label = '',
    ariaLabel = '',
    disabled = false,
    unavailable = false,
    onclick = () => {},
    onChange = () => {},
    trailing = undefined,
    semantics = 'pressed',
    description = '',
    'aria-describedby': describedByIds = undefined,
    class: extraClass = '',
    ...rest
  } = $props();

  // The `APP_TOOLTIPS` facade, by its registry key (`util/appLocalizer.js`).
  const tooltips = getContext(Symbol.for('fabricate.appTooltips'));
  let element = $state(null);

  const HOST_CLASSES = Object.freeze({
    indicator: 'is-locked',
    checkbox: 'manager-tool-setting-toggle',
  });

  const HOSTS = Object.freeze(['button', 'indicator', 'checkbox']);

  const host = $derived(HOSTS.includes(as) ? as : 'button');
  const isCheckbox = $derived(host === 'checkbox');
  const isIndicator = $derived(host === 'indicator');
  const isSwitch = $derived(semantics === 'switch');

  const STATE_CLASSES = Object.freeze({ on: 'is-on', off: 'is-off' });

  // The sheet's class form of the disabled face, here on a button that keeps focus.
  const UNAVAILABLE_CLASS = 'is-disabled';
  const refused = $derived(host === 'button' && unavailable === true);

  // The button host's press: an unavailable switch swallows it, as `Button`'s does.
  function press(event) {
    if (refused) event.preventDefault();
    else onclick(event);
  }

  const named = $derived(typeof label === 'function');
  const NAME_CLASS = 'has-name';

  const classes = $derived(
    [
      'fabricate-toggle',
      HOST_CLASSES[host] ?? '',
      named ? NAME_CLASS : '',
      refused ? UNAVAILABLE_CLASS : '',
      extraClass,
      on ? STATE_CLASSES.on : STATE_CLASSES.off,
    ]
      .filter(Boolean)
      .join(' ')
  );

  const SPACE = ' ';

  const accessibleName = $derived(ariaLabel || undefined);

  const descriptionId = $props.id();
  const descriptionText = $derived(
    host === 'button' && typeof description === 'string' && description.trim() !== ''
      ? description
      : ''
  );
  const describedBy = $derived(
    descriptionText ? [describedByIds, descriptionId].filter(Boolean).join(' ') : describedByIds
  );
  // Foundry's tooltip says the tooltip text a caller drew on the button, read there, so a
  // description that is the same text is not said again.
  const tooltipOf = (node) =>
    node.getAttribute('data-tooltip-text') ?? node.getAttribute('data-tooltip') ?? '';
  $effect(() => {
    if (descriptionText && element) {
      const repeats = descriptionText.trim() === tooltipOf(element).trim();
      return tooltips?.holdDescribedBy?.(element, () => describedBy, repeats);
    }
  });
</script>

{#snippet face()}
  <span class="manager-status-toggle-track" aria-hidden="true"
    ><span class="manager-status-toggle-knob"></span></span
  >{#if named}<span class="manager-status-toggle-name">{@render label()}</span
    >{:else if label}{SPACE}<span class="manager-status-toggle-label">{label}</span
    >{/if}{#if trailing}{SPACE}{@render trailing()}{/if}
{/snippet}

{#if isCheckbox}
  <label class={classes}>
    <input
      class="manager-tool-setting-toggle-input"
      type="checkbox"
      checked={on}
      {disabled}
      aria-label={accessibleName}
      aria-describedby={describedByIds}
      onchange={(event) => onChange(event.currentTarget.checked)}
      {...rest}
    />
    {@render face()}
  </label>
{:else if isIndicator}
  <span
    class={classes}
    role="img"
    aria-label={accessibleName}
    aria-describedby={describedByIds}
    {...rest}
  >
    {@render face()}
  </span>
{:else}
  <button
    type="button"
    class={classes}
    data-keyboard-focus="true"
    role={isSwitch ? 'switch' : undefined}
    aria-pressed={isSwitch ? undefined : on}
    aria-checked={isSwitch ? on : undefined}
    aria-label={accessibleName}
    aria-disabled={refused ? 'true' : undefined}
    aria-describedby={describedBy}
    {disabled}
    onclick={press}
    {...rest}
    bind:this={element}
  >
    {@render face()}{#if descriptionText}<span
        id={descriptionId}
        hidden
        style:display|important="none">{descriptionText}</span
      >{/if}
  </button>
{/if}
