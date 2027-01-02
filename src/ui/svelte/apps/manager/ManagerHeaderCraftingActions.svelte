<!-- Svelte 5 runes mode -->
<!--
  The page header's action group for the crafting family of routes: the recipe, component, essence
  and checks studios, in the order the shell's own ladder tested them.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `currentView` | the active route token | `''` | selects one branch; the caller renders this unit only for the crafting family |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Every other prop is one branch's own dirty, saving, validity or handler leg.

  Invariants:
  - Branch order is the shipped ladder's, pinned by `tests/manager-header-families.test.js`.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import Button from '../../components/Button.svelte';
  import ComponentEditorHeader from './component/ComponentEditorHeader.svelte';
  import IterativeHeaderActions from './iterative/IterativeHeaderActions.svelte';
  import { rollMissingText } from '../../../../utils/blankRoll.js';

  let {
    text = () => '',
    currentView = '',
    isChecksRoute = false,
    iterativeRoute = null,
    createRecipe = () => {},
    selectedSystemId = '',
    recipeEditDirty = false,
    recipeEditSaving = false,
    recipeEditSaveLabel = () => '',
    canSaveRecipeEdit = false,
    recipeRollHeld = false,
    selectedRecipeId = '',
    backToRecipesBrowse = () => {},
    deleteRecipeFromEdit = () => {},
    saveRecipeDraft = () => {},
    recipeItemDraft = null,
    recipeItemEditDirty = false,
    recipeItemEditSaving = false,
    canSaveRecipeItemEdit = false,
    backToBooksScrolls = () => {},
    deleteRecipeItemFromEdit = () => {},
    saveRecipeItemDraft = () => {},
    openComponentAddFromCatalogue = () => {},
    componentEditCombinedDirty = false,
    componentEditSaving = false,
    componentEditSaveLabel = () => '',
    canSaveComponentEdit = false,
    componentRollHeld = false,
    backToComponentsBrowse = () => {},
    checksDirty = false,
    checksSaving = false,
    saveChecks = () => {},
    essenceEditDirty = false,
    essenceEditSaving = false,
    essenceEditSaveLabel = () => '',
    canSaveEssenceEdit = false,
    cancelEssenceEdit = () => {},
  } = $props();
</script>

{#if currentView === 'recipes'}
  <Button role="primary" size="38" onclick={createRecipe} disabled={!selectedSystemId}>
    <i class="fas fa-plus" aria-hidden="true"></i>
    <span>{text('FABRICATE.Admin.Manager.Recipe.Create', 'New recipe')}</span>
  </Button>
{:else if currentView === 'recipe-edit'}
  {#if recipeEditDirty}
    <Chip
      tone="warning"
      truncate
      density="header"
      title={text('FABRICATE.Admin.Manager.Recipe.Dirty', 'Unsaved')}
      >{text('FABRICATE.Admin.Manager.Recipe.Dirty', 'Unsaved')}</Chip
    >
  {/if}
  <Button role="ghost" size="38" onclick={backToRecipesBrowse} disabled={recipeEditSaving}>
    <i class="fas fa-arrow-left" aria-hidden="true"></i>
    <span>{text('FABRICATE.Admin.Manager.Recipe.BackToBrowse', 'Back to recipes')}</span>
  </Button>
  <Button
    role="danger"
    size="38"
    onclick={deleteRecipeFromEdit}
    disabled={!selectedRecipeId || recipeEditSaving}
    title={text('FABRICATE.Admin.Manager.Recipe.Delete', 'Delete recipe')}
  >
    <i class="fas fa-trash" aria-hidden="true"></i>
    <span>{text('FABRICATE.Admin.Manager.Recipe.Delete', 'Delete recipe')}</span>
  </Button>
  <!-- A roll left blank keeps Save readable and says why; any other reason disables it. -->
  <Button
    role="primary"
    size="38"
    onclick={saveRecipeDraft}
    disabled={!canSaveRecipeEdit && !recipeRollHeld}
    unavailable={recipeRollHeld}
    description={recipeRollHeld ? rollMissingText(text) : ''}
  >
    <i class={recipeEditSaving ? 'fas fa-spinner fa-spin' : 'fas fa-save'} aria-hidden="true"></i>
    <span>{recipeEditSaveLabel()}</span>
  </Button>
{:else if currentView === 'recipe-item-edit'}
  {#if recipeItemEditDirty}
    <Chip
      tone="warning"
      truncate
      density="header"
      data-recipe-item-dirty
      title={text('FABRICATE.Admin.Manager.RecipeItem.Dirty', 'Unsaved')}
      >{text('FABRICATE.Admin.Manager.RecipeItem.Dirty', 'Unsaved')}</Chip
    >
  {/if}
  <Button
    role="ghost"
    size="38"
    data-recipe-item-back
    onclick={backToBooksScrolls}
    disabled={recipeItemEditSaving}
  >
    <i class="fas fa-arrow-left" aria-hidden="true"></i>
    <span>{text('FABRICATE.Admin.Manager.RecipeItem.BackToBrowse', 'Back to Books & Scrolls')}</span
    >
  </Button>
  <Button
    role="danger"
    size="38"
    data-recipe-item-delete
    onclick={deleteRecipeItemFromEdit}
    disabled={!recipeItemDraft?.id || recipeItemEditSaving}
    title={text('FABRICATE.Admin.Manager.RecipeItem.Delete', 'Delete recipe item')}
  >
    <i class="fas fa-trash" aria-hidden="true"></i>
    <span>{text('FABRICATE.Admin.Manager.RecipeItem.Delete', 'Delete recipe item')}</span>
  </Button>
  <Button
    role="primary"
    size="38"
    data-recipe-item-save
    onclick={saveRecipeItemDraft}
    disabled={!canSaveRecipeItemEdit}
  >
    <i class={recipeItemEditSaving ? 'fas fa-spinner fa-spin' : 'fas fa-save'} aria-hidden="true"
    ></i>
    <span>{text('FABRICATE.Admin.Manager.RecipeItem.Save', 'Save recipe item')}</span>
  </Button>
{:else if currentView === 'components'}
  <!-- `+ Add from catalogue`. The control opens a picker and navigates nowhere — the prototype
       binds it to `onAddFrom`, which opens the add-from modal — so it passes no route token to
       `openWorldScopedEntry`, and this file spells none, comments included, which
       `component-world-scope-screens.test.js` asserts. `size="38"` is the rung the prototype
       draws, taken as the shared opt-in rather than a local height. -->
  <Button
    role="primary"
    size="38"
    data-component-add-from-catalogue
    onclick={openComponentAddFromCatalogue}
    disabled={!selectedSystemId}
  >
    <i class="fas fa-plus" aria-hidden="true"></i>
    <span>{text('FABRICATE.Admin.Manager.Component.AddFromCatalogue', 'Add from catalogue')}</span>
  </Button>
{:else if currentView === 'knowledge'}
  <!-- The Knowledge surface's only actions are per-character, in the detail-pane header. -->
{:else if currentView === 'component-edit'}
  <ComponentEditorHeader
    dirty={componentEditCombinedDirty}
    saving={componentEditSaving}
    canSave={canSaveComponentEdit}
    unavailableReason={componentRollHeld ? rollMissingText(text) : ''}
    formId="manager-component-edit-form"
    dirtyLabel={text('FABRICATE.Admin.Manager.Component.Dirty', 'Unsaved')}
    backLabel={text('FABRICATE.Admin.Manager.Component.Back', 'Back')}
    saveLabel={componentEditSaveLabel()}
    onBack={backToComponentsBrowse}
  />
{:else if currentView === 'tags'}
  <!-- no header actions for the tags view -->
{:else if isChecksRoute}
  {#if checksDirty}
    <Chip tone="warning" density="header"
      >{text('FABRICATE.Admin.Manager.Checks.Dirty', 'Unsaved')}</Chip
    >
  {/if}
  <Button
    role="primary"
    size="38"
    data-checks-save
    onclick={saveChecks}
    disabled={!checksDirty || checksSaving}
  >
    <i class={checksSaving ? 'fas fa-spinner fa-spin' : 'fas fa-save'} aria-hidden="true"></i>
    <span>{text('FABRICATE.Admin.Manager.Checks.Save', 'Save checks')}</span>
  </Button>
{:else if currentView === 'essences'}
  <!-- No header action: the reference's Essence Rules header carries nothing on the right
       (`tmp/proto/essence-rules.png`), because an essence is a
       world record and its only create is the Essence Catalogue's. A GM joins one to this
       system from that catalogue's inspector rows or from this list's own `All world essences`
       segment. -->
{:else if currentView === 'essence-edit'}
  <!-- The shared editor header, wearing this studio's own three data hooks. Its
       control inventory follows the shipped sibling rather than the prototype, because seven
       editors share it. -->
  <ComponentEditorHeader
    dirty={essenceEditDirty}
    saving={essenceEditSaving}
    canSave={canSaveEssenceEdit}
    formId="manager-essence-edit-form"
    dirtyAttr="data-essence-edit-dirty"
    backAttr="data-essence-edit-back"
    saveAttr="data-essence-edit-save"
    dirtyLabel={text('FABRICATE.Admin.Manager.Essence.Dirty', 'Unsaved')}
    backLabel={text('FABRICATE.Admin.Manager.Essence.Back', 'Back')}
    saveLabel={essenceEditSaveLabel()}
    onBack={cancelEssenceEdit}
  />
{:else if currentView === 'iterative-counters' || currentView === 'iterative-actions' || currentView === 'iterative-action-edit'}
  <IterativeHeaderActions route={iterativeRoute} {currentView} {text} />
{:else if currentView === 'access' || currentView === 'crafting-settings' || currentView === 'books-scrolls'}
  <!-- These pages carry their own controls; the systems browser's Import, Export and Create stay off them. -->
{/if}
