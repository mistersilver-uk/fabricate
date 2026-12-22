<!-- Svelte 5 runes mode -->
<!--
  ItemDetailsProvider holds the Crafting tab's one open item-details modal and shares its host with
  every row below it through context, so a row opens details without a prop crossing the mode
  dispatcher. The host keeps only which key is open and how to read that row's source; the entry is
  read from the selected recipe on every render, so a listing that reloads while the modal is open
  redraws it, and one that drops the key, or selects another recipe, closes it.
-->
<script>
  import { tick } from 'svelte';

  import { openItemSheet, resolveOpenableItem } from '../../util/itemSheetAccess.js';
  import ItemDetailsModal from './ItemDetailsModal.svelte';
  import { setItemDetailsHost } from './itemDetailsContext.js';

  let { recipe = null, actorName = '', children = undefined } = $props();

  let openKey = $state('');
  let recipeId = $state('');
  let sourceOf = $state(null);
  let sheet = $state(null);
  let sheetRequest = 0;

  // A redacted or iterative recipe discloses nothing here, whatever its model carries.
  const entries = $derived(
    recipe?.redaction?.redacted === true || recipe?.modeToken === 'iterative'
      ? null
      : (recipe?.itemDetails ?? null)
  );
  const details = $derived(openKey && entries ? (entries[openKey] ?? null) : null);

  function close() {
    openKey = '';
    recipeId = '';
    sourceOf = null;
    sheet = null;
    sheetRequest += 1;
  }

  async function resolveSheet(uuid) {
    const request = (sheetRequest += 1);
    sheet = null;
    if (!uuid) return;
    const doc = await resolveOpenableItem(uuid);
    if (request === sheetRequest) sheet = doc;
  }

  const host = setItemDetailsHost({
    get openKey() {
      return openKey;
    },
    get details() {
      return details;
    },
    get source() {
      return sourceOf?.() ?? null;
    },
    get sheet() {
      return sheet;
    },
    /** True when the selected recipe rolls no check, so its results come from crafting alone. */
    get noCheck() {
      return recipe != null && !recipe.check;
    },
    /** Whether the selected recipe holds an entry for `key`: only such a row opens. */
    has: (key) => Boolean(key) && Boolean(entries?.[key]),
    /** The key of the result entry for `resultId`, whichever step prefix it carries, else `''`. */
    keyForResult: (resultId) => {
      const found = Object.entries(entries ?? {}).find(
        ([, entry]) => entry?.kind === 'result' && entry.resultId === resultId
      );
      return found ? found[0] : '';
    },
    /** The entry stored under `key`, or `null`. */
    entry: (key) => entries?.[key] ?? null,
    /** Open `key`'s entry; `source()` is read live for the row's part in the craft. */
    open(key, source = null) {
      const entry = entries?.[key];
      if (!entry) return;
      openKey = key;
      recipeId = recipe?.id ?? '';
      sourceOf = source;
      void resolveSheet(entry.sheetUuid);
    },
    /** Close the modal for a recipe change or a vanished key; a reload that keeps both leaves it. */
    reconcile() {
      if (!openKey) return;
      if (recipe && (recipe.id !== recipeId || !entries?.[openKey])) close();
    },
    close,
    /** Close the modal and let it leave the page, then show the Item's sheet. */
    async showSheet() {
      const doc = sheet;
      close();
      await tick();
      openItemSheet(doc);
    },
  });
</script>

{@render children?.()}
<ItemDetailsModal {host} {actorName} recipeName={recipe?.name ?? ''} />
