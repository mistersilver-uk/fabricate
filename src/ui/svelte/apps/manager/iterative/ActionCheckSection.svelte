<!-- Svelte 5 runes mode -->
<!--
  The Crafting Action editor's Check card: whether the action rolls the system's one routed crafting
  check or no check, with that check shown read-only and a way to Checks. Which difficulty or tier an
  action asks for is not set here.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `draft` | the staged action | — | read for `check` |
  | `routed` | the system's `craftingCheck.routed` | `null` | the facts the strip shows |
  | `systemName` | string | `''` | named by the missing-check sentence |
  | `faults` | `{ code, reason?, field }[]` | `[]` | the action-level marks; this card draws its `check` one |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `edit(change)` / `onOpenChecks()` | functions | no-ops | the only write, and the way to Checks |

  Invariants:
  - The routed slot has no off state: an action without a check is the No check choice.
  - A routed check with no usable roll replaces the note and the facts with a warning Notice
    carrying the one way to Checks.
  - Choosing No check clears every effect's check conditions in the staged draft, because no check
    fact can hold without a roll; Discard restores them.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import Chip from '../../../components/Chip.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Notice from '../../../components/Notice.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import { hasActiveCheck } from '../../../../../systems/salvageCheckUsability.js';
  import { arrayOrEmpty, isPlainObject } from '../../../../../utils/scalars.js';
  import { interpolate } from '../checks/checksCopy.js';

  import FaultLine from './FaultLine.svelte';
  import RoutedCheckStrip from './RoutedCheckStrip.svelte';

  let {
    draft,
    routed = null,
    systemName = '',
    faults = [],
    text = (_key, fallback) => fallback,
    edit = () => {},
    onOpenChecks = () => {},
  } = $props();

  const rolls = $derived(draft.check === 'roll');
  const marks = $derived(faults.filter((fault) => fault.field === 'check'));
  const usable = $derived(hasActiveCheck(routed));

  const options = $derived([
    {
      value: 'roll',
      label: text('FABRICATE.Admin.Manager.Iterative.CheckRoll', 'Roll the crafting check'),
    },
    { value: 'none', label: text('FABRICATE.Admin.Manager.Iterative.CheckNone', 'No check') },
  ]);

  const CHECK_FACTS = ['checkOutcomeIds', 'success', 'value'];

  function setCheck(next) {
    edit((action) => {
      action.check = next;
      if (next !== 'none') return;
      for (const effect of arrayOrEmpty(action.effects)) {
        if (isPlainObject(effect?.when)) for (const key of CHECK_FACTS) delete effect.when[key];
      }
    });
  }

  const openChecksLabel = $derived(
    text('FABRICATE.Admin.Manager.Iterative.OpenChecks', 'Open Checks')
  );
</script>

<InspectorCard data-iterative-section="check">
  {#snippet leading()}<Chip tone="neutral" mono>2</Chip>{/snippet}
  {#snippet title()}{text('FABRICATE.Admin.Manager.Iterative.SectionCheck', 'Check')}{/snippet}
  {#snippet note()}{text(
      'FABRICATE.Admin.Manager.Iterative.SectionCheckNote',
      'Rolled once per session'
    )}{/snippet}
  <div class="manager-iterative-card-body">
    <p class="manager-iterative-note">
      {text(
        'FABRICATE.Admin.Manager.Iterative.CheckLead',
        'A failed check still uses up the session: its costs are paid and any effects that match a failure apply.'
      )}
    </p>
    <SegmentedControl
      class="manager-iterative-start"
      {options}
      value={draft.check}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.SectionCheck', 'Check')}
      optionDataAttr="data-iterative-check-option"
      onChange={setCheck}
    />
    {#if rolls && usable}
      <Callout
        tone="info"
        text={text(
          'FABRICATE.Admin.Manager.Iterative.CheckRollsNote',
          'Rolls the crafting check, set for the whole system in Checks.'
        )}
        data-iterative-check-note
      >
        {#snippet actions()}
          <Button
            role="ghost"
            icon="fas fa-arrow-up-right-from-square"
            data-iterative-open-checks
            onclick={onOpenChecks}
          >
            {openChecksLabel}
          </Button>
        {/snippet}
      </Callout>
      <RoutedCheckStrip {routed} {text} />
    {:else if rolls}
      <Notice
        tone="warning"
        title={interpolate(
          text(
            'FABRICATE.Admin.Manager.Iterative.CheckMissing',
            '{system} has no crafting check set up, so this action can’t be taken.'
          ),
          { system: systemName }
        )}
        detail={text(
          'FABRICATE.Admin.Manager.Iterative.CheckMissingDetail',
          'Set one up in Checks or choose No check.'
        )}
        action={{ label: openChecksLabel, onClick: onOpenChecks }}
        data-iterative-check-missing
      />
    {:else if draft.check === 'none'}
      <p class="manager-iterative-note" data-iterative-no-check>
        {text(
          'FABRICATE.Admin.Manager.Iterative.CheckNoneNote',
          'Every effect applies every session, subject to its workpiece rules.'
        )}
      </p>
    {/if}
    <FaultLine faults={marks} {text} />
  </div>
</InspectorCard>
