<!-- Svelte 5 runes mode -->
<!--
  The count that appears under a rule card's select when its selection mode is one of the two
  limited modes: how many successful drops are granted, or how many triggered events are applied.
  Its visible label is the stepper's accessible name, drawn beside it and hidden from assistive
  technology so the name is not read twice.

  The two limits are one control — same wrapper, same Stepper, same
  `min={1}`, same one-key patch — differing only in which rules field they read and write and in
  which four authored strings name them, so it is written once rather than as two near-identical
  call sites, the shape the repo's one-implementation-per-meaning rule forbids and SonarCloud's
  new-code duplication gate measures.

  `rule` is the rules field itself (`rewardLimit` / `eventLimit`), so it is both the value's key
  and the `data-*` marker the manager contract and the mounted suite resolve against. A third
  limited rule is one entry in the table below plus one call site.

  Authored per-limit strings rather than the shared parametrized adjunct pair in
  `components/stepperLabels.js` that the rest of the migration uses: these two already ship four
  keys of their own, and re-pointing them would orphan those. They stay literals so the lang-key
  scans still see them in source — and the shared pair is named here by its MODULE rather than by
  its key path, because `ui-lang-keys-resolve.test.js` scans this file for key literals and a bare
  namespace base resolves to an object rather than a string, which that gate counts.

  The row's layout, the label filling the line and the stepper at its end, is this component's.
-->
<script>
  import Stepper from '../../../components/Stepper.svelte';
  import { localize } from '../../../util/foundryBridge.js';

  let {
    /** The gathering-rules field this limit reads and writes: `rewardLimit` or `eventLimit`. */
    rule,
    /** Its current value. */
    value = null,
    /** Called with the next count for the owning view to persist. */
    onChange = () => {},
    /** Draws the stepper off, for a rule that has nothing to decide in the system's mode. */
    disabled = false,
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const STRINGS = {
    rewardLimit: {
      label: ['FABRICATE.Admin.Manager.Environment.Rules.RewardLimit', 'Reward limit'],
      decrement: [
        'FABRICATE.Admin.Manager.Environment.Rules.DecreaseRewardLimit',
        'Decrease reward limit',
      ],
      increment: [
        'FABRICATE.Admin.Manager.Environment.Rules.IncreaseRewardLimit',
        'Increase reward limit',
      ],
    },
    eventLimit: {
      label: ['FABRICATE.Admin.Manager.Environment.Rules.EventLimit', 'Event limit'],
      decrement: [
        'FABRICATE.Admin.Manager.Environment.Rules.DecreaseEventLimit',
        'Decrease event limit',
      ],
      increment: [
        'FABRICATE.Admin.Manager.Environment.Rules.IncreaseEventLimit',
        'Increase event limit',
      ],
    },
  };

  const strings = $derived(STRINGS[rule]);
</script>

<div class="gathering-rule-stepper" data-gathering-rule-stepper={rule}>
  <span class="gathering-rule-stepper-label" aria-hidden="true">{text(...strings.label)}</span>
  <Stepper
    {value}
    {disabled}
    min={1}
    ariaLabel={text(...strings.label)}
    decrementLabel={text(...strings.decrement)}
    incrementLabel={text(...strings.increment)}
    {onChange}
  />
</div>

<style>
  .gathering-rule-stepper {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .gathering-rule-stepper-label {
    flex: 1;
    min-width: 0;
    color: var(--fab-text-secondary);
    font-size: 10.5px;
    font-weight: 500;
  }
</style>
