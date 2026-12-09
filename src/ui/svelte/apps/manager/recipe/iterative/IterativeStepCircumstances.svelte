<!-- Svelte 5 runes mode -->
<!--
  "Circumstances in this step": one box per circumstance the step may be worked in, each named by a
  colour dot and its name. Step 1's start circumstance is always allowed, so its box is
  checked and disabled; the first untick narrows the step to every other circumstance.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `config` | a normalized `StepIterative` | — | from `stepConfigOf` |
  | `library` | the system's iterative library | `null` | its `circumstances` block |
  | `stepNumber` | integer | `1` | the 1-based step; step 1 keeps its start circumstance |
  | `multi` | boolean | `false` | a single step reads "Circumstances" |
  | `address` | `'single'` or a step index | `'single'` | its `iterative-step-<address>-circumstances` Validation target |
  | `disabled` | boolean | `false` | every box off |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Callbacks:
  - `onChange(config)` — the whole next config.

  Invariants:
  - It draws only while circumstances are on and listed, or while the step authors a list, so a
    list naming a circumstance that no longer exists can still be unticked while they are off.
-->
<script>
  import Kicker from '../../../../components/Kicker.svelte';
  import SelectionCheckbox from '../../../../components/SelectionCheckbox.svelte';
  import FaultLine from '../../iterative/FaultLine.svelte';
  import { stepCircumstanceRows, toggledCircumstances } from './iterativeStepConfig.js';

  let {
    config,
    library = null,
    stepNumber = 1,
    multi = false,
    address = 'single',
    disabled = false,
    text = (_key, fallback) => fallback,
    onChange = () => {},
  } = $props();

  const uid = $props.id();
  const headingId = `${uid}-heading`;
  const faultId = `${uid}-fault`;
  const startNoteId = `${uid}-start-note`;
  const reading = $derived(stepCircumstanceRows(library, config, stepNumber === 1));
  const faults = $derived([
    ...(reading.none ? [{ code: 'iterativeStepNoCircumstance' }] : []),
    ...(reading.unknown ? [{ code: 'iterativeUnknownCircumstance' }] : []),
  ]);
  const heading = $derived(
    multi
      ? text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.CircumstancesHeading',
          'Circumstances in this step'
        )
      : text('FABRICATE.Admin.Manager.Recipe.Iterative.CircumstancesHeadingSingle', 'Circumstances')
  );

  // The step card's own wording: here a missing circumstance is fixed by unticking it.
  const stepSentence = (fault) =>
    fault.code === 'iterativeUnknownCircumstance'
      ? text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.FaultStepUnknownCircumstance',
          'This names a circumstance that isn’t set up in Sessions. Untick it.'
        )
      : undefined;

  // A bare palette key only; anything else keeps the neutral dot.
  const dotColor = (tint) => {
    const key = String(tint || '').replace(/^--fab-tag-/, '');
    return /^[a-z0-9-]+$/.test(key) ? `--fab-circumstance-dot: var(--fab-tag-${key})` : undefined;
  };

  const press = (row) =>
    onChange({ ...config, circumstances: toggledCircumstances(config, reading.rows, row) });
</script>

{#if reading.shown}
  <div
    class="manager-iterative-step-circumstances"
    role="group"
    aria-labelledby={headingId}
    aria-describedby={faults.length > 0 ? faultId : undefined}
    tabindex="-1"
    data-keyboard-focus="true"
    data-iterative-step-part="circumstances"
    data-iterative-step-circumstances={multi ? 'steps' : 'single'}
    data-validation-target={`iterative-step-${address}-circumstances`}
  >
    <div>
      <span id={headingId}><Kicker as="span">{heading}</Kicker></span>
      <p class="manager-muted">
        {reading.on
          ? text(
              'FABRICATE.Admin.Manager.Recipe.Iterative.CircumstancesHint',
              'The circumstances this step’s sessions can be worked in.'
            )
          : text(
              'FABRICATE.Admin.Manager.Recipe.Iterative.CircumstancesOffHint',
              'Circumstances are off, so this list does nothing until they are turned on in Sessions.'
            )}
      </p>
    </div>
    <div class="manager-iterative-step-circumstance-list">
      {#each reading.rows as row (row.id)}
        <SelectionCheckbox
          checked={row.checked}
          disabled={disabled || row.start}
          aria-describedby={row.start ? startNoteId : undefined}
          data-iterative-step-circumstance={row.id}
          onChange={() => press(row)}
        >
          {#snippet label()}
            <span
              class="manager-iterative-step-circumstance-dot"
              aria-hidden="true"
              style={dotColor(row.tint)}
            ></span>
            <span>{row.label}</span>
            {#if row.start}
              <span class="manager-muted"
                >{text(
                  'FABRICATE.Admin.Manager.Recipe.Iterative.CircumstanceStart',
                  'first session'
                )}</span
              >
            {/if}
          {/snippet}
        </SelectionCheckbox>
        {#if row.start}
          <span class="visually-hidden" id={startNoteId}
            >{text(
              'FABRICATE.Admin.Manager.Recipe.Iterative.CircumstanceStartNote',
              'The first session always starts in this circumstance.'
            )}</span
          >
        {/if}
      {/each}
    </div>
    <FaultLine {faults} id={faultId} sentence={stepSentence} {text} />
  </div>
{/if}

<style>
  .manager-iterative-step-circumstances {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-step-circumstance-list {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2) var(--fab-space-4);
  }

  .manager-iterative-step-circumstance-dot {
    display: inline-block;
    flex: 0 0 auto;
    width: 9px;
    height: 9px;
    margin-inline-end: var(--fab-space-1);
    border-radius: 50%;
    /* The dot is a glyph in its tag's colour, read as ink and filled with it. */
    color: var(--fab-circumstance-dot, var(--fab-text-subtle));
    background: currentColor;
  }
</style>
