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
  import { interpolate } from '../checks/checksCopy.js';

  import FaultLine from './FaultLine.svelte';
  import { libraryNameFault } from './iterativeLibraryModel.js';

  let {
    status,
    statuses = [],
    systemName = '',
    text = (_key, fallback) => fallback,
    onUpdate = () => {},
  } = $props();

  let typed = $state(null);

  const shownName = $derived(typed ?? status.label ?? '');
  const fault = $derived(libraryNameFault(statuses, status.id, shownName));
  const nameId = $derived(`iterative-status-name-note-${status.id}`);
  const stacks = $derived(
    stepperLabels(text('FABRICATE.Admin.Manager.Iterative.StatusStacks', 'Max stacks'))
  );
  const faultText = $derived(
    fault === 'empty'
      ? text('FABRICATE.Admin.Manager.Iterative.StatusNameEmpty', 'Give this status a name.')
      : interpolate(
          text(
            'FABRICATE.Admin.Manager.Iterative.StatusNameDuplicate',
            'Another status in {system} is already called {label}. Names must be unique so GMs can tell them apart in pickers.'
          ),
          { system: systemName, label: shownName.trim() }
        )
  );

  function commitName(event) {
    const value = event.currentTarget.value;
    if (libraryNameFault(statuses, status.id, value)) return;
    typed = null;
    if (value.trim() !== status.label) onUpdate({ label: value });
  }
</script>

<div class="manager-iterative-status-body" data-iterative-status-body={status.id}>
  <Field as="label" invalid={Boolean(fault)}>
    <span>{text('FABRICATE.Admin.Manager.Iterative.NameField', 'Name')}</span>
    <input
      type="text"
      data-iterative-status-name={status.id}
      value={shownName}
      aria-invalid={fault ? 'true' : undefined}
      aria-describedby={fault ? nameId : undefined}
      oninput={(event) => (typed = event.currentTarget.value)}
      onchange={commitName}
    />
  </Field>
  {#if fault}
    <div data-iterative-name-error={fault}>
      <FaultLine faults={[{ message: faultText }]} id={nameId} {text} />
    </div>
  {/if}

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
