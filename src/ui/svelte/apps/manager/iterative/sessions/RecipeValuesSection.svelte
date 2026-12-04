<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of LibraryListCard and RecipeValueRowBody for the Sessions screen's Recipe values card rather than offered as a vocabulary member -->
<!--
  The Recipe values card of the Sessions screen: the numbers each recipe step may set, each with its
  name, its default and the `@recipe.<id>` token amounts read it by. Edits apply as they are made
  through its callbacks, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `values` | the library's Recipe Values | `[]` | the ordered list |
  | `system` | the selected system | `null` | read for each row's readiness marks |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onAdd()` | async function → new id or falsy | — | the add |
  | `onUpdate(id, patch)` | function | no-op | writes a value |
  | `onReorder(from, to)` | function | no-op | moves a value |
  | `onDelete(value)` | async function → boolean | — | confirms, then deletes a value |

  Invariants:
  - A value's id is minted once and never changes, so a rename edits no `@recipe.<id>` read.
  - A delete confirms naming every amount that reads the value and every step that sets it, and is
    announced and focused by `LibraryListCard`.
-->
<script>
  import { interpolate } from '../../checks/checksCopy.js';

  import LibraryListCard from '../LibraryListCard.svelte';
  import RecipeValueRowBody from './RecipeValueRowBody.svelte';
  import { libraryEntryFaults } from './libraryEntryFaults.js';

  let {
    values = [],
    system = null,
    text = (_key, fallback) => fallback,
    onAdd,
    onUpdate = () => {},
    onReorder = () => {},
    onDelete,
  } = $props();

  const marks = $derived(libraryEntryFaults(system, 'recipeValue'));
  const nameOf = (value) => value.label || value.id;
</script>

{#snippet note()}{text(
    'FABRICATE.Admin.Manager.Iterative.RecipeValues.Note',
    'Numbers each recipe step sets. Amounts read each value by the token on its row, which never changes.'
  )}{/snippet}
{#snippet row(value)}
  <RecipeValueRowBody
    {value}
    {values}
    marks={marks.get(value.id) ?? []}
    {text}
    onUpdate={(patch) => onUpdate(value.id, patch)}
  />
{/snippet}

<LibraryListCard
  title={text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Title', 'Recipe values')}
  {note}
  hooks={{
    list: 'data-iterative-recipe-value-list',
    row: 'data-iterative-recipe-value',
    remove: 'data-iterative-recipe-value-remove',
    adder: 'data-iterative-add-recipe-value',
    empty: 'data-iterative-recipe-values-empty',
    status: 'data-iterative-recipe-values-status',
    name: 'data-iterative-recipe-value-name',
  }}
  items={values}
  itemLabel={nameOf}
  reorderable
  emptyHint={text(
    'FABRICATE.Admin.Manager.Iterative.RecipeValues.Empty',
    'No recipe values yet. Add one for a number each recipe sets for itself, such as a target quality.'
  )}
  {row}
  adderLabel={text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Add', 'Add recipe value')}
  {onAdd}
  {onReorder}
  onRemove={onDelete}
  deletedText={(name) =>
    interpolate(text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Deleted', '{name} deleted.'), {
      name,
    })}
  data-iterative-recipe-values-card=""
/>
