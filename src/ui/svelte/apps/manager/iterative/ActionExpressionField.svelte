<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Field, RollDataExpressionInput and FaultLine with the iterative expression profiles, shared by the Costs and Effects cards rather than offered as a vocabulary member -->
<!--
  One amount of a Crafting Action, an Action Adjustment or a starting-counter rule, or the
  Circumstances card's roll: a `RollDataExpressionInput` in a `Field`, with the roots its
  `ITERATIVE_EXPRESSION_PROFILES` profile admits always listed as tokens, a caller's own reading
  when it gives one, and the marks under it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | string | `''` | the expression as typed |
  | `profile` | a key of `ITERATIVE_EXPRESSION_PROFILES` | `'cost'` | the field profile, whose roots decide which tokens are offered |
  | `counters` | `{ id, label }[]` | `[]` | each is offered as `@counter.<id>` where the profile reads it, so never to `start` |
  | `circumstances` | `{ id, label }[]` | `[]` | each is offered as `@circumstance.<id>` where the profile reads it; a caller passes them only while circumstances are on |
  | `recipeValues` | `{ id, label }[]` | `[]` | each is offered as `@recipe.<id>` where the profile reads it |
  | `faults` | `{ code, reason? }[]` | `[]` | this amount's marks |
  | `tokens` | boolean | `true` | `false` offers no token buttons under the input, for a caller whose card explains the formula's roots in a callout |
  | `size` | `30` \| `34` | `30` | the input's control height, so a row of 34px controls keeps its input level with them |
  | `reading` | `(expression) => string` \| `null` | `null` | the caller's own reading of the whole expression; `null` and `''` draw none |
  | `ariaLabel` / `kind` | strings | `''` / `'cost'` | the input's name, and the value of its `data-iterative-amount` hook |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onChange(next)` | function | no-op | every keystroke |

  Invariants:
  - Without `reading` nothing is drawn beside the input but its tokens: no "=2" for a constant and
    no "Resolves each attempt" for the rest, since the field itself states the amount.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import RollDataExpressionInput from '../../../components/RollDataExpressionInput.svelte';
  import { ITERATIVE_EXPRESSION_PROFILES } from '../../../../../systems/iterative/expression.js';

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
    tokens: offerTokens = true,
    size = 30,
    ariaLabel = '',
    kind = 'cost',
    text = (_key, fallback) => fallback,
    onChange = () => {},
  } = $props();

  const uid = $props.id();
  const faultId = `${uid}-fault`;

  const roots = $derived(ITERATIVE_EXPRESSION_PROFILES[profile]?.roots ?? []);
  const offered = (root, entries) => (roots.includes(root) ? entries : []);
  const tokens = $derived(
    offerTokens
      ? [
          ...offered('check', ['@check.value']),
          ...offered('sessionCount', ['@sessionCount']),
          ...offered('counter', counters).map((counter) => `@counter.${counter.id}`),
          ...offered('circumstance', circumstances).map((entry) => `@circumstance.${entry.id}`),
          ...offered('recipe', recipeValues).map((entry) => `@recipe.${entry.id}`),
        ]
      : []
  );
  const blocking = $derived(faults.some((fault) => !isWarningFault(fault)));

  // An own reading never reduces, so the input draws it as the statement.
  const ownReading = $derived(typeof reading === 'function' ? reading(value) : null);
  const resolver = $derived(ownReading ? () => null : undefined);
</script>

<div class="manager-iterative-amount">
  <Field as="div" {size} invalid={blocking}>
    <RollDataExpressionInput
      data-iterative-amount={kind}
      aria-label={ariaLabel}
      aria-invalid={blocking ? 'true' : undefined}
      aria-describedby={faults.length > 0 ? faultId : undefined}
      {value}
      {tokens}
      tokensLabel={text('FABRICATE.Admin.Manager.Iterative.AmountTokens', 'Insert a value')}
      resolve={resolver}
      unresolvedLabel={ownReading ?? ''}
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
