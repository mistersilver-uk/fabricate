<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the count line's tools for the crafting tab's two recipe pages, a composition of SaveToCollection and not a control another screen could reuse -->
<!--
  RecipeCountTools is the end of a recipe page's count line: "Save all N", which saves the recipes
  the page lists to a collection. It draws nothing with no `saver` or nothing to save.

  Props: `saver` (`SaveToCollection`'s, or null) and `saveIds` (the listed recipes a save takes,
  empty where the page offers no Save all).
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import SaveToCollection from './SaveToCollection.svelte';

  let { saver = null, saveIds = [] } = $props();

  const t = (key, data) => localize(`FABRICATE.App.Crafting.Collections.${key}`, data);
</script>

{#if saver && saveIds.length > 0}
  <SaveToCollection
    {saver}
    ids={saveIds}
    role="ghost"
    placement="bottom-end"
    label={saveIds.length === 1 ? t('SaveIt') : t('SaveAll', { count: saveIds.length })}
    tooltip={t('SaveAllHint')}
    data-crafting-save-all=""
  />
{/if}
