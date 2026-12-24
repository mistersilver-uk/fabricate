<!--
  The design system's duration field (`<DurationField>` in the library): one vertical `Stepper`
  per calendar unit, drawn inline or in a `Popover` its `Chip` trigger opens. It owns null versus
  all-zero, the unit set and the trigger's summary, and never converts between units.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | `{ years, months, weeks, days, hours, minutes }` \| `null` | `null` | The breakdown edited, its counts read as whole numbers of zero or more; a key outside `units` is handed back unchanged. |
  | `units` | unit names | `TIME_UNITS` | The units drawn, in descending order; an unknown name is dropped, and none known draws core's five. |
  | `layout` | `'inline'` \| `'popover'` | `'inline'` | The unit columns in place, or a trigger whose panel holds them; any other value draws `inline`. |
  | `showLabel` / `emptyLabel` | boolean / string | `true` / `''` | The inline form's compact reading above the columns, and the words it, or the trigger, reads while every unit counts zero. |
  | `summary` | string | `''` | Final display text the trigger and the compact reading show while a unit counts; empty, the field formats the value itself. |
  | `disabled` | boolean | `false` | Disables every stepper, and the trigger. |
  | `ariaLabel` | string | `''` | The field's name: the inline group's, and the panel's and the trigger's lead in the popover form. |
  | `unitLabels` | `{ [unit]: string }` | `{}` | The caller's word per unit, winning over the localized one where non-empty. |
  | `validationTarget` | string | `''` | Written as `data-validation-target` on the one focusable control a Validation row lands on: the popover form's trigger, or the inline form's first unit input; blank writes nothing. |

  Callbacks:
  - `onChange(value | null)` — every accepted edit, with the whole next value, or `null` once every
    unit counts zero and no key outside the duration units remains; the field draws the value last
    passed. A right-click on the trigger zeroes the drawn units and keeps every other key, and
    reports nothing when no drawn unit counts.

  Invariants:
  - The trigger is a `Chip` at its `action` density, truncated, so its height and corner are the
    chip's; no rule outside it sets either.
  - The panel is the shared `Popover`, so its focus, Escape and outside-press rules are that
    primitive's; `duration-field-mounted.test.js` pins the keyboard paths.
-->
<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';
  import {
    durationUnitLabelSingular,
    formatTimeRequirement,
    formatTimeRequirementCompact,
  } from '../util/recipeDuration.js';
  import Chip from './Chip.svelte';
  import {
    countsDrawn,
    durationUnits,
    isEmptyDuration,
    unitCount,
    withUnit,
    withoutUnits,
  } from './durationFieldValue.js';
  import Popover from './Popover.svelte';
  import Stepper from './Stepper.svelte';

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  let {
    value = null,
    units = undefined,
    layout = 'inline',
    showLabel = true,
    emptyLabel = '',
    summary = '',
    disabled = false,
    ariaLabel = '',
    unitLabels = {},
    validationTarget = '',
    onChange = () => {},
  } = $props();

  const uid = $props.id();
  const triggerId = `${uid}-duration`;
  let open = $state(false);

  const isPopover = $derived(layout === 'popover');
  const drawn = $derived(durationUnits(units));
  const empty = $derived(isEmptyDuration(value));
  const named = (text) => typeof text === 'string' && text.trim() !== '';

  const unitLabel = (unit) =>
    named(unitLabels?.[unit]) ? unitLabels[unit] : durationUnitLabelSingular(unit, localizeOr);
  const stated = $derived(!empty && named(summary));
  const compactLabel = $derived.by(() => {
    if (stated) return summary;
    return named(emptyLabel) && empty
      ? emptyLabel
      : formatTimeRequirementCompact(value, localizeOr);
  });
  const reading = $derived.by(() => {
    if (stated) return summary;
    if (!empty) return formatTimeRequirement(value, localizeOr);
    return named(emptyLabel)
      ? emptyLabel
      : localizeOr('FABRICATE.Admin.Manager.Recipe.AddDuration', 'Add duration');
  });
  const panelLabel = $derived(
    named(ariaLabel)
      ? ariaLabel
      : localizeOr('FABRICATE.Admin.Manager.Recipe.EditDuration', 'Edit duration')
  );

  function setUnit(unit, count) {
    onChange(withUnit(value, drawn, unit, count));
  }

  function toggle(event) {
    event.stopPropagation();
    if (!disabled) open = !open;
  }

  // A right-click on the trigger clears the drawn units, as a recipe item's unlinks it.
  function clear(event) {
    event.preventDefault();
    event.stopPropagation();
    if (disabled || !countsDrawn(value, drawn)) return;
    open = false;
    onChange(withoutUnits(value, drawn));
  }
</script>

{#snippet columns()}
  <div class="manager-recipe-duration-columns" style:--fab-duration-field-units={drawn.length}>
    {#each drawn as unit, index (unit)}
      {@const label = unitLabel(unit)}
      <div class="manager-recipe-duration-column" data-recipe-duration-unit={unit}>
        <span class="manager-recipe-duration-column-label">{label}</span>
        <Stepper
          value={unitCount(value, unit)}
          min={0}
          {disabled}
          orientation="vertical"
          ariaLabel={label}
          validationTarget={!isPopover && index === 0 ? validationTarget : ''}
          decrementLabel={`${localizeOr('FABRICATE.Admin.Manager.Recipe.DurationDecrease', 'Decrease')} ${label}`}
          incrementLabel={`${localizeOr('FABRICATE.Admin.Manager.Recipe.DurationIncrease', 'Increase')} ${label}`}
          onChange={(next) => setUnit(unit, next)}
        />
      </div>
    {/each}
  </div>
{/snippet}

{#if isPopover}
  <div class="fabricate-duration-field is-popover">
    <Chip
      tag="button"
      icon="fa-solid fa-clock"
      density="action"
      tone={empty ? 'neutral' : ''}
      truncate
      class={`fabricate-duration-field-trigger ${empty ? 'is-empty' : ''}`}
      type="button"
      id={triggerId}
      data-recipe-duration-trigger
      data-validation-target={validationTarget || undefined}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? `${triggerId}-popover` : undefined}
      {disabled}
      title={empty
        ? reading
        : `${reading} — ${localizeOr('FABRICATE.Admin.Manager.Recipe.DurationClearHint', 'Right-click to clear')}`}
      ariaLabel={named(ariaLabel) ? `${ariaLabel}: ${reading}` : reading}
      onclick={toggle}
      oncontextmenu={clear}
    >
      <span>{reading}</span>
    </Chip>
    <Popover {open} anchorId={triggerId} ariaLabel={panelLabel} onClose={() => (open = false)}>
      {#snippet body()}
        <div
          class="fabricate-duration-field-panel"
          style:--fab-duration-field-units={drawn.length}
          data-recipe-duration-panel
        >
          {@render columns()}
        </div>
      {/snippet}
    </Popover>
  </div>
{:else}
  <div
    class="fabricate-duration-field manager-recipe-duration-steppers"
    role="group"
    aria-label={named(ariaLabel) ? ariaLabel : undefined}
    data-recipe-duration-steppers
  >
    {#if showLabel}
      <span class="manager-recipe-duration-label" data-recipe-duration-label>{compactLabel}</span>
    {/if}
    {@render columns()}
  </div>
{/if}

<style>
  .fabricate-duration-field.is-popover {
    position: relative;
    display: inline-flex;
    max-width: 100%;
  }

  /* At least 56px a unit, growing with its widest label up to the popover's own width cap. */
  .fabricate-duration-field-panel {
    min-width: min(calc(var(--fab-duration-field-units, 5) * 56px), 100%);
  }
</style>
