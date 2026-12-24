<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the Callout member, placed by the snapshot rail and the Readiness tab as one headline rather than offered as a vocabulary member -->
<!--
  The system snapshot's readiness headline, a toned `Callout`, placed twice: in the snapshot rail
  and at the top of the Readiness tab. Exactly one placement is drawn at a time: the rail's while
  the manager shows its inspector column, the page's once the manager stacks at 1120px or narrower,
  where the rail falls below the main column.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `headline` | `gatheringSnapshotHeadline`'s `{ tone, title, text }` | — | What it says. |
  | `placement` | `'rail'` \| `'page'` | `'rail'` | Which of the two copies this is. |
-->
<script>
  import Callout from '../../../components/Callout.svelte';

  let { headline, placement = 'rail' } = $props();
</script>

<div
  class="gathering-snapshot-headline"
  class:is-page={placement === 'page'}
  data-gathering-snapshot-headline-placement={placement === 'page' ? 'page' : 'rail'}
>
  <Callout
    tone={headline.tone}
    title={headline.title}
    text={headline.text}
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
