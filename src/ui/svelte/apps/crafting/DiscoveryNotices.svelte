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

  // A discovery whose entry the recipe no longer holds cannot be named, so it draws nothing.
  const notices = $derived(
    (Array.isArray(discoveries) ? discoveries : []).flatMap((discovery) => {
      const key = host?.keyForResult(discovery?.resultId) ?? '';
      const name = host?.entry(key)?.name;
      if (!key || !name) return [];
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
    tone="accent"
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
