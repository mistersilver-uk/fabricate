<!-- Svelte 5 runes mode -->
<!--
  The recipe-step adapter over `components/SortableList.svelte`. What survives here is
  what is genuinely about a step — its name and description and its duration control — rendered
  through the list's `row` snippet; the geometry, the reorder affordances, the delete, the
  disclosure and the accordion state are the shared list's.

  Reordering is overview-only: with `reorderable` the list draws the grip and the rocker and wires
  `onReorderSteps`, and the requirement tabs pass it false so neither is drawn. Deleting a step
  removes its ingredients, results and tools too, so the parent confirms.

  The chevron is the only opener: clicking the step's copy does not
  expand it, because a whole-row toggle would nest the row's own grip, rocker and delete in a
  button. Ingredients, Results and Tools pass `alwaysOpen`, because a single-expand accordion on a
  tab whose whole subject is the body showed nothing by default; only the non-iterative Overview
  steps card opens one step at a time. With `onUpdateStep` the row's time chip
  becomes an editable duration trigger; otherwise it stays a read-only chip. `removable={false}`
  draws no delete, and an optional `rowMeta(step, index)` snippet draws between the step's copy and
  its time control, outside `.manager-recipe-steps-requirements`, whose chips are control height.
-->
<script>
  import Chip from '../../../components/Chip.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import { fill } from '../../../../../utils/fillPlaceholders.js';
  import { formatTimeRequirement } from '../../../util/localizedRecipeDuration.js';
  import DurationField from '../../../components/DurationField.svelte';
  import SortableList from '../../../components/SortableList.svelte';

  let {
    steps = [],
    reorderable = false,
    alwaysOpen = false,
    // Whether the system applies time requirements. When false the editable duration
    // trigger is hidden and only the read-only chip shows.
    timeRequirementsEnabled = true,
    // An iterative step has no leading duration, so neither the trigger nor the chip is drawn.
    timeHidden = false,
    onReorderSteps = () => {},
    onDeleteStep = () => {},
    onUpdateStep = null,
    removable = true,
    rowMeta = undefined,
    body,
    footer,
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  function stepName(step, index) {
    return step?.name || `${text('FABRICATE.Admin.Manager.Recipe.StepLabel', 'Step')} ${index + 1}`;
  }

  function stepDescription(step) {
    return String(step?.description || '').trim();
  }

  /** Every step body can be open at once, so each delete names its own step. */
  function deleteName(step) {
    const template = text('FABRICATE.Admin.Manager.Recipe.DeleteStepNamed', 'Delete {name}');
    return fill(template, { name: stepLabel(step) });
  }

  /** The list names its controls and its announcement without an index, so the fallback finds one. */
  function stepLabel(step) {
    return stepName(step, steps.indexOf(step));
  }
</script>

<SortableList
  items={steps}
  itemLabel={stepLabel}
  numbered
  {removable}
  {reorderable}
  {alwaysOpen}
  expandable={!alwaysOpen}
  onReorder={(from, to) => onReorderSteps(from, to)}
  onRemove={(step) => onDeleteStep(step.id)}
  rowData={(step) => ({ 'data-recipe-step-id': step.id })}
  removeData={(step) => ({
    'data-recipe-step-delete': step.id,
    ariaLabel: deleteName(step),
    title: deleteName(step),
  })}
  {body}
  {footer}
>
  {#snippet row(step, index)}
    <span class="manager-environment-comp-copy">
      <span class="manager-environment-comp-name">{stepName(step, index)}</span>
      <span class="manager-environment-comp-sub"
        >{stepDescription(step) ||
          text(
            'FABRICATE.Admin.Manager.EnvironmentEditor.Composition.NoDescription',
            'No description'
          )}</span
      >
    </span>
    {#if rowMeta}
      <span class="manager-recipe-step-meta">{@render rowMeta(step, index)}</span>
    {/if}
    {#if !timeHidden}
      <div class="manager-recipe-steps-requirements">
        {#if onUpdateStep && timeRequirementsEnabled}
          <DurationField
            layout="popover"
            value={step.timeRequirement || null}
            ariaLabel={text('FABRICATE.Admin.Manager.Recipe.Duration', 'Duration')}
            onChange={(next) => onUpdateStep(step.id, { timeRequirement: next })}
          />
        {:else}
          <Chip
            class={step.timeRequirement ? '' : 'is-empty'}
            icon="fa-solid fa-clock"
            data-recipe-step-time={step.id}
          >
            <span
              >{step.timeRequirement
                ? formatTimeRequirement(step.timeRequirement)
                : text('FABRICATE.Admin.Manager.Recipe.Instantaneous', 'Instantaneous')}</span
            >
          </Chip>
        {/if}
      </div>
    {/if}
  {/snippet}
</SortableList>

<style>
  .manager-recipe-step-meta {
    display: flex;
    align-items: center;
    flex: 0 0 auto;
  }
</style>
