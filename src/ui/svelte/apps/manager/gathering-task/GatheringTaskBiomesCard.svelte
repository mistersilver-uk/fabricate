<!--
  The gathering task's Biomes card: an "Add biome" picker in its head over one dense row per stored
  biome id, each with its own Remove. An id the system's vocabulary no longer holds draws its raw id
  with an "Unknown" chip, so every stored id can still be removed. Writes the whole list through
  `onUpdateTask`; adding returns focus to the picker, and removing moves it to the next row's
  Remove, else to the picker.
-->
<script>
  import { tick } from 'svelte';

  import Chip from '../../../components/Chip.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import IconButton from '../../../components/IconButton.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import SearchablePopover from '../../../components/SearchablePopover.svelte';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import { conditionIcon, conditionId, conditionLabel } from './taskEditorLookups.js';

  let { text, task, biomeOptions = [], d100 = false, onUpdateTask = () => {} } = $props();

  let open = $state(false);
  let list = $state(null);
  let picker = $state(null);

  const storedIds = $derived(
    Array.isArray(task?.biomes)
      ? [...new Set(task.biomes.map((value) => String(value ?? '').trim()).filter(Boolean))]
      : []
  );
  const rows = $derived(
    storedIds.map((id) => {
      const option = (biomeOptions || []).find((entry) => conditionId(entry) === id);
      return option
        ? { id, label: conditionLabel(option), icon: conditionIcon(option), known: true }
        : { id, label: id, icon: 'fas fa-circle-question', known: false };
    })
  );
  const title = $derived(text('FABRICATE.Admin.Manager.Environment.Tasks.BiomesTitle', 'Biomes'));
  // A system with no biomes says so, and where they are defined, in the empty line and the picker.
  const hasOptions = $derived((biomeOptions || []).length > 0);
  const noneText = $derived(
    text(
      'FABRICATE.Admin.Manager.Environment.Tasks.BiomesNone',
      'This system has no biomes yet. Add them in Gathering > Settings.'
    )
  );
  const choices = $derived(
    (biomeOptions || [])
      .filter((option) => conditionId(option) && !storedIds.includes(conditionId(option)))
      .map((option) => ({
        id: conditionId(option),
        label: conditionLabel(option),
        icon: conditionIcon(option),
        data: { 'data-gathering-task-biome-option': conditionId(option) },
      }))
  );

  function add(id) {
    const next = String(id ?? '').trim();
    if (next && !storedIds.includes(next)) onUpdateTask({ biomes: [...storedIds, next] });
  }

  async function remove(index) {
    onUpdateTask({ biomes: storedIds.filter((_, at) => at !== index) });
    await tick();
    const removes = list?.querySelectorAll('[data-gathering-task-biome-remove]') ?? [];
    const next = removes[Math.min(index, removes.length - 1)];
    (next ?? picker?.querySelector('button'))?.focus();
  }
</script>

{#snippet addBiome()}
  <div bind:this={picker}>
    <SearchablePopover
      bind:open
      options={choices}
      triggerButton={{ role: 'neutral' }}
      triggerLabel={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.AddBiomeCondition',
        'Add biome'
      )}
      triggerProps={{ 'data-gathering-task-biome-add': '' }}
      panelLabel={title}
      searchPlaceholder={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.SearchBiomes',
        'Search biomes'
      )}
      searchLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.SearchBiomes', 'Search biomes')}
      emptyHint={hasOptions
        ? text('FABRICATE.Admin.Manager.Environment.Tasks.NoBiomesLeft', 'No biomes left')
        : text('FABRICATE.Admin.Manager.Environment.Tasks.NoBiomesYet', 'No biomes yet')}
      emptyDetail={hasOptions
        ? ''
        : text(
            'FABRICATE.Admin.Manager.Environment.Tasks.BiomesWhere',
            'Add them in Gathering > Settings.'
          )}
      horizontalAlign="right"
      onSelect={add}
    />
  </div>
{/snippet}

<GatheringTaskCard
  {title}
  hint={[
    text(
      'FABRICATE.Admin.Manager.Environment.Tasks.BiomesHint',
      'An Automatic environment includes this task when they share a biome. A Manual environment, or a task you add to one by hand, ignores biomes.'
    ),
    d100
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.BiomesHintD100',
          'Per-biome chance modifiers live on each drop rule.'
        )
      : '',
  ]
    .filter(Boolean)
    .join(' ')}
  trailing={addBiome}
  data-gathering-task-biomes
>
  {#if rows.length > 0}
    <ul class="manager-task-biome-list" aria-label={title} bind:this={list}>
      {#each rows as row, index (row.id)}
        <li>
          <ListRow
            name={row.label}
            icon={row.icon}
            markSize={30}
            bodyBasis="fill"
            data-gathering-task-biome={row.id}
          >
            {#snippet badges()}
              {#if !row.known}
                <Chip tone="warning" density="row" data-gathering-task-biome-unknown
                  >{text(
                    'FABRICATE.Admin.Manager.Environment.Tasks.UnknownCondition',
                    'Unknown'
                  )}</Chip
                >
              {/if}
            {/snippet}
            {#snippet trailing()}
              <IconButton
                icon="fas fa-xmark"
                size="28"
                ariaLabel={text(
                  'FABRICATE.Admin.Manager.Environment.Tasks.RemoveAvailabilityCondition',
                  'Remove {name}'
                ).replace('{name}', row.label)}
                data-gathering-task-biome-remove={row.id}
                onclick={() => remove(index)}
              />
            {/snippet}
          </ListRow>
        </li>
      {/each}
    </ul>
  {:else}
    <EmptyState
      inline
      field
      hint={hasOptions
        ? text(
            'FABRICATE.Admin.Manager.Environment.Tasks.BiomesEmpty',
            'No biomes, so every Automatic environment includes this task.'
          )
        : noneText}
      data-gathering-task-biomes-empty={hasOptions ? 'empty' : 'none'}
    />
  {/if}
</GatheringTaskCard>

<style>
  .manager-task-biome-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: var(--fab-space-2);
  }
</style>
