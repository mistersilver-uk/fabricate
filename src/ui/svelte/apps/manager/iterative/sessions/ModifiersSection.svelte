<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of LibraryListCard and ModifierRowBody for the Sessions screen's Modifiers card rather than offered as a vocabulary member -->
<!--
  The Modifiers card of the Sessions screen: the system's Action Adjustments as an ordered list of
  always-open rows, with the adder and the empty state. Edits apply as they are made through the
  route, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `entries` | the library's Action Adjustments | `[]` | the ordered list |
  | `counters` / `actions` / `statuses` / `recipeValues` | the library's lists | `[]` | what a Modifier may name |
  | `circumstances` | the circumstances block | `null` | what a Modifier's rules may name |
  | `system` | the selected system | `null` | read for each row's readiness marks |
  | `onAdd()` | async function → new id or falsy | — | the add |
  | `onUpdate(id, patch)` | function | no-op | writes a Modifier |
  | `onReorder(from, to)` | function | no-op | moves a Modifier |
  | `onDelete(id)` | async function → boolean | — | deletes a Modifier |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Invariants:
  - Rows carry no disclosure: every body is open, because the body is the subject.
  - Adding a Modifier focuses and selects its name.
  - Deleting a Modifier asks nothing, because nothing else names it; it is announced and focused by
    `LibraryListCard`, which hands focus to the next row's remove control, the previous one's, or
    the adder.
-->
<script>
  import { interpolate } from '../../checks/checksCopy.js';

  import { actionCategoryNames } from '../actionCategories.js';
  import LibraryListCard from '../LibraryListCard.svelte';
  import { ruleCircumstances } from '../ruleCircumstances.js';
  import ModifierRowBody from './ModifierRowBody.svelte';
  import { libraryEntryFaults } from './libraryEntryFaults.js';

  let {
    entries = [],
    counters: counterList = [],
    actions: actionList = [],
    statuses: statusList = [],
    recipeValues: recipeValueList = [],
    circumstances: circumstanceBlock = null,
    system = null,
    text = (_key, fallback) => fallback,
    onAdd,
    onUpdate = () => {},
    onReorder = () => {},
    onDelete,
  } = $props();

  const labelled = (list) => list.map(({ id, label }) => ({ id, label: label || id }));
  const counters = $derived(labelled(counterList));
  const actions = $derived(labelled(actionList));
  const statuses = $derived(labelled(statusList));
  const categories = $derived(actionCategoryNames(actionList));
  const recipeValues = $derived(labelled(recipeValueList));
  const circumstanceReads = $derived(ruleCircumstances(circumstanceBlock));
  const marks = $derived(libraryEntryFaults(system, 'actionAdjustment'));
  const nameOf = (entry) =>
    entry.name || text('FABRICATE.Admin.Manager.Iterative.Modifiers.Unnamed', 'Unnamed modifier');
</script>

{#snippet note()}{text(
    'FABRICATE.Admin.Manager.Iterative.Modifiers.Note',
    'A modifier changes what actions cost, or how much they move a counter, while its rules hold.'
  )}
  {text(
    'FABRICATE.Admin.Manager.Iterative.Modifiers.OrderNote',
    'Increases and decreases apply before multipliers, whatever the order.'
  )}{/snippet}
{#snippet body(entry)}
  <ModifierRowBody
    {entry}
    {counters}
    {actions}
    {statuses}
    {categories}
    circumstances={circumstanceReads.list}
    circumstancesOn={circumstanceReads.on}
    {recipeValues}
    marks={marks.get(entry.id) ?? []}
    {text}
    onUpdate={(patch) => onUpdate(entry.id, patch)}
  />
{/snippet}

<LibraryListCard
  title={text('FABRICATE.Admin.Manager.Iterative.Modifiers.Title', 'Modifiers')}
  {note}
  hooks={{
    list: 'data-iterative-modifier-list',
    row: 'data-iterative-modifier',
    remove: 'data-iterative-modifier-remove',
    adder: 'data-iterative-add-modifier',
    empty: 'data-iterative-modifiers-empty',
    status: 'data-iterative-modifiers-status',
    name: 'data-iterative-modifier-name',
  }}
  items={entries}
  itemLabel={nameOf}
  alwaysOpen
  reorderable
  emptyHint={text(
    'FABRICATE.Admin.Manager.Iterative.Modifiers.Empty',
    'No modifiers yet. Every cost and effect is exactly what its action says.'
  )}
  {body}
  adderLabel={text('FABRICATE.Admin.Manager.Iterative.Modifiers.Add', 'Add modifier')}
  {onAdd}
  {onReorder}
  onRemove={(entry) => onDelete(entry.id)}
  deletedText={(name) =>
    interpolate(text('FABRICATE.Admin.Manager.Iterative.Modifiers.Deleted', '{name} deleted.'), {
      name,
    })}
  data-iterative-modifiers-card=""
/>
