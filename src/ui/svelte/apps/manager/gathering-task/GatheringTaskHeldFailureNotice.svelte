<!--
  A Failure set a gathering task holds where nothing awards it, as one warning notice: why it
  awards nothing (`reason`: `routed`, whose outcomes award their assigned sets, `checkOff`, where
  nothing can fail, or `cannotFail`, a d100 system that never fails an attempt, which also counts
  the task's `ties`, its events on failure), how much it keeps, and the action that removes it all.
  It is never drawn as an editable set, so nothing on the page can contradict the notice. `blocks`
  says why the start gate still refuses every attempt over it, else empty; its Remove is the held
  rows' Validation target.
-->
<!-- ratchet-exempt(design-system): a composition of the Notice member for the gathering task's result editors, shared by its Routed and Simple halves rather than offered as a vocabulary member -->
<script>
  import { fill } from '../../../../../utils/fillPlaceholders.js';
  import Notice from '../../../components/Notice.svelte';
  import { VALIDATION_TARGET_ATTRIBUTE } from '../validationFocus.js';
  import { HELD_FAILURE_TARGET } from './gatheringFailureReadiness.js';

  let { text, group, reason = 'routed', ties = 0, blocks = '', onRemove = () => {} } = $props();
  const uid = $props.id();
  // Notice draws its own action button, so the Validation target is set on it once drawn.
  $effect(() => {
    const button = document.querySelector(`[id="${uid}"] [data-notice-action]`);
    button?.setAttribute(VALIDATION_TARGET_ATTRIBUTE, HELD_FAILURE_TARGET);
  });

  const results = $derived(Array.isArray(group?.results) ? group.results.length : 0);
  // Each reason in its none, one and many forms; every key is written out whole.
  const FORMS = {
    routed: [
      [
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureNone',
        'Routed awards the set each outcome is assigned to. This one was kept from another mode, with no results, and stays saved until you remove it.',
      ],
      [
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureOne',
        'Routed awards the set each outcome is assigned to. This one was kept from another mode, with 1 result, and stays saved until you remove it.',
      ],
      [
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureMany',
        'Routed awards the set each outcome is assigned to. This one was kept from another mode, with {count} results, and stays saved until you remove it.',
      ],
    ],
    checkOff: [
      [
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureCheckOffNone',
        'With the check off nothing can fail, so the Failure set this task holds awards nothing. It has no results, and stays saved until you remove it.',
      ],
      [
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureCheckOffOne',
        'With the check off nothing can fail, so the Failure set this task holds awards nothing. It has 1 result, and stays saved until you remove it.',
      ],
      [
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureCheckOffMany',
        'With the check off nothing can fail, so the Failure set this task holds awards nothing. It has {count} results, and stays saved until you remove it.',
      ],
    ],
  };
  const cannotFail = $derived(reason === 'cannotFail');
  // Why the start gate refuses every attempt over the held data, each key written out whole.
  const WHY = {
    currencyOff: [
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureWhyCurrencyOff',
      'a currency row in it can’t be paid while currency is off for this system',
    ],
    currencyUnitMissing: [
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureWhyUnitMissing',
      'a currency row in it pays a coin this world no longer has',
    ],
    amount: [
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureWhyAmount',
      'an amount in it can’t be awarded',
    ],
  };
  const blocking = $derived(cannotFail && Boolean(WHY[blocks]));
  // The results and the events on failure, each counted in its one or many form.
  function counted(n, [oneKey, one], [manyKey, many]) {
    return n === 1 ? text(oneKey, one) : fill(text(manyKey, many), { count: n });
  }
  function heldParts() {
    const tied = Number(ties) || 0;
    const parts = [];
    if (results > 0) {
      const one = [
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureResultsOne',
        '1 result',
      ];
      parts.push(
        counted(results, one, [
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureResultsMany',
          '{count} results',
        ])
      );
    }
    if (tied > 0) {
      const one = [
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureEventsOne',
        '1 event on failure',
      ];
      parts.push(
        counted(tied, one, [
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureEventsMany',
          '{count} events on failure',
        ])
      );
    }
    if (parts.length < 2) return parts[0] ?? '';
    const both = text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureBoth',
      '{results} and {events}'
    );
    return fill(both, { results: parts[0], events: parts[1] });
  }
  const detail = $derived.by(() => {
    if (blocking) {
      const sentence = text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureBlocks',
        'This system cannot fail a d100 attempt, yet every attempt still checks what this task keeps for a failure, and {why}, so no attempt can start until you remove the failure results. It keeps {held}.'
      );
      return fill(sentence, { why: text(...WHY[blocks]), held: heldParts() });
    }
    if (reason === 'cannotFail') {
      const sentence = text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureCannotFail',
        'This system cannot fail a d100 attempt, so what this task keeps for a failure is never read. It keeps {held}, saved until you remove the failure results.'
      );
      return fill(sentence, { held: heldParts() });
    }
    const [key, fallback] = FORMS[reason][Math.min(results, 2)];
    return fill(text(key, fallback), { count: results });
  });
</script>

<Notice
  tone="warning"
  id={uid}
  title={blocking
    ? text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureBlocksTitle',
        'Failure results stop every attempt'
      )
    : cannotFail
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureCannotFailTitle',
          'Failure results not used'
        )
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureTitle',
          'Failure set not used'
        )}
  {detail}
  action={{
    label: cannotFail
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.RemoveHeldFailureCannotFail',
          'Remove failure results'
        )
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.RemoveHeldFailure',
          'Remove Failure set'
        ),
    onClick: onRemove,
  }}
  data-gathering-held-failure={reason}
  data-gathering-held-failure-blocks={blocking ? blocks : undefined}
/>
