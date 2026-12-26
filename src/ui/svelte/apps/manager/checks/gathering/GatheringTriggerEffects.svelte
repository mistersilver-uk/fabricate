<!-- Svelte 5 runes mode -->
<!--
  A gathering trigger's "And in the world" step: the event it forces, what it does to the
  attempt's stamina and whether it uses up a unit of the node. The controls sit in a row that
  wraps, each a captioned field whose control sits on the row's baseline; the node card takes the
  full width below. An effect the system cannot apply says so under the row, and is still stored.
  With no event in the library the picker is off and says where events are added; a stored event
  the library no longer has is listed as missing.

  Props: `trigger`, `change(next)` from the `RuleRow` step, `events` (the library's events,
  `{ id, name }`) and `limits` (`{ stamina, nodes }`, whether each economy limitation is on).
-->
<script>
  import Field from '../../../../components/Field.svelte';
  import SegmentedControl from '../../../../components/SegmentedControl.svelte';
  import Select from '../../../../components/Select.svelte';
  import Stepper from '../../../../components/Stepper.svelte';
  import ToggleCard from '../../../../components/ToggleCard.svelte';
  import { stepperLabels } from '../../../../components/stepperLabels.js';
  import { localizeOr } from '../../../../util/localizeOr.js';

  let { trigger, change, events = [], limits = undefined } = $props();

  const eventCaptionId = $props.id();
  const libraryEvents = $derived(
    (Array.isArray(events) ? events : []).filter((event) => event?.id)
  );
  const missingEvent = $derived(
    trigger.forceEventId && !libraryEvents.some((event) => event.id === trigger.forceEventId)
      ? trigger.forceEventId
      : null
  );
  const eventOptions = $derived([
    { value: '', label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.NoEvent') },
    ...libraryEvents.map((event) => ({
      value: event.id,
      label: event.name || event.id,
      icon: 'fas fa-bolt-lightning',
    })),
    ...(missingEvent
      ? [
          {
            value: missingEvent,
            label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.MissingEvent'),
            icon: 'fas fa-triangle-exclamation',
            disabled: true,
          },
        ]
      : []),
  ]);
  const staminaOptions = $derived([
    {
      value: 'none',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.StaminaNone'),
    },
    {
      value: 'refundAll',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.StaminaRefundAll'),
    },
    {
      value: 'change',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.StaminaChange'),
    },
  ]);
  const staminaMode = $derived(trigger.stamina?.mode ?? 'none');
  const amountLabel = $derived(
    localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.StaminaAmount')
  );
  const amountAdjuncts = $derived(stepperLabels(amountLabel));
  const staminaOff = $derived(limits?.stamina === false);
  const nodesOff = $derived(limits?.nodes === false);
  const staminaNote = $derived(
    [
      staminaMode === 'change' &&
        localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.StaminaHelp'),
      staminaOff
        ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.StaminaOff')
        : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.StaminaFreeTask'),
    ]
      .filter(Boolean)
      .join(' ')
  );

  /** The trigger with `key` set, or without it when `next` is empty. */
  function withEffect(key, next) {
    const { [key]: _dropped, ...rest } = trigger;
    return next ? { ...rest, [key]: next } : rest;
  }

  function setStamina(mode) {
    if (mode === 'refundAll') change(withEffect('stamina', { mode }));
    else if (mode === 'change') change(withEffect('stamina', { mode, amount: 1 }));
    else change(withEffect('stamina', null));
  }

  // Zero is no change at all, so it clears the effect rather than storing a change of nothing.
  function setAmount(amount) {
    const whole = Math.trunc(Number(amount));
    if (!Number.isFinite(whole) || whole === 0) change(withEffect('stamina', null));
    else change(withEffect('stamina', { mode: 'change', amount: whole }));
  }
</script>

<div class="manager-checks-trigger-effect-row" data-gathering-trigger-world>
  <Field as="div" class="manager-checks-trigger-world-field">
    <span id={eventCaptionId}
      >{localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.Event')}</span
    >
    <Select
      ariaLabelledBy={eventCaptionId}
      size="inline"
      options={eventOptions}
      value={trigger.forceEventId ?? ''}
      disabled={libraryEvents.length === 0 && !missingEvent}
      showSearch
      searchLabel={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.EventSearch')}
      searchPlaceholder={localizeOr(
        'FABRICATE.Admin.Manager.Checks.Gathering.Triggers.EventSearch'
      )}
      filteredCountTemplate={localizeOr(
        'FABRICATE.Admin.Manager.Checks.Gathering.Triggers.EventCount'
      )}
      triggerProps={{ 'data-gathering-trigger-event': '' }}
      onChange={(next) => change(withEffect('forceEventId', next))}
    />
  </Field>
  <Field as="div" class="manager-checks-trigger-world-field">
    <span>{localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.Stamina')}</span>
    <SegmentedControl
      density="field"
      options={staminaOptions}
      value={staminaMode}
      groupName={`stamina-${trigger.id}`}
      ariaLabel={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.Stamina')}
      optionDataAttr="data-gathering-trigger-stamina"
      onChange={setStamina}
    />
  </Field>
  {#if staminaMode === 'change'}
    <Field as="div" class="manager-checks-trigger-world-field">
      <span>{amountLabel}</span>
      <Stepper
        value={trigger.stamina?.amount ?? 1}
        format="signed"
        ariaLabel={amountLabel}
        decrementLabel={amountAdjuncts.decrementLabel}
        incrementLabel={amountAdjuncts.incrementLabel}
        inputProps={{ 'data-gathering-trigger-stamina-amount': '' }}
        onChange={setAmount}
      />
    </Field>
  {/if}
</div>
{#if libraryEvents.length === 0}
  <p class="manager-muted manager-checks-trigger-hint" data-gathering-trigger-events-note>
    {localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.NoEvents')}
  </p>
{/if}
{#if staminaMode !== 'none'}
  <p class="manager-muted manager-checks-trigger-hint" data-gathering-trigger-stamina-note>
    {staminaNote}
  </p>
{/if}
<ToggleCard
  icon="fas fa-mountain"
  section="trigger-depletes-node"
  toggleDataAttr="data-gathering-trigger-node"
  title={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.NodeTitle')}
  sub={nodesOff
    ? `${localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.NodeDesc')} ${localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.NodesOff')}`
    : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.NodeDesc')}
  toggleLabel={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.NodeToggle')}
  on={trigger.depletesNode === true}
  onToggle={(next) => change(withEffect('depletesNode', next === true))}
/>
