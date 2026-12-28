<!--
  The gathering task's Biomes card: an "Add biome" picker in its head over one row per stored biome
  id (`GatheringTaskBiomeRow`), each with its own Remove. An id the system's vocabulary no longer
  holds draws its raw id with an "Unknown" chip, so every stored id can still be removed. Where the
  system's `mode` rolls a check, each row also takes the biome's check term (`biomeCheckTerms`):
  its Roll, and its DC shift where `checkConfig` reads one; the title and help say so, a place with
  several biomes names the `aggregation` rule they combine under, and a stored value the mode does
  not read is counted as kept. Writes through `onUpdateTask`; removing a biome removes its term
  with it. Adding returns focus to the picker, and removing moves it to the next row's Remove, else
  to the picker.
-->
<script>
  import { tick } from 'svelte';

  import Caption from '../../../components/Caption.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import SearchablePopover from '../../../components/SearchablePopover.svelte';
  import GatheringTaskBiomeRow from './GatheringTaskBiomeRow.svelte';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import {
    biomeTermOf,
    biomeTermsView,
    withBiomeTermPatch,
    withoutBiome,
  } from './gatheringTaskBiomeTerms.js';
  import { conditionIcon, conditionId, conditionLabel } from './taskEditorLookups.js';

  let {
    text,
    task,
    biomeOptions = [],
    mode = null,
    checkConfig = null,
    aggregation = 'strongestOfEach',
    onUpdateTask = () => {},
  } = $props();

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
  const view = $derived(biomeTermsView({ mode, checkConfig, task }));
  const title = $derived(
    view.rolls
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.BiomesTermsTitle',
          'Biomes and biome modifiers'
        )
      : text('FABRICATE.Admin.Manager.Environment.Tasks.BiomesTitle', 'Biomes')
  );
  const placeHint = $derived(
    text(
      'FABRICATE.Admin.Manager.Environment.Tasks.BiomesHint',
      'An Automatic environment includes this task when they share a biome. A Manual environment, or a task you add to one by hand, ignores biomes.'
    )
  );
  const modeHint = $derived.by(() => {
    if (mode === 'd100') {
      return text(
        'FABRICATE.Admin.Manager.Environment.Tasks.BiomesHintD100',
        'Per-biome chance modifiers live on each drop rule.'
      );
    }
    if (!view.rolls) return '';
    const roll = text(
      'FABRICATE.Admin.Manager.Environment.Tasks.BiomesHintRoll',
      'In a place with a biome, its Roll counts toward the gathering check: a positive Roll helps and a negative one hinders. It can be a number or a dice expression, which may read character values.'
    );
    const shift = text(
      'FABRICATE.Admin.Manager.Environment.Tasks.BiomesHintShift',
      'Its DC shift moves the task’s DC: a positive shift makes the attempt harder.'
    );
    return view.shifts ? `${roll} ${shift}` : roll;
  });
  const ruleNames = {
    strongestOfEach: [
      'FABRICATE.Admin.Manager.Environment.Rules.BiomeAggregationStrongestOfEach',
      'Strongest of each',
    ],
    cumulative: [
      'FABRICATE.Admin.Manager.Environment.Rules.BiomeAggregationCumulative',
      'Cumulative',
    ],
    dominant: [
      'FABRICATE.Admin.Manager.Environment.Rules.BiomeAggregationDominant',
      'Dominant biome',
    ],
  };
  const ruleName = $derived(text(...(ruleNames[aggregation] ?? ruleNames.strongestOfEach)));
  const combines = $derived.by(() => {
    if (!view.rolls || rows.length < 2) return '';
    const sentence = view.shifts
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.BiomesCombineShifts',
          'In a place with several of these biomes, the rolls and DC shifts combine under this system’s Biome modifiers rule: {rule}.'
        )
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.BiomesCombine',
          'In a place with several of these biomes, the rolls combine under this system’s Biome modifiers rule: {rule}.'
        );
    return sentence.replace('{rule}', ruleName);
  });
  const keptOff = $derived.by(() => {
    const n = view.kept.rolls;
    if (n === 0) return '';
    const one = n === 1;
    if (view.kept.withShifts) {
      return one
        ? text(
            'FABRICATE.Admin.Manager.Environment.Tasks.BiomesKeptTermsOne',
            '1 biome’s Roll or DC shift is kept but not used while the check is off.'
          )
        : text(
            'FABRICATE.Admin.Manager.Environment.Tasks.BiomesKeptTerms',
            '{n} biomes’ Rolls and DC shifts are kept but not used while the check is off.'
          ).replace('{n}', String(n));
    }
    return one
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.BiomesKeptRollsOne',
          '1 biome’s Roll is kept but not used while the check is off.'
        )
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.BiomesKeptRolls',
          '{n} biomes’ Rolls are kept but not used while the check is off.'
        ).replace('{n}', String(n));
  });
  const shiftReasons = {
    mode: [
      'FABRICATE.Admin.Manager.Environment.Tasks.BiomesKeptShiftsMode',
      'DC shifts are kept but not used: only a Routed check with relative tiers reads them.',
    ],
    fixed: [
      'FABRICATE.Admin.Manager.Environment.Tasks.BiomesKeptShiftsFixed',
      'DC shifts are kept but not used with fixed roll bands.',
    ],
    scope: [
      'FABRICATE.Admin.Manager.Environment.Tasks.BiomesKeptShifts',
      'DC shifts are kept but not used, as this system’s check reads no task’s DC.',
    ],
    evaluation: [
      'FABRICATE.Admin.Manager.Environment.Tasks.BiomesKeptShiftsEvaluation',
      'DC shifts are kept but not used: only a check that rolls a total over a DC reads them.',
    ],
  };
  const keptLines = $derived(
    [keptOff, view.kept.shifts ? text(...shiftReasons[view.kept.shifts]) : ''].filter(Boolean)
  );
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

  // The picker offers only unpicked ids, so an add is always new.
  function add(id) {
    onUpdateTask({ biomes: [...storedIds, id] });
  }

  function writeTerm(biomeId, patch) {
    onUpdateTask(withBiomeTermPatch(task, biomeId, patch));
  }

  async function remove(index) {
    onUpdateTask(withoutBiome(task, storedIds, storedIds[index]));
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
  hint={[placeHint, modeHint].filter(Boolean).join(' ')}
  trailing={addBiome}
  data-gathering-task-biomes
  data-gathering-task-biomes-terms={view.rolls ? (view.shifts ? 'shifts' : 'rolls') : 'none'}
>
  {#if rows.length > 0}
    <ul class="manager-task-biome-list" aria-label={title} bind:this={list}>
      {#each rows as row, index (row.id)}
        <li>
          <GatheringTaskBiomeRow
            {text}
            {row}
            {view}
            term={biomeTermOf(task, row.id)}
            onTerm={(patch) => writeTerm(row.id, patch)}
            onRemove={() => remove(index)}
          />
        </li>
      {/each}
    </ul>
    {#if combines}
      <Caption text={combines} data-gathering-task-biomes-combine={aggregation} />
    {/if}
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
  {#each keptLines as line (line)}
    <Caption text={line} data-gathering-task-biomes-kept />
  {/each}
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
