<!--
  A Failure set a gathering task holds where nothing awards it, as one warning notice: why it
  awards nothing (`reason`: `routed`, whose outcomes award their assigned sets, or `checkOff`, where
  nothing can fail), how many results it keeps, and the action that removes it. It is never drawn
  as an editable set, so nothing on the page can contradict the notice.
-->
<!-- ratchet-exempt(design-system): a composition of the Notice member for the gathering task's result editors, shared by its Routed and Simple halves rather than offered as a vocabulary member -->
<script>
  import { fill } from '../../../../../utils/fillPlaceholders.js';
  import Notice from '../../../components/Notice.svelte';

  let { text, group, reason = 'routed', onRemove = () => {} } = $props();

  const count = $derived(Array.isArray(group?.results) ? group.results.length : 0);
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
  const detail = $derived.by(() => {
    const [key, fallback] = FORMS[reason][Math.min(count, 2)];
    return fill(text(key, fallback), { count });
  });
</script>

<Notice
  tone="warning"
  title={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureTitle',
    'Failure set not used'
  )}
  {detail}
  action={{
    label: text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.RemoveHeldFailure',
      'Remove Failure set'
    ),
    onClick: onRemove,
  }}
  data-gathering-held-failure={reason}
/>
