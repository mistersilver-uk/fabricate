<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of LibraryListCard and LibraryRowSummary for the Sessions screen's Statuses card rather than offered as a vocabulary member -->
<!--
  The Statuses card of the Sessions screen: the system's Workpiece Statuses as an ordered,
  expandable list with the adder and the empty state. Edits apply as they are made through the
  route, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `statuses` | the library's Statuses | `[]` | the ordered list |
  | `library` | the iterative library | — | read for where each status is applied |
  | `recipes` | the system's recipes | `[]` | read for where each status is used |
  | `systemName` | string | `''` | named by the duplicate-name sentence |
  | `onAdd()` | async function → new id or falsy | — | the add |
  | `onUpdate(id, patch)` | function | no-op | writes a status |
  | `onReorder(from, to)` | function | no-op | moves a status |
  | `onDelete(status, uses)` | async function → boolean | — | confirms with `uses`, then deletes |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Invariants:
  - Library order is the order the player's chips, the Preview row and the effect target list use.
  - A persisted duplicate name opens its row, and the row cannot be collapsed while it holds.
  - A delete confirms with where the status is used and is announced and focused by `LibraryListCard`.
-->
<script>
  import { interpolate } from '../checks/checksCopy.js';

  import LibraryListCard from './LibraryListCard.svelte';
  import LibraryRowSummary from './LibraryRowSummary.svelte';
  import WorkpieceStatusRowBody from './WorkpieceStatusRowBody.svelte';
  import { duplicateLibraryIds } from '../../../../model/iterativeLibraryNames.js';
  import { statusAppliedCount, statusUses } from './workpieceStatusModel.js';

  let {
    statuses = [],
    library = null,
    recipes = [],
    systemName = '',
    text = (_key, fallback) => fallback,
    onAdd,
    onUpdate = () => {},
    onReorder = () => {},
    onDelete,
  } = $props();

  let expandedId = $state('');

  const duplicates = $derived(duplicateLibraryIds(statuses));
  const openId = $derived(
    statuses.some((status) => status.id === expandedId)
      ? expandedId
      : (statuses.find((status) => duplicates.has(status.id))?.id ?? '')
  );
  const nameOf = (status) => status.label || status.id;
  const title = $derived(text('FABRICATE.Admin.Manager.Iterative.Statuses.Title', 'Statuses'));

  function usageText(status) {
    const count = statusAppliedCount(library, status.id);
    if (count === 0) {
      return text(
        'FABRICATE.Admin.Manager.Iterative.StatusUsageNone',
        'Not applied by any action yet'
      );
    }
    return count === 1
      ? text('FABRICATE.Admin.Manager.Iterative.StatusUsageOne', 'Applied by 1 action')
      : interpolate(
          text('FABRICATE.Admin.Manager.Iterative.StatusUsage', 'Applied by {count} actions'),
          { count }
        );
  }

  const stacksText = (status) =>
    interpolate(
      text('FABRICATE.Admin.Manager.Iterative.StatusStacksChip', 'Up to {count} stacks'),
      {
        count: status.maxStacks,
      }
    );
</script>

{#snippet note()}{text(
    'FABRICATE.Admin.Manager.Iterative.Statuses.Lede',
    'A status lasts a number of sessions. Actions apply or remove it.'
  )}{/snippet}
{#snippet row(status)}
  <LibraryRowSummary
    label={nameOf(status)}
    duplicate={duplicates.has(status.id)}
    duplicateText={text('FABRICATE.Admin.Manager.Iterative.DuplicateName', 'Duplicate name')}
    chip={status.maxStacks > 1 ? stacksText(status) : ''}
    usage={usageText(status)}
    kind="status"
  />
{/snippet}
{#snippet body(status)}
  <WorkpieceStatusRowBody
    {status}
    {statuses}
    {systemName}
    {text}
    onUpdate={(patch) => onUpdate(status.id, patch)}
  />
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
  expandable
  reorderable
  expandedId={openId}
  onToggle={(id) => (expandedId = id)}
  emptyHint={text(
    'FABRICATE.Admin.Manager.Iterative.Statuses.Empty',
    'No statuses yet. Add one for anything that should last a few sessions, such as a buff.'
  )}
  {row}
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
