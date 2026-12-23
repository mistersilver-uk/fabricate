<!-- Svelte 5 runes mode -->
<!--
  The source section of the Config window for an Extension Interactable: what the companion's
  kind says about the row, in place of the source picker a library row has.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `kind` | a row from `describeExtensionRow` | required | Carries `moduleName`, `label` and `status`. |

  Invariants:
  - A kind that is not active, cannot be read or no longer lists the entry is a warning `Notice`
    naming it, and the window then shows no hint about who can see the row.
  - A working row's hint names the kind and the two controls here that still apply.
-->
<script>
  import { localizeOr } from '../util/localizeOr.js';
  import Callout from '../components/Callout.svelte';
  import Notice from '../components/Notice.svelte';
  import { kindStatusCopy } from './interactables/kindStatusCopy.js';

  let { kind } = $props();

  const copy = $derived(kindStatusCopy(kind));
  const data = $derived({ module: kind.moduleName, label: kind.label });
</script>

<section class="fab-ic-section fab-ic-kind" data-interactable-kind-section>
  {#if kind.status === 'kindOff'}
    <Notice
      tone="warning"
      title={localizeOr(
        'FABRICATE.Canvas.Interactable.Config.Kind.NotActiveTitle',
        "{module} isn't active",
        data
      )}
      detail={localizeOr(
        'FABRICATE.Canvas.Interactable.Config.Kind.NotActiveDetail',
        "This can't prompt anyone until it is. You can still delete it."
      )}
      data-interactable-kind-status={copy.hook}
    />
  {:else if kind.status === 'unreadable'}
    <Notice
      tone="warning"
      title={localizeOr(
        'FABRICATE.Canvas.Interactable.Config.Kind.UnreadableTitle',
        "{module} didn't answer",
        data
      )}
      detail={localizeOr(
        'FABRICATE.Canvas.Interactable.Config.Kind.UnreadableDetail',
        "Fabricate can't check this entry until it does. You can still delete it."
      )}
      data-interactable-kind-status={copy.hook}
    />
  {:else if copy}
    <Notice tone="warning" title={copy.sentence} data-interactable-kind-status={copy.hook} />
  {:else}
    <Callout
      text={localizeOr(
        'FABRICATE.Canvas.Interactable.Config.Kind.Hint',
        '{label} decides who can see this. Hidden from players and Who can activate here still apply.',
        data
      )}
      data-interactable-kind-hint=""
    />
  {/if}
</section>

<style>
  /* The root's section rule is scoped to the root, so this section states its own stack. */
  .fab-ic-kind {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }
</style>
