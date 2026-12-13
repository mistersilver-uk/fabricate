<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of LibraryNameField for the name of one Status row on the Sessions screen rather than offered as a vocabulary member -->
<!--
  The header line of one Status row: its name, at the top of the card beside its number and its
  row controls. Edits apply as they are made through `onUpdate(patch)`, so there is no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `status` | `{ id, label }` | — | the persisted Status |
  | `statuses` | the library's Statuses | `[]` | read for the name rule |
  | `systemName` | string | `''` | named by the duplicate-name sentence |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onUpdate(patch)` | function | no-op | writes `label` |

  Invariants:
  - A name commits on change. An empty one, or one another Status already holds, is shown as an
    error and not written, and the typed text stays so the GM can correct it.
-->
<script>
  import LibraryNameField from './LibraryNameField.svelte';

  let {
    status,
    statuses = [],
    systemName = '',
    text = (_key, fallback) => fallback,
    onUpdate = () => {},
  } = $props();

  const nameId = $derived(`iterative-status-name-note-${status.id}`);
</script>

<div class="manager-iterative-status-line">
  <LibraryNameField
    entry={status}
    entries={statuses}
    kind="status"
    {systemName}
    hook="data-iterative-status-name"
    label={text('FABRICATE.Admin.Manager.Iterative.Statuses.NameField', 'Name')}
    faultId={nameId}
    {text}
    onCommit={(label) => onUpdate({ label })}
  />
</div>

<style>
  .manager-iterative-status-line {
    flex: 1 1 auto;
    min-width: 0;
  }
</style>
