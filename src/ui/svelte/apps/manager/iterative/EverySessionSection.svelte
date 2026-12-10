<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of LibraryListCard and EverySessionBody for the Sessions screen's Every session card rather than offered as a vocabulary member -->
<!--
  The Every session card of the Sessions screen: the effects applied in order after each session, as
  an ordered list of always-open rows with the adder and the empty state. Edits apply as they are
  made through its callbacks, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `entries` | the library's every-session effects | `[]` | the ordered list |
  | `counters` / `actions` / `statuses` | the library's lists | `[]` | what an effect may name |
  | `circumstances` | the circumstances block | `null` | what an effect's rules may name |
  | `onAdd()` | async function → new id or falsy | — | the add |
  | `onUpdate(id, patch)` | function | no-op | writes an effect |
  | `onReorder(from, to)` | function | no-op | moves an effect |
  | `onDelete(id)` | async function → boolean | — | deletes an effect |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Invariants:
  - Rows carry no disclosure and no summary: order is the meaning, and every body is open.
  - Deleting an effect asks nothing, because nothing else names it; it is announced and focused by `LibraryListCard`,
    which hands focus to the next row's remove control, the previous one's, or the adder.
  - A row is named by its description, else its change in words, never its stored id.
  - With no counter to change the adder is off, because an effect needs one.
-->
<script>
  import { interpolate } from '../checks/checksCopy.js';

  import { labelled } from './counterRuleSources.js';
  import EverySessionBody from './EverySessionBody.svelte';
  import EverySessionRowLine from './EverySessionRowLine.svelte';
  import { everySessionName } from './everySessionName.js';
  import LibraryListCard from './LibraryListCard.svelte';
  import { ruleCircumstances } from './ruleCircumstances.js';

  let {
    entries = [],
    counters: counterList = [],
    actions: actionList = [],
    statuses: statusList = [],
    circumstances: circumstanceBlock = null,
    text = (_key, fallback) => fallback,
    onAdd,
    onUpdate = () => {},
    onReorder = () => {},
    onDelete,
  } = $props();

  const counters = $derived(labelled(counterList));
  const actions = $derived(labelled(actionList));
  const statuses = $derived(labelled(statusList));
  const circumstanceReads = $derived(ruleCircumstances(circumstanceBlock));
  const circumstances = $derived(circumstanceReads.list);
  const circumstancesOn = $derived(circumstanceReads.on);
  const nameOf = (entry) => everySessionName(entry, counters, text);
</script>

{#snippet note()}{text(
    'FABRICATE.Admin.Manager.Iterative.EverySession.Lede',
    'Applied in order after each session.'
  )}{/snippet}
{#snippet row(entry)}
  <EverySessionRowLine {entry} {text} onUpdate={(patch) => onUpdate(entry.id, patch)} />
{/snippet}
{#snippet body(entry)}
  <EverySessionBody
    {entry}
    {counters}
    {actions}
    {statuses}
    {circumstances}
    {circumstancesOn}
    {text}
    onUpdate={(patch) => onUpdate(entry.id, patch)}
  />
{/snippet}

<LibraryListCard
  title={text('FABRICATE.Admin.Manager.Iterative.EverySession.Title', 'Every session')}
  {note}
  hooks={{
    list: 'data-iterative-every-session-list',
    row: 'data-iterative-every-session',
    remove: 'data-iterative-every-session-remove',
    adder: 'data-iterative-add-every-session',
    empty: 'data-iterative-every-session-empty',
    status: 'data-iterative-every-session-status',
  }}
  items={entries}
  itemLabel={nameOf}
  numbered
  reorderable
  alwaysOpen
  emptyHint={text(
    'FABRICATE.Admin.Manager.Iterative.EverySession.Empty',
    'Nothing happens between sessions. Counters change only through actions.'
  )}
  {row}
  {body}
  adderLabel={text(
    'FABRICATE.Admin.Manager.Iterative.EverySession.Add',
    'Add every-session effect'
  )}
  adderDisabled={counters.length === 0}
  {onAdd}
  {onReorder}
  onRemove={(entry) => onDelete(entry.id)}
  deletedText={(name) =>
    interpolate(text('FABRICATE.Admin.Manager.Iterative.EverySession.Deleted', '{name} deleted.'), {
      name,
    })}
  data-iterative-every-session-card=""
/>
