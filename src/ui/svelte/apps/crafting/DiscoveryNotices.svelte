<!-- Svelte 5 runes mode -->
<!--
  DiscoveryNotices names each hidden result the last craft made for this character: the item's real
  name, what the player knew it as, and a View details action that opens its details. It reads only
  the craft reply's `discoveries`; a discovery that landed any other way shows no notice here.
-->
<script>
  import Notice from '../../components/Notice.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { getItemDetailsHost } from './itemDetailsContext.js';

  let { discoveries = [] } = $props();

  const KEY = 'FABRICATE.App.Crafting.ItemDetails.';
  const host = getItemDetailsHost();

  // A discovery whose entry is gone, or still veiled, cannot be named, so it draws nothing until the reloaded listing unveils it.
  const notices = $derived(
    (Array.isArray(discoveries) ? discoveries : []).flatMap((discovery) => {
      const key = host?.keyForResult(discovery?.resultId, discovery?.componentId) ?? '';
      const entry = host?.entry(key);
      const name = entry?.name;
      // The listing reloads after the craft: until it unveils the entry, its name is the stand-in.
      if (!key || !name || entry.veiled !== false) return [];
      const hidden = String(discovery.hiddenName ?? '').trim();
      return [
        {
          key,
          name,
          detail: hidden
            ? localize(`${KEY}KnewAs`, { name: hidden })
            : localize(`${KEY}WasUnknown`),
        },
      ];
    })
  );
</script>

{#each notices as notice (notice.key)}
  <Notice
    tone="info"
    icon="fas fa-eye"
    title={localize(`${KEY}DiscoveredTitle`, { name: notice.name })}
    detail={notice.detail}
    action={{
      label: localize(`${KEY}ViewDetails`),
      description: localize(`${KEY}ViewDetailsFor`, { name: notice.name }),
      onClick: () => host.open(notice.key),
    }}
    data-crafting-discovery={notice.key}
  />
{/each}
