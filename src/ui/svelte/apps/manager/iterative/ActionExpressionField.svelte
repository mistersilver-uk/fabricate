<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Field, RollDataExpressionInput and FaultLine with the iterative expression profiles, shared by the Costs and Effects cards rather than offered as a vocabulary member -->
<!--
  One amount of a Crafting Action, a Modifier or a starting-counter rule, or the Circumstances card's
  roll: a `RollDataExpressionInput` in a `Field`, with the roots its C3 profile admits always listed
  as tokens, a reading, and the marks under it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | string | `''` | the expression as typed |
  | `profile` | a key of `ITERATIVE_EXPRESSION_PROFILES` | `'cost'` | the C3 field profile, whose roots decide which tokens are offered |
  | `counters` | `{ id, label }[]` | `[]` | each is offered as `@counter.<id>` where the profile reads it, so never to `start` |
  | `circumstances` | `{ id, label }[]` | `[]` | each is offered as `@circumstance.<id>` where the profile reads it; a caller passes them only while circumstances are on |
  | `recipeValues` | `{ id, label }[]` | `[]` | each is offered as `@recipe.<id>` where the profile reads it |
  | `faults` | `{ code, reason? }[]` | `[]` | this amount's marks |
  | `reading` | `(expression) => string` \| `null` | `null` | the caller's own reading of the whole expression, in place of the constant's; `''` draws none |
  | `ariaLabel` / `kind` | strings | `''` / `'cost'` | the input's name, and the value of its `data-iterative-amount` hook |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onChange(next)` | function | no-op | every keystroke |

  Invariants:
  - Without `reading`, the reading calls `evaluateIterativeExpression` with no state and no dice, so
    only a constant resolves; anything else that parses reads "Resolves each attempt", and one that
    does not parse draws no reading, only its mark.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import RollDataExpressionInput from '../../../components/RollDataExpressionInput.svelte';
  import {
    evaluateIterativeExpression,
    ITERATIVE_EXPRESSION_PROFILES,
  } from '../../../../../systems/iterative/expression.js';

  import FaultLine from './FaultLine.svelte';
  import { isWarningFault } from './iterativeFieldFaults.js';

  let {
    value = '',
    profile = 'cost',
    counters = [],
    circumstances = [],
    recipeValues = [],
    faults = [],
    reading = null,
    ariaLabel = '',
    kind = 'cost',
    text = (_key, fallback) => fallback,
    onChange = () => {},
  } = $props();

  const uid = $props.id();
  const faultId = `${uid}-fault`;
  const refuseRoll = () => {
    throw new Error('dice are not rolled while authoring');
  };
  const noRoots = { counters: new Map(), min: new Map(), max: new Map(), target: new Map() };

  const roots = $derived(ITERATIVE_EXPRESSION_PROFILES[profile]?.roots ?? []);
  const offered = (root, entries) => (roots.includes(root) ? entries : []);
  const tokens = $derived([
    ...offered('check', ['@check.value']),
    ...offered('sessionCount', ['@sessionCount']),
    ...offered('counter', counters).map((counter) => `@counter.${counter.id}`),
    ...offered('circumstance', circumstances).map((entry) => `@circumstance.${entry.id}`),
    ...offered('recipe', recipeValues).map((entry) => `@recipe.${entry.id}`),
  ]);
  const blocking = $derived(faults.some((fault) => !isWarningFault(fault)));
  const unparsed = $derived(faults.some((fault) => fault.code === 'iterativeInvalidExpression'));

  const ownReading = $derived(typeof reading === 'function' ? reading(value) : null);
  const unresolvedLabel = $derived(
    ownReading ??
      text('FABRICATE.Admin.Manager.Iterative.AmountUnresolved', 'Resolves each attempt')
  );
  // An own reading never reduces, so the input draws it as the statement.
  const resolver = $derived.by(() => {
    if (ownReading !== null) return ownReading ? () => null : undefined;
    return unparsed ? undefined : resolve;
  });

  function resolve(expression) {
    const outcome = evaluateIterativeExpression(expression, {
      profile,
      roots: noRoots,
      rollData: {},
      rollDie: refuseRoll,
    });
    return outcome.ok ? outcome.value : null;
  }
</script>

<div class="manager-iterative-amount">
  <Field as="div" size={30} invalid={blocking}>
    <RollDataExpressionInput
      data-iterative-amount={kind}
      aria-label={ariaLabel}
      aria-invalid={blocking ? 'true' : undefined}
      aria-describedby={faults.length > 0 ? faultId : undefined}
      {value}
      {tokens}
      tokensLabel={text('FABRICATE.Admin.Manager.Iterative.AmountTokens', 'Insert a value')}
      resolve={resolver}
      {unresolvedLabel}
      {onChange}
    />
  </Field>
  <FaultLine {faults} id={faultId} {text} />
</div>

<style>
  /* Capped, so a long amount does not push its counter and toggle off the line. */
  .manager-iterative-amount {
    display: grid;
    flex: 0 1 18rem;
    gap: var(--fab-space-1);
    min-width: 0;
  }
</style>
