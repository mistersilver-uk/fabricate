<!-- Svelte 5 runes mode -->
<!--
  The body of one open Status row: the description players see while it is active and its maximum
  stacks, on one line, then its usage line. The name is the row's header line
  (`WorkpieceStatusRowLine`). Edits apply as they are made, so every control writes through
  `onUpdate(patch)` and there is no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `status` | `{ id, label, description?, maxStacks }` | — | the persisted Status |
  | `applied` | number | `0` | how many actions apply the status, drawn as its usage line |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onUpdate(patch)` | function | no-op | writes `description` or `maxStacks` |
-->
<script>
  import Field from '../../../components/Field.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import { interpolate } from '../checks/checksCopy.js';

  let { status, applied = 0, text = (_key, fallback) => fallback, onUpdate = () => {} } = $props();

  const stacks = $derived(
    stepperLabels(text('FABRICATE.Admin.Manager.Iterative.StatusStacks', 'Max stacks'))
  );
  const usage = $derived(
    applied === 0
      ? text('FABRICATE.Admin.Manager.Iterative.StatusUsageNone', 'Not applied by any action yet')
      : applied === 1
        ? text('FABRICATE.Admin.Manager.Iterative.StatusUsageOne', 'Applied by 1 action')
        : interpolate(
            text('FABRICATE.Admin.Manager.Iterative.StatusUsage', 'Applied by {count} actions'),
            { count: applied }
          )
  );
</script>

<div class="manager-iterative-status-body" data-iterative-status-body={status.id}>
  <div class="manager-iterative-status-fields">
    <Field as="label" class="manager-iterative-status-description">
      <span>{text('FABRICATE.Admin.Manager.Iterative.StatusDescription', 'Description')}</span>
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
      <div class="manager-iterative-status-stacks">
        <Stepper
          fill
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

  <p class="manager-iterative-status-usage" data-iterative-status-usage>{usage}</p>
</div>

<style>
  .manager-iterative-status-body {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  /* The description takes the line and the stepper keeps its own width beside it. */
  .manager-iterative-status-fields {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .manager-iterative-status-fields > :global(.manager-iterative-status-description) {
    flex: 1 1 16rem;
    min-width: 0;
  }

  /* The stepper fills a fixed slot, so it is as tall as the description input beside it. */
  .manager-iterative-status-stacks {
    width: 9rem;
  }

  .manager-iterative-status-usage {
    margin: 0;
    color: var(--fab-text-subtle);
    font-size: 0.66rem;
  }
</style>
