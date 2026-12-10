<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of SegmentedControl, Select and ActionExpressionField for one counter change, shared by a Crafting Action's effects and the Sessions screen's every-session effects rather than offered as a vocabulary member -->
<!--
  One counter or status change as a line: the operation, the target, the joining word and the amount. It draws
  a fragment, so the caller's flex row lays it out, and it owns no state: every control writes
  through its callback.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `op` / `opOptions` | string / `SegmentedControl` options | — / `[]` | the chosen operation, and its choices |
  | `opLabel` / `scope` | string / `'effect'` \| `'everySession'` \| `'status'` | `''` / `'effect'` | the operation control's name, and which option hook it carries (a literal on each branch) |
  | `target` / `targetOptions` | string / `Select` options | `null` / `[]` | the chosen counter's value, and the choices |
  | `targetLabel` / `targetProps` | string / `{ 'data-x': '' }` | `''` / `{}` | the picker's name and the hooks on its trigger |
  | `targetInvalid` / `targetDescribedBy` | boolean / id | `false` / `''` | the picker's mark and the id of the line that explains it |
  | `amount` / `profile` / `counters` | string / expression profile / `{ id, label }[]` | `''` / `'effect'` / `[]` | the amount as typed, the profile that judges it, and the counters it may read |
  | `circumstances` | `{ id, label }[]` | `[]` | offered to the amount as `@circumstance` tokens |
  | `amountFaults` / `amountLabel` | marks / string | `[]` / `''` | the amount's marks and its name |
  | `amountHidden` | boolean | `false` | draws neither the joining word nor the amount, as a status Remove has none |
  | `tokens` | boolean | `true` | `false` offers no token buttons under the amount, as the Crafting Action editor's effects draw it |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onOp(op)` / `onTarget(value)` / `onAmount(next)` | functions | no-ops | every edit |

  Invariants:
  - The joining word is "to" for `set`, "by" for every other counter operation and "lasting" for a status.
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
    circumstances = [],
    amountFaults = [],
    amountLabel = '',
    amountHidden = false,
    tokens = true,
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
{:else if scope === 'status'}
  <SegmentedControl
    options={opOptions}
    value={op}
    ariaLabel={opLabel}
    optionDataAttr="data-iterative-effect-status-op"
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
  size="toolbar"
  ariaLabel={targetLabel}
  value={target}
  options={targetOptions}
  invalid={targetInvalid}
  ariaDescribedBy={targetDescribedBy}
  triggerProps={targetProps}
  onChange={onTarget}
/>
{#if !amountHidden}
  <IterativeWord>
    {#if scope === 'status'}
      {text('FABRICATE.Admin.Manager.Iterative.EffectLasting', 'lasting')}
    {:else if op === 'set'}
      {text('FABRICATE.Admin.Manager.Iterative.EffectTo', 'to')}
    {:else}
      {text('FABRICATE.Admin.Manager.Iterative.EffectBy', 'by')}
    {/if}
  </IterativeWord>
  <ActionExpressionField
    value={amount}
    {profile}
    {counters}
    {circumstances}
    {text}
    faults={amountFaults}
    kind="effect"
    {tokens}
    size={34}
    ariaLabel={amountLabel}
    onChange={onAmount}
  />
{/if}
