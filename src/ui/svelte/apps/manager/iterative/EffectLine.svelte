<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of SegmentedControl, Select and ActionExpressionField for one counter change, shared by a Crafting Action's effects and the Sessions screen's every-session effects rather than offered as a vocabulary member -->
<!--
  One counter change as a line: the operation, the counter, the joining word and the amount. It draws
  a fragment, so the caller's flex row lays it out, and it owns no state: every control writes
  through its callback.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `op` / `opOptions` | string / `SegmentedControl` options | — / `[]` | the chosen operation, and its choices |
  | `opLabel` / `scope` | string / `'effect'` \| `'everySession'` | `''` / `'effect'` | the operation control's name, and which option hook it carries (a literal on each branch) |
  | `target` / `targetOptions` | string / `Select` options | `null` / `[]` | the chosen counter's value, and the choices |
  | `targetLabel` / `targetProps` | string / `{ 'data-x': '' }` | `''` / `{}` | the picker's name and the hooks on its trigger |
  | `targetInvalid` / `targetDescribedBy` | boolean / id | `false` / `''` | the picker's mark and the id of the line that explains it |
  | `amount` / `profile` / `counters` | string / expression profile / `{ id, label }[]` | `''` / `'effect'` / `[]` | the amount as typed, the profile that judges it, and the counters it may read |
  | `amountFaults` / `amountLabel` | marks / string | `[]` / `''` | the amount's marks and its name |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onOp(op)` / `onTarget(value)` / `onAmount(next)` | functions | no-ops | every edit |

  Invariants:
  - The joining word is "to" for `set` and "by" for every other operation.
-->
<script>
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import Select from '../../../components/Select.svelte';

  import ActionExpressionField from './ActionExpressionField.svelte';
  import IterativeWord from './IterativeWord.svelte';

  let {
    op,
    opOptions = [],
    opLabel = '',
    scope = 'effect',
    target = null,
    targetOptions = [],
    targetLabel = '',
    targetProps = {},
    targetInvalid = false,
    targetDescribedBy = '',
    amount = '',
    profile = 'effect',
    counters = [],
    amountFaults = [],
    amountLabel = '',
    text = (_key, fallback) => fallback,
    onOp = () => {},
    onTarget = () => {},
    onAmount = () => {},
  } = $props();
</script>

{#if scope === 'everySession'}
  <SegmentedControl
    options={opOptions}
    value={op}
    ariaLabel={opLabel}
    optionDataAttr="data-iterative-every-session-op"
    onChange={onOp}
  />
{:else}
  <SegmentedControl
    options={opOptions}
    value={op}
    ariaLabel={opLabel}
    optionDataAttr="data-iterative-effect-op"
    onChange={onOp}
  />
{/if}
<Select
  size="inline"
  ariaLabel={targetLabel}
  value={target}
  options={targetOptions}
  invalid={targetInvalid}
  ariaDescribedBy={targetDescribedBy}
  triggerProps={targetProps}
  onChange={onTarget}
/>
<IterativeWord>
  {op === 'set'
    ? text('FABRICATE.Admin.Manager.Iterative.EffectTo', 'to')
    : text('FABRICATE.Admin.Manager.Iterative.EffectBy', 'by')}
</IterativeWord>
<ActionExpressionField
  value={amount}
  {profile}
  {counters}
  {text}
  faults={amountFaults}
  kind="effect"
  ariaLabel={amountLabel}
  onChange={onAmount}
/>
