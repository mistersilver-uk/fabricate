<!--
  The interactive check prompt, single or bulk, in the shared `Modal` chrome: one header, a
  scrolling body and a footer of Disadvantage / Roll / Advantage as the check's advantage offer
  allows, or one Roll.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `data` | the view `rollPrompt.js` prepares | none | Localized, pre-formatted labels, roll modes, the choice plan, the footer `actions`, an optional `notice` sentence and either the single formula or the bulk subject rows. |
  | `onSubmit(answer)` | function | no-op | Called once with the raw form answer; `rollPrompt.js` translates it. |
  | `onDismiss()` | function | no-op | Called once when Escape or the close control dismisses the prompt. |
-->
<script>
  import { gc } from '../../gc/gc.js';
  import GcBlocks from '../../gc/GcBlocks.svelte';

  import { untrack } from 'svelte';
  import {
    actionDeltas,
    describeAdditionalDice,
  } from '../../../presenters/additionalDicePrompt.js';
  import Chip from '../../components/Chip.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import Field from '../../components/Field.svelte';
  import InfoStrip from '../../components/InfoStrip.svelte';
  import Select from '../../components/Select.svelte';
  import SelectionCheckbox from '../../components/SelectionCheckbox.svelte';
  import Modal from '../../components/Modal.svelte';
  import Notice from '../../components/Notice.svelte';
  import { modifierValue, rollPromptTarget } from './rollPromptTarget.js';
  import RollPromptAdditionalDice from './RollPromptAdditionalDice.svelte';
  import RollPromptFooter from './RollPromptFooter.svelte';
  import RollPromptTarget from './RollPromptTarget.svelte';

  // The first in document order wins, so Advantage takes focus only once Roll is blocked.
  const INITIAL_FOCUS =
    "input[name='situationalBonus'], input[name='additionalDice']:not(:disabled), " +
    "button[type='submit']:not([aria-disabled='true']), " +
    "button[data-action='advantage']:not([aria-disabled='true'])";

  let { data, onSubmit = () => {}, onDismiss = () => {} } = $props();
  let selectedIds = $state(untrack(() => [...data.choicePlan.defaultSelectedIds]));
  let rollMode = $state(untrack(() => data.defaultRollMode));
  let bonus = $state('');
  let additionalDice = $state(0);
  let settled = false;
  const instanceId = $props.id();
  const modeCaptionId = `${instanceId}-roll-mode`;
  const multiPick = $derived(data.choicePlan.maxPicks > 1);
  const atCap = $derived(selectedIds.length >= data.choicePlan.maxPicks);
  const target = $derived(rollPromptTarget(data, selectedIds, bonus, additionalDice));
  const dice = $derived(
    data.additionalDiceOffer &&
      describeAdditionalDice({
        offer: data.additionalDiceOffer,
        pool: target.reachPool,
        deltas: actionDeltas(data.actions, data.advantageOffer),
        pending: target.pendingPool,
        chosen: additionalDice,
        labels: data.labels.additionalDice,
        actorName: data.actorName,
        rolls: data.additionalDiceRolls,
        rows: data.kind === 'bulk' ? data.subjects : null,
        bonus,
      })
  );

  function selectCheckbox(id, checked) {
    if (checked && atCap) return;
    selectedIds = checked ? [...selectedIds, id] : selectedIds.filter((entry) => entry !== id);
  }

  function modifierLabel(modifier) {
    return modifier?.label || data.labels.unnamedModifier;
  }

  function answer(form, advantage) {
    if (settled || !form || dice?.blocked[advantage]) return;
    settled = true;
    const checked = form.querySelectorAll('input[name="craftingModifier"]:checked');
    onSubmit({
      confirmed: true,
      bonus: form.elements.namedItem('situationalBonus')?.value ?? '',
      rollMode,
      advantage,
      chosenModifierIds: [...checked].map((input) => input.value),
      ...(dice && { additionalDice }),
    });
  }

  function dismiss() {
    if (settled) return;
    settled = true;
    onDismiss();
  }
</script>

<Modal
  open
  title={gc.prompt?.title ?? data.title}
  subtitle={gc.prompt?.subtitle ?? data.subtitle}
  closeLabel={data.labels.close}
  width="500px"
  dialogProps={{ 'data-roll-prompt': data.kind }}
  closeOnOutsideClick={false}
  trapFocus
  initialFocusSelector={INITIAL_FOCUS}
  footerLayout="equal"
  onClose={dismiss}
  onSubmit={(event) => answer(event.target, 'normal')}
>
  {#snippet body()}
    <div class="fabricate-roll-prompt">
      {#if gc.prompt?.top}<GcBlocks blocks={gc.prompt.top} />{/if}
      {#if data.notice}
        <Notice tone="warning" title={data.notice} data-roll-prompt-notice="" />
      {/if}
      {#if data.kind === 'single'}
        {#if data.formula || data.dc !== null}
          <div class="formula-row">
            <span class="die-glyph" aria-hidden="true"><i class="fa-solid fa-dice"></i></span>
            <div class="formula-content">
              {#if data.formula}<span
                  class="formula"
                  aria-live={data.count ? 'polite' : undefined}
                  data-roll-prompt-count={data.count ? data.direction : undefined}
                  >{target.formula ?? data.formula}</span
                >{/if}
              {#if target.note ?? data.labels.formulaNote}<p class="help formula-note">
                  {target.note ?? data.labels.formulaNote}
                </p>{/if}
              <RollPromptTarget
                text={data.chipText && target.chipText}
                source={target.source}
                notice={target.zeroPool}
                under={!data.count && data.direction === 'under'}
                data-roll-prompt-required={data.count?.required}
              />
            </div>
          </div>
        {/if}
      {:else}
        <section class="bulk-group">
          <div class="kicker-slot"><Kicker>{data.labels.bulkRows}</Kicker></div>
          {#if data.subjects.length}
            <div class="bulk-list">
              {#each data.subjects as subject, index (index)}
                <div class="bulk-row">
                  <span class="bulk-name">{subject.name || data.labels.unnamedSubject}</span>
                  <span class="bulk-need"
                    >{subject.needText}{#if dice?.unreachableRows[index]}<span
                        class="bulk-unreachable"
                        data-roll-prompt-bulk-unreachable
                        >{` · ${data.labels.additionalDice.cannotReach}`}</span
                      >{/if}</span
                  >
                </div>
              {/each}
            </div>
          {/if}
          <p class="help bulk-note">{data.labels.bulkNote}</p>
        </section>
      {/if}

      {#if data.choicePlan.options.length}
        <fieldset class="modifier-group">
          <legend class="kicker-slot"
            ><Kicker as="span"
              >{data.labels
                .modifierChoice}{#if multiPick}{` · ${data.labels.pickUpTo}`}{/if}</Kicker
            ></legend
          >
          <div class="modifier-chips">
            {#each data.choicePlan.options as modifier (modifier.id)}
              {@const chosen = selectedIds.includes(modifier.id)}
              <label
                class="modifier-choice"
                class:is-chosen={chosen}
                class:is-disabled={multiPick && !chosen && atCap}
              >
                {#if multiPick}
                  <SelectionCheckbox
                    density="compact"
                    wrapper="contents"
                    name="craftingModifier"
                    value={modifier.id}
                    checked={chosen}
                    disabled={!chosen && atCap}
                    ariaLabel={`${modifierLabel(modifier)} ${modifierValue(modifier)}`}
                    onChange={(checked) => selectCheckbox(modifier.id, checked)}
                  />
                {:else}
                  <input
                    type="radio"
                    name="craftingModifier"
                    value={modifier.id}
                    checked={chosen}
                    onchange={() => (selectedIds = [modifier.id])}
                  />
                {/if}
                <i class={modifier.icon || 'fa-solid fa-dice-d20'} aria-hidden="true"></i>
                <span>{modifierLabel(modifier)}</span><span class="modifier-value"
                  >{modifierValue(modifier)}</span
                >
              </label>
            {/each}
          </div>
          {#if data.direction === 'under' && !data.count}<p class="help">
              {data.labels.eachAdds}
            </p>{/if}
        </fieldset>
      {:else if data.selectedModifiers?.length}
        <section class="static-modifiers" aria-label={data.labels.modifiers}>
          <div class="kicker-slot"><Kicker>{data.labels.modifiers}</Kicker></div>
          <div class="modifier-chips">
            {#each data.selectedModifiers as modifier, index (index)}
              <Chip tone="accent" density="tag-run" icon={modifier.icon || 'fa-solid fa-dice-d20'}
                >{modifierLabel(modifier)} {modifierValue(modifier)}</Chip
              >
            {/each}
          </div>
          <p class="help">{data.labels.eachAdds}</p>
        </section>
      {/if}
      {#if data.biomeFacts?.length}
        <InfoStrip label={data.biomesLabel} facts={data.biomeFacts} data-roll-prompt-biomes="" />
      {/if}

      <!-- With the offer off there is no field, so initial focus falls through to Roll. -->
      {#if data.offerSituationalBonus !== false}
        <div class="bonus-group">
          <Field as="label" class="prompt-field bonus-field">
            <Kicker as="span">{data.labels.bonus}</Kicker>
            <input
              type="text"
              name="situationalBonus"
              placeholder={data.labels.bonusPlaceholder}
              autocomplete="off"
              oninput={(event) => (bonus = event.currentTarget.value)}
            />
          </Field>
          <p class="help">{data.labels.bonusHelp}</p>
        </div>
      {/if}

      {#if dice || data.labels.additionalDiceMixed}
        <RollPromptAdditionalDice
          view={dice || { message: { tone: 'info', text: data.labels.additionalDiceMixed } }}
          labels={data.labels.additionalDice}
          value={additionalDice}
          limit={data.additionalDiceOffer?.limit}
          onChange={(next) => (additionalDice = next)}
        />
      {/if}

      <!-- A `div`, not a `label`: a caption click would re-open the list its mousedown dismissed. -->
      <Field as="div" class="prompt-field mode-field">
        <span id={modeCaptionId}><Kicker as="span">{data.labels.rollMode}</Kicker></span>
        <Select
          size="inline"
          name="rollMode"
          value={rollMode}
          options={data.rollModes}
          showTick={false}
          ariaLabelledBy={modeCaptionId}
          onChange={(next) => (rollMode = next)}
        />
      </Field>
    </div>
  {/snippet}

  {#snippet footer()}
    <RollPromptFooter
      actions={data.actions}
      blocked={dice?.blocked}
      blockNote={dice?.blockNote}
      onAction={answer}
    />
  {/snippet}
</Modal>

<style>
  .fabricate-roll-prompt {
    display: grid;
    align-content: start;
    flex: 1 1 auto;
    gap: var(--fab-space-4);
    min-height: 0;
    /* The scroll box clips at its padding edge, so it holds the controls' 4px ring reach inside it and the margin hands that room back to the body's padding. */
    padding: var(--fab-space-1);
    margin: calc(var(--fab-space-1) * -1);
    overflow-y: auto;
    color: var(--fab-text);
  }
  .formula-row {
    display: flex;
    align-items: flex-start;
    gap: var(--fab-space-3);
  }
  .die-glyph {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    flex: none;
    border: 1px solid var(--fab-border-strong);
    border-radius: 11px;
    background: var(--fab-bg-2);
    color: var(--fab-accent);
    font-size: 17px;
  }
  .formula-content {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--fab-space-2);
    min-width: 0;
  }
  .formula {
    color: var(--fab-text);
    font-family: var(--fab-font-mono);
    font-size: 14px;
    font-weight: 500;
    line-height: normal;
    overflow-wrap: anywhere;
  }
  /* Frame 29: the note sits 2px under the formula, inside the column's 8px rhythm. */
  .formula + .formula-note {
    margin-top: calc(var(--fab-space-2xs) - var(--fab-space-2));
  }
  .kicker-slot {
    margin: 0 0 var(--fab-space-chip);
    padding: 0;
  }
  .help {
    margin: 0;
    color: var(--fab-text-muted);
    font-size: 10.5px;
    font-weight: 400;
    line-height: 1.5;
  }
  .bulk-list {
    overflow: hidden;
    border: 1px solid var(--fab-border);
    border-radius: 9px;
  }
  .bulk-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-3);
    min-height: 30px;
    box-sizing: border-box;
    padding: 0 var(--fab-space-3);
    background: var(--fab-bg-2);
  }
  .bulk-row + .bulk-row {
    border-top: 1px solid var(--fab-border);
  }
  .bulk-name {
    min-width: 0;
    color: var(--fab-text-secondary);
    font-size: 11.5px;
    font-weight: 500;
    overflow-wrap: anywhere;
  }
  .bulk-need {
    flex: none;
    color: var(--fab-text-subtle);
    font-family: var(--fab-font-mono);
    font-size: 10.5px;
    font-weight: 500;
    white-space: nowrap;
  }
  .bulk-unreachable {
    color: var(--fab-danger-text);
  }
  .bulk-list + .bulk-note {
    margin-top: var(--fab-space-chip);
  }
  .modifier-group {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .modifier-chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-chip);
  }
  .modifier-choice {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-chip);
    max-width: 100%;
    box-sizing: border-box;
    /* 25px, the static modifier chip's height, so both chip kinds line up. */
    min-height: 25px;
    padding: 0 var(--fab-space-3);
    border: 1px solid var(--fab-border-strong);
    border-radius: 999px;
    background: var(--fab-bg-2);
    color: var(--fab-text);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }
  .modifier-choice.is-chosen {
    border-color: var(--fab-accent-border);
    background: var(--fab-accent-soft);
  }
  .modifier-choice:has(input:focus-visible) {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
  }
  .modifier-choice.is-disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .modifier-choice input[type='radio'] {
    flex: 0 0 auto;
    width: 16px;
    height: 16px;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 1.5px solid var(--fab-control-outline);
    border-radius: 50%;
    appearance: none;
    -webkit-appearance: none;
    background: transparent;
    cursor: pointer;
  }
  .modifier-choice input[type='radio']::before,
  .modifier-choice input[type='radio']::after {
    display: none;
  }
  .modifier-choice input[type='radio']:checked {
    border-color: var(--fab-accent);
    background: var(--fab-accent);
    box-shadow: inset 0 0 0 3px var(--fab-bg-1);
  }
  .modifier-choice i {
    color: var(--fab-accent-text);
  }
  .modifier-value {
    font-weight: 700;
  }
  .static-modifiers .help {
    margin-top: var(--fab-space-chip);
  }
  .bonus-group {
    display: grid;
    gap: var(--fab-space-1);
  }
  .fabricate-roll-prompt :global(.fabricate-field.prompt-field) {
    gap: var(--fab-space-chip);
  }
  .fabricate-roll-prompt :global(.fabricate-field.fabricate-field.bonus-field input[type='text']) {
    width: 100%;
    box-sizing: border-box;
    height: 30px;
    min-height: 30px;
    padding: 0 var(--fab-space-3);
    border: 1px solid var(--fab-border);
    border-radius: 7px;
    background: var(--fab-bg-2);
    color: var(--fab-text);
    line-height: normal;
  }
  .fabricate-roll-prompt :global(.fabricate-field.fabricate-field.bonus-field input[type='text']),
  .fabricate-roll-prompt :global(.bonus-field input::placeholder) {
    font-family: var(--fab-font-mono);
    font-size: 12px;
    font-weight: 500;
  }
  .fabricate-roll-prompt :global(.bonus-field input:not(:focus-visible)::placeholder) {
    color: var(--fab-text-subtle);
  }
  .fabricate-roll-prompt :global(.mode-field .fabricate-select-trigger) {
    width: 100%;
  }
  /* `100%` is the viewport at scale 1 and the window when Foundry scales it with a transform,
     where `vh` would overflow the window. */
  :global(.fabricate-modal[data-manager-modal][data-roll-prompt]) {
    max-height: min(640px, calc(100% - (2 * 16px)));
  }
</style>
