<!-- Svelte 5 runes mode -->
<!--
  The system Tags & Categories screen: the recipe and component category trees, full width and
  stacked, recipes first, then the component tags on the shared vocabulary shell, all three
  rendered at once rather than one tab at a time.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `recipeCategories` / `componentCategories` | `{view, counts, icons, actions}` | — | one tree manager's inputs |
  | `tagRows` | array | `[]` | the tag panel's rows, General-free |
  | `*BrowserState` | bindable objects | `null` | root-owned, so each survives the route trip |

  Callbacks:
  - `onAddTag(value)` / `onRemoveTag(name)` — the tag panel's writes.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import { localizeOr } from '../../util/localizeOr.js';
  import CategoryTreeManager from './categories/CategoryTreeManager.svelte';
  import { categoryTreeWords } from './categories/categoryTreeManagerModel.js';
  import VocabularyShell from './VocabularyShell.svelte';
  import VocabularyShellPanel from './VocabularyShellPanel.svelte';
  import { SYSTEM_VOCABULARY_PANELS, systemPanelProps } from './systemVocabularyStudio.js';

  let {
    recipeCategories,
    componentCategories,
    tagRows = [],
    onAddTag = () => {},
    onRemoveTag = () => {},
    recipeCategoryBrowserState = $bindable(null),
    componentCategoryBrowserState = $bindable(null),
    componentTagBrowserState = $bindable(null),
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }
  const words = (kind) => categoryTreeWords(kind, (key) => localizeOr(key));

  const [componentTags] = SYSTEM_VOCABULARY_PANELS;
  const tagProps = $derived(
    systemPanelProps(componentTags, {
      rows: tagRows,
      text,
      onAdd: (panel, value) => onAddTag(value),
      onRemove: (panel, row) => onRemoveTag(row.name),
    })
  );
</script>

<main
  class="manager-main manager-tags-categories"
  aria-label={text('FABRICATE.Admin.Manager.TagsCategories.Title', 'Tags & Categories')}
>
  <!-- `statusMessage` is left at its empty default: the system write paths report through
       Foundry's own notice and each tree speaks through its own status. -->
  <VocabularyShell>
    {#snippet full()}
      <CategoryTreeManager
        vocabularyKind="recipe"
        {...recipeCategories}
        words={words('recipe')}
        bind:browserState={recipeCategoryBrowserState}
      />
      <CategoryTreeManager
        vocabularyKind="component"
        {...componentCategories}
        words={words('component')}
        bind:browserState={componentCategoryBrowserState}
      />
      <VocabularyShellPanel {...tagProps} bind:browserState={componentTagBrowserState} />
    {/snippet}
  </VocabularyShell>
</main>

<style>
  /* The shell's 2-up grid holds nothing on this route, so it takes no gap either. */
  :global(.manager-tags-categories .manager-vocabulary-shell-grid:empty) {
    display: none;
  }
</style>
