<!-- Svelte 5 runes mode -->
<!--
  One step's Post-goal Rest: how long its result waits in game time once its goal is met, on the
  shipped duration steppers, then the rest's name and what happens, both shown to players as
  authored.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `config` | `stepConfigOf` output | required | the step's config, whose `rest` is absent at zero |
  | `disabled` | boolean | `false` | every control off |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Callbacks:
  - `onChange(config)` — the whole next config; a rest set to zero drops `rest` with its words.

  Invariants:
  - Called and What happens are disabled while there is no rest, so the words a zero drops are
    never edited unseen.
-->
<script>
  import Field from '../../../../components/Field.svelte';
  import Kicker from '../../../../components/Kicker.svelte';
  import FaultLine from '../../iterative/FaultLine.svelte';
  import RecipeDurationSteppers from '../RecipeDurationSteppers.svelte';
  import { restOf, withRestText, withRestTime } from './iterativeStepConfig.js';

  let {
    config,
    disabled = false,
    text = (_key, fallback) => fallback,
    onChange = () => {},
  } = $props();

  const uid = $props.id();
  const faultId = `${uid}-unnamed`;
  const heading = $derived(
    text('FABRICATE.Admin.Manager.Recipe.Iterative.RestHeading', 'Rests after the goal is met')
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
  aria-label={heading}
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
  <RecipeDurationSteppers
    timeRequirement={rest?.time ?? null}
    emptyLabel={text('FABRICATE.Admin.Manager.Recipe.Iterative.RestNone', 'No rest')}
    {disabled}
    onChange={(time) => onChange(withRestTime(config, time))}
  />
  <div class="manager-iterative-step-rest-words">
    <Field as="label" data-iterative-rest-label="">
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
    <Field as="label" data-iterative-rest-description="">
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

  .manager-iterative-step-rest-words {
    display: grid;
    grid-template-columns: minmax(0, 180px) minmax(0, 1fr);
    gap: var(--fab-space-2);
    max-width: 640px;
  }

  .manager-iterative-step-rest-optional {
    color: var(--fab-text-subtle);
  }
</style>
