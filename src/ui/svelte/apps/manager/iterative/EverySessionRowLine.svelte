<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Field for the description of one every-session effect's header line rather than offered as a vocabulary member -->
<!--
  The header line of one every-session effect: the description players see, at the top of the card
  beside its number and its row controls. Edits apply as they are made through `onUpdate(patch)`, so
  there is no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `entry` | the stored every-session effect | — | `{ id, description? }` |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onUpdate(patch)` | function | no-op | writes `description` |
-->
<script>
  import Field from '../../../components/Field.svelte';

  let { entry, text = (_key, fallback) => fallback, onUpdate = () => {} } = $props();
</script>

<div class="manager-iterative-every-session-line-head">
  <Field as="label">
    <span>{text('FABRICATE.Admin.Manager.Iterative.EverySession.Description', 'Description')}</span>
    <input
      type="text"
      data-iterative-every-session-description={entry.id}
      placeholder={text(
        'FABRICATE.Admin.Manager.Iterative.EverySession.DescriptionPlaceholder',
        'What players see, such as “The piece cools between sessions.”'
      )}
      value={entry.description ?? ''}
      onchange={(event) => onUpdate({ description: event.currentTarget.value })}
    />
  </Field>
</div>

<style>
  .manager-iterative-every-session-line-head {
    flex: 1 1 auto;
    min-width: 0;
  }
</style>
