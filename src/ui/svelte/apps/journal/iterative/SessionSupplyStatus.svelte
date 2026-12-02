<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the Chip member with its sub-line, drawn once at the head of the Active list rather than offered as a vocabulary member -->
<!-- The pool chip (D-6): one `Chip` per system holding one of the character's active
     iterative runs, saying how many sessions it has to spend and where more come from. `rows` come
     from `supplyRows`, so a world-time tick recomputes them with no actor write. -->
<script>
  import Chip from '../../../components/Chip.svelte';

  /** `rows`: `{ systemId, tone, title, text, sub, bank, named }` per system. */
  let { rows = [] } = $props();
</script>

{#each rows as row (row.systemId)}
  <div
    class="journal-supply"
    data-iterative-supply={row.systemId}
    data-iterative-supply-tone={row.tone}
    data-iterative-supply-sub={row.sub}
    data-iterative-supply-bank={row.bank ?? undefined}
    data-iterative-supply-named={row.named ? '' : undefined}
  >
    <span role="status"
      ><Chip density="list" icon="fas fa-hourglass-half" tone={row.tone}>{row.title}</Chip></span
    >
    <span class="journal-supply-sub">{row.text}</span>
  </div>
{/each}

<style>
  .journal-supply {
    display: grid;
    justify-items: start;
    gap: var(--fab-space-1);
    min-width: 0;
  }
  .journal-supply-sub {
    font-size: 10.5px;
    color: var(--fab-text-secondary);
  }
</style>
