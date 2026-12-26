<!--
  The gathering task's "When it can be attempted" card: its time-of-day and weather gates, each an
  add menu over a removable chip row with one polite live summary. A stored id the system's list
  no longer holds is still drawn by its id. A kind switched off for the system says its list is not
  checked. The menus' open flags are the card's own, so leaving the tab closes them. Writes the
  kind's whole list through `onUpdateTask`.
-->
<script>
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import Chip from '../../../components/Chip.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import Field from '../../../components/Field.svelte';
  import SearchablePopover from '../../../components/SearchablePopover.svelte';
  import { formatList } from '../../../util/foundryBridge.js';
  import { conditionIcon, conditionId, conditionLabel } from './taskEditorLookups.js';

  let {
    text,
    task,
    weatherOptions = [],
    timeOfDayOptions = [],
    conditionSettings = null,
    onUpdateTask = () => {},
  } = $props();

  let menuOpen = $state({ timeOfDay: false, weather: false });

  function conditionOptions(kind) {
    return kind === 'weather' ? weatherOptions : timeOfDayOptions;
  }

  function selectedConditionIds(kind) {
    const values = kind === 'weather' ? task?.weather : task?.timeOfDay;
    return Array.isArray(values)
      ? values.map((value) => String(value || '').trim()).filter(Boolean)
      : [];
  }

  function selectedConditionOptions(kind) {
    const selectedIds = selectedConditionIds(kind);
    return selectedIds.map(
      (id) =>
        (conditionOptions(kind) || []).find((option) => conditionId(option) === id) || {
          id,
          label: id,
        }
    );
  }

  function availableConditionOptions(kind) {
    const selectedIds = new Set(selectedConditionIds(kind));
    return (conditionOptions(kind) || []).filter((option) => {
      const id = conditionId(option);
      return id && !selectedIds.has(id);
    });
  }

  /**
   * The still-unselected conditions, shaped for `SearchablePopover`. Both `data`
   * hooks are this card's: `data-gathering-task-availability-option` names the menu a row belongs
   * to, since the panel is portaled out of its field, and `data-condition-id` is the attribute the
   * selected pills carry, so one selector reads a choice and its pill.
   */
  function availabilityMenuOptions(kind) {
    return availableConditionOptions(kind).map((option) => ({
      id: conditionId(option),
      label: conditionLabel(option),
      icon: conditionIcon(option),
      data: {
        'data-gathering-task-availability-option': kind,
        'data-condition-id': conditionId(option),
      },
    }));
  }

  function availabilityMenuLabel(kind) {
    const available = availableConditionOptions(kind);
    if (available.length === 0) {
      if (kind === 'weather') {
        return text(
          'FABRICATE.Admin.Manager.Environment.Tasks.AllWeatherSelected',
          'All weather selected'
        );
      }
      return text(
        'FABRICATE.Admin.Manager.Environment.Tasks.AllTimesSelected',
        'All times selected'
      );
    }
    if (kind === 'weather') {
      return text('FABRICATE.Admin.Manager.Environment.Tasks.AddWeatherCondition', 'Add weather');
    }
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.AddTimeOfDayCondition',
      'Add time of day'
    );
  }

  function availabilityFieldLabel(kind) {
    if (kind === 'weather') {
      return text('FABRICATE.Admin.Manager.Environment.Tasks.Weather', 'Weather');
    }
    return text('FABRICATE.Admin.Manager.Environment.Tasks.TimeOfDay', 'Time of day');
  }

  function emptyAvailabilityLabel(kind) {
    if (kind === 'weather') {
      return text('FABRICATE.Admin.Manager.Environment.Tasks.AnyWeatherTitle', 'Any Weather');
    }
    return text('FABRICATE.Admin.Manager.Environment.Tasks.AnyTimeTitle', 'Any Time');
  }

  // One live region per row, because a bare chip cannot own one (`Chip.svelte`'s `removable`
  // note). It restates the whole set, named through the language's list conventions.
  function availabilitySummary(kind) {
    const options = selectedConditionOptions(kind);
    const body =
      options.length > 0
        ? formatList(options.map((option) => conditionLabel(option)))
        : emptyAvailabilityLabel(kind);
    return `${availabilityFieldLabel(kind)}: ${body}`;
  }

  function removeAvailabilityLabel(option) {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.RemoveAvailabilityCondition',
      'Remove {name}'
    ).replace('{name}', conditionLabel(option));
  }

  // A kind the system switched off gates nothing, so its list says it is not checked.
  function kindOffLine(kind) {
    if (conditionSettings?.[kind]?.enabled !== false) return '';
    return kind === 'weather'
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.WeatherOff',
          'Weather is off for this system, so this list is not checked.'
        )
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.TimeOfDayOff',
          'Time of day is off for this system, so this list is not checked.'
        );
  }

  function addAvailability(kind, id) {
    const normalizedId = String(id || '').trim();
    if (!normalizedId) return;
    const selectedIds = selectedConditionIds(kind);
    if (selectedIds.includes(normalizedId)) return;
    onUpdateTask({ [kind]: [...selectedIds, normalizedId] });
  }

  function removeAvailability(kind, id) {
    const normalizedId = String(id || '').trim();
    onUpdateTask({ [kind]: selectedConditionIds(kind).filter((value) => value !== normalizedId) });
  }
</script>

<GatheringTaskCard
  class="manager-task-availability-card"
  title={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.TaskAvailability',
    'When it can be attempted'
  )}
  hint={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.AvailabilityHint',
    'The current weather must be one of these, and the time of day one of these. Leave a list empty to allow any.'
  )}
>
  <div class="manager-task-availability-row" data-gathering-task-availability>
    {#each ['timeOfDay', 'weather'] as kind (kind)}
      <Field as="div" data-gathering-task-field={kind}>
        <span>{availabilityFieldLabel(kind)}</span>
        <!-- `SearchablePopover`. `showSearch={false}` keeps
             `triggerHasPopup="listbox"` truthful. -->
        <SearchablePopover
          bind:open={menuOpen[kind]}
          options={availabilityMenuOptions(kind)}
          showSearch={false}
          triggerHasPopup="listbox"
          triggerClass="manager-condition-menu-button"
          triggerProps={{ 'data-chip-remove-fallback': '' }}
          triggerLabel={availabilityMenuLabel(kind)}
          panelLabel={availabilityFieldLabel(kind)}
          emptyHint={availabilityMenuLabel(kind)}
          onSelect={(id) => addAvailability(kind, id)}
        />
        <div class="manager-chip-row" data-gathering-task-availability-pills={kind}>
          {#if selectedConditionOptions(kind).length > 0}
            {#each selectedConditionOptions(kind) as option (conditionId(option))}
              <Chip
                tone="warning"
                icon={conditionIcon(option)}
                removable
                removeLabel={removeAvailabilityLabel(option)}
                onRemove={() => removeAvailability(kind, conditionId(option))}
                data-gathering-task-availability-pill={kind}
                data-condition-id={conditionId(option)}>{conditionLabel(option)}</Chip
              >
            {/each}
          {:else}
            <EmptyState inline field hint={emptyAvailabilityLabel(kind)} />
          {/if}
        </div>
        {#if kindOffLine(kind)}
          <p class="manager-muted" data-gathering-task-availability-off={kind}>
            {kindOffLine(kind)}
          </p>
        {/if}
        <p class="visually-hidden" aria-live="polite" data-gathering-task-availability-status>
          {availabilitySummary(kind)}
        </p>
      </Field>
    {/each}
  </div>
</GatheringTaskCard>
