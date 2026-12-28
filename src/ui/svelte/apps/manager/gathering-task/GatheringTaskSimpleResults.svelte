<!--
  A Simple or legacy straight gathering task's result sets on its Results tab. Under a check that
  is on (`simpleAward` other than `noCheck`) it draws the reserved Success slot and, while results
  on failure are on or the task holds one, the Failure slot, each written through `onUpdateSlot`; a
  Failure set held while those results are off is kept and drawn, but awards nothing. Several success sets
  keep the list. With the check off it draws the success set, and a held Failure set is a notice
  that it awards nothing, with its removal. Whole sets are written through `onUpdateResultGroups`.
  The lead adds that `or…` turns a bare row into a choice, which each set's card draws.
-->
<script>
  import RecipeResultGroupCard from '../recipe/RecipeResultGroupCard.svelte';
  import RecipeResultsSection from '../recipe/RecipeResultsSection.svelte';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import GatheringTaskHeldFailureNotice from './GatheringTaskHeldFailureNotice.svelte';

  let {
    text,
    resultGroups = [],
    // `failure`, `noFailure` or `noCheck`: what the sets award, from the system's check.
    simpleAward = 'noCheck',
    // The task's Failure set, or the empty one its slot draws.
    failureGroup,
    managedItemOptions = [],
    resultKinds = null,
    onUpdateSlot = () => {},
    onUpdateResultGroups = () => {},
  } = $props();

  const isFailureGroup = (group) => group?.role === 'failure';
  const successGroups = $derived(resultGroups.filter((group) => !isFailureGroup(group)));
  // A Simple check that is on: the reserved Success slot, unless an older task holds several.
  const simpleSlots = $derived(simpleAward !== 'noCheck' && successGroups.length <= 1);
  // The Failure slot follows d100's rule: shown while results on failure are on, or while the task
  // holds a Failure set with a result. An empty set an older version kept would leave a slot whose
  // last row cannot be removed.
  const keepsFailure = $derived(failureGroup?.results?.length > 0);
  const failureSlot = $derived(simpleAward === 'failure' || keepsFailure);
  // Simple needs exactly one success set, check on or off, so several block every attempt and the
  // intro says that rather than what a pass awards.
  const SEVERAL_SETS_KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleHintSeveral';
  const severalSets = $derived(successGroups.length > 1);
  // Under what a pass awards, how a result becomes a choice: every Simple set may hold one.
  const choiceHint = $derived(
    text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.ChoiceHint',
      'Turn a result into a choice with or… to offer alternatives, picked by the player or drawn by a roll.'
    )
  );
  const checkHint = $derived.by(() => {
    if (severalSets) return text(SEVERAL_SETS_KEY);
    if (simpleAward === 'failure')
      return text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleHintFailure');
    return keepsFailure
      ? text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleHintFailureKept')
      : text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleHintNoFailure');
  });
  // Several success sets keep the list. Its sets take the success places in order; a set it adds
  // follows the last of them, and the Failure set keeps its place.
  function updateSuccessGroups(nextGroups) {
    const queue = [...nextGroups];
    const merged = resultGroups.flatMap((group) => {
      if (isFailureGroup(group)) return [group];
      return queue.length > 0 ? [queue.shift()] : [];
    });
    const after = merged.findLastIndex((group) => !isFailureGroup(group)) + 1;
    merged.splice(after, 0, ...queue);
    onUpdateResultGroups(merged);
  }
</script>

{#if simpleAward !== 'noCheck'}
  <GatheringTaskCard
    class="manager-task-results-card"
    title={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleTitle')}
    hint={`${checkHint} ${choiceHint}`}
    data-gathering-task-results="simple"
    data-gathering-simple-award={simpleAward}
    data-set-card-scope
  >
    {#if simpleSlots}
      <RecipeResultGroupCard
        group={successGroups[0] || { results: [] }}
        componentOptions={managedItemOptions}
        {resultKinds}
        reservedRole="success"
        staticLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleSuccess')}
        onChange={(nextGroup) => onUpdateSlot('success', nextGroup)}
      />
    {:else}
      <RecipeResultsSection
        resultGroups={successGroups}
        componentOptions={managedItemOptions}
        {resultKinds}
        idPrefix="gathering-task-"
        addsSets={false}
        onChange={updateSuccessGroups}
      />
    {/if}
    {#if failureSlot}
      <RecipeResultGroupCard
        group={failureGroup}
        componentOptions={managedItemOptions}
        {resultKinds}
        failureResultsAllowed={simpleAward === 'failure'}
        reservedRole="failure"
        staticLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.FailureSet')}
        onChange={(nextGroup) => onUpdateSlot('failure', nextGroup)}
      />
    {/if}
  </GatheringTaskCard>
{:else}
  <GatheringTaskCard
    class="manager-task-results-card"
    title={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.Title', 'Results')}
    hint={`${
      severalSets
        ? text(SEVERAL_SETS_KEY)
        : text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Results.StraightHint',
            'Direct gathering awards every item in this one result set without a check.'
          )
    } ${choiceHint}`}
    data-gathering-task-results="straight"
  >
    <RecipeResultsSection
      resultGroups={successGroups}
      componentOptions={managedItemOptions}
      {resultKinds}
      idPrefix="gathering-task-"
      addsSets={successGroups.length === 0}
      onChange={updateSuccessGroups}
    />
    {#if resultGroups.some(isFailureGroup)}
      <GatheringTaskHeldFailureNotice
        {text}
        group={failureGroup}
        reason="checkOff"
        onRemove={() => onUpdateResultGroups(successGroups)}
      />
    {/if}
  </GatheringTaskCard>
{/if}
