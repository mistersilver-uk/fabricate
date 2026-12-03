<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Kicker, Chip, Button and StartRuleRows for one ingredient row's Starting counters in an iterative recipe rather than offered as a vocabulary member -->
<!--
  The Starting counters line beneath one ingredient row of an iterative recipe: the component's
  rules it uses, or the recipe's own override with its rule rows. Only a component option draws it.
  Each edit hands the whole next option to `onChange(option)`, so it is staged with the recipe.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `option` | the ingredient option | — | `{ match, startingCounterRules? }` |
  | `context` | `ingredientStartRulesContext(...)` | — | counters, component rules, recipe values, tracked counters, component ids, `openComponent` |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onChange(option)` | function | no-op | the option with its override set or deleted |

  Invariants:
  - "Use the component’s rules" deletes `startingCounterRules`; it never leaves `[]`, which would
    override with no rules.
  - Overriding starts from a copy of the component's rules.
-->
<script>
  import Button from '../../../../components/Button.svelte';
  import Chip from '../../../../components/Chip.svelte';
  import Kicker from '../../../../components/Kicker.svelte';
  import { cloneJson } from '../../../../../../utils/scalars.js';
  import StartRuleRows from '../../component/StartRuleRows.svelte';
  import { addedStartRule, startRuleClause } from '../../component/startRuleEdits.js';

  let { option, context, text = (_key, fallback) => fallback, onChange = () => {} } = $props();

  const componentId = $derived(
    option?.match?.type === 'component' ? option.match.componentId || '' : ''
  );
  const own = $derived(
    context.componentRules.find((entry) => entry?.componentId === componentId)?.rules
  );
  const componentRules = $derived(Array.isArray(own) ? own : []);
  const overriding = $derived(option?.startingCounterRules != null);
  const override = $derived(
    Array.isArray(option?.startingCounterRules) ? option.startingCounterRules : []
  );
  const source = $derived(overriding ? 'recipe' : componentRules.length > 0 ? 'component' : 'none');
  const canOpen = $derived(
    typeof context.openComponent === 'function' && context.componentIds.has(componentId)
  );

  const setOverride = (rules) => onChange({ ...option, startingCounterRules: rules });

  function useComponentRules() {
    const { startingCounterRules: _dropped, ...rest } = option;
    onChange(rest);
  }

  function addRule() {
    const next = addedStartRule(override, context.counters);
    if (next) setOverride(next);
  }
</script>

{#if componentId}
  <div class="manager-ingredient-start-rules" data-iterative-start-rules={source}>
    <Kicker>{text('FABRICATE.Admin.Manager.Recipe.StartRules.Kicker', 'Starting counters')}</Kicker>
    {#if overriding}
      <Chip tone="info" icon="fas fa-pen"
        >{text('FABRICATE.Admin.Manager.Recipe.StartRules.SetHere', 'Set for this recipe')}</Chip
      >
      {#if override.length === 0}
        <p class="manager-muted" data-iterative-start-rules-empty="">
          {text('FABRICATE.Admin.Manager.Recipe.StartRules.NoChange', 'No change')}
        </p>
      {:else}
        <StartRuleRows
          rules={override}
          counters={context.counters}
          tracked={context.tracked}
          recipeValues={context.recipeValues}
          {text}
          onChange={setOverride}
        />
      {/if}
      <div class="manager-ingredient-start-rules-actions">
        <Button
          role="dashed"
          size="28"
          icon="fas fa-plus"
          disabled={context.counters.length === 0}
          data-start-rule-add=""
          onclick={addRule}
        >
          {text('FABRICATE.Admin.Manager.Recipe.StartRules.Add', 'Counter rule')}
        </Button>
        <Button size="28" data-start-rules-inherit="" onclick={useComponentRules}>
          {text(
            'FABRICATE.Admin.Manager.Recipe.StartRules.UseComponent',
            'Use the component’s rules'
          )}
        </Button>
      </div>
    {:else}
      <p class="manager-ingredient-start-rules-line">
        {#if componentRules.length === 0}
          <span>{text('FABRICATE.Admin.Manager.Recipe.StartRules.NoChange', 'No change')}</span>
          <span class="manager-muted"
            >{text(
              'FABRICATE.Admin.Manager.Recipe.StartRules.NoRules',
              'the component has no counter rules'
            )}</span
          >
        {:else}
          {#each componentRules as rule, index (rule.id ?? index)}
            {#if index > 0}<span aria-hidden="true"> · </span>{/if}
            <span>{startRuleClause(rule, context.counters, text)}</span>
            {#if !context.tracked.has(rule.counterId)}
              <span class="manager-muted" data-start-rule-untracked=""
                >{text(
                  'FABRICATE.Admin.Manager.Recipe.StartRules.Untracked',
                  '(not tracked here)'
                )}</span
              >
            {/if}
          {/each}
          <span class="manager-muted"
            >{text(
              'FABRICATE.Admin.Manager.Recipe.StartRules.FromComponent',
              'from the component’s rules'
            )}</span
          >
        {/if}
      </p>
      <div class="manager-ingredient-start-rules-actions">
        <Button
          size="28"
          data-start-rules-override=""
          onclick={() => setOverride(cloneJson(componentRules))}
        >
          {text('FABRICATE.Admin.Manager.Recipe.StartRules.Override', 'Override for this recipe')}
        </Button>
      </div>
    {/if}
    {#if canOpen}
      <Button
        role="ghost"
        size="28"
        icon="fas fa-arrow-up-right-from-square"
        data-start-rules-open=""
        onclick={() => context.openComponent(componentId)}
      >
        {text('FABRICATE.Admin.Manager.Recipe.StartRules.Open', 'Component rules')}
      </Button>
    {/if}
  </div>
{/if}

<style>
  .manager-ingredient-start-rules {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
    padding: var(--fab-space-2) 0 var(--fab-space-1) var(--fab-space-6);
  }

  .manager-ingredient-start-rules > :global(.manager-start-rule-rows),
  .manager-ingredient-start-rules-line {
    flex: 1 0 100%;
    margin: 0;
  }

  .manager-ingredient-start-rules-line {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
    font-size: 0.72rem;
  }

  .manager-ingredient-start-rules-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
  }
</style>
