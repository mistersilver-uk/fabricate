<!-- Svelte 5 runes mode -->
<!--
  The amount slot of a `PickerRow`: a stepper, or behind a Fixed | Rolled toggle a roll expression.
  It renders a fragment into the row's trailing controls and owns no wrapper element, except under
  `formula` or `amount.fill`, which draw one flex-wrapping root so notes sit under the controls.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | the row's `value` | `{}` | Reads `kind`, `quantity` and `quantityFormula`; an absent or non-positive `quantity` shows as 1 and is not written back. |
  | `amount` | `{ min, max, unit, format, fill, inputProps, ariaLabel, decrementLabel, incrementLabel, zeroLabel, fixedLabel, rolledLabel, modeAriaLabel, formulaAriaLabel }` | `{}` | `fill` is `formula.fill` for a `rollable` amount's Rolled field. The stepper's bounds, a unit drawn after it, attributes added to its input beside the row's own hook, and copy that overrides this slot's own: the stepper's and its two buttons' names, `{name}` filled in the first, the signed zero's message, the two segment words, and the toggle's and the expression's names. `format: 'signed'` reads `quantity` verbatim, draws a positive after a `+`, bounds it to −999…999 unless `min` / `max` say otherwise, refuses 0 by drawing it invalid with `zeroLabel`, and draws no toggle. |
  | `name` | string | `''` | The subject's name, or the kind word while unnamed: the stepper is `Quantity for {name}`, the toggle `Amount for {name}` and the expression `Rolled amount for {name}`. |
  | `rollable` | boolean | `false` | Draws the Fixed \| Rolled toggle. Only a `component` or `currency` result has a formula, so every other kind ignores it. |
  | `formula` | `{ resolve?, unresolvedLabel?, tokens?, tokensLabel?, placeholder?, hint?, fill? }` \| `null` | `null` | Supersedes `rollable`: the Fixed \| Formula toggle draws for every kind. An absent `amount.min` or `amount.max` is unbounded and the stepper shows a stored number verbatim, 0 included, and a `null` amount as "—", unset. `resolve`, `unresolvedLabel`, `tokens` and `tokensLabel` go to the expression field; `placeholder` may truncate at its 102px, so `hint` carries the full example, drawn as muted text under the Formula input and only there, and described after the reading. `fill` runs the Formula input on to the end of the host's slot, beside the toggle and on one line, instead of its fixed 102px; the host's slot must have a width to fill. |
  | `readonly` / `disabled` | booleans | `false` | The static read-only amount, a rolled one as its expression; and every control off. |
  | `invalid` | string | `''` | A message: sets `aria-invalid` on the amount control and describes it with the message. |

  Callbacks:
  - `onChange(patch)` — `{ quantity }` from the stepper, or `{ quantityFormula }` from the toggle and
    the expression; Fixed sends `undefined`, which the adapters turn into an absent key, and Rolled
    with nothing typed sends `''`, which the adapters keep so the caller's Save refuses it.

  Invariants:
  - Rolled never writes `quantity`. Opening Rolled with nothing typed writes `''`, and a stored `''`
    draws Rolled with its field empty, so a Rolled amount without a roll never reads as Fixed.
    Opening Formula with nothing typed writes nothing.
  - The typed expression is kept here across Rolled → Fixed → Rolled, so switching back restores it.
  - That Fixed | Rolled state is per component instance, so a `rollable` caller keys its rows by
    stable entry identity.
  - Fixed ↔ Rolled moves no focus; the swapped control is the next tab stop. All pinned by
    `tests/components/picker-row-matrix-mounted.test.js`.
-->
<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';
  import SegmentedControl from './SegmentedControl.svelte';
  import Stepper from './Stepper.svelte';
  import RollDataExpressionInput from './RollDataExpressionInput.svelte';
  import { shownAmount } from './pickerRowKinds.js';

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));
  // Minted per mount: two rows sharing one radio `name` are one group to the browser.
  const uid = $props.id();
  const errorId = `fabricate-picker-row-amount-error-${uid}`;
  const hintId = `fabricate-picker-row-amount-hint-${uid}`;

  let {
    value = {},
    amount = {},
    name = '',
    rollable = false,
    formula = null,
    readonly = false,
    disabled = false,
    invalid = '',
    onChange = () => {},
  } = $props();

  const signed = $derived(amount.format === 'signed' && !formula);
  const verbatim = $derived(typeof value?.quantity === 'number' ? value.quantity : null);
  const shown = $derived(formula || signed ? verbatim : shownAmount(value?.quantity));
  const togglable = $derived(
    formula
      ? !readonly
      : !signed && rollable && ['component', 'currency'].includes(value?.kind) && !readonly
  );
  // A signed zero changes nothing, so it is drawn invalid rather than written as a quiet no-op.
  const zeroWord = $derived(
    amount.zeroLabel ||
      localizeOr(
        'FABRICATE.Admin.Manager.Recipe.SignedAmountZero',
        'A change of 0 does nothing; choose a gain or a loss.'
      )
  );
  const problem = $derived(invalid || (signed && verbatim === 0 ? zeroWord : ''));
  // Marked as an example, so an empty field left invalid never reads as a roll already typed.
  const examplePlaceholder = localizeOr(
    'FABRICATE.Admin.Manager.Recipe.RolledAmountPlaceholder',
    'e.g. 1d4+1'
  );
  const stored = $derived(typeof value?.quantityFormula === 'string' ? value.quantityFormula : '');

  // Whether the GM has opened Rolled on this row, and what they last typed into it.
  let opened = $state(false);
  let typed = $state('');
  // A Rolled amount's blank roll is still Rolled; a Formula amount's blank is none.
  const kept = $derived(!formula && typeof value?.quantityFormula === 'string');
  const rolled = $derived(togglable && (kept || stored.trim() !== '' || opened));

  function setMode(mode) {
    if (mode === 'fixed') {
      typed = stored || typed;
      opened = false;
      if (value?.quantityFormula !== undefined) onChange({ quantityFormula: undefined });
      return;
    }
    opened = true;
    if (typed.trim() !== '' || !formula) onChange({ quantityFormula: typed });
  }

  function writeFormula(raw) {
    typed = raw;
    opened = true;
    onChange({ quantityFormula: raw });
  }

  const invalidAttrs = $derived(
    problem ? { 'aria-invalid': 'true', 'aria-describedby': errorId } : {}
  );
  // Essence and currency count on `match.amount`, so their marker differs from the quantity's.
  const amountHook = $derived(
    value?.kind === 'essence'
      ? { 'data-recipe-essence-amount': '' }
      : value?.kind === 'currency'
        ? { 'data-recipe-currency-amount': '' }
        : { 'data-recipe-option-quantity': '' }
  );
  const stepperInput = $derived({
    ...amountHook,
    class: 'fab-stepper-input manager-recipe-option-quantity',
    ...amount.inputProps,
    ...invalidAttrs,
  });
  const named = (key, fallback) => localizeOr(key, fallback).replace('{name}', name);
  const stepperName = $derived(
    amount.ariaLabel?.replace('{name}', name) ||
      named('FABRICATE.Admin.Manager.Recipe.QuantityFor', 'Quantity for {name}')
  );
  const hint = $derived(typeof formula?.hint === 'string' ? formula.hint.trim() : '');
  const hintShown = $derived(rolled && hint !== '');
  const formulaDescription = $derived(
    [hintShown ? hintId : '', invalid ? errorId : ''].filter(Boolean).join(' ') || undefined
  );
  const secondWord = $derived(
    formula
      ? localizeOr('FABRICATE.Admin.Manager.Recipe.AmountFormula', 'Formula')
      : localizeOr('FABRICATE.Admin.Manager.Recipe.AmountRolled', 'Rolled')
  );
  const modes = $derived([
    {
      value: 'fixed',
      label: amount.fixedLabel || localizeOr('FABRICATE.Admin.Manager.Recipe.AmountFixed', 'Fixed'),
      disabled,
    },
    {
      value: 'rolled',
      label: amount.rolledLabel || secondWord,
      disabled,
    },
  ]);
</script>

{#snippet stepper()}
  <Stepper
    value={shown}
    min={amount.min ?? (formula ? null : signed ? -999 : 1)}
    max={amount.max ?? (formula ? null : signed ? 999 : 9999)}
    format={signed ? 'signed' : ''}
    allowUnset={Boolean(formula) || signed}
    placeholder={formula ? '—' : ''}
    {disabled}
    ariaLabel={stepperName}
    decrementLabel={amount.decrementLabel ||
      localizeOr('FABRICATE.Admin.Manager.Recipe.QuantityDecrement', 'Decrease quantity')}
    incrementLabel={amount.incrementLabel ||
      localizeOr('FABRICATE.Admin.Manager.Recipe.QuantityIncrement', 'Increase quantity')}
    inputProps={stepperInput}
    onChange={(next) => onChange({ quantity: next })}
  />
{/snippet}

{#snippet notes()}
  {#if amount.unit}
    <span class="manager-recipe-option-unit" title={amount.unit} data-recipe-option-unit
      >{amount.unit}</span
    >
  {/if}
  {#if problem}
    <span id={errorId} class="manager-recipe-option-invalid" data-recipe-option-invalid
      >{problem}</span
    >
  {/if}
{/snippet}

{#snippet toggle()}
  <SegmentedControl
    options={modes}
    value={rolled ? 'rolled' : 'fixed'}
    density="inline"
    groupName={`picker-row-amount-${uid}`}
    ariaLabel={amount.modeAriaLabel ||
      named('FABRICATE.Admin.Manager.Recipe.AmountFor', 'Amount for {name}')}
    optionDataAttr="data-recipe-option-amount-mode"
    onChange={setMode}
  />
{/snippet}

{#snippet rolledField()}
  <RollDataExpressionInput
    value={stored}
    placeholder={examplePlaceholder}
    {disabled}
    data-recipe-option-formula=""
    ariaLabel={amount.formulaAriaLabel ||
      named('FABRICATE.Admin.Manager.Recipe.RolledAmountFor', 'Rolled amount for {name}')}
    title={localizeOr(
      'FABRICATE.Admin.Manager.Recipe.RolledAmountHint',
      'A dice expression such as 1d4+1, rolled when the result is awarded. A missing character value counts as 0.'
    )}
    aria-invalid={invalid ? 'true' : undefined}
    aria-describedby={invalid ? errorId : undefined}
    onChange={writeFormula}
  />
{/snippet}

<!-- The plain branch renders the stepper alone, so an unadorned row gains no text node. -->
{#if readonly}
  <!-- Read-only amount, on the same marker so the currency count stays locatable. -->
  <span
    class="manager-recipe-option-quantity is-readonly"
    data-recipe-currency-amount
    data-recipe-currency-readonly-amount>{stored || shown}</span
  >
{:else if formula}
  <div class="fab-picker-row-amount-formula" class:is-fill={formula.fill}>
    <SegmentedControl
      options={modes}
      value={rolled ? 'rolled' : 'fixed'}
      density="inline"
      groupName={`picker-row-amount-${uid}`}
      ariaLabel={amount.modeAriaLabel ||
        named('FABRICATE.Admin.Manager.Recipe.AmountFor', 'Amount for {name}')}
      optionDataAttr="data-recipe-option-amount-mode"
      onChange={setMode}
    />
    {#if rolled}
      <div class="fab-picker-row-amount-field">
        <RollDataExpressionInput
          value={stored}
          placeholder={formula.placeholder ?? examplePlaceholder}
          resolve={formula.resolve}
          unresolvedLabel={formula.unresolvedLabel}
          tokens={formula.tokens}
          tokensLabel={formula.tokensLabel}
          {disabled}
          data-recipe-option-formula=""
          ariaLabel={amount.formulaAriaLabel ||
            named('FABRICATE.Admin.Manager.Recipe.RolledAmountFor', 'Rolled amount for {name}')}
          aria-invalid={invalid ? 'true' : undefined}
          aria-describedby={formulaDescription}
          onChange={writeFormula}
        />
      </div>
    {:else}
      {@render stepper()}
    {/if}
    {#if amount.unit}
      <span class="manager-recipe-option-unit" title={amount.unit} data-recipe-option-unit
        >{amount.unit}</span
      >
    {/if}
    {#if hintShown}
      <span id={hintId} class="fab-picker-row-amount-note fab-picker-row-amount-hint">{hint}</span>
    {/if}
    {#if invalid}
      <span
        id={errorId}
        class="manager-recipe-option-invalid fab-picker-row-amount-note"
        data-recipe-option-invalid>{invalid}</span
      >
    {/if}
  </div>
{:else if togglable && amount.fill}
  <div class="fab-picker-row-amount-formula is-fill">
    {@render toggle()}
    {#if rolled}
      <div class="fab-picker-row-amount-field">{@render rolledField()}</div>
    {:else}
      {@render stepper()}
    {/if}
    {#if amount.unit}
      <span class="manager-recipe-option-unit" title={amount.unit} data-recipe-option-unit
        >{amount.unit}</span
      >
    {/if}
    {#if problem}
      <span
        id={errorId}
        class="manager-recipe-option-invalid fab-picker-row-amount-note"
        data-recipe-option-invalid>{problem}</span
      >
    {/if}
  </div>
{:else if togglable}
  {@render toggle()}
  {#if rolled}
    {@render rolledField()}
  {:else}
    {@render stepper()}
  {/if}
  {@render notes()}
{:else if amount.unit || problem}
  {@render stepper()}
  {@render notes()}
{:else}
  {@render stepper()}
{/if}

<style>
  /* Notes hang on lines under the controls, on any host: `contain: inline-size` gives them no
     intrinsic width, and the negative end margin cancels the gap they would add to the row. */
  .fab-picker-row-amount-formula {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--fab-space-1) var(--fab-space-2);
    min-width: 0;
  }

  .fab-picker-row-amount-field {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--fab-space-1);
    min-width: 0;
    padding-block-start: 1px;
    align-self: flex-start;
  }

  /* `formula.fill` or `amount.fill`: the toggle keeps its width and the field takes the rest of the slot's first line,
     notes wrapping beneath; the editor sheet widens the input itself. */
  .fab-picker-row-amount-formula.is-fill .fab-picker-row-amount-field {
    flex: 1 1 0;
    align-items: stretch;
  }

  .fab-picker-row-amount-note {
    order: 1;
    flex: 0 0 100%;
    margin-inline-end: calc(-1 * var(--fab-space-2));
    contain: inline-size;
    font-size: 0.66rem;
  }

  .fab-picker-row-amount-hint {
    color: var(--fab-text-muted);
  }
</style>
