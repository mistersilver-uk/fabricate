<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Field and FaultLine for the name of a library entry, shared by the Counters, Statuses, Circumstances and Recipe values rows rather than offered as a vocabulary member -->
<!--
  The name input of one library entry with the name rule: it commits on change and shows an error
  instead of writing a name that is empty or that another entry holds.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `entry` | `{ id, label? }` | — | the persisted entry |
  | `entries` | the library list | `[]` | read for `libraryNameFault` |
  | `kind` | `'counter' \| 'status' \| 'circumstance' \| 'recipeValue'` | — | picks the words via `libraryNameFaultSentence` |
  | `systemName` | string | `''` | named by the duplicate sentence |
  | `hook` | attribute name | — | set on the input to `entry.id` |
  | `label` | string | `''` | the visible caption; `''` renders `Field as="div"` with no caption |
  | `ariaLabel` | string | `''` | the input's accessible name |
  | `size` | Field size | unset | the Field's control height |
  | `faultId` | string | — | the note the input's `aria-describedby` names while faulted |
  | `inlineFault` | boolean | `true` | `false` draws no fault line, so the caller draws it from `fault` |
  | `fault` | `$bindable`, `'empty' \| 'duplicate' \| null` | `null` | out: the current fault |
  | `text` / `onCommit(label)` | localizer / function | — / no-op | `onCommit` is called on change with a valid name whose trimmed value differs from the stored label |

  Invariants:
  - A name commits on change. A refused name is not written and the typed text stays.
  - A valid commit clears the typed text.
  - With `inlineFault`, the fault line follows the field inside `<div data-iterative-name-error={fault}>`.
-->
<script>
  import Field from '../../../components/Field.svelte';

  import FaultLine from './FaultLine.svelte';
  import { libraryNameFaultSentence } from './iterativeFaultCopy.js';
  import { libraryNameFault } from '../../../../model/iterativeLibraryNames.js';

  let {
    entry,
    entries = [],
    kind,
    systemName = '',
    hook,
    label = '',
    ariaLabel = '',
    size = undefined,
    faultId,
    inlineFault = true,
    // ratchet-exempt(lint): `fault` is an out-only bindable; the effect writes it and the caller reads it
    fault = $bindable(null),
    text = (_key, fallback) => fallback,
    onCommit = () => {},
  } = $props();

  let typed = $state(null);

  const shown = $derived(typed ?? entry.label ?? '');
  const current = $derived(libraryNameFault(entries, entry.id, shown));
  const message = $derived(
    libraryNameFaultSentence(kind, current, { systemName, label: shown.trim() }, text)
  );

  $effect.pre(() => {
    fault = current;
  });

  function commit(event) {
    const value = event.currentTarget.value;
    if (libraryNameFault(entries, entry.id, value)) return;
    typed = null;
    if (value.trim() !== entry.label) onCommit(value);
  }
</script>

{#snippet input()}
  <input
    type="text"
    {...{ [hook]: entry.id }}
    aria-label={ariaLabel || undefined}
    value={shown}
    aria-invalid={current ? 'true' : undefined}
    aria-describedby={current ? faultId : undefined}
    oninput={(event) => (typed = event.currentTarget.value)}
    onchange={commit}
  />
{/snippet}

{#if label}
  <Field as="label" {size} invalid={Boolean(current)}>
    <span>{label}</span>
    {@render input()}
  </Field>
{:else}
  <Field as="div" {size} invalid={Boolean(current)}>
    {@render input()}
  </Field>
{/if}
{#if inlineFault && current}
  <div data-iterative-name-error={current}>
    <FaultLine faults={[{ message }]} id={faultId} {text} />
  </div>
{/if}
