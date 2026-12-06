<!-- Svelte 5 runes mode -->
<!--
  One row in a bulk panel list: thumbnail, name, an optional muted detail, and a trailing snippet.

  The trailing side is a snippet rather than a `mode` prop because the four lists (queue, blocked,
  yield preview, report) each put different content there. The row is the shared dense `ListRow`
  at a fixed 30px mark through `resolveCraftingArt`, so art-less results get the house fallback.

  Props: `img` / `name` (the artwork and the already-localized name), `note` (an optional detail,
  drawn only when non-empty), `attrs` (extra attributes for the `<li>`, its `data-` hooks) and
  `trailing` (the right-hand snippet).
-->
<script>
  import ListRow from '../../../components/ListRow.svelte';
  import { resolveCraftingArt } from '../../../util/craftingArtResolution.js';

  let { img = '', name = '', note = '', attrs = {}, trailing = null } = $props();
</script>

<li {...attrs}>
  <ListRow
    {...resolveCraftingArt(img)}
    {name}
    detail={note}
    markSize={30}
    {trailing}
    truncateName
  />
</li>
