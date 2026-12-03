<!-- Svelte 5 runes mode -->
<!--
  A recipe step's Recipe values: one stepper per value the system defines, whose blank reads that
  value's default, then each value the step sets that no definition names, with a Remove. Drawn only
  while either list holds one. A stepper write names only defined values, so an orphan is also
  dropped by the next edit rather than written again.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `config` | a normalized `StepIterative` | — | from `stepConfigOf`; read for `values` |
  | `definitions` | `CraftingSystem.iterative.recipeValues` | `[]` | `{ id, label, defaultValue }[]` |
  | `disabled` | boolean | `false` | every stepper off |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Callbacks:
  - `onChange(config)` — the whole next config, `values` omitted when none is set. After an orphan's
    Remove, focus moves to the next orphan's Remove, else the previous one's, else the first
    stepper, else the block's first control, else the step card once the block is gone.
-->
<script>
  import { tick } from 'svelte';

  import IconButton from '../../../../components/IconButton.svelte';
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
  const orphans = $derived(
    arrayOrEmpty(config?.values)
      .map((entry) => entry?.recipeValueId)
      .filter((id) => !defined.some((entry) => entry.id === id))
  );
  const nameOf = (entry) => trimString(entry.label) || entry.id;
  const defaultOf = (entry) => (Number.isFinite(entry.defaultValue) ? entry.defaultValue : null);
  const labelOf = (entry) =>
    defaultOf(entry) === null
      ? fill(text('FABRICATE.Admin.Manager.Recipe.Iterative.ValueLabel', '{name} in this step'), {
          name: nameOf(entry),
        })
      : fill(
          text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.ValueLabelDefault',
            '{name} in this step, default {n}'
          ),
          { name: nameOf(entry), n: defaultOf(entry) }
        );

  let host = $state(null);

  async function removeOrphan(id, index) {
    const card = host?.closest('[data-iterative-step-config]') ?? null;
    const values = arrayOrEmpty(config?.values).filter((entry) => entry?.recipeValueId !== id);
    const { values: _dropped, ...rest } = config;
    onChange(values.length > 0 ? { ...rest, values } : rest);
    await tick();
    const block = host?.isConnected ? host : null;
    const removes = [...(block?.querySelectorAll('[data-iterative-step-value-remove]') ?? [])];
    const target =
      removes[index] ??
      removes[index - 1] ??
      block?.querySelector('[data-iterative-step-value]') ??
      block?.querySelector('button, input') ??
      card;
    target?.focus();
  }

  function write(id, value) {
    const next = { ...set, [id]: value };
    const values = defined
      .filter((entry) => next[entry.id] != null)
      .map((entry) => ({ recipeValueId: entry.id, value: next[entry.id] }));
    const { values: _dropped, ...rest } = config;
    onChange(values.length > 0 ? { ...rest, values } : rest);
  }
</script>

{#if defined.length > 0 || orphans.length > 0}
  <div
    bind:this={host}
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
        {#if defaultOf(entry) !== null}
          <span class="manager-iterative-step-value-default" data-iterative-step-value-default
            >{fill(text('FABRICATE.Admin.Manager.Recipe.Iterative.ValueDefault', 'Default {n}'), {
              n: defaultOf(entry),
            })}</span
          >
        {/if}
        <Stepper
          value={set[entry.id] ?? null}
          allowUnset
          {disabled}
          placeholder={defaultOf(entry) === null ? '' : String(defaultOf(entry))}
          ariaLabel={labelOf(entry)}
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
    {#each orphans as id, index (id)}
      <div class="manager-iterative-step-value" data-iterative-step-value-orphan={id}>
        <code class="manager-iterative-step-value-token">@recipe.{id}</code>
        <span class="manager-iterative-step-value-default"
          >{text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.ValueOrphan',
            'No recipe value has this id any more.'
          )}</span
        >
        <IconButton
          icon="fas fa-trash"
          role="ghost-danger"
          size="24"
          {disabled}
          ariaLabel={fill(
            text(
              'FABRICATE.Admin.Manager.Recipe.Iterative.ValueOrphanRemoveLabel',
              'Remove @recipe.{id}'
            ),
            { id }
          )}
          data-iterative-step-value-remove=""
          onclick={() => removeOrphan(id, index)}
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

  .manager-iterative-step-value-default {
    color: var(--fab-text-muted);
    font-size: 0.66rem;
  }

  .manager-iterative-step-value-token {
    color: var(--fab-text-subtle);
    font-family: var(--fab-font-mono);
    font-size: 0.66rem;
  }
</style>
