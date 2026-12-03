<!-- Svelte 5 runes mode -->
<!--
  A recipe step's Recipe values: one stepper per value the system defines, whose blank reads that
  value's default. Drawn only while the system defines any, and a write names only defined values,
  so a value the library no longer defines is dropped on the next edit rather than written again.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `config` | a normalized `StepIterative` | — | from `stepConfigOf`; read for `values` |
  | `definitions` | `CraftingSystem.iterative.recipeValues` | `[]` | `{ id, label, defaultValue }[]` |
  | `disabled` | boolean | `false` | every stepper off |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Callbacks:
  - `onChange(config)` — the whole next config, `values` omitted when none is set.
-->
<script>
  import Kicker from '../../../../components/Kicker.svelte';
  import Stepper from '../../../../components/Stepper.svelte';
  import { fill } from '../../../../../../utils/fillPlaceholders.js';
  import { arrayOrEmpty, trimString } from '../../../../../../utils/scalars.js';

  let {
    config,
    definitions = [],
    disabled = false,
    text = (_key, fallback) => fallback,
    onChange = () => {},
  } = $props();

  const defined = $derived(
    arrayOrEmpty(definitions).filter((entry) => typeof entry?.id === 'string' && entry.id !== '')
  );
  const set = $derived(
    Object.fromEntries(
      arrayOrEmpty(config?.values).map((entry) => [entry?.recipeValueId, entry?.value])
    )
  );
  const nameOf = (entry) => trimString(entry.label) || entry.id;

  function write(id, value) {
    const next = { ...set, [id]: value };
    const values = defined
      .filter((entry) => next[entry.id] != null)
      .map((entry) => ({ recipeValueId: entry.id, value: next[entry.id] }));
    const { values: _dropped, ...rest } = config;
    onChange(values.length > 0 ? { ...rest, values } : rest);
  }
</script>

{#if defined.length > 0}
  <div
    class="manager-iterative-step-values"
    data-iterative-step-values
    data-iterative-step-part="values"
  >
    <div>
      <Kicker
        >{text('FABRICATE.Admin.Manager.Recipe.Iterative.ValuesHeading', 'Recipe values')}</Kicker
      >
      <p class="manager-muted">
        {text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.ValuesHint',
          'What this step sets each value to. Leave one blank to use its default.'
        )}
      </p>
    </div>
    {#each defined as entry (entry.id)}
      <div class="manager-iterative-step-value" data-recipe-value={entry.id}>
        <span class="manager-iterative-step-value-name">{nameOf(entry)}</span>
        <code class="manager-iterative-step-value-token">@recipe.{entry.id}</code>
        <Stepper
          value={set[entry.id] ?? null}
          allowUnset
          {disabled}
          placeholder={fill(
            text('FABRICATE.Admin.Manager.Recipe.Iterative.ValueDefault', 'Default {n}'),
            { n: entry.defaultValue ?? 0 }
          )}
          ariaLabel={fill(
            text('FABRICATE.Admin.Manager.Recipe.Iterative.ValueLabel', '{name} in this step'),
            { name: nameOf(entry) }
          )}
          decrementLabel={fill(
            text('FABRICATE.Admin.Manager.Recipe.Iterative.ValueDecrement', 'Lower {name}'),
            { name: nameOf(entry) }
          )}
          incrementLabel={fill(
            text('FABRICATE.Admin.Manager.Recipe.Iterative.ValueIncrement', 'Raise {name}'),
            { name: nameOf(entry) }
          )}
          inputProps={{ 'data-iterative-step-value': entry.id }}
          onChange={(value) => write(entry.id, value)}
        />
      </div>
    {/each}
  </div>
{/if}

<style>
  .manager-iterative-step-values {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-step-value {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-3);
  }

  .manager-iterative-step-value-name {
    min-width: 8rem;
    font-size: 0.78rem;
  }

  .manager-iterative-step-value-token {
    color: var(--fab-text-subtle);
    font-family: var(--fab-font-mono);
    font-size: 0.66rem;
  }
</style>
