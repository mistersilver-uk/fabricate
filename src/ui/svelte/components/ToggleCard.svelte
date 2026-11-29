<!--
  A labelled status card carrying an on/off switch: icon · title + sub-line · toggle. Its rules
  are rooted at `fabricate-toggle-card`, so the card paints the same in a bare
  `<div>` as in the manager. String props are PRE-LOCALIZED, which keeps this a presentational leaf.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `variant` | class string | `''` | A visual variant appended to the card class, toning it when on. |
  | `tone` | `'neutral'` \| `'enabled'` \| `'locked'` \| `'info'` | `'neutral'` | A CLOSED set naming the tint an ON card wears: `enabled` the success family, `locked` the accent family and `info` the info family, each as the `is-enabled`, `is-locked` and `is-info` class of `variant`. An off card and any other value draw the resting face. The switch and its `aria-pressed` or `aria-checked`, never the tint, carry the state. |
  | `icon` | Font Awesome classes | `'fas fa-circle'` | `''` renders NO glyph slot at all: a slot holding an empty `<i>` still reserves its column and left-indents the copy away from the cards around it. |
  | `title` / `sub` / `toggleLabel` | pre-localized strings | `''` | The heading, its second line, which describes the switch while non-blank, and the switch's accessible name, which falls back to the visible title. |
  | `on` / `disabled` / `unavailable` | booleans | `false` | The switch's state, whether it is operable, and `StatusToggle`'s readable disabled form, which keeps the switch focusable and its sub-line heard while it refuses the press. |
  | `semantics` | `'pressed'` \| `'switch'` | `'pressed'` | Handed to the switch unchanged: what its button announces, per `StatusToggle`. |
  | `toggleTitle` | pre-localized string | `''` | A tooltip for the SWITCH rather than the card, and often the only explanation of why the switch is disabled. Emitted as `\|\| undefined`, because an empty string renders a present-but-blank tooltip. |
  | `section` / `field` / `subDataAttr` / `toggleDataAttr` | attribute names | `''` | Hooks on the card, the switch's field name, the sub-line and the switch. Each is absent when unset, and each is rendered with an empty-string value per the `data-*` spelling rule in `openspec/specs/design-system/spec.md`. |
  | `onToggle()` | function | no-op | The caller owns `on`. |

  Invariants:
  - THE MARKUP IS A BYTE-FAITHFUL EXTRACTION of the two shipped status cards — same element tree,
    same class names, same ARIA — so retrofitting those cards onto this component is a no-op DOM
    diff, and changing the structure makes this a THIRD source of truth rather than retiring the
    second. The switch announces `aria-pressed` by default and `role="switch"` with
    `aria-checked` under `semantics="switch"`, as `StatusToggle` states.
  - A non-blank `sub` is the switch's description through `aria-describedby`, unless a non-blank
    `toggleTitle` is, as its native `title`, because `aria-describedby` would displace it (issue 2892).
  - THE SWITCH ITSELF IS `<StatusToggle>`, a composition rather than a competing primitive: this
    card owns icon, title, sub-line and the card's own state class, and the shared switch owns the
    track, the knob and the reading.
-->
<script>
  import StatusToggle from './StatusToggle.svelte';

  let {
    variant = '',
    icon = 'fas fa-circle',
    title = '',
    sub = '',
    on = false,
    disabled = false,
    unavailable = false,
    toggleLabel = '',
    toggleTitle = '',
    section = '',
    field = '',
    subDataAttr = '',
    toggleDataAttr = '',
    semantics = 'pressed',
    tone = 'neutral',
    onToggle = () => {},
  } = $props();

  const TONE_CLASSES = Object.freeze({
    enabled: 'is-enabled',
    locked: 'is-locked',
    info: 'is-info',
  });

  const toneClass = $derived(
    typeof tone === 'string' && Object.hasOwn(TONE_CLASSES, tone) ? TONE_CLASSES[tone] : ''
  );

  const tinted = $derived([variant, toneClass].filter(Boolean).join(' '));

  const subHook = $derived(subDataAttr ? { [subDataAttr]: '' } : {});

  const isText = (value) => typeof value === 'string' && value.trim() !== '';

  const subId = $props.id();

  const describedBy = $derived(isText(sub) && !isText(toggleTitle) ? subId : undefined);
  const toggleHook = $derived(toggleDataAttr ? { [toggleDataAttr]: '' } : {});

  function toggle() {
    onToggle(!on);
  }
</script>

<div
  class={`fabricate-toggle-card manager-recipe-status-card ${tinted} ${on ? 'is-on' : 'is-off'}`}
  data-recipe-section={section || undefined}
>
  {#if icon}
    <span class="manager-recipe-status-icon" aria-hidden="true"><i class={icon}></i></span>
  {/if}
  <div class="manager-recipe-status-copy">
    <p class="manager-recipe-status-title">{title}</p>
    <p class="manager-recipe-status-sub manager-muted" id={describedBy} {...subHook}>
      {sub}
    </p>
  </div>
  <StatusToggle
    {on}
    {disabled}
    {unavailable}
    {semantics}
    ariaLabel={toggleLabel || title}
    data-recipe-field={field || undefined}
    title={toggleTitle || undefined}
    aria-describedby={describedBy}
    {...toggleHook}
    onclick={toggle}
  />
</div>
