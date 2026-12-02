<!-- Svelte 5 runes mode -->
<!--
  The Action editor's difficulty field: the one picker for this action, the bands and the outcomes
  at the difficulty it resolves to, and, under an adjustment check, an example. Drawn only while the
  action rolls a usable, relative check that is on.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `draft` | the staged action | — | read for `difficulty` |
  | `routed` | the system's `craftingCheck.routed` | `null` | the check the difficulty is measured on |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `edit(change)` | function | no-op | the only write: sets or clears `difficulty` on the draft |

  Invariants:
  - A difficulty is written as one of `{ tierId }` or `{ [field]: n }`; Default deletes it.
  - A difficulty with an unknown tier or an invalid adjustment keeps its `FaultLine`.
-->
<script>
  import OutcomeLadder from '../../../components/OutcomeLadder.svelte';
  import Callout from '../../../components/Callout.svelte';
  import ThresholdBandStrip from '../../../components/ThresholdBandStrip.svelte';
  import { resolveActionDifficulty } from '../../../../../systems/iterative/actionDifficulty.js';
  import { formatCheckAdjustment } from '../../../../../utils/checkAdjustmentFormat.js';
  import { fill } from '../../../../../utils/fillPlaceholders.js';

  import ActionDifficultyPick from './ActionDifficultyPick.svelte';
  import FaultLine from './FaultLine.svelte';
  import {
    difficultyFaults,
    difficultyPicture,
    difficultySentence,
    difficultyUnit,
    exampleTarget,
    resolvedValue,
    unitLabel,
  } from './iterativeDifficultyModel.js';

  let { draft, routed = null, text = (_key, fallback) => fallback, edit = () => {} } = $props();

  const resolved = $derived(resolveActionDifficulty({ routed, action: draft }));
  const unit = $derived(difficultyUnit(routed));
  const faults = $derived(difficultyFaults(draft.difficulty, routed));
  const picture = $derived(difficultyPicture({ routed, resolved, text }));
  const example = $derived.by(() => {
    if (unit.unit !== 'adjustment') return '';
    const value = resolvedValue(routed, resolved);
    return fill(
      text(
        'FABRICATE.Admin.Manager.Iterative.Difficulty.Example',
        'For example, a character value of 10 is rolled against {target} at {adjustment}.'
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
  <p class="manager-iterative-difficulty-title">
    {fill(text('FABRICATE.Admin.Manager.Iterative.Difficulty.FieldTitle', '{unit} · this action'), {
      unit: unitLabel(routed, text),
    })}
  </p>
  <p class="manager-iterative-note">
    {text(
      'FABRICATE.Admin.Manager.Iterative.Difficulty.FieldHint',
      'Pick a difficulty tier or set a custom value for this action only.'
    )}
  </p>
  <ActionDifficultyPick
    {routed}
    difficulty={draft.difficulty}
    {resolved}
    defaultHint={text(
      'FABRICATE.Admin.Manager.Iterative.Difficulty.DefaultHint',
      'A recipe’s Check tier, else the base'
    )}
    {text}
    onChange={write}
  />
  <FaultLine {faults} sentence={(fault) => difficultySentence(fault, text)} {text} />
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

  .manager-iterative-difficulty-title {
    margin: 0;
    color: var(--fab-text-secondary);
    font-size: 0.72rem;
    font-weight: 600;
  }
</style>
