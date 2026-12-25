<!--
  A node pool's fields, shared by the task's Resource node card and the Economy tab's defaults:
  the Pool group (count and depletion, then the caller's `poolExtra`) and the Respawn group
  (policy, interval, what each interval awards, and the rule's note). Each edit calls
  `onChange(patch)` with the pool keys it changes; the caller merges and stores them.

  Props: `text`, `nodes` (the pool, read as stored), `onChange`, `onClearCount` (given, the count
  may be cleared and calls it; absent, the count stays at least 1) and `poolExtra` (a snippet drawn
  at the foot of the Pool group).
-->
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

  let { text, nodes, onChange = () => {}, onClearCount = null, poolExtra = undefined } = $props();

  const instanceId = $props.id();
  const ids = {
    deplete: `${instanceId}-deplete`,
    respawn: `${instanceId}-respawn`,
    gainMode: `${instanceId}-gain-mode`,
    dice: `${instanceId}-dice`,
    diceHint: `${instanceId}-dice-hint`,
  };
  const RESPAWN_UNITS = { minutes: 60, hours: 3600, days: 86400, weeks: 604800 };
  const NEW_INTERVAL = { intervalUnit: 'days', intervalAmount: 1 };
  const NEW_DICE = '1d3';

  const respawn = $derived(nodes?.respawn || { policy: 'manual' });
  const overTime = $derived(respawn.policy === 'overTime');
  const gainMode = $derived(respawn.gainMode || 'guaranteed');
  // A legacy interval in seconds shows as its largest whole unit; a stored 0 shows as 0.
  const interval = $derived(
    (() => {
      if (respawn.intervalUnit)
        return { value: Number(respawn.intervalAmount) || 0, unit: respawn.intervalUnit };
      const seconds = Number(respawn.intervalSeconds) || 0;
      for (const unit of ['weeks', 'days', 'hours', 'minutes']) {
        if (seconds > 0 && seconds % RESPAWN_UNITS[unit] === 0)
          return { value: seconds / RESPAWN_UNITS[unit], unit };
      }
      return { value: seconds ? seconds / RESPAWN_UNITS.hours : 0, unit: 'hours' };
    })()
  );
  // A cleared count stands for no pool where the caller may clear it, and for 1 where it may not.
  const countValue = $derived(
    onClearCount ? (nodes?.max > 0 ? nodes.max : null) : Math.max(1, Number(nodes?.max) || 1)
  );
  const hasInterval = $derived(interval.value >= 1);
  const dice = $derived(String(respawn.amountExpression ?? ''));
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
  const NOTES = {
    overTime: [
      'FABRICATE.Admin.Manager.Economy.NodePool.NoteOverTime',
      'Nodes come back on their own as world time advances.',
    ],
    manual: [
      'FABRICATE.Admin.Manager.Economy.NodePool.NoteManual',
      'Nodes only come back when you restock them by hand.',
    ],
    nonRegenerating: [
      'FABRICATE.Admin.Manager.Economy.NodePool.NoteNever',
      'Once every node is gone, this task can never be gathered here again.',
    ],
  };
  const note = $derived(NOTES[respawn.policy] ?? NOTES.manual);

  function updateRespawn(patch) {
    onChange({ respawn: { ...respawn, ...patch } });
  }
  function setCount(value) {
    if (onClearCount && (value === null || value === undefined || value <= 0)) {
      onClearCount();
      return;
    }
    const max = Math.max(1, Math.floor(Number(value) || 1));
    onChange({ max, current: max });
  }
  function setPolicy(policy) {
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
    const blank = next === 'expression' && dice.trim() === '';
    updateRespawn({ gainMode: next, ...(blank && { amountExpression: NEW_DICE }) });
  }
  function setChance(percent) {
    const next = Number(percent);
    updateRespawn({ chance: Number.isFinite(next) ? Math.min(1, Math.max(0, next / 100)) : 0 });
  }
</script>

<div class="manager-node-pool-fields" data-node-pool-fields>
  <Well label={text('FABRICATE.Admin.Manager.Economy.NodePool.PoolGroup', 'Pool')}>
    <div class="manager-node-pool-row">
      <!-- `<div>`, not `<label>`: see the NAMING contract in `Stepper.svelte`. -->
      <Field as="div">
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
          inputProps={{ 'data-gathering-task-node-count': '' }}
          onChange={setCount}
        />
      </Field>
      <Field as="div">
        <span id={ids.deplete}
          >{text('FABRICATE.Admin.Manager.Economy.TaskNodeDeplete', 'Deplete')}</span
        >
        <Select
          class="manager-task-field-select"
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

  <Well label={text('FABRICATE.Admin.Manager.Economy.NodePool.RespawnGroup', 'Respawn')}>
    <div class="manager-node-pool-row">
      <Field as="div">
        <span id={ids.respawn}
          >{text('FABRICATE.Admin.Manager.Economy.TaskNodeRespawn', 'Respawn')}</span
        >
        <Select
          class="manager-task-field-select"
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
            <Stepper
              value={interval.value}
              min={1}
              step={1}
              fill
              density="comfortable"
              {...stepperLabels(text('FABRICATE.Admin.Manager.Economy.RespawnEvery', 'Every'))}
              inputProps={{ 'data-gathering-task-node-interval': '' }}
              onChange={(next) => setInterval(next, interval.unit)}
            />
            <Select
              size="inline"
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
            value={gainMode}
            options={respawnGainModeOptions(text)}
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
              onChange={(next) => updateRespawn({ amountExpression: String(next ?? '') })}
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
    <Caption text={text(...note)} data-gathering-task-node-note={respawn.policy} />
  </Well>
</div>

<style>
  .manager-node-pool-fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: var(--fab-space-3);
    align-items: stretch;
  }

  .manager-node-pool-fields :global(.fab-well) {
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
