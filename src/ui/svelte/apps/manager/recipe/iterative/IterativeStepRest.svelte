<!-- Svelte 5 runes mode -->
<!--
  One step's Post-goal Rest: how long its result waits in game time once its goal is met, on the
  shipped duration steppers, then the rest's name and what happens, both shown to players as
  authored. The two words fields sit beside the steppers and drop beneath them when the card is under 720px wide.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `config` | `stepConfigOf` output | required | the step's config, whose `rest` is absent at zero |
  | `stepNumber` | integer or `null` | `null` | the 1-based step a multi-step card names in the group's accessible name |
  | `disabled` | boolean | `false` | every control off |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Callbacks:
  - `onChange(config)` — the whole next config; a rest set to zero drops `rest` with its words.

  Invariants:
  - Called and What happens are disabled while there is no rest, so the words a zero drops are
    never edited unseen, and both fields carry `is-disabled`, so the lost words read as off.
-->
<script>
  import Field from '../../../../components/Field.svelte';
  import { fill } from '../../../../../../utils/fillPlaceholders.js';
  import Kicker from '../../../../components/Kicker.svelte';
  import FaultLine from '../../iterative/FaultLine.svelte';
  import DurationField from '../../../../components/DurationField.svelte';
  import { restOf, withRestText, withRestTime } from './iterativeStepConfig.js';

  let {
    config,
    stepNumber = null,
    disabled = false,
    text = (_key, fallback) => fallback,
    onChange = () => {},
  } = $props();

  const uid = $props.id();
  const faultId = `${uid}-unnamed`;
  const heading = $derived(
    text('FABRICATE.Admin.Manager.Recipe.Iterative.RestHeading', 'Rests after the goal is met')
  );
  const groupName = $derived(
    stepNumber === null
      ? heading
      : fill(
          text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.RestHeadingStep',
            'Step {n} rest after the goal is met'
          ),
          { n: stepNumber }
        )
  );
  const rest = $derived(restOf(config));
  const unnamed = $derived(rest !== null && rest.label === '');
  const wordsOff = $derived(disabled || rest === null);
  const faults = $derived([
    {
      message: text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.RestUnnamed',
        'Name the rest, or players see only “Resting”.'
      ),
      tone: 'warning',
    },
  ]);

  const setText = (key) => (event) =>
    onChange(withRestText(config, key, event.currentTarget.value));
</script>

<div
  class="manager-iterative-step-rest"
  role="group"
  aria-label={groupName}
  data-iterative-step-rest
  data-iterative-step-part="rest"
  data-has-rest={rest ? '' : undefined}
  data-iterative-rest-unnamed={unnamed ? '' : undefined}
>
  <div>
    <Kicker>{heading}</Kicker>
    <p class="manager-muted">
      {text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.RestNote',
        'Once the step succeeds, its result waits this long in game time. Sessions can’t speed it up. Leave at zero for no rest.'
      )}
    </p>
  </div>
  <div class="manager-iterative-step-rest-body">
    <div class="manager-iterative-step-rest-time">
      <DurationField
        value={rest?.time ?? null}
        ariaLabel={text('FABRICATE.Admin.Manager.Recipe.Iterative.RestDuration', 'Rest duration')}
        emptyLabel={text('FABRICATE.Admin.Manager.Recipe.Iterative.RestNone', 'No rest')}
        {disabled}
        onChange={(time) => onChange(withRestTime(config, time))}
      />
    </div>
    <div class="manager-iterative-step-rest-words">
      <Field as="label" class={wordsOff ? 'is-disabled' : ''} data-iterative-rest-label="">
        <span>{text('FABRICATE.Admin.Manager.Recipe.Iterative.RestLabel', 'Called')}</span>
        <input
          type="text"
          value={rest?.label ?? ''}
          placeholder={text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.RestLabelPlaceholder',
            'e.g. Tempering'
          )}
          disabled={wordsOff}
          aria-describedby={unnamed ? faultId : undefined}
          onchange={setText('label')}
        />
      </Field>
      <Field as="label" class={wordsOff ? 'is-disabled' : ''} data-iterative-rest-description="">
        <span
          >{text('FABRICATE.Admin.Manager.Recipe.Iterative.RestDescription', 'What happens')}
          <span class="manager-iterative-step-rest-optional"
            >{text(
              'FABRICATE.Admin.Manager.Recipe.Iterative.RestDescriptionHint',
              '· optional, shown to players'
            )}</span
          ></span
        >
        <input
          type="text"
          value={rest?.description ?? ''}
          placeholder={text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.RestDescriptionPlaceholder',
            'e.g. Quenched, then left to temper.'
          )}
          disabled={wordsOff}
          onchange={setText('description')}
        />
      </Field>
    </div>
  </div>
  {#if unnamed}
    <FaultLine id={faultId} {faults} {text} />
  {/if}
</div>

<style>
  .manager-iterative-step-rest {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  /* The group is a size container so its words can drop beneath the steppers by the card's own width. */
  .manager-iterative-step-rest {
    container: fabricate-step-rest / inline-size;
  }

  /* The five unit columns stay at the prototype's 460px; Called and What happens use the room that
     frees beside them. The field's named group stays a box, a subgrid on the body's rows, so the
     "No rest" reading is the first row and the unit columns and the words share the second, which
     lines their tops up without dissolving the group out of the accessibility tree. */
  .manager-iterative-step-rest-body {
    display: grid;
    grid-template-columns: minmax(0, 460px) minmax(0, 1fr);
    /* Row 1 holds "No rest" and the first label, row 2 the unit columns and the first input, rows 3
       and 4 the second label and input; the last row takes whatever height the unit columns add. */
    grid-template-rows: auto auto auto minmax(0, 1fr);
    column-gap: var(--fab-space-3);
    row-gap: var(--fab-space-2);
    align-items: start;
    min-width: 0;
  }

  .manager-iterative-step-rest-time {
    display: contents;
  }

  .manager-iterative-step-rest-time :global([data-recipe-duration-steppers]) {
    display: grid;
    grid-column: 1;
    grid-row: 1 / span 4;
    grid-template-rows: subgrid;
    min-width: 0;
  }

  .manager-iterative-step-rest-time :global([data-recipe-duration-label]) {
    grid-column: 1;
    grid-row: 1;
  }

  .manager-iterative-step-rest-time :global(.manager-recipe-duration-columns) {
    grid-column: 1;
    grid-row: 2 / span 3;
  }

  /* The words column spans all four rows on the grid's own tracks (subgrid), with each field's wrapper
     dissolved: the first label shares the "No rest" row, so the first input starts exactly where the
     unit columns do. */
  .manager-iterative-step-rest-words {
    display: grid;
    grid-column: 2;
    grid-row: 1 / span 4;
    grid-template-rows: subgrid;
    min-width: 0;
    max-width: 640px;
  }

  .manager-iterative-step-rest-words :global([data-iterative-rest-label]),
  .manager-iterative-step-rest-words :global([data-iterative-rest-description]) {
    display: contents;
  }

  .manager-iterative-step-rest-words :global([data-iterative-rest-description] > span) {
    margin-top: var(--fab-space-2);
  }

  @container fabricate-step-rest (max-width: 720px) {
    .manager-iterative-step-rest-body {
      grid-template-columns: minmax(0, 460px);
      grid-template-rows: none;
    }

    .manager-iterative-step-rest-time :global([data-recipe-duration-steppers]) {
      grid-row: 1 / span 2;
    }

    .manager-iterative-step-rest-time :global(.manager-recipe-duration-columns) {
      grid-row: 2;
    }

    .manager-iterative-step-rest-words {
      grid-column: 1;
      grid-row: 3;
      grid-template-rows: none;
      row-gap: var(--fab-space-2);
    }
  }

  .manager-iterative-step-rest-optional {
    color: var(--fab-text-subtle);
  }
</style>
