<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the Callout member, placed by the snapshot rail and above the settings tabs as one headline rather than offered as a vocabulary member -->
<!--
  The system snapshot's readiness headline, a toned `Callout`, placed twice: in the snapshot rail
  and above Gathering settings' tabs. Exactly one placement is drawn at a time: the rail's while
  the manager shows its inspector column, the page's once the manager stacks at 1120px or narrower
  (`styles/fabricate-manager-responsive.css`), where the rail falls below the main column. A
  Blocked or Needs attention headline offers Show findings.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `headline` | `gatheringSnapshotHeadline`'s `{ tone, title, text, findings }` | — | What it says; `findings` offers Show findings. |
  | `placement` | `'rail'` \| `'page'` | `'rail'` | Which of the two copies this is. |
  | `onShowFindings` | function or `null` | `null` | Opens Readiness and focuses its first finding; without it no button is drawn. |
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';

  let { headline, placement = 'rail', onShowFindings = null } = $props();
</script>

{#snippet show()}
  <Button size="28" onclick={() => onShowFindings()} data-gathering-snapshot-show-findings=""
    >{localizeOr('FABRICATE.Admin.Manager.GatheringSettings.ShowFindings', 'Show findings')}</Button
  >
{/snippet}

<div
  class="gathering-snapshot-headline"
  class:is-page={placement === 'page'}
  data-gathering-snapshot-headline-placement={placement === 'page' ? 'page' : 'rail'}
>
  <Callout
    tone={headline.tone}
    title={headline.title}
    text={headline.text}
    actions={headline.findings && onShowFindings ? show : undefined}
    data-gathering-snapshot-headline={headline.tone}
  />
</div>

<style>
  .gathering-snapshot-headline.is-page {
    display: none;
  }

  @container fabricate-manager (max-width: 1120px) {
    .gathering-snapshot-headline {
      display: none;
    }

    .gathering-snapshot-headline.is-page {
      display: block;
    }
  }
</style>
