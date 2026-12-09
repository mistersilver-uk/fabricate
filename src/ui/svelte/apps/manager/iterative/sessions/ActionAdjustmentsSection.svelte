<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of LibraryListCard and ActionAdjustmentRowBody for the Sessions screen's Adjustments card rather than offered as a vocabulary member -->
<!--
  The Adjustments card of the Sessions screen: the system's Action Adjustments as an ordered list of
  always-open rows, with the adder and the empty state. Edits apply as they are made through the
  route, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `entries` | the library's Action Adjustments | `[]` | the ordered list |
  | `counters` / `actions` / `statuses` / `recipeValues` | the library's lists | `[]` | what an Action Adjustment may name |
  | `circumstances` | the circumstances block | `null` | what an Action Adjustment's rules may name |
  | `system` | the selected system | `null` | read for each row's readiness marks |
  | `onAdd()` | async function → new id or falsy | — | the add |
  | `onUpdate(id, patch)` | function | no-op | writes an Action Adjustment |
  | `onReorder(from, to)` | function | no-op | moves an Action Adjustment |
  | `onDelete(id)` | async function → boolean | — | deletes an Action Adjustment |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Invariants:
  - Rows carry no disclosure: every body is open, because the body is the subject.
  - Adding an Action Adjustment focuses and selects its name.
  - Deleting an Action Adjustment asks nothing, because nothing else names it; it is announced and focused by
    `LibraryListCard`, which hands focus to the next row's remove control, the previous one's, or
    the adder.
-->
<script>
  import { interpolate } from '../../checks/checksCopy.js';

  import { actionCategoryNames } from '../actionCategories.js';
  import { labelled } from '../counterRuleSources.js';
  import LibraryListCard from '../LibraryListCard.svelte';
  import { ruleCircumstances } from '../ruleCircumstances.js';
  import ActionAdjustmentRowBody from './ActionAdjustmentRowBody.svelte';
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

  const counters = $derived(labelled(counterList));
  const actions = $derived(labelled(actionList));
  const statuses = $derived(labelled(statusList));
  const categories = $derived(actionCategoryNames(actionList));
  const recipeValues = $derived(labelled(recipeValueList));
  const circumstanceReads = $derived(ruleCircumstances(circumstanceBlock));
  const marks = $derived(libraryEntryFaults(system, 'actionAdjustment'));
  const nameOf = (entry) =>
    entry.name ||
    text('FABRICATE.Admin.Manager.Iterative.Adjustments.Unnamed', 'Unnamed adjustment');
</script>

{#snippet note()}{text(
    'FABRICATE.Admin.Manager.Iterative.Adjustments.Note',
    'An adjustment changes what actions cost, or how much they move a counter, while its rules hold. Adjustments that apply while a status is active are listed in that status.'
  )}
  {text(
    'FABRICATE.Admin.Manager.Iterative.Adjustments.OrderNote',
    'Increases and decreases apply before multipliers, whatever the order.'
  )}{/snippet}
{#snippet body(entry)}
  <ActionAdjustmentRowBody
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
  title={text('FABRICATE.Admin.Manager.Iterative.Adjustments.Title', 'Adjustments')}
  {note}
  hooks={{
    list: 'data-iterative-adjustment-list',
    row: 'data-iterative-adjustment',
    remove: 'data-iterative-adjustment-remove',
    adder: 'data-iterative-add-adjustment',
    empty: 'data-iterative-adjustments-empty',
    status: 'data-iterative-adjustments-status',
    name: 'data-iterative-adjustment-name',
  }}
  items={entries}
  itemLabel={nameOf}
  alwaysOpen
  reorderable
  emptyHint={text(
    'FABRICATE.Admin.Manager.Iterative.Adjustments.Empty',
    'No adjustments outside a status. Every cost and effect is exactly what its action says.'
  )}
  {body}
  adderLabel={text('FABRICATE.Admin.Manager.Iterative.Adjustments.Add', 'Add adjustment')}
  {onAdd}
  {onReorder}
  onRemove={(entry) => onDelete(entry.id)}
  deletedText={(name) =>
    interpolate(text('FABRICATE.Admin.Manager.Iterative.Adjustments.Deleted', '{name} deleted.'), {
      name,
    })}
  data-iterative-adjustments-card=""
/>
