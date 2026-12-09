<!-- Svelte 5 runes mode -->
<!--
  The Crafting Action editor's Identity card: its icon, label, a player-facing description and its
  categories, each a removable chip, added from the ones the system's actions already use or created
  in place.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `draft` | the staged action | — | read for `icon`, `label`, `description` and `categories` |
  | `actions` | the library's Crafting Actions | `[]` | where the candidate categories come from |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `edit(change)` | function | no-op | runs `change(draft)`, the only way this card writes |

  Invariants:
  - A blank description or icon drops its key, so a saved action carries no empty optional key.
  - The "+ Category" select lists the categories the draft lacks and adds the one chosen at once; with
    none left it is disabled and the note beside it names the draft label, or says there are no
    categories yet when the system has none. A chip's cross removes its category.
  - A new name is created from the plain field and its button below, blocked while it repeats an
    existing category and warned while it nearly does.
  - Categories join the draft as they are chosen; Save writes them.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import IconPicker from '../../../components/IconPicker.svelte';
  import Button from '../../../components/Button.svelte';
  import Chip from '../../../components/Chip.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import Select from '../../../components/Select.svelte';
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';
  import { interpolate } from '../checks/checksCopy.js';

  import { actionCategoryNames, describeCategoryInput } from './actionCategories.js';

  let { draft, actions = [], text = (_key, fallback) => fallback, edit = () => {} } = $props();

  const DEFAULT_ICON = 'fas fa-hand-back-fist';

  const categories = $derived(arrayOrEmpty(draft.categories));
  const names = $derived(actionCategoryNames(actions, categories));
  const remaining = $derived(
    names.filter((name) => !categories.includes(name)).map((name) => ({ value: name, label: name }))
  );
  const inEveryCategory = $derived(names.length > 0 && remaining.length === 0);

  let newName = $state('');
  const typed = $derived(newName.trim());
  const verdict = $derived(describeCategoryInput(newName, names, text));

  function setOptional(key, value) {
    edit((action) => {
      if (value.trim() === '') delete action[key];
      else action[key] = value;
    });
  }

  function addCategory(name) {
    edit((action) => {
      if (!arrayOrEmpty(action.categories).includes(name)) {
        action.categories = [...arrayOrEmpty(action.categories), name];
      }
    });
    return true;
  }

  function removeCategory(name) {
    edit((action) => {
      action.categories = arrayOrEmpty(action.categories).filter((held) => held !== name);
    });
  }

  function createCategory(event) {
    event.preventDefault();
    if (!typed || verdict.blocked) return;
    addCategory(typed);
    newName = '';
  }
</script>

<InspectorCard data-iterative-section="identity">
  <div class="manager-iterative-card-body">
    <div class="manager-iterative-identity-line">
      <Field as="div" data-iterative-action-icon="">
        <span>{text('FABRICATE.Admin.Manager.Iterative.IconField', 'Icon')}</span>
        <IconPicker
          value={draft.icon || DEFAULT_ICON}
          ariaLabel={text('FABRICATE.Admin.Manager.Iterative.IconPickerLabel', 'Action icon')}
          listLabel={text('FABRICATE.Admin.Manager.Iterative.IconPickerList', 'Action icon picker')}
          searchLabel={text('FABRICATE.Admin.Manager.Iterative.IconPickerSearch', 'Search icons')}
          searchPlaceholder={text(
            'FABRICATE.Admin.Manager.Iterative.IconPickerSearch',
            'Search icons'
          )}
          noMatchesText={text(
            'FABRICATE.Admin.Manager.Iterative.IconPickerNone',
            'No icons match that search.'
          )}
          onChange={(icon) => setOptional('icon', icon)}
        />
      </Field>
      <Field as="label" class="manager-iterative-identity-label">
        <span>{text('FABRICATE.Admin.Manager.Iterative.LabelField', 'Label')}</span>
        <input
          type="text"
          data-iterative-action-label
          value={draft.label ?? ''}
          oninput={(event) =>
            edit((action) => {
              action.label = event.currentTarget.value;
            })}
        />
      </Field>
    </div>
    <Field as="label">
      <span
        >{text(
          'FABRICATE.Admin.Manager.Iterative.ActionDescriptionField',
          'Description · shown to players'
        )}</span
      >
      <textarea
        rows="2"
        data-iterative-action-description
        value={draft.description ?? ''}
        oninput={(event) => setOptional('description', event.currentTarget.value)}></textarea>
    </Field>
    <div class="manager-iterative-categories" data-iterative-action-categories>
      <Kicker as="span"
        >{text('FABRICATE.Admin.Manager.Iterative.CategoriesField', 'Categories')}</Kicker
      >
      <div class="manager-iterative-category-run">
        {#each categories as name (name)}
          <Chip
            density="action"
            tone="info"
            removable
            removeLabel={interpolate(
              text('FABRICATE.Admin.Manager.Iterative.RemoveCategory', 'Remove category {name}'),
              { name }
            )}
            onRemove={() => removeCategory(name)}
            data-iterative-category={name}>{name}</Chip
          >
        {/each}
        <Select
          size="toolbar"
          value={null}
          options={remaining}
          disabled={remaining.length === 0}
          placeholder={text('FABRICATE.Admin.Manager.Iterative.AddCategory', '+ Category')}
          ariaLabel={text('FABRICATE.Admin.Manager.Iterative.AddCategoryLabel', 'Add a category')}
          triggerProps={{ 'data-iterative-category-add': '' }}
          onChange={(name) => addCategory(name)}
        />
        {#if inEveryCategory}
          <span class="manager-iterative-note" data-iterative-categories-all>
            {interpolate(
              text(
                'FABRICATE.Admin.Manager.Iterative.CategoriesAll',
                '{label} is already in every category.'
              ),
              { label: draft.label ?? '' }
            )}
          </span>
        {:else if names.length === 0}
          <span class="manager-iterative-note" data-iterative-categories-none>
            {text(
              'FABRICATE.Admin.Manager.Iterative.CategoriesPickerEmpty',
              'No categories yet. Create one below.'
            )}
          </span>
        {/if}
      </div>
      <form class="manager-iterative-category-new" onsubmit={createCategory}>
        <div class="manager-iterative-category-input">
          <Field as="div" size="30">
            <input
              id="iterative-action-new-category"
              type="text"
              bind:value={newName}
              aria-label={text('FABRICATE.Admin.Manager.Iterative.NewCategory', 'New category')}
              placeholder={text(
                'FABRICATE.Admin.Manager.Iterative.NewCategoryPlaceholder',
                'New category name'
              )}
            />
          </Field>
        </div>
        <Button
          type="submit"
          size="30"
          icon="fas fa-plus"
          data-iterative-category-create
          disabled={!typed || verdict.blocked}
          >{text('FABRICATE.Admin.Manager.Iterative.CreateCategory', 'Create category')}</Button
        >
      </form>
      {#if typed && verdict.message}
        <p class={`manager-iterative-category-hint is-${verdict.tone || 'info'}`} role="status">
          {verdict.message}
        </p>
      {/if}
    </div>
  </div>
</InspectorCard>

<style>
  .manager-iterative-identity-line {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--fab-space-3);
  }

  .manager-iterative-identity-line :global(.manager-iterative-identity-label) {
    flex: 1 1 14rem;
    min-width: 0;
  }

  .manager-iterative-categories {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-category-run,
  .manager-iterative-category-new {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-category-hint {
    margin: 0;
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  .manager-iterative-category-hint.is-warning {
    color: var(--fab-warning-text);
  }

  .manager-iterative-category-hint.is-danger {
    color: var(--fab-danger-text);
  }

  .manager-iterative-category-input {
    flex: 0 1 15rem;
    min-width: 0;
  }
</style>
