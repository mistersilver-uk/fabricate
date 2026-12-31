<!-- Svelte 5 runes mode -->
<!--
  Unified per-check trigger editor. One trigger list per check, ALWAYS rendered, each pairing an
  expressive dice-matching CONDITION with three effects: `outcome` forces an automatic success or
  failure under BOTH breakage authorities; `breakTools` is authored and applied ONLY under
  `checkDriven`; and `tierStep` moves the rolled outcome tier, routed only and deliberately NOT
  gated on `showBreakTools`, stepping not being a breakage concept.

  An `outcomeTier` condition cannot force an outcome — the routed tier resolves AFTER the forced
  outcome would run — so its outcome segments are pinned to No effect and disabled. It CAN step.

  Controlled. Dice groups come from `triggerDiceGroups`, so a `diceGroup` trigger targets a group
  by its evaluated-term index, and `kind` selects which condition types are offered. A counting
  check reads its pool as the one group and its total as net successes. Each trigger
  is a collapsible `RuleRow`, and the presets are the unauthored one.
-->
<script>
  import { tick } from 'svelte';
  import Field from '../../../components/Field.svelte';
  import Button from '../../../components/Button.svelte';
  import CheckTriggerCondition from './CheckTriggerCondition.svelte';
  import CheckTriggerTierStep from './CheckTriggerTierStep.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { interpolate } from './checksCopy.js';
  import { randomId as newId } from '../../../../../utils/randomId.js';
  import {
    buildPresetTrigger,
    checkTriggerPresets,
    countPoolDiceGroup,
    triggerDiceGroups,
  } from './checkTriggerPresets.js';
  import {
    TIER_LIST_JOIN,
    summariseCondition,
    summariseHeadline,
    summariseRule,
  } from './checkTriggerSummary.js';
  import {
    CONDITION_OPERATORS,
    DICE_AGGREGATES,
    OUTCOME_CHOICES,
    conditionTypesFor,
    diceGroupOptions,
    localizedOptions,
  } from './checksSelectOptions.js';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import ToggleCard from '../../../components/ToggleCard.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import RuleRow from '../../../components/RuleRow.svelte';

  let {
    value = null,
    rollFormula = '',
    kind = 'simple',
    outcomeOptions = [],
    showBreakTools = false,
    // The check's evaluation: a roll-under check's best face is 1, so the presets follow it.
    evaluation = null,
    // A routed check's lowest-ranked tier, which the count Botch preset targets.
    lowestTierId = null,
    // A gathering check's own kinds, presets and world step; each defaults to the shared output.
    conditionKinds = null,
    presets: givenPresets = null,
    outcomeStep: givenOutcomeStep = null,
    effectsStep = null,
    effectsLegend = '',
    // Ids of the triggers the held preview roll fired, drawn as a Fired state on their rows.
    firedIds = [],
    eventNames = {},
    copy = {},
    onChange = () => {},
  } = $props();

  const triggers = $derived(Array.isArray(value?.triggers) ? value.triggers : []);

  // Dice groups in evaluated-term order; a counting check reads its pool as the one group.
  const diceGroups = $derived(triggerDiceGroups({ evaluation, rollFormula }, localizeOr));
  const counting = $derived(countPoolDiceGroup(evaluation) !== null);

  const firstD20GroupId = $derived(diceGroups.find((group) => group.sides === 20)?.groupId ?? null);

  // The five select lists' vocabularies and their picker rows. `conditionTypes`
  // keeps its `{value, labelKey}` shape because `addTrigger` reads the first entry's value.
  const conditionTypes = $derived(conditionKinds ?? conditionTypesFor(kind, { counting }));
  const conditionTypeOptions = $derived(localizedOptions(conditionTypes, localizeOr));
  const aggregateOptions = $derived(localizedOptions(DICE_AGGREGATES, localizeOr));
  const operatorOptions = $derived(localizedOptions(CONDITION_OPERATORS, localizeOr));
  const diceGroupRows = $derived(diceGroupOptions(diceGroups));

  // A progressive check has no pass/fail, only a value, so its outcome toggle relabels.
  const outcomeChoices = $derived(
    localizedOptions(
      OUTCOME_CHOICES[kind === 'progressive' ? 'progressive' : 'standard'],
      localizeOr
    )
  );

  // DISABLED on the radio itself, not merely dimmed, for an outcomeTier condition: that pin
  // is what keeps forcing non-circular.
  function outcomeSegments(isOutcomeTier) {
    return outcomeChoices.map((option) => ({
      ...option,
      disabled: isOutcomeTier && option.value !== 'none',
    }));
  }

  // The expanded body's micro-labels. `TierStep`/`OutcomeColumn` stay the CONTROL's own
  // accessible names, a radiogroup announced as "And the tier moves" reading as a fragment.
  const conditionLegend = $derived(
    localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.ConditionLegend', 'Condition')
  );
  const outcomeLegend = $derived(
    localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.OutcomeLegend', 'And the outcome')
  );
  // THE LIST COLLAPSES: at most ONE trigger is open and none on arrival, three full editors
  // being taller than the pane — which is why authoring a preset looked inert. So a new
  // trigger OPENS, and an opened `RuleRow` scrolls itself to the nearest view.
  let expandedId = $state(null);
  let route = $state(null);

  function toggleExpanded(id) {
    expandedId = expandedId === id ? null : id;
  }

  function emit(nextTriggers) {
    onChange({ triggers: Array.isArray(nextTriggers) ? nextTriggers : [] });
  }

  function defaultConditionFor(type) {
    if (type === 'rollTotal') return { type, operator: '<=', value: 1 };
    if (type === 'progressiveValue') return { type, operator: '>=', value: 1 };
    if (type === 'outcomeTier') return { type, tierIds: [], outcomeKeys: [] };
    if (type === 'margin' || type === 'appliedModifier') return { type, operator: '>=', value: 0 };
    if (type === 'd100Face') return { type, operator: '==', value: 100 };
    return {
      type: 'diceGroup',
      groupId: firstD20GroupId ?? diceGroups[0]?.groupId ?? 0,
      aggregate: 'anyDie',
      operator: '==',
      value: 1,
    };
  }

  /** Appends an authored trigger, opens it and focuses its head, where a keyboard user goes on. */
  async function appendTrigger(trigger) {
    if (!trigger) return;
    expandedId = trigger.id;
    emit([...triggers, trigger]);
    await tick();
    const row = [...(route?.querySelectorAll('[data-trigger]') ?? [])].find(
      (node) => node.dataset.trigger === trigger.id
    );
    row?.querySelector('[data-rule-row-disclosure]')?.focus();
  }

  function addTrigger() {
    const type = conditionTypes[0]?.value || 'rollTotal';
    appendTrigger({
      id: newId(),
      condition: defaultConditionFor(type),
      outcome: 'none',
      // Default a new trigger to breaking tools only where that effect is reachable.
      breakTools: showBreakTools === true,
      // Authored here, so a freshly added trigger and a saved-then-reloaded one are one object.
      tierStep: { mode: 'none', steps: 1, tierId: null },
    });
  }

  function replaceTrigger(id, next) {
    emit(triggers.map((trigger) => (trigger.id === id ? next : trigger)));
  }

  // The last trigger gone, focus lands on the control that grows the list again.
  function removeTrigger(id) {
    if (expandedId === id) expandedId = null;
    const last = triggers.length === 1;
    emit(triggers.filter((trigger) => trigger.id !== id));
    if (last) route?.querySelector('[data-add-trigger]')?.focus();
  }

  // Switching to an outcomeTier condition cannot force an outcome → pin to none.
  function withConditionType(trigger, type) {
    const next = { ...trigger, condition: defaultConditionFor(type) };
    return type === 'outcomeTier' ? { ...next, outcome: 'none' } : next;
  }

  function outcomeFor(trigger) {
    const current = trigger?.outcome;
    return current === 'success' || current === 'failure' ? current : 'none';
  }

  // What each trigger says about itself, composed by the pure `checkTriggerSummary` module;
  // this is only the localization bridge, hence the `{ key, fallback }` fragments.
  const unnamedTier = $derived(
    localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.UnnamedTier', 'Unnamed tier')
  );
  const tierNames = $derived(
    Object.fromEntries(
      (outcomeOptions ?? []).map((option) => [option.id, option.name || unnamedTier])
    )
  );
  const summaryContext = $derived({
    diceGroups,
    tierNames,
    tierJoin: localizeOr(TIER_LIST_JOIN.key, TIER_LIST_JOIN.fallback),
    counting,
    progressive: kind === 'progressive',
    showBreakTools,
    eventNames,
  });

  /** Resolve one fragment, filling any nested fragment in its data first. */
  function phrase(fragment) {
    const data = Object.fromEntries(
      Object.entries(fragment.data ?? {}).map(([key, entry]) => [
        key,
        entry && typeof entry === 'object' ? localizeOr(entry.key, entry.fallback) : entry,
      ])
    );
    return interpolate(localizeOr(fragment.key, fragment.fallback), data);
  }

  /** The collapsed head: the condition as its title, and the effect's glyph, tone and chip. */
  function headOf(trigger) {
    const headline = summariseHeadline(trigger, summaryContext);
    return {
      glyph: headline.glyph,
      tone: headline.tone,
      title: phrase(summariseCondition(trigger?.condition ?? {}, summaryContext)),
      chip: headline.chip ? phrase(headline.chip) : null,
    };
  }

  const triggerSchema = $derived({
    head: headOf,
    steps: [
      { key: 'condition', legend: conditionLegend, render: conditionStep },
      { key: 'outcome', render: givenOutcomeStep ?? outcomeStep },
      ...(kind === 'routed' ? [{ key: 'tierStep', render: tierStepStep }] : []),
      ...(effectsStep ? [{ key: 'world', legend: effectsLegend, render: effectsStep }] : []),
      { key: 'breakTools', render: breakToolsStep },
    ],
    sentence: (trigger) => summariseRule(trigger, summaryContext),
    labels: {
      remove: localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.RemoveTrigger', 'Remove trigger'),
      expand: localizeOr(
        'FABRICATE.Admin.Manager.Checks.Breakage.ExpandTrigger',
        "Show this trigger's settings"
      ),
      collapse: localizeOr(
        'FABRICATE.Admin.Manager.Checks.Breakage.CollapseTrigger',
        "Hide this trigger's settings"
      ),
    },
  });

  // The preset row, withheld when the formula rolls no dice: a preset offered against one
  // would author a condition pointing at a group that does not exist. Each builds its trigger
  // when chosen, so every preset trigger takes a fresh id.
  const firedLabel = $derived(localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.StateFired'));
  const presets = $derived(
    givenPresets?.map((preset) => ({
      id: preset.id,
      icon: preset.icon,
      label: phrase(preset),
      value: preset.build,
    })) ??
      checkTriggerPresets({ kind, diceGroups, evaluation, lowestTierId }).map((preset) => ({
        id: preset.id,
        icon: preset.icon,
        label: phrase(preset),
        value: () =>
          buildPresetTrigger({
            presetId: preset.id,
            kind,
            diceGroups,
            showBreakTools,
            newId,
            evaluation,
            lowestTierId,
          }),
      }))
  );
</script>

{#snippet conditionStep(trigger, change)}
  <CheckTriggerCondition
    {trigger}
    {change}
    kindOptions={conditionTypeOptions}
    {diceGroupRows}
    {aggregateOptions}
    {operatorOptions}
    {outcomeOptions}
    {unnamedTier}
    onKind={withConditionType}
  />
{/snippet}
{#snippet tierStepStep(trigger, change)}
  <CheckTriggerTierStep {trigger} {change} {outcomeOptions} {unnamedTier} />
{/snippet}
<!-- THE FORCED OUTCOME, where the effect groups read as a sequence: the condition, what it does
     to the outcome, what it does to the tier. -->
{#snippet outcomeStep(trigger, change)}
  {@const isOutcomeTier = trigger.condition?.type === 'outcomeTier'}
  <div class="manager-checks-trigger-effect-row">
    <Field as="div" class="manager-checks-trigger-outcome">
      <span>{outcomeLegend}</span>
      <SegmentedControl
        density="field"
        options={outcomeSegments(isOutcomeTier)}
        value={isOutcomeTier ? 'none' : outcomeFor(trigger)}
        groupName={`outcome-${trigger.id}`}
        ariaLabel={localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.OutcomeColumn', 'Outcome')}
        optionDataAttr="data-trigger-outcome"
        onChange={(next) => change({ ...trigger, outcome: next })}
      />
    </Field>
  </div>
{/snippet}

<!-- BREAKING THE TOOLS IS ITS OWN CARD: a hazard with a glyph, a title and a sentence, through the
     shared `ToggleCard` the On failure screen's own flags use. -->
{#snippet breakToolsStep(trigger, change)}
  {#if showBreakTools}
    <ToggleCard
      icon="fas fa-hammer"
      section="trigger-break-tools"
      toggleDataAttr="data-trigger-break"
      title={localizeOr(
        'FABRICATE.Admin.Manager.Checks.Breakage.BreakToolsCardTitle',
        'Break the required tools'
      )}
      sub={copy.breakTools ??
        localizeOr(
          'FABRICATE.Admin.Manager.Checks.Breakage.BreakToolsCardDesc',
          'When this trigger fires, the required tools break. On a failed check, they break only if the system lets a failed check break tools.'
        )}
      toggleLabel={localizeOr(
        'FABRICATE.Admin.Manager.Checks.Crafting.OutcomeBreak',
        'Break tools'
      )}
      on={trigger.breakTools === true}
      onToggle={(next) => change({ ...trigger, breakTools: next })}
    />
  {:else}
    <!-- WHY THERE IS NO BREAK CARD, stated where the missing control would be. -->
    <p class="manager-muted manager-checks-trigger-hint" data-trigger-break-unavailable>
      {copy.breakUnavailable ??
        localizeOr(
          'FABRICATE.Admin.Manager.Checks.Breakage.LeadOutcomeOnly',
          'Each trigger can force the check outcome. Switch the tool-breakage authority to check-driven to let triggers break tools.'
        )}
    </p>
  {/if}
{/snippet}

<!-- ADD A COMMON TRIGGER, in its own card above the list: the shortcut past having to learn
     the editor first. A preset authors an ORDINARY trigger, with no marker field and nothing
     downstream treating it differently. -->
{#if presets.length > 0}
  <InspectorCard flush class="manager-checks-card" data-check-trigger-presets="">
    <div class="manager-checks-card-head">
      <div>
        <h3 class="manager-checks-card-title">
          {localizeOr(
            'FABRICATE.Admin.Manager.Checks.Breakage.PresetsTitle',
            'Add a common trigger'
          )}
        </h3>
        <p class="manager-checks-card-description">
          {copy.presetsLead ??
            localizeOr(
              'FABRICATE.Admin.Manager.Checks.Breakage.PresetsLead',
              'One click for the conditions almost every system writes.'
            )}
        </p>
      </div>
    </div>
    <div class="manager-checks-card-body">
      <RuleRow
        class="manager-checks-trigger-presets"
        schema={triggerSchema}
        value={null}
        {presets}
        onChange={appendTrigger}
      />
    </div>
  </InspectorCard>
{/if}

<!-- THE TRIGGER LIST IS NOT A CARD. Its members are, one per trigger, sitting directly in the
     pane; this wrapper carries the route's hooks and the stacking gutter and paints nothing.
     The section head above the pane already names the section and leads it. -->
<!-- THE CONTROL HALF of the Validation route's row action, and it is SET-LEVEL. Both trigger
     issues are about the tier targets across the WHOLE list rather than about one control: the
     row carries no trigger id, and each trigger's own tier control sits inside a collapsed
     disclosure that is not in the DOM until the GM opens it. So the LIST is the destination,
     addressed as `checks-triggers`. A `<div>` is not natively focusable, so it declares both
     the tabindex and the attribute telling Foundry the window is focused; without the second,
     Space pauses the game and the arrows pan the canvas. -->
<div
  class="manager-checks-trigger-route"
  data-check-triggers
  data-validation-target="checks-triggers"
  tabindex="-1"
  data-keyboard-focus="true"
  bind:this={route}
>
  {#if triggers.length === 0}
    <p class="manager-muted" data-triggers-empty>
      {copy.empty ??
        localizeOr(
          'FABRICATE.Admin.Manager.Checks.Breakage.Empty',
          'No triggers yet. Add one to force an outcome or break tools on this check.'
        )}
    </p>
  {:else}
    <div class="manager-checks-trigger-list" role="list">
      {#each triggers as trigger (trigger.id)}
        <RuleRow
          class="manager-checks-breakage-trigger"
          status={firedIds.includes(trigger.id) ? { label: firedLabel } : null}
          role="listitem"
          data-trigger={trigger.id}
          schema={triggerSchema}
          value={trigger}
          collapsible={{
            open: expandedId === trigger.id,
            onToggle: () => toggleExpanded(trigger.id),
          }}
          onChange={(next) =>
            next === null ? removeTrigger(trigger.id) : replaceTrigger(trigger.id, next)}
        />
      {/each}
    </div>
  {/if}

  <!-- A full-width dashed control UNDER the list rather than a button in a card head: the
         action that grows the list belongs at the end of the list it grows. -->
  <Button role="dashed" data-add-trigger onclick={addTrigger}>
    <i class="fas fa-plus" aria-hidden="true"></i>
    <span>{localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.AddTrigger', 'Add trigger')}</span>
  </Button>
</div>
