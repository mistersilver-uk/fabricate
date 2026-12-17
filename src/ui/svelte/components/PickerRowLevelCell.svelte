<!-- Svelte 5 runes mode -->
<!--
  The level cell of a consume-side `standing` row: an inline `Select` at the 30px `inline` rung and a
  fixed 140px, over the named faction's ordered `levels`, led by the no-level choice, since a level
  is optional. A part of `PickerRow`; the name field stays the row's one flexible item.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `levels` | `[{ id, label }]` | `[]` | The faction's ranks, in order; each `label` already localized. |
  | `level` | string | `''` | The chosen level's `id`; `''` or one `levels` does not hold reads as none. |
  | `name` / `anyLabel` | localized strings | — | The select's accessible name, and the no-level choice's words. |
  | `disabled` | boolean | `false` | The control off. |

  Callbacks:
  - `onChange(level)` — the chosen level's `id`, or `''` for none.
-->
<script>
  import Select from './Select.svelte';

  let { levels = [], level = '', name, anyLabel, disabled = false, onChange = () => {} } = $props();

  const LEVEL_HOOK = { 'data-recipe-option-level': '' };

  const options = $derived([
    { value: '', label: anyLabel },
    ...levels.map((entry) => ({ value: String(entry.id), label: entry.label })),
  ]);
  const held = $derived(options.some((option) => option.value === level) ? level : '');
</script>

<Select
  class="manager-recipe-option-level"
  size="inline"
  value={held}
  {options}
  ariaLabel={name}
  triggerTitle={name}
  triggerProps={LEVEL_HOOK}
  {disabled}
  {onChange}
/>
