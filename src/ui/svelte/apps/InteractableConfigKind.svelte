<!-- Svelte 5 runes mode -->
<!--
  The source section of the Config window for an Extension Interactable: what the companion's
  kind says about the row, in place of the source picker a library row has.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `kind` | a row from `describeExtensionRow` | required | Carries `providerId`, `label` and `status`. |

  Invariants:
  - A kind that is not active, or an entry that is gone, is a warning `Notice` naming it.
  - The standing hint names the kind. The settings the window still shows for the row apply too.
-->
<script>
  import { localizeOr } from '../util/localizeOr.js';
  import Callout from '../components/Callout.svelte';
  import Notice from '../components/Notice.svelte';

  let { kind } = $props();
</script>

<section class="fab-ic-section fab-ic-kind" data-interactable-kind-section>
  {#if kind.status === 'kindOff'}
    <Notice
      tone="warning"
      title={localizeOr(
        'FABRICATE.Canvas.Manage.KindNotActive',
        "{providerId} is not active, so this can't prompt anyone. You can still delete it.",
        { providerId: kind.providerId }
      )}
      data-interactable-kind-status="kind-off"
    />
  {:else if kind.status === 'missing'}
    <Notice
      tone="warning"
      title={localizeOr(
        'FABRICATE.Canvas.Manage.EntryMissing',
        'Missing: this {label} entry no longer exists.',
        { label: kind.label }
      )}
      data-interactable-kind-status="missing"
    />
  {/if}
  <Callout
    text={localizeOr(
      'FABRICATE.Canvas.Interactable.Config.KindHint',
      'Who can see this is set on {label}. The settings here still apply as well.',
      { label: kind.label }
    )}
    data-interactable-kind-hint=""
  />
</section>

<style>
  /* The root's section rule is scoped to the root, so this section states its own stack. */
  .fab-ic-kind {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }
</style>
