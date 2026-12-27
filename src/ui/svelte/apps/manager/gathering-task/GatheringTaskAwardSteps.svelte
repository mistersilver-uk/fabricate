<!-- Svelte 5 runes mode -->
<!--
  A Progressive gathering task's Award steps: the heading, the system's award-card sentence and
  the component-DC sentence, the task's "Allow player result re-ordering" switch, then its one
  result set's steps in the order the total is spent down them, drawn by the shared
  `ProgressiveStageList`, each with the plain text "Reached at ≥N" from the rail's own reader
  (`progressiveSteps`) under the system's award mode. A step whose component has no DC of 1 or
  more reads "No DC", as the player's list reads it, and says why in that text's place. With no
  step, one empty state and the "Add award step" adder; each pick appends a step, so a component
  picked twice is two steps. A task still holding several success sets from another mode passes
  `sets`, the caller's result-set editor: the intro then says no attempt can start until the others
  are removed, and the switch stays above it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `task` | the task draft | required | Reads `resultGroups` and `allowPlayerResultReorder`. |
  | `system` | `{ gatheringCraftingCheck }` | `null` | The award card the sentence and thresholds read. |
  | `componentOptions` | option[] | `[]` | The projected components, with `difficulty` and `complications`. |
  | `macroNames` / `triggerLabels` | `Map` | `undefined` | A step complication's sentence names, as `ProgressiveStageList`'s. |
  | `onChangeSet(nextSet)` | function | no-op | The set, edited whole; the caller keeps it the task's only set. |
  | `onUpdateTask(patch)` | function | no-op | The switch's patch: `allowPlayerResultReorder` `false`, or `undefined` for on, which no draft holds and the normalizer stores as no key. |
  | `onOpenComponent(id)` | function | no-op | A step's Edit. |
  | `sets` | snippet | `null` | The several-sets editor, drawn in the steps' place under the switch. |
-->
<script>
  import { tick } from 'svelte';

  import EmptyState from '../../../components/EmptyState.svelte';
  import { fromValue } from '../../../components/pickerRowKinds.js';
  import { componentCatalogue, uniqueRowKeys } from '../../../components/resultRows.js';
  import SearchablePopover from '../../../components/SearchablePopover.svelte';
  import ToggleCard from '../../../components/ToggleCard.svelte';
  import { newDraftId } from '../../../util/draftId.js';
  import { localizeOr as text } from '../../../util/localizeOr.js';
  import ProgressiveStageList from '../ProgressiveStageList.svelte';
  import { progressiveAwardNote, progressiveSteps } from './gatheringProgressiveTryModel.js';

  let {
    task,
    system = null,
    componentOptions = [],
    macroNames = undefined,
    triggerLabels = undefined,
    onChangeSet = () => {},
    onUpdateTask = () => {},
    onOpenComponent = () => {},
    sets = null,
  } = $props();

  const RECIPE = 'FABRICATE.Admin.Manager.Recipe.';
  const TRY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';

  const set = $derived(
    (Array.isArray(task?.resultGroups) ? task.resultGroups : []).find(
      (group) => group && group.role !== 'failure'
    ) ?? { results: [] }
  );
  const results = $derived(Array.isArray(set.results) ? set.results : []);
  const rowKeys = $derived(uniqueRowKeys(results));
  const allowReorder = $derived(task?.allowPlayerResultReorder !== false);
  // The rail's reader, so a step's "Reached at" here and on the rail's ladder cannot differ.
  const steps = $derived(
    progressiveSteps({ task: { resultGroups: [set] }, system, components: componentOptions })
  );
  const awardNote = $derived(progressiveAwardNote(system, text));
  const catalogue = $derived(componentCatalogue(componentOptions));
  const pickerOptions = $derived(
    (componentOptions || []).map(({ id, name, img }) => ({ id, label: name, img }))
  );
  const componentOf = (item) =>
    (componentOptions || []).find((option) => option.id === item?.componentId);
  const nameOf = (item) => componentOf(item)?.name || text(`${RECIPE}UnnamedResult`, 'this result');
  const removeName = (item) =>
    text(`${RECIPE}RemoveNamed`, 'Remove {name}', { name: nameOf(item) });
  const openHint = $derived(
    text(`${RECIPE}OpenComponentDifficulty`, 'Edit difficulty and complications on the component')
  );
  const addLabel = $derived(
    text('FABRICATE.Admin.Manager.Environment.Tasks.Results.AwardSteps.Add', 'Add award step')
  );

  // Each step's reading by its result's id, so a hole in the stored list never shifts a row onto
  // another's threshold; a result with no id is read at its place among the readable ones.
  const stepById = $derived(new Map(steps.map((step) => [step.id, step])));
  const readable = $derived(results.filter(Boolean));
  const stepOf = (item) => (item?.id ? stepById.get(item.id) : steps[readable.indexOf(item)]);

  /** A step's threshold text, or why it has none. */
  function thresholdOf(item) {
    const threshold = stepOf(item)?.threshold;
    if (threshold === null || threshold === undefined) {
      return {
        text: text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.AwardSteps.NoDc',
          'Needs a DC to save'
        ),
        tone: 'danger',
      };
    }
    // The rail's own key, so the two "Reached at" read alike.
    return text(`${TRY}StepReachedAt`, 'Reached at ≥{threshold}', { threshold });
  }

  const write = (next) => onChangeSet({ ...set, results: next });
  let root = $state(null);
  // A removed step's focus moves to the step taking its place, else the one before, else the adder.
  async function remove(item) {
    const index = results.indexOf(item);
    write(results.filter((entry) => entry !== item));
    await tick();
    const rows = root?.querySelectorAll('[data-recipe-result-row]') ?? [];
    const target = rows[Math.min(index, rows.length - 1)] ?? null;
    const control = target
      ? target.querySelector('button:not([disabled]), input:not([disabled])')
      : root?.querySelector('[data-recipe-add="result-item"]');
    control?.focus();
  }
  function reorder(from, to) {
    if (from === to || from < 0 || to < 0 || from >= results.length || to >= results.length) return;
    const next = results.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    write(next);
  }
</script>

<section class="fab-stack" data-gap="3" data-gathering-task-award-steps bind:this={root}>
  <div class="manager-recipe-tab-intro">
    <h2 class="manager-recipe-tab-title">
      {text('FABRICATE.Admin.Manager.Environment.Tasks.Results.AwardSteps.Title', 'Award steps')}
    </h2>
    <p class="manager-muted" data-gathering-task-award-intro>
      {#if sets}
        {text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.ProgressiveHintSeveral',
          'Progressive spends one result set, so no attempt can start until you remove the others.'
        )}
      {:else}
        {awardNote}
        {text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.AwardSteps.DcNote',
          'DCs are set on the component, and a component can appear more than once to award several of it.'
        )}
      {/if}
    </p>
  </div>

  <ToggleCard
    variant="is-info"
    icon="fas fa-arrow-down-a-z"
    section="allow-player-result-reorder"
    field="allowPlayerResultReorder"
    title={text(`${RECIPE}AllowPlayerResultReorderTitle`, 'Allow player result re-ordering')}
    sub={allowReorder
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.AwardSteps.ReorderOn',
          'Players may drag the steps to change which awards they reach first.'
        )
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.AwardSteps.ReorderOff',
          'The order below is fixed; players cannot change it.'
        )}
    toggleLabel={text(`${RECIPE}AllowPlayerResultReorderToggle`, 'Allow player result re-ordering')}
    on={allowReorder}
    // On clears the key rather than writing `true`, so off and on again leaves the draft as saved.
    onToggle={(next) => onUpdateTask({ allowPlayerResultReorder: next ? undefined : false })}
  />

  {#if sets}
    {@render sets()}
  {:else if results.length === 0}
    <EmptyState
      compact
      icon="fas fa-layer-group"
      title={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.AwardSteps.EmptyTitle',
        'No award steps yet'
      )}
      hint={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.AwardSteps.EmptyHint',
        'Add at least one award step; a task with none cannot be saved.'
      )}
      data-gathering-task-award-empty=""
    />
    {@render adder()}
  {:else}
    <ProgressiveStageList
      items={results}
      itemKey={(_item, index) => rowKeys[index]}
      {componentOptions}
      activity="gathering"
      {catalogue}
      recipeItemHook
      rowData={() => ({ 'data-recipe-result-row': '' })}
      removeData={(item) => ({
        'data-recipe-remove': 'result-item',
        ariaLabel: removeName(item),
        title: removeName(item),
      })}
      difficultyDataAttr="data-recipe-result-difficulty"
      editDataAttr="data-recipe-result-edit"
      itemLabel={nameOf}
      dcLabel={text(`${RECIPE}DifficultyShort`, 'DC')}
      dcUnsetLabel={text(`${TRY}StepNoDc`, 'No DC')}
      editLabel={text(`${RECIPE}EditDifficulty`, 'Edit')}
      editTitle={openHint}
      editAriaLabel={(item) => `${openHint} — ${componentOf(item)?.name}`}
      {macroNames}
      {triggerLabels}
      {thresholdOf}
      adderClass="fabricate-set-card-adder"
      onItemChange={(item, index, value) =>
        write(results.map((entry, at) => (at === index ? fromValue(item, value) : entry)))}
      onReorder={reorder}
      onRemove={remove}
      {adder}
      {onOpenComponent}
    />
  {/if}
</section>

{#snippet adder()}
  <SearchablePopover
    options={pickerOptions}
    pickerClass="manager-recipe-component-picker manager-recipe-add-component"
    triggerButton={{ role: 'dashed' }}
    triggerClass="manager-recipe-add-component-trigger manager-recipe-add-result"
    triggerIcon="fas fa-plus"
    triggerLabel={addLabel}
    ariaLabel={addLabel}
    triggerAddMarker="result-item"
    panelLabel={text(`${RECIPE}PickComponent`, 'Pick component')}
    searchPlaceholder={text(`${RECIPE}ComponentSearchPlaceholder`, 'Search components...')}
    searchLabel={text(`${RECIPE}ComponentSearchPlaceholder`, 'Search components...')}
    emptyHint={text(`${RECIPE}NoComponentsDefined`, 'No components defined')}
    showChevron={false}
    onSelect={(id) => write([...results, { id: newDraftId(), componentId: id, quantity: 1 }])}
  />
{/snippet}
