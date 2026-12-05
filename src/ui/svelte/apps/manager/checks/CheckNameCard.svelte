<!-- Svelte 5 runes mode -->
<!--
  The crafting check's Name card: the optional Check Name that copy reads as "Rolls the {name}".

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | the routed check draft | `null` | read for `name` |
  | `text` | the editor's localizer | — | `(key, fallback)` |

  Callbacks:
  - `onChange(next)` — the whole draft, with `name` as typed, or without the key once it is blank.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import { CHECK_NAME_MAX_LENGTH } from '../../../../../systems/normalize/checkName.js';

  let { value = null, text = (_key, fallback) => fallback, onChange = () => {} } = $props();

  const title = $derived(text('FABRICATE.Admin.Manager.Checks.Crafting.NameTitle', 'Name'));

  function setName(event) {
    const { name: _previous, ...rest } = value ?? {};
    const next = event.currentTarget.value;
    onChange(next.trim() ? { ...rest, name: next } : rest);
  }
</script>

<InspectorCard flush class="manager-checks-card" data-check-name-card="">
  <div class="manager-checks-card-head">
    <div>
      <h3 class="manager-checks-card-title">{title}</h3>
      <p class="manager-checks-card-description">
        {text(
          'FABRICATE.Admin.Manager.Checks.Crafting.NameHint',
          'Optional. Include its noun, as in “Smithing check”, because actions read “Rolls the Smithing check”.'
        )}
      </p>
    </div>
  </div>
  <div class="manager-checks-card-body">
    <Field as="div">
      <input
        type="text"
        data-check-name=""
        aria-label={title}
        maxlength={CHECK_NAME_MAX_LENGTH}
        value={value?.name ?? ''}
        oninput={setName}
      />
    </Field>
  </div>
</InspectorCard>
