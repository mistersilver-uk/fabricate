<!-- Svelte 5 runes mode -->
<!--
  StepRequirementsList renders an explicit multi-step (`simple`-mode) recipe's
  per-step required materials as a static preview — not a live run tracker. A
  stepped recipe stores its ingredient sets on `steps[]`, so the browse
  detail body reads `recipe.steps` (projected by CraftingListingBuilder) and shows
  each step's materials in order.

  Each step is a semantic list item in an ordered list (the sequence is the point).
  A step block renders INPUTS ONLY — its Have/Need/Missing IoTable is passed
  `result={null}` so no per-step Output group is emitted; the single emphasized
  PRODUCES row is the recipe's terminal product, rendered once by SimpleRecipeBody
  outside this list. `simple` mode enforces exactly one ingredient set per step, so
  each step has exactly one IoTable.

  This is deliberately distinct from ProgressiveBody (which carries player-reorder
  + per-stage status semantics irrelevant to a read-only preview): there are no
  drag/keyboard/reorder affordances here.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import { formatTimeRequirementCompact } from '../../../util/localizedRecipeDuration.js';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import IoTable from './IoTable.svelte';

  let {
    steps = [],
    // The requirement rail's interaction state. Only the step the engine
    // would execute next receives it; every other step renders an inert preview,
    // because an allocation authored against a step the engine is not on would be
    // dropped engine-side anyway and the rail must not imply otherwise. Which step is
    // interactive and which step the recomputed craftability describes are separate
    // questions with separate answers, so they read separate ids below.
    rail = {},
    activeStepId = null,
    // The step the model's top-level projection was built from — always the FIRST
    // execution step. It is NOT the active step while a run is parked on a later one,
    // which is exactly the case `activeCraftability` below must not be applied to.
    displayedStepId = null,
    // The store's re-evaluated craftability for the DISPLAYED step's set. The step
    // projection's own baked craftability predates any in-session option override or
    // essence allocation, so the displayed step reads this instead — otherwise the
    // tiles would stop matching the plan the craft consumes.
    activeCraftability = null,
  } = $props();

  const items = $derived(Array.isArray(steps) ? steps : []);
  const durationTitle = $derived(localize('FABRICATE.App.Crafting.Detail.Duration'));

  function isActiveStep(step) {
    return Boolean(activeStepId) && step?.id === activeStepId;
  }

  function isDisplayedStep(step) {
    return Boolean(displayedStepId) && step?.id === displayedStepId;
  }

  // The recomputed value describes ONE step: the one it was projected from. The active
  // and displayed steps coincide until a run is parked past the first step, and keying
  // this on the ACTIVE step then painted that step with the first step's requirements,
  // consumption plan and tools — so both blocks read identically and the player was
  // told to gather materials for a step they had already finished. Every step other
  // than the displayed one renders its own baked projection.
  function craftabilityFor(step) {
    if (isDisplayedStep(step) && activeCraftability) return activeCraftability;
    return step?.ingredientSets?.[0]?.craftability ?? null;
  }

  function railFor(step) {
    return isActiveStep(step)
      ? { ...rail, inProgress: rail.readOnly === true }
      : { readOnly: true };
  }
</script>

<div class="crafting-steps" data-recipe-section="steps">
  <p class="crafting-steps-hint" data-recipe-section="steps-hint">
    <i class="fas fa-list-ol" aria-hidden="true"></i>
    {localize('FABRICATE.App.Crafting.Detail.MultiStepHint', { count: items.length })}
  </p>
  <ol class="crafting-steps-list">
    {#each items as step, index (step.id ?? index)}
      <li
        class="crafting-step"
        data-recipe-step
        aria-label={localize('FABRICATE.App.Crafting.Detail.StepLabel', {
          index: index + 1,
          name: step.label,
        })}
      >
        <InspectorCard>
          <div class="crafting-step-body">
            <p class="crafting-step-label" data-recipe-step-label>
              <span class="crafting-step-ordinal" aria-hidden="true">{index + 1}</span>
              <span class="crafting-step-name">{step.label}</span>
              {#if step.duration}
                <span
                  class="crafting-step-duration"
                  data-recipe-step-duration
                  role="img"
                  title={durationTitle}
                  aria-label={`${durationTitle}: ${formatTimeRequirementCompact(step.duration)}`}
                >
                  <i class="fas fa-clock" aria-hidden="true"></i>
                  <span>{formatTimeRequirementCompact(step.duration)}</span>
                </span>
              {/if}
            </p>
            <!-- INPUTS ONLY: result={null} suppresses IoTable's Output group. Intermediate
             step yields are not shown; the terminal PRODUCES row is rendered once by
             SimpleRecipeBody. -->
            <IoTable
              craftability={craftabilityFor(step)}
              result={null}
              idPrefix={`fabricate-req-step-${step.id ?? index}`}
              nested
              stepId={step.id ?? ''}
              {...railFor(step)}
              setId={step.ingredientSets?.[0]?.id ?? ''}
            />
          </div>
        </InspectorCard>
      </li>
    {/each}
  </ol>
</div>

<style>
  .crafting-steps {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
  }

  .crafting-steps-hint {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    margin: 0;
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .crafting-steps-list {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    margin: 0;
    padding: 0;
    list-style: none;
    counter-reset: crafting-step;
  }

  .crafting-step-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
  }

  /* NOT a kicker, and deliberately OUT OF SCOPE for the conversion. This label is the only
     one of the candidates whose content is authored GM data rather than a fixed localized
     category word, and it is the step's HEADLINE: converting it to the 8.5px
     `--fab-text-subtle` rung collapsed it onto the same level as the "Requirements" label
     BENEATH it, and left it smaller and fainter than both the 11px accent ordinal to its left
     and the 10px duration chip to its right — so a duration chip became the most prominent
     text in the row. A shape that ranks below the things it introduces is not the shape the
     kicker names, so the type half stays here until the hierarchy is designed rather than
     inherited. */
  .crafting-step-label {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--fab-text-muted);
  }

  .crafting-step-ordinal {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
    width: 20px;
    height: 20px;
    border-radius: 999px;
    background: var(--fab-accent-soft);
    color: var(--fab-accent);
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .crafting-step-name {
    min-width: 0;
    flex: 1 1 auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .crafting-step-duration {
    display: inline-flex;
    align-items: center;
    flex: 0 0 auto;
    gap: var(--fab-space-1);
    padding: var(--fab-space-2xs) var(--fab-space-chip);
    border: 1px solid var(--fab-border);
    border-radius: 999px;
    background: var(--fab-surface-raised);
    color: var(--fab-text-muted);
    font-size: 10px;
    font-family: var(--fab-font-mono);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    letter-spacing: normal;
    text-transform: none;
    white-space: nowrap;
  }

  .crafting-step-duration i {
    font-size: 9px;
    line-height: 1;
  }
</style>
