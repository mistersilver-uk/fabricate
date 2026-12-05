<!-- Svelte 5 runes mode -->
<!--
  The crafting check's Name card: the optional Check Name that copy reads as "Rolls the {name}".

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | the routed check draft | `null` | read for `name` |
  | `text` | the editor's localizer | — | `(key, fallback)` |

  Callbacks:
  - `onChange(next)` — the whole draft through `withCheckName`: `name` as typed, or no key once blank.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import {
    CHECK_NAME_MAX_LENGTH,
    withCheckName,
  } from '../../../../../systems/normalize/checkName.js';

  let { value = null, text = (_key, fallback) => fallback, onChange = () => {} } = $props();

  const uid = $props.id();
  const labelId = `${uid}-label`;
  const hintId = `${uid}-hint`;
</script>

<InspectorCard flush class="manager-checks-card" data-check-name-card="">
  <div class="manager-checks-card-head">
    <div>
      <h3 class="manager-checks-card-title">
        {text('FABRICATE.Admin.Manager.Checks.Crafting.NameTitle', 'Name')}
      </h3>
      <span id={labelId} class="visually-hidden">
        {text('FABRICATE.Admin.Manager.Checks.Crafting.NameLabel', 'Check name')}
      </span>
      <p class="manager-checks-card-description" id={hintId}>
        {text(
          'FABRICATE.Admin.Manager.Checks.Crafting.NameHint',
          'Optional, up to 60 characters. End it with a noun, like “Smithing check”, so actions read “Rolls the Smithing check”.'
        )}
      </p>
    </div>
  </div>
  <div class="manager-checks-card-body">
    <Field as="div">
      <input
        type="text"
        data-check-name=""
        aria-labelledby={labelId}
        aria-describedby={hintId}
        maxlength={CHECK_NAME_MAX_LENGTH}
        value={value?.name ?? ''}
        oninput={(event) => onChange(withCheckName(value, event.currentTarget.value))}
      />
    </Field>
  </div>
</InspectorCard>
