<!--
  The gathering task's "Consumed on the attempt" card: the ingredient-set rows a Tool's repair set
  uses, chromeless, over the task's `consumedRequirements`, each edit written through
  `onUpdateTask({ consumedRequirements })`. A row names a component, an essence total or a tag,
  with no currency and no All-of; "or…" turns it into an any-one-of group. `catalogue` is the task
  studio's `consumedCatalogue`: the components, essences and tags a row may name.
-->
<script>
  import Chip from '../../../components/Chip.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import RecipeIngredientSetCard from '../recipe/RecipeIngredientSetCard.svelte';
  import GatheringTaskCard from './GatheringTaskCard.svelte';

  let { text, task, catalogue = null, onUpdateTask = () => {} } = $props();

  const groups = $derived(
    Array.isArray(task?.consumedRequirements) ? task.consumedRequirements : []
  );
  const consumedSet = $derived({ id: 'gathering-task-consumed', ingredientGroups: groups });
  // A system with nothing a row could name draws the way to fill it, unless rows are stored.
  const nothingToName = $derived(
    ['componentOptions', 'essenceOptions', 'itemTags'].every(
      (key) => !Array.isArray(catalogue?.[key]) || catalogue[key].length === 0
    )
  );
</script>

{#snippet optional()}
  <Chip tone="subtle" density="row" data-gathering-task-consumed-optional=""
    >{text('FABRICATE.App.Crafting.Check.Optional', 'Optional')}</Chip
  >
{/snippet}

<GatheringTaskCard
  class="manager-task-consumed-card"
  title={text('FABRICATE.Admin.Manager.Environment.Tasks.ConsumedTitle', 'Consumed on the attempt')}
  hint={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.ConsumedHint',
    'What the character spends to make the attempt: bait on a line, oil down a shaft. Empty is the default and the task then consumes nothing. A row can name a component, an essence total or a tag, and it is spent whether the attempt succeeds or fails. Turn a row into a choice with or… and any one of its alternatives will do.'
  )}
  trailing={optional}
  data-gathering-task-consumed=""
>
  {#if nothingToName && groups.length === 0}
    <EmptyState
      compact
      icon="fas fa-box-open"
      title={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.ConsumedLibraryEmptyTitle',
        'Nothing in this system to consume'
      )}
      hint={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.ConsumedLibraryEmptyHint',
        'Open the Components page from the left rail to add components first.'
      )}
      data-gathering-task-consumed-library-empty=""
    />
  {:else}
    <RecipeIngredientSetCard
      set={consumedSet}
      chromeless
      componentOptions={catalogue?.componentOptions ?? []}
      essenceOptions={catalogue?.essenceOptions ?? []}
      itemTags={catalogue?.itemTags ?? []}
      tagComponentCounts={catalogue?.tagComponentCounts ?? null}
      currencyEnabled={false}
      emptyHint={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.ConsumedEmpty',
        'Nothing is consumed. The attempt costs stamina and tool wear only.'
      )}
      adderLabel={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.AddConsumed',
        'Add consumed requirement'
      )}
      anyOneOfHint={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.AnyOneOfConsumedHint',
        'any one of these is spent'
      )}
      onChange={(nextSet) => onUpdateTask({ consumedRequirements: nextSet.ingredientGroups || [] })}
    />
  {/if}
</GatheringTaskCard>
