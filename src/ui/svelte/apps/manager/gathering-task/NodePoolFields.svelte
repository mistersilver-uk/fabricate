<!--
  A node pool's fields, shared by the task's Resource node card and the Economy tab's defaults:
  the Pool group (count and depletion, then the caller's `poolExtra`) and the Respawn group
  (policy, interval, what each interval awards, and the rule's note). Each edit calls
  `onChange(patch)` with the pool keys it changes; the caller merges and stores them.

  Props: `text`, `nodes` (the pool, read as stored), `onChange`, `onClearCount` (given, the count
  may be cleared, and leaving it empty calls it; absent, the count stays at least 1), `notes` (the
  note under the Respawn group, by policy), `countId` (the count input's id), `poolExtra` (a
  snippet drawn at the foot of the Pool group), `offerChance` (false offers Chance to add one only
  while the pool already uses it) and `commitDiceOnLeave` (true holds a typed formula until Enter or
  leaving the field, and writes it only if it can be rolled).

  The caller holds `nodes` in a local copy it updates synchronously from each `onChange`: every
  respawn edit is built from the `nodes` it was given, so a stale copy loses the earlier edit.
  Focusing and leaving a field writes nothing unless the GM changed its value.
-->
<!-- ratchet-exempt(design-system): a composition of the Well, Stepper and Select members holding one record's fields, shared by the task's node card and the Economy tab's defaults rather than offered as a vocabulary member -->
<script>
  import Caption from '../../../components/Caption.svelte';
  import Field from '../../../components/Field.svelte';
  import RollDataExpressionInput from '../../../components/RollDataExpressionInput.svelte';
  import Select from '../../../components/Select.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import Well from '../../../components/Well.svelte';
  import { formulaRolls, hasRollDataPath } from '../../../../../utils/rollFormulaRollability.js';
  import {
    depletionTimingOptions,
    respawnGainModeOptions,
    respawnIntervalUnitOptions,
    respawnPolicyOptions,
  } from '../gatheringTaskSelectOptions.js';

  let {
    text,
    nodes,
    onChange = () => {},
    onClearCount = null,
    notes = {},
    countId = undefined,
    poolExtra = undefined,
    offerChance = true,
    commitDiceOnLeave = false,
  } = $props();

  const instanceId = $props.id();
  const ids = {
    deplete: `${instanceId}-deplete`,
    respawn: `${instanceId}-respawn`,
    gainMode: `${instanceId}-gain-mode`,
    dice: `${instanceId}-dice`,
    diceHint: `${instanceId}-dice-hint`,
    intervalHint: `${instanceId}-interval-hint`,
  };
  const RESPAWN_UNITS = { minutes: 60, hours: 3600, days: 86400, weeks: 604800 };
  const NEW_INTERVAL = { intervalUnit: 'days', intervalAmount: 1 };
  const NEW_DICE = '1d3';

  const respawn = $derived(nodes?.respawn || { policy: 'manual' });
  const overTime = $derived(respawn.policy === 'overTime');
  const gainMode = $derived(respawn.gainMode || 'guaranteed');
  // A legacy interval in seconds shows as its largest whole unit, and one no unit divides as
  // exact minutes, such as 1.5; a stored 0 shows as 0.
  const interval = $derived(
    (() => {
      if (respawn.intervalUnit)
        return { value: Number(respawn.intervalAmount) || 0, unit: respawn.intervalUnit };
      const seconds = Number(respawn.intervalSeconds) || 0;
      for (const unit of ['weeks', 'days', 'hours', 'minutes']) {
        if (seconds > 0 && seconds % RESPAWN_UNITS[unit] === 0)
          return { value: seconds / RESPAWN_UNITS[unit], unit };
      }
      return { value: seconds / RESPAWN_UNITS.minutes, unit: 'minutes' };
    })()
  );
  // A cleared count stands for no pool where the caller may clear it, and for 1 where it may not.
  const countValue = $derived(
    onClearCount ? (nodes?.max > 0 ? nodes.max : null) : Math.max(1, Number(nodes?.max) || 1)
  );
  const hasInterval = $derived(interval.value >= 1);
  // The engine never respawns a pool whose interval is 0.
  const intervalError = $derived(
    interval.value > 0
      ? ''
      : text(
          'FABRICATE.Admin.Manager.Economy.NodePool.IntervalError',
          "Enter 1 or more. Nodes don't come back at 0."
        )
  );
  // The formula being typed, under `commitDiceOnLeave`; null shows the stored one.
  let diceDraft = $state(null);
  const dice = $derived(diceDraft ?? String(respawn.amountExpression ?? ''));
  const gainOptions = $derived(
    respawnGainModeOptions(text).filter(
      (option) => offerChance || option.value !== 'chance' || gainMode === 'chance'
    )
  );
  const diceError = $derived(
    hasRollDataPath(dice)
      ? text(
          'FABRICATE.Admin.Manager.Economy.NodePool.DiceErrorData',
          "Dice can't use character data. Use plain dice such as 1d3."
        )
      : dice.trim() === '' || !formulaRolls(dice)
        ? text(
            'FABRICATE.Admin.Manager.Economy.NodePool.DiceError',
            'Enter dice that can be rolled, such as 1d3.'
          )
        : ''
  );
  const note = $derived(notes[respawn.policy] ?? '');

  function editDice(next) {
    if (commitDiceOnLeave) diceDraft = String(next ?? '');
    else updateRespawn({ amountExpression: String(next ?? '') });
  }
  // Enter or leaving the field writes a held formula once, and only one that can be rolled.
  function settleDice() {
    if (diceDraft === null || diceError) return;
    const next = diceDraft;
    diceDraft = null;
    if (next !== String(respawn.amountExpression ?? '')) updateRespawn({ amountExpression: next });
  }

  function updateRespawn(patch) {
    onChange({ respawn: { ...respawn, ...patch } });
  }
  // Emptying the count to type another number keeps the pool: an empty count removes it only once
  // the GM leaves the field, or presses Enter, with it still empty. A 0 removes it at once.
  let clearPending = false;
  function setCount(value) {
    if (onClearCount && (value === null || value === undefined)) {
      clearPending = true;
      return;
    }
    clearPending = false;
    if (onClearCount && value <= 0) {
      onClearCount();
      return;
    }
    const max = Math.max(1, Math.floor(Number(value) || 1));
    onChange({ max, current: max });
  }
  // The Stepper shows the stored count again when focus moves to its own buttons, so the pending
  // clear ends there. Safari never focuses a clicked button, hence the pointer handler.
  function keepCount(event) {
    if (event.target.closest('button')) clearPending = false;
  }
  function settleCount(event) {
    if (!clearPending) return;
    clearPending = false;
    if (!event.currentTarget.contains(event.relatedTarget)) onClearCount?.(event.relatedTarget);
  }
  function setPolicy(policy) {
    // A held formula belongs to the rule it was typed under.
    diceDraft = null;
    if (policy !== 'overTime') {
      updateRespawn({ policy });
      return;
    }
    // Over world time always carries a gain mode, and an interval of 1 day when it has none.
    updateRespawn({ policy, gainMode, ...(!hasInterval && NEW_INTERVAL) });
  }
  function setInterval(value, unit) {
    const next = Math.floor(Number(value));
    // Normalization drops any legacy `intervalSeconds` once a unit is present.
    updateRespawn({
      intervalUnit: RESPAWN_UNITS[unit] ? unit : 'days',
      intervalAmount: Number.isFinite(next) && next > 0 ? next : 1,
    });
  }
  function setGainMode(next) {
    diceDraft = null;
    const blank = next === 'expression' && String(respawn.amountExpression ?? '').trim() === '';
    updateRespawn({ gainMode: next, ...(blank && { amountExpression: NEW_DICE }) });
  }
  function setChance(percent) {
    const next = Number(percent);
    updateRespawn({ chance: Number.isFinite(next) ? Math.min(1, Math.max(0, next / 100)) : 0 });
  }
</script>

<div class="manager-node-pool-fields" data-node-pool-fields>
  <Well
    class="manager-node-pool-well"
    label={text('FABRICATE.Admin.Manager.Economy.NodePool.PoolGroup', 'Pool')}
    aria-label={text('FABRICATE.Admin.Manager.Economy.NodePool.PoolSettings', 'Pool settings')}
  >
    <div class="manager-node-pool-row">
      <!-- `<div>`, not `<label>`: see the NAMING contract in `Stepper.svelte`. The field, not the
           Stepper, settles a pending clear, so the Stepper's own commit path stays whole. -->
      <Field
        as="div"
        onpointerdown={keepCount}
        onfocusout={settleCount}
        onkeydown={(event) => {
          if (event.key !== 'Enter' || event.target.id !== countId || !clearPending) return;
          clearPending = false;
          onClearCount?.();
        }}
      >
        <span>{text('FABRICATE.Admin.Manager.Economy.TaskNodeCount', 'Node count')}</span>
        <!-- ratchet-exempt(design-system): the spread is `stepperLabels`, the Stepper names the shared derivation requires, moved from GatheringTaskNodesCard -->
        <Stepper
          value={countValue}
          allowUnset={Boolean(onClearCount)}
          min={onClearCount ? 0 : 1}
          step={1}
          fill
          density="comfortable"
          placeholder="—"
          {...stepperLabels(text('FABRICATE.Admin.Manager.Economy.TaskNodeCount', 'Node count'))}
          inputProps={{ id: countId, 'data-gathering-task-node-count': '' }}
          onChange={setCount}
        />
      </Field>
      <Field as="div">
        <span id={ids.deplete}
          >{text('FABRICATE.Admin.Manager.Economy.TaskNodeDeplete', 'Deplete')}</span
        >
        <Select
          class="manager-task-field-select"
          fill
          value={nodes?.depletionTiming || 'onStart'}
          options={depletionTimingOptions(text)}
          showTick={false}
          ariaLabelledBy={ids.deplete}
          triggerProps={{ 'data-gathering-task-node-deplete': '' }}
          onChange={(next) => onChange({ depletionTiming: next })}
        />
      </Field>
    </div>
    {@render poolExtra?.()}
  </Well>

  <Well
    class="manager-node-pool-well"
    label={text('FABRICATE.Admin.Manager.Economy.NodePool.RespawnGroup', 'Respawn')}
    aria-label={text(
      'FABRICATE.Admin.Manager.Economy.NodePool.RespawnSettings',
      'Respawn settings'
    )}
  >
    <div class="manager-node-pool-row">
      <Field as="div">
        <span id={ids.respawn}
          >{text('FABRICATE.Admin.Manager.Economy.TaskNodeRespawn', 'Respawn')}</span
        >
        <Select
          class="manager-task-field-select"
          fill
          value={respawn.policy}
          options={respawnPolicyOptions(text)}
          showTick={false}
          ariaLabelledBy={ids.respawn}
          triggerProps={{ 'data-gathering-task-node-respawn': '' }}
          onChange={setPolicy}
        />
      </Field>
      {#if overTime}
        <!-- "Every" names neither control, so the unit picker states its own name. -->
        <Field as="div" class="manager-task-node-interval">
          <span>{text('FABRICATE.Admin.Manager.Economy.RespawnEvery', 'Every')}</span>
          <div class="manager-task-node-interval-row">
            <!-- ratchet-exempt(design-system): the spread is `stepperLabels`, the Stepper names the shared derivation requires, moved from GatheringTaskNodesCard -->
            <!-- `min` is 1 only over a stored interval of 1 or more: below it, a blur would clamp
                 an interval the GM never edited. -->
            <Stepper
              value={interval.value}
              min={hasInterval ? 1 : 0}
              step={1}
              fill
              density="comfortable"
              {...stepperLabels(text('FABRICATE.Admin.Manager.Economy.RespawnEvery', 'Every'))}
              inputProps={{
                'data-gathering-task-node-interval': '',
                'aria-invalid': intervalError ? 'true' : undefined,
                'aria-describedby': intervalError ? ids.intervalHint : undefined,
              }}
              onChange={(next) => setInterval(next, interval.unit)}
            />
            <Select
              value={interval.unit}
              options={respawnIntervalUnitOptions(text)}
              showTick={false}
              ariaLabel={text(
                'FABRICATE.Admin.Manager.Economy.RespawnIntervalUnit',
                'Respawn interval unit'
              )}
              triggerProps={{ 'data-gathering-task-node-interval-unit': '' }}
              onChange={(next) => setInterval(interval.value, next)}
            />
          </div>
          {#if intervalError}
            <Caption
              id={ids.intervalHint}
              tone="danger"
              text={intervalError}
              data-gathering-task-node-interval-error=""
            />
          {/if}
        </Field>
      {/if}
    </div>

    {#if overTime}
      <div class="manager-node-pool-row">
        <Field as="div">
          <span id={ids.gainMode}
            >{text('FABRICATE.Admin.Manager.Economy.RespawnGainMode', 'Each interval')}</span
          >
          <Select
            class="manager-task-field-select"
            fill
            value={gainMode}
            options={gainOptions}
            showTick={false}
            ariaLabelledBy={ids.gainMode}
            triggerProps={{ 'data-gathering-task-node-gain-mode': '' }}
            onChange={setGainMode}
          />
        </Field>
        {#if gainMode === 'guaranteed'}
          <Field as="div">
            <span>{text('FABRICATE.Admin.Manager.Economy.NodePool.NodesAdded', 'Nodes added')}</span
            >
            <!-- ratchet-exempt(design-system): the spread is `stepperLabels`, the Stepper names the shared derivation requires -->
            <Stepper
              value={Math.max(1, Math.floor(Number(respawn.gainAmount)) || 1)}
              min={1}
              step={1}
              fill
              density="comfortable"
              {...stepperLabels(
                text('FABRICATE.Admin.Manager.Economy.NodePool.NodesAdded', 'Nodes added')
              )}
              inputProps={{ 'data-gathering-task-node-gain-amount': '' }}
              onChange={(next) => updateRespawn({ gainAmount: Math.max(1, Math.floor(next) || 1) })}
            />
          </Field>
        {:else if gainMode === 'chance'}
          <Field as="div">
            <span>{text('FABRICATE.Admin.Manager.Economy.RespawnChance', 'Chance')}</span>
            <div class="manager-task-node-chance-row">
              <!-- ratchet-exempt(design-system): the spread is `stepperLabels`, the Stepper names the shared derivation requires, moved from GatheringTaskNodesCard -->
              <Stepper
                value={Math.round((Number(respawn.chance) || 0) * 100)}
                min={0}
                max={100}
                step={1}
                fill
                density="comfortable"
                {...stepperLabels(text('FABRICATE.Admin.Manager.Economy.RespawnChance', 'Chance'))}
                inputProps={{ 'data-gathering-task-node-chance': '' }}
                onChange={setChance}
              />
              <span class="manager-muted">%</span>
            </div>
          </Field>
        {:else if gainMode === 'expression'}
          <Field as="div" face="mono" invalid={Boolean(diceError)}>
            <span id={ids.dice}
              >{text('FABRICATE.Admin.Manager.Economy.NodePool.GainDice', 'Dice expression')}</span
            >
            <RollDataExpressionInput
              value={dice}
              placeholder={NEW_DICE}
              aria-labelledby={ids.dice}
              aria-describedby={ids.diceHint}
              aria-invalid={diceError ? 'true' : undefined}
              data-gathering-task-node-amount=""
              onblur={settleDice}
              onkeydown={(event) => event.key === 'Enter' && settleDice()}
              onChange={editDice}
            />
            <Caption
              id={ids.diceHint}
              tone={diceError ? 'danger' : undefined}
              text={diceError ||
                text(
                  'FABRICATE.Admin.Manager.Economy.NodePool.DiceHelp',
                  'Plain dice only, such as 1d3.'
                )}
              data-gathering-task-node-amount-hint=""
            />
          </Field>
        {/if}
      </div>
    {/if}
    {#if note}
      <Caption text={note} data-gathering-task-node-note={respawn.policy} />
    {/if}
  </Well>
</div>

<style>
  .manager-node-pool-fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: var(--fab-space-3);
    align-items: stretch;
  }

  /* The Well's own `class` prop: each group stacks its rows at one gap. */
  .manager-node-pool-fields > :global(.manager-node-pool-well) {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
  }

  .manager-node-pool-row {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
    gap: var(--fab-space-3);
    align-items: start;
  }

  .manager-task-node-interval-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .manager-task-node-chance-row {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  /* Size the unit picker to its content, refusing the `width: 100%` the other converted fields ask
     for: the trigger is a child component's `<button>`, and the attribute out-ranks a two-class
     caller rule. */
  .manager-task-node-interval-row
    :global(.fabricate-select-trigger[data-gathering-task-node-interval-unit]) {
    width: auto;
  }
</style>
