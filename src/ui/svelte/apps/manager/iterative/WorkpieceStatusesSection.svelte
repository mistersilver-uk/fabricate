<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of LibraryListCard, WorkpieceStatusRowLine, WorkpieceStatusRowBody and StatusAdjustments for the Sessions screen's Statuses card rather than offered as a vocabulary member -->
<!--
  The Statuses card of the Sessions screen: the system's Workpiece Statuses as an ordered,
  always-open list with the adder and the empty state. Each status shows its name at the top, its
  description and max stacks on one line, and the Action Adjustments that apply while it is active
  in line beneath. Edits apply as they are made through the route, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `statuses` | the library's Statuses | `[]` | the ordered list |
  | `library` | the iterative library | — | read for where each status is applied |
  | `recipes` | the system's recipes | `[]` | read for where each status is used |
  | `systemName` | string | `''` | named by the duplicate-name sentence |
  | `adjustments` | `Map` of status id → its Action Adjustments | empty | drawn in line under each status |
  | `counters` / `actions` / `recipeValues` | the library's lists | `[]` | what an adjustment may name |
  | `circumstances` | the circumstances block | `null` | what an adjustment's rules may name |
  | `system` | the selected system | `null` | read for each adjustment's readiness marks |
  | `onAdd()` | async function → new id or falsy | — | the add |
  | `onUpdate(id, patch)` | function | no-op | writes a status |
  | `onReorder(from, to)` | function | no-op | moves a status |
  | `onDelete(status, uses)` | async function → boolean | — | confirms with `uses`, then deletes |
  | `onAddAdjustment()` / `onUpdateAdjustment(id, patch)` / `onDeleteAdjustment(id)` | functions | — | the adjustments' writes |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Invariants:
  - Library order is the order the player's chips, the Preview row and the effect target list use.
  - Every row is open, so a duplicate name is always visible on its row.
  - A delete confirms with where the status is used and is announced and focused by `LibraryListCard`.
-->
<script>
  import { interpolate } from '../checks/checksCopy.js';

  import { actionCategoryNames } from './actionCategories.js';
  import { labelled } from './counterRuleSources.js';
  import LibraryListCard from './LibraryListCard.svelte';
  import { ruleCircumstances } from './ruleCircumstances.js';
  import { libraryEntryFaults } from './sessions/libraryEntryFaults.js';
  import StatusAdjustments from './sessions/StatusAdjustments.svelte';
  import WorkpieceStatusRowBody from './WorkpieceStatusRowBody.svelte';
  import WorkpieceStatusRowLine from './WorkpieceStatusRowLine.svelte';
  import { statusAppliedCount, statusUses } from './workpieceStatusModel.js';

  let {
    statuses = [],
    library = null,
    recipes = [],
    systemName = '',
    adjustments = new Map(),
    counters: counterList = [],
    actions: actionList = [],
    recipeValues: recipeValueList = [],
    circumstances: circumstanceBlock = null,
    system = null,
    text = (_key, fallback) => fallback,
    onAdd,
    onUpdate = () => {},
    onReorder = () => {},
    onDelete,
    onAddAdjustment,
    onUpdateAdjustment = () => {},
    onDeleteAdjustment,
  } = $props();

  const counters = $derived(labelled(counterList));
  const actions = $derived(labelled(actionList));
  const statusChoices = $derived(labelled(statuses));
  const categories = $derived(actionCategoryNames(actionList));
  const recipeValues = $derived(labelled(recipeValueList));
  const circumstanceReads = $derived(ruleCircumstances(circumstanceBlock));
  const marks = $derived(libraryEntryFaults(system, 'actionAdjustment'));

  const nameOf = (status) => status.label || status.id;
  const title = $derived(text('FABRICATE.Admin.Manager.Iterative.Statuses.Title', 'Statuses'));
</script>

{#snippet note()}{text(
    'FABRICATE.Admin.Manager.Iterative.Statuses.Lede',
    'A status lasts a number of sessions. Actions apply or remove it.'
  )}{/snippet}
{#snippet row(status)}
  <WorkpieceStatusRowLine
    {status}
    {statuses}
    {systemName}
    {text}
    onUpdate={(patch) => onUpdate(status.id, patch)}
  />
{/snippet}
{#snippet body(status)}
  <div class="manager-iterative-status-card-body">
    <WorkpieceStatusRowBody
      {status}
      applied={statusAppliedCount(library, status.id)}
      {text}
      onUpdate={(patch) => onUpdate(status.id, patch)}
    />
    <StatusAdjustments
      {status}
      entries={adjustments.get(status.id) ?? []}
      {counters}
      {actions}
      statuses={statusChoices}
      {categories}
      circumstances={circumstanceReads.list}
      circumstancesOn={circumstanceReads.on}
      {recipeValues}
      marksOf={(id) => marks.get(id) ?? []}
      {text}
      onAdd={onAddAdjustment}
      onUpdate={onUpdateAdjustment}
      onDelete={onDeleteAdjustment}
    />
  </div>
{/snippet}

<LibraryListCard
  {title}
  {note}
  hooks={{
    list: 'data-iterative-status-list',
    row: 'data-iterative-status',
    remove: 'data-iterative-status-delete',
    adder: 'data-iterative-add-status',
    empty: 'data-iterative-status-list-empty',
    status: 'data-iterative-statuses-status',
    name: 'data-iterative-status-name',
  }}
  items={statuses}
  itemLabel={nameOf}
  numbered
  alwaysOpen
  reorderable
  {row}
  emptyHint={text(
    'FABRICATE.Admin.Manager.Iterative.Statuses.Empty',
    'No statuses yet. Add one for anything that should last a few sessions, such as a buff.'
  )}
  {body}
  adderLabel={text('FABRICATE.Admin.Manager.Iterative.Statuses.Add', 'Add status')}
  {onAdd}
  {onReorder}
  onRemove={(status) => onDelete(status, statusUses(library, recipes, status.id))}
  deletedText={(name) =>
    interpolate(text('FABRICATE.Admin.Manager.Iterative.StatusDeleted', '{name} deleted.'), {
      name,
    })}
  data-iterative-statuses-card=""
/>

<style>
  .manager-iterative-status-card-body {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }
</style>
