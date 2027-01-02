<!-- Svelte 5 runes mode -->
<!--
  ItemDetailsProvider holds the Crafting tab's one open item-details modal and shares its host with
  every row below it through context, so a row opens details without a prop crossing the mode
  dispatcher. The host keeps only which key is open and how to read that row's source; the entry is
  read from the selected recipe on every render, so a listing that reloads while the modal is open
  redraws it, and one that drops the key, or selects another recipe, closes it. `canFind(componentId)`
  says whether the listing names a component, which offers "Find recipes with"; `onFind(componentId)`
  runs once the modal has closed.
-->
<script>
  import { tick } from 'svelte';

  import { resultDetailsKey } from '../../../presenters/itemDetailsKeys.js';
  import { openItemSheet, resolveOpenableItem } from '../../util/itemSheetAccess.js';
  import ItemDetailsModal from './ItemDetailsModal.svelte';
  import { setItemDetailsHost } from './itemDetailsContext.js';

  let {
    recipe = null,
    actorName = '',
    canFind = () => false,
    onFind = null,
    children = undefined,
  } = $props();

  let openKey = $state('');
  let recipeId = $state('');
  let sourceOf = $state(null);
  let sheet = $state(null);
  let sheetFor = $state('');
  let sheetRequest = 0;

  // A redacted or iterative recipe discloses nothing here, whatever its model carries.
  const entries = $derived(
    recipe?.redaction?.redacted === true || recipe?.modeToken === 'iterative'
      ? null
      : (recipe?.itemDetails ?? null)
  );
  const details = $derived(openKey && entries ? (entries[openKey] ?? null) : null);
  // The Item the open entry may show, re-read whenever the entry changes: none while it is veiled.
  const sheetUuid = $derived(
    details && details.veiled !== true ? String(details.sheetUuid ?? '') : ''
  );
  // The resolved Item counts only while it is still the open entry's.
  const offeredSheet = $derived(sheetUuid && sheetFor === sheetUuid ? sheet : null);

  function close() {
    openKey = '';
    recipeId = '';
    sourceOf = null;
  }

  async function resolveSheet(uuid) {
    const request = (sheetRequest += 1);
    sheet = null;
    sheetFor = '';
    if (!uuid) return;
    const doc = await resolveOpenableItem(uuid);
    if (request !== sheetRequest) return;
    sheet = doc;
    sheetFor = uuid;
  }

  $effect(() => {
    void resolveSheet(sheetUuid);
  });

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
      return offeredSheet;
    },
    /** True when the selected recipe rolls no check, so its results come from crafting alone. */
    get noCheck() {
      return recipe != null && !recipe.check;
    },
    /** Whether the selected recipe holds an entry for `key`: only such a row opens. */
    has: (key) => Boolean(key) && Boolean(entries?.[key]),
    /** The key of the result entry for `resultId` and `componentId`, as the rows read it, else `''`. */
    keyForResult: (resultId, componentId = null) =>
      resultDetailsKey(entries, resultId, componentId),
    /** The entry stored under `key`, or `null`. */
    entry: (key) => entries?.[key] ?? null,
    /** Open `key`'s entry; `source()` is read live for the row's part in the craft. */
    open(key, source = null) {
      const entry = entries?.[key];
      if (!entry) return;
      openKey = key;
      recipeId = recipe?.id ?? '';
      sourceOf = source;
    },
    /** Close the modal for a recipe change, a vanished recipe or key; a reload that keeps both leaves it. */
    reconcile() {
      if (!openKey) return;
      if (!recipe || recipe.id !== recipeId || !entries?.[openKey]) close();
    },
    close,
    /** Whether the open entry names a component the listing names, so recipes can be found by it. */
    get findable() {
      return Boolean(details?.componentId) && canFind(details.componentId);
    },
    /** Close the modal, then ask the host to find recipes with the open entry's component. */
    async find() {
      const componentId = details?.componentId;
      if (!componentId) return;
      close();
      await tick();
      onFind?.(componentId);
    },
    /** Close the modal and let it leave the page, then show the Item's sheet. */
    async showSheet() {
      const doc = offeredSheet;
      if (!doc) return;
      close();
      await tick();
      openItemSheet(doc);
    },
  });
</script>

{@render children?.()}
<ItemDetailsModal {host} {actorName} recipeName={recipe?.name ?? ''} />
