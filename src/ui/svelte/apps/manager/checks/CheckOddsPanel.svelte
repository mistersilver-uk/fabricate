<!-- Svelte 5 runes mode -->
<!--
  The Checks Studio's CHANCE PER OUTCOME histogram. It renders the enumeration `checkOdds.js`
  computed and rolls nothing, so every bar is a real share of a fully enumerated space.

  THE `all N faces` CAPTION IS NOT DRAWN HERE: the rail section's heading row carries it, and a
  second copy could disagree, the head's own fallback being a regex over the AUTHORED formula. IT
  ABSTAINS LOUDLY, a formula outside the enumerable shape rendering a STATED note naming the
  reason rather than an approximation. The bars are a compact `BandedBar`, flat: each row
  announces as a name and a percentage, with its track hidden, and a one-outcome chart is its
  meter drawn in the same band row. No gradient: the band strip's
  full-track semantic scale is the only exemption.
-->
<script>
  import BandedBar from '../../../components/BandedBar.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import { oddsRowTone } from './checkBandModel.js';
  import { ODDS_REASONS, SANDBOX_ABSENT, TASK_ORDER_ABSENT } from './checkOdds.js';
  import { PREVIEW_ABSTENTIONS } from './checkPreviewModel.js';
  import { interpolate } from './checksCopy.js';

  let {
    /**
     * The enumeration view-model built by the route:
     * `{ enumerable, reason, faces, combinations, rows: [{ id, label, percent, success }] }`.
     */
    odds = null,
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  // One sentence per reason code: a shared line would make a refuse-everything predicate
  // indistinguishable from a correct one on the surface a GM actually reads.
  const REASON_COPY = {
    [ODDS_REASONS.parseThrew]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonParseThrew',
      'This formula is not complete yet, so it cannot be read.',
    ],
    [ODDS_REASONS.noDice]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonNoDice',
      'This formula rolls no dice of its own, so there is nothing to chart.',
    ],
    [ODDS_REASONS.tooManyOutcomes]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonTooManyOutcomes',
      'This formula rolls too many dice to work every combination out exactly, and an estimate here would be worse than none.',
    ],
    [ODDS_REASONS.dieModifiers]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonDieModifiers',
      'This die carries a modifier (keep, reroll, explode, clamp), which changes the spread of results.',
    ],
    [ODDS_REASONS.nonUnitCount]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonNonUnitCount',
      'This formula rolls several dice at once, so its results are not evenly spread. Chances are listed for a single die only.',
    ],
    [ODDS_REASONS.nonIntegerFaces]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonNonIntegerFaces',
      'The number of faces on this die is itself rolled, so the outcome space is not fixed.',
    ],
    [ODDS_REASONS.nonNumericDenomination]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonNonNumericDenomination',
      'This is a fudge or coin die rather than a numbered one, so its faces are not values.',
    ],
    [ODDS_REASONS.nonDeterministicRemainder]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonNonDeterministicRemainder',
      'Part of this formula is rolled outside a single plain die — inside brackets, a pool or a function — so its results are not a flat list of faces.',
    ],
    [ODDS_REASONS.stringTerm]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonStringTerm',
      'Part of this formula is not a number or a die. Check for a stray word.',
    ],
    [ODDS_REASONS.unresolvedRollData]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonUnresolvedRollData',
      'This formula does not reduce to a number for the selected actor.',
    ],
    // NOT an enumerability refusal: the formula is enumerable and the missing input is the
    // EXPERIMENT. It shares this branch because the observable is the same, and it names the
    // control that fills it.
    [SANDBOX_ABSENT]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonNoSandboxOrder',
      'A progressive check is counted in results awarded. Type an order of result difficulties under “Preview as” to see how often each count comes up.',
    ],
    [TASK_ORDER_ABSENT]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonNoTaskOrder',
      'A progressive check is counted in results awarded. Give every result in the chosen task’s success set a difficulty to see how often each count comes up.',
    ],
    [ODDS_REASONS.preRollNotEnumerable]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonModifierPrerollNotEnumerable',
      'A bonus on this check is rolled separately in a way that cannot be charted exactly, so no odds are shown.',
    ],
    // The preview abstains before enumerating: the check reads a value it cannot chart.
    [PREVIEW_ABSTENTIONS.needsPreviewActor]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonNeedsPreviewActor',
      'This check reads the character, so there is nothing to chart without one. Choose a character in Preview as.',
    ],
    [PREVIEW_ABSTENTIONS.pathUnresolved]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonAttributePathUnresolved',
      '{actor} is missing a value this check reads ({path}), so it cannot resolve for them.',
    ],
    [PREVIEW_ABSTENTIONS.valueNotNumeric]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonAttributeValueNotNumeric',
      'The value this check reads from {actor} is not a number, so there is nothing to chart for them.',
    ],
    [PREVIEW_ABSTENTIONS.targetInvalid]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonTargetInvalid',
      "This check's target cannot be worked out, so there is nothing to chart. Fix it under The roll.",
    ],
    [PREVIEW_ABSTENTIONS.progressiveUnder]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonProgressiveUnderUnsupported',
      'A progressive check spends its total as a budget, so Lower is better cannot apply and there is nothing to chart.',
    ],
    [ODDS_REASONS.countPathUnresolved]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonCountPathUnresolved',
      '{actor} is missing a value this check reads ({path}), so it cannot resolve for them.',
    ],
    [ODDS_REASONS.countValueNotNumeric]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonCountValueNotNumeric',
      'A value this check reads from {actor} is not a number, so there is nothing to chart for them.',
    ],
    [ODDS_REASONS.countResidualTooLarge]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonCountResidualTooLarge',
      'These dice keep exploding too often to work every result out exactly, and an estimate here would be worse than none.',
    ],
    [ODDS_REASONS.countFaceTriggerNotEnumerable]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonCountFaceTriggerNotEnumerable',
      'A trigger on this check reads individual dice in a way the chart cannot follow, so no odds are shown.',
    ],
    [ODDS_REASONS.countPoolTooLarge]: [
      'FABRICATE.Admin.Manager.Checks.Odds.ReasonCountPoolTooLarge',
      'This pool is more dice than Foundry can roll at once, so there is nothing to chart.',
    ],
  };

  const reasonNote = $derived.by(() => {
    const entry = REASON_COPY[odds?.reason];
    return entry
      ? interpolate(text(entry[0], entry[1]), odds?.reasonData)
      : text(
          'FABRICATE.Admin.Manager.Checks.Odds.ReasonUnknown',
          'The chances for this formula cannot be worked out.'
        );
  });

  const rows = $derived(Array.isArray(odds?.rows) ? odds.rows : []);
  // Rows run worst to best, so each bar takes its rank's hue on the ramp, bounded by its outcome.
  const progressive = $derived(odds?.kind === 'progressive');
  const bands = $derived(
    rows.map((row, index) => ({
      id: row.id,
      name: row.label,
      percent: row.percent,
      fill: oddsRowTone(row, index, rows.length, { progressive }),
    }))
  );
</script>

{#if !odds || odds.kind === null}
  <p class="manager-muted" data-checks-odds-state="no-check">
    {text(
      'FABRICATE.Admin.Manager.Checks.Odds.NoCheck',
      'This activity resolves without a roll, so there are no chances to list.'
    )}
  </p>
{:else if odds.enumerable !== true}
  <p
    class="manager-muted"
    data-checks-odds-state="not-enumerable"
    data-checks-odds-reason={odds.reason}
    data-checks-odds-product={odds.product}
  >
    {reasonNote}
  </p>
{:else if rows.length === 0}
  <p
    class="manager-muted"
    data-checks-odds-state="no-outcomes"
    data-checks-odds-product={odds.product}
  >
    {text(
      'FABRICATE.Admin.Manager.Checks.Odds.NoOutcomes',
      'Add outcome bands to see how often each one comes up.'
    )}
  </p>
{:else}
  <div
    class="manager-checks-odds"
    data-checks-odds-state="enumerated"
    data-checks-odds-direction={odds.direction}
    data-checks-odds-product={odds.product}
  >
    <BandedBar rows={bands} density="compact" />
  </div>
{/if}
