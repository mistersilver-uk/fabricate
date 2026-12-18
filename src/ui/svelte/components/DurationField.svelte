<!--
  The design system's duration field (`<DurationField>` in the library): one vertical `Stepper`
  per calendar unit, drawn inline or in a `Popover` its `Chip` trigger opens. It owns null versus
  all-zero, the unit set and the trigger's summary, and never converts between units.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | `{ years, months, weeks, days, hours, minutes }` \| `null` | `null` | The breakdown edited; a key outside `units` is handed back unchanged. |
  | `units` | unit names | `TIME_UNITS` | The units drawn, in descending order; an unknown name is dropped, and none known draws core's five. |
  | `layout` | `'inline'` \| `'popover'` | `'inline'` | The unit columns in place, or a trigger whose panel holds them; any other value draws `inline`. |
  | `showLabel` / `emptyLabel` | boolean / string | `true` / `''` | The inline form's compact reading above the columns, and the words it, or the trigger, reads while every unit counts zero. |
  | `disabled` | boolean | `false` | Disables every stepper, and the trigger. |
  | `ariaLabel` | string | `''` | The field's name: the inline group's, and the panel's and the trigger's lead in the popover form. |
  | `unitLabels` | `{ [unit]: string }` | `{}` | The caller's word per unit, winning over the localized one where non-empty. |

  Callbacks:
  - `onChange(value | null)` — every accepted edit, with the whole next value, or `null` once every
    unit counts zero; the field draws the value last passed.

  Invariants:
  - The trigger takes no `manager-chip` rule: its 34px pill is `.fabricate-duration-field.is-popover`'s.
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
  import { durationUnits, isEmptyDuration, unitCount, withUnit } from './durationFieldValue.js';
  import Popover from './Popover.svelte';
  import Stepper from './Stepper.svelte';

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  let {
    value = null,
    units = undefined,
    layout = 'inline',
    showLabel = true,
    emptyLabel = '',
    disabled = false,
    ariaLabel = '',
    unitLabels = {},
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
  const compactLabel = $derived(
    named(emptyLabel) && empty ? emptyLabel : formatTimeRequirementCompact(value, localizeOr)
  );
  const summary = $derived(
    empty
      ? named(emptyLabel)
        ? emptyLabel
        : localizeOr('FABRICATE.Admin.Manager.Recipe.AddDuration', 'Add duration')
      : formatTimeRequirement(value, localizeOr)
  );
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

  // A right-click on the trigger clears the whole duration, as a recipe item's unlinks it.
  function clear(event) {
    event.preventDefault();
    event.stopPropagation();
    if (disabled || empty) return;
    open = false;
    onChange(null);
  }
</script>

{#snippet columns()}
  <div class="manager-recipe-duration-columns" style:--fab-duration-field-units={drawn.length}>
    {#each drawn as unit (unit)}
      {@const label = unitLabel(unit)}
      <div class="manager-recipe-duration-column" data-recipe-duration-unit={unit}>
        <span class="manager-recipe-duration-column-label">{label}</span>
        <Stepper
          value={unitCount(value, unit)}
          min={0}
          {disabled}
          orientation="vertical"
          ariaLabel={label}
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
      class={`fabricate-duration-field-trigger ${empty ? 'is-empty' : ''}`}
      type="button"
      id={triggerId}
      data-recipe-duration-trigger
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? `${triggerId}-popover` : undefined}
      {disabled}
      title={empty
        ? summary
        : `${summary} — ${localizeOr('FABRICATE.Admin.Manager.Recipe.DurationClearHint', 'Right-click to clear')}`}
      ariaLabel={named(ariaLabel) ? `${ariaLabel}: ${summary}` : summary}
      onclick={toggle}
      oncontextmenu={clear}
    >
      <span>{summary}</span>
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
