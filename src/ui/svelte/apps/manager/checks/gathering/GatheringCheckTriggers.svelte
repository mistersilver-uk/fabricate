<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering › Triggers in every mode: the shared trigger list with gathering's condition
  kinds, its presets and its "And in the world" step. d100 reads its own face and its outcome
  step offers a shift to the drop chances in place of a forced success. A trigger the held
  preview roll fired says so on its row. The crafting editors are not involved.

  Props: `mode` (`simple` | `routed` | `progressive` | `d100`), `value` (the slot's draft, d100's
  being its rule), `breakageAuthority`, `events`, `limits`, `previewResult` (the rail's held
  roll) and `onChange(nextDraft)`.
-->
<script>
  import { localizeOr } from '../../../../util/localizeOr.js';
  import { randomId } from '../../../../../../utils/randomId.js';
  import { normalizeCheckEvaluation } from '../../../../../../systems/normalize/checkEvaluation.js';
  import { routedOutcomeOrder } from '../../../../../../systems/checkRouting.js';
  import CheckTriggers from '../CheckTriggers.svelte';
  import { withCheckBreakage } from '../checkDraftClone.js';
  import { triggerDiceGroups } from '../checkTriggerPresets.js';
  import { gatheringConditionTypes } from '../checksSelectOptions.js';
  import GatheringD100TriggerOutcome from './GatheringD100TriggerOutcome.svelte';
  import GatheringTriggerEffects from './GatheringTriggerEffects.svelte';
  import { previewFiredIds } from './gatheringPreviewFired.js';
  import { gatheringTriggerPresets } from './gatheringTriggerPresets.js';

  let {
    mode: slot = 'simple',
    value = null,
    breakageAuthority = 'toolSpecific',
    events = [],
    limits = undefined,
    previewResult = null,
    onChange = () => {},
  } = $props();

  const d100 = $derived(slot === 'd100');
  const checkDriven = $derived(breakageAuthority === 'checkDriven');
  const evaluation = $derived(normalizeCheckEvaluation(value?.evaluation));
  const counting = $derived(!d100 && evaluation.product === 'count');
  const fixedBands = $derived(slot === 'routed' && value?.type === 'fixed');
  const rollFormula = $derived(d100 ? '' : value?.rollFormula || '');
  const outcomes = $derived(
    slot === 'routed' ? (fixedBands ? value?.fixedOutcomes : value?.relativeOutcomes) : []
  );
  const outcomeOptions = $derived(
    (Array.isArray(outcomes) ? outcomes : []).map((outcome) => ({
      id: outcome.id,
      name: outcome.name,
    }))
  );
  const lowestTierId = $derived(
    slot === 'routed'
      ? (routedOutcomeOrder({ ...value, type: value?.type, evaluation })[0] ?? null)
      : null
  );
  const conditionKinds = $derived(gatheringConditionTypes(slot, { counting, fixedBands }));
  const diceGroups = $derived(triggerDiceGroups({ evaluation, rollFormula }, localizeOr));
  const triggers = $derived(value?.checkBreakage?.triggers ?? []);
  const libraryEvents = $derived(Array.isArray(events) ? events : []);
  const eventNames = $derived(
    Object.fromEntries(libraryEvents.map((event) => [event?.id, event?.name || event?.id]))
  );
  const presets = $derived(
    gatheringTriggerPresets({
      slot,
      diceGroups,
      evaluation,
      checkDriven,
      eventId: libraryEvents.find((event) => event?.enabled !== false)?.id ?? null,
      failureRule: value?.failureRule,
      newId: randomId,
    })
  );
  const firedIds = $derived(
    d100
      ? []
      : previewFiredIds(triggers, previewResult, {
          slot,
          fixedBands,
          direction: evaluation.direction,
        })
  );
  const copy = $derived({
    presetsLead: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.PresetsLead'),
    empty: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.Empty'),
    breakUnavailable: localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Triggers.BreakUnavailable'
    ),
  });
</script>

{#snippet worldStep(trigger, change)}
  <GatheringTriggerEffects {trigger} {change} events={libraryEvents} {limits} />
{/snippet}
{#snippet d100OutcomeStep(trigger, change)}
  <GatheringD100TriggerOutcome {trigger} {change} />
{/snippet}

<CheckTriggers
  value={value?.checkBreakage || null}
  {rollFormula}
  kind={d100 ? 'simple' : slot}
  {outcomeOptions}
  showBreakTools={checkDriven}
  {evaluation}
  {lowestTierId}
  {conditionKinds}
  {presets}
  outcomeStep={d100 ? d100OutcomeStep : null}
  effectsStep={worldStep}
  effectsLegend={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.WorldLegend')}
  {firedIds}
  {eventNames}
  {copy}
  onChange={(checkBreakage) => onChange(withCheckBreakage(slot, value, checkBreakage))}
/>
