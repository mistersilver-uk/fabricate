<!-- Svelte 5 runes mode -->
<!--
  The manager's title band above the page header, on every route including the Tool routes: the
  PREMIUM mark and the selected system's resolution summary (issues 1185, 1373, 1777, 2420).

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `premiumInstalled` | `boolean` | `false` | a companion is registered on any surface; the shell derives it |
  | `modeLabel` | `string` | `''` | the selected system's resolution mode; empty draws no status line |
  | `recipeCount` | `number` | `0` | the selected system's recipe count |
  | `systemName` | `string` | `''` | the selected system's name |

  Invariants:
  - The only caller is `CraftingSystemManagerRoot.svelte`, which renders none of this markup —
    pinned by `tests/components/manager-title-bar-mounted.test.js`.
  - Renders `AppTitleBar` and none of its markup — pinned by
    `tests/components/manager-title-bar-mounted.test.js`.
  - With no `modeLabel` it hands no caption, whatever the recipe count.
-->
<script>
  import AppTitleBar from '../../components/AppTitleBar.svelte';

  let {
    text,
    premiumInstalled = false,
    modeLabel = '',
    recipeCount = 0,
    systemName = '',
  } = $props();

  const statusLabel = $derived.by(() => {
    if (!modeLabel) return '';
    const recipes =
      recipeCount === 1
        ? text('FABRICATE.Admin.Manager.Titlebar.RecipesInSystemOne', '{count} recipe in {system}')
        : text(
            'FABRICATE.Admin.Manager.Titlebar.RecipesInSystemOther',
            '{count} recipes in {system}'
          );
    const caption = recipes
      .replace('{count}', () => String(recipeCount))
      .replace('{system}', () => systemName);
    return `${modeLabel} · ${caption}`;
  });
</script>

<AppTitleBar {premiumInstalled} {statusLabel} />
