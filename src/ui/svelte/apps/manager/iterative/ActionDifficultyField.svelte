<!-- Svelte 5 runes mode -->
<!--
  The Action editor's difficulty field: a `Well` holding the caption, the picker and its fault and
  kept-value notes; under it the unit's hint, then the bands and outcomes at the resolved
  difficulty, and an example under an adjustment check.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `draft` | the staged action | — | read for `difficulty` |
  | `routed` | the system's `craftingCheck.routed` | `null` | the check the difficulty is measured on |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `edit(change)` | function | no-op | the only write: sets or clears `difficulty` on the draft |

  Invariants:
  - A difficulty is `{ tierId }` or `{ [field]: n }` plus any ignored values; Default deletes it
    only when none remain.
  - A difficulty with an unknown tier or an invalid adjustment keeps its `FaultLine`.
-->
<script>
  import OutcomeLadder from '../../../components/OutcomeLadder.svelte';
  import Callout from '../../../components/Callout.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import ThresholdBandStrip from '../../../components/ThresholdBandStrip.svelte';
  import Well from '../../../components/Well.svelte';
  import { resolveActionDifficulty } from '../../../../../systems/iterative/actionDifficulty.js';
  import { formatCheckAdjustment } from '../../../../../utils/checkAdjustmentFormat.js';
  import { fill } from '../../../../../utils/fillPlaceholders.js';

  import ActionDifficultyPick from './ActionDifficultyPick.svelte';
  import FaultLine from './FaultLine.svelte';
  import {
    difficultyFaults,
    difficultyPicture,
    difficultyUnit,
    dormantKept,
    dormantSentence,
    exampleTarget,
    fieldHint,
    resolvedValue,
    unitLabel,
  } from './iterativeDifficultyModel.js';

  let { draft, routed = null, text = (_key, fallback) => fallback, edit = () => {} } = $props();

  const resolved = $derived(resolveActionDifficulty({ routed, action: draft }));
  const unit = $derived(difficultyUnit(routed));
  const faults = $derived(difficultyFaults(draft.difficulty, routed));
  const dormant = $derived(dormantKept(draft.difficulty, routed));
  const selectId = $props.id();
  const picture = $derived(difficultyPicture({ routed, resolved, text }));
  const example = $derived.by(() => {
    if (unit.unit !== 'adjustment') return '';
    const value = resolvedValue(routed, resolved);
    return fill(
      text(
        'FABRICATE.Admin.Manager.Iterative.Difficulty.Example',
        'For example, a character value of 10 gives a target of {target} at {adjustment}.'
      ),
      {
        target: exampleTarget(unit.kind, value),
        adjustment: formatCheckAdjustment(unit.kind, value) || '—',
      }
    );
  });

  function write(next) {
    edit((action) => {
      if (next === null) delete action.difficulty;
      else action.difficulty = next;
    });
  }
</script>

<div class="manager-iterative-difficulty" data-iterative-difficulty-section>
  <Well data-iterative-difficulty-well>
    <div class="manager-iterative-difficulty-stack">
      <div class="manager-iterative-caption">
        <Kicker for={selectId}>
          {fill(
            text('FABRICATE.Admin.Manager.Iterative.Difficulty.FieldTitle', '{unit} · this action'),
            { unit: unitLabel(routed, text) }
          )}
        </Kicker>
        <p class="manager-iterative-note" id={`${selectId}-hint`} data-iterative-difficulty-hint>
          {fieldHint(routed, text)}
        </p>
      </div>
      <ActionDifficultyPick
        {routed}
        id={selectId}
        describedBy={[faults.length > 0 && `${selectId}-fault`, `${selectId}-hint`]
          .filter(Boolean)
          .join(' ')}
        invalid={faults.length > 0}
        difficulty={draft.difficulty}
        {resolved}
        defaultHint={text(
          'FABRICATE.Admin.Manager.Iterative.Difficulty.DefaultHint',
          'A recipe’s Check tier, else the base'
        )}
        {text}
        onChange={write}
      />
      <FaultLine {faults} id={`${selectId}-fault`} {text} />
      {#each dormant as kept (kept.field)}
        <Callout text={dormantSentence(kept, text)} data-iterative-difficulty-dormant />
      {/each}
    </div>
  </Well>
  {#if picture.bands.length > 0}
    <ThresholdBandStrip
      readonly
      binding="relative"
      bands={picture.bands}
      previewDc={0}
      ariaLabel={text('FABRICATE.Admin.Manager.Checks.Crafting.BandsTitle', 'Outcome bands')}
      data-iterative-difficulty-bands
    />
  {/if}
  {#if picture.scale}<p class="manager-iterative-note">{picture.scale}</p>{/if}
  <OutcomeLadder
    label={text(
      'FABRICATE.Admin.Manager.Iterative.Difficulty.OutcomesLabel',
      'Outcomes on this action'
    )}
    tiers={picture.ladder}
    successLabel={text(
      'FABRICATE.Admin.Manager.Checks.Iterative.CountsSuccess',
      'Counts as success'
    )}
    failureLabel={text(
      'FABRICATE.Admin.Manager.Checks.Iterative.CountsFailure',
      'Counts as failure'
    )}
    data-iterative-difficulty-outcomes
  />
  {#if example}
    <Callout tone="info" text={example} data-iterative-difficulty-example />
  {/if}
</div>

<style>
  .manager-iterative-difficulty {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-difficulty-stack {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }
</style>
