<!-- Svelte 5 runes mode -->
<!--
  The body of one open Status row: its name, the description players see while it is active and
  its maximum stacks. Edits apply as they are made, so every control writes through `onUpdate(patch)`
  and there is no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `status` | `{ id, label, description?, maxStacks }` | — | the persisted Status |
  | `statuses` | the library's Statuses | `[]` | read for the name rule |
  | `systemName` | string | `''` | named by the duplicate-name sentence |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onUpdate(patch)` | function | no-op | writes `label`, `description` or `maxStacks` |

  Invariants:
  - A name commits on change. An empty one, or one another Status already holds, is shown as an
    error and not written, and the typed text stays so the GM can correct it.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';

  import LibraryNameField from './LibraryNameField.svelte';

  let {
    status,
    statuses = [],
    systemName = '',
    text = (_key, fallback) => fallback,
    onUpdate = () => {},
  } = $props();

  const nameId = $derived(`iterative-status-name-note-${status.id}`);
  const stacks = $derived(
    stepperLabels(text('FABRICATE.Admin.Manager.Iterative.StatusStacks', 'Max stacks'))
  );
</script>

<div class="manager-iterative-status-body" data-iterative-status-body={status.id}>
  <LibraryNameField
    entry={status}
    entries={statuses}
    kind="status"
    {systemName}
    hook="data-iterative-status-name"
    label={text('FABRICATE.Admin.Manager.Iterative.NameField', 'Name')}
    faultId={nameId}
    {text}
    onCommit={(label) => onUpdate({ label })}
  />

  <Field as="label">
    <span>{text('FABRICATE.Admin.Manager.Iterative.StatusDescription', 'Shown to players')}</span>
    <input
      type="text"
      data-iterative-status-description={status.id}
      placeholder={text(
        'FABRICATE.Admin.Manager.Iterative.StatusDescriptionPlaceholder',
        'What players see while it is active'
      )}
      value={status.description ?? ''}
      onchange={(event) => onUpdate({ description: event.currentTarget.value })}
    />
  </Field>

  <Field as="div">
    <span>{text('FABRICATE.Admin.Manager.Iterative.StatusStacks', 'Max stacks')}</span>
    <div>
      <Stepper
        value={status.maxStacks ?? 1}
        min={1}
        ariaLabel={stacks.ariaLabel}
        decrementLabel={stacks.decrementLabel}
        incrementLabel={stacks.incrementLabel}
        inputProps={{ 'data-iterative-status-stacks': '' }}
        onChange={(maxStacks) => onUpdate({ maxStacks })}
      />
    </div>
  </Field>
</div>

<style>
  .manager-iterative-status-body {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }
</style>
