<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Kicker, Chip, Button, EmptyState and StartRuleRows for one ingredient row's Starting counters in an iterative recipe rather than offered as a vocabulary member -->
<!--
  The Starting counters line beneath one ingredient row of an iterative recipe: the component's
  rules it uses, or the recipe's own override with its rule rows. Only a component option draws it.
  Each edit hands the whole next option to `onChange(option)`, so it is staged with the recipe.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `option` | the ingredient option | — | `{ match, startingCounterRules? }` |
  | `context` | `ingredientStartRulesContext(...)` | — | counters, component rules, recipe values, tracked counters, components by id, the two openers |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onChange(option)` | function | no-op | the option with its override set or deleted |

  Invariants:
  - "Use the component’s rules" deletes `startingCounterRules`; it never leaves `[]`, which would
    override with no rules.
  - Overriding starts from a copy of the component's rules, and a new rule names a tracked counter.
  - Focus follows each action: Override to the first rule's amount, else Add; "Use the component’s
    rules" to Override; Add to the new rule's amount; removing the last rule to Add.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../../components/Button.svelte';
  import Chip from '../../../../components/Chip.svelte';
  import EmptyState from '../../../../components/EmptyState.svelte';
  import Kicker from '../../../../components/Kicker.svelte';
  import { cloneJson } from '../../../../../../utils/scalars.js';
  import StartRuleRows from '../../component/StartRuleRows.svelte';
  import { addedStartRule, startRuleClause } from '../../component/startRuleEdits.js';
  import { interpolate } from '../../checks/checksCopy.js';
  import FaultLine from '../../iterative/FaultLine.svelte';
  import { iterativeIssueSentence } from '../../iterative/iterativeFaultCopy.js';

  let { option, context, text = (_key, fallback) => fallback, onChange = () => {} } = $props();

  const componentId = $derived(
    option?.match?.type === 'component' ? option.match.componentId || '' : ''
  );
  const own = $derived(
    context.componentRules.find((entry) => entry?.componentId === componentId)?.rules
  );
  const componentRules = $derived(Array.isArray(own) ? own : []);
  const overriding = $derived(option?.startingCounterRules != null);
  const unreadable = $derived(overriding && !Array.isArray(option.startingCounterRules));
  const override = $derived(
    Array.isArray(option?.startingCounterRules) ? option.startingCounterRules : []
  );
  const source = $derived.by(() => {
    if (overriding) return 'recipe';
    return componentRules.length > 0 ? 'component' : 'none';
  });
  const canOpen = $derived(
    typeof context.openComponent === 'function' && context.componentIds.has(componentId)
  );
  const named = (key, fallback) =>
    interpolate(text(key, fallback), {
      component: context.names.get(componentId) || componentId,
    });

  // A literal, because the template trims the spaces around a bare separator.
  const SEPARATOR = ' · ';
  let root = $state(null);

  /** Moves focus to the first of `selectors` the line draws once the option comes back. */
  async function focusFirst(...selectors) {
    await tick();
    await tick();
    for (const selector of selectors) {
      const control = root?.querySelector(selector);
      if (control) return control.focus();
    }
  }

  const setOverride = (rules) => onChange({ ...option, startingCounterRules: rules });

  function overrideHere() {
    setOverride(cloneJson(componentRules));
    focusFirst(
      '[data-start-rule] [data-iterative-amount]',
      '[data-start-rule-add]:not(:disabled)',
      '[data-start-rules-open-counters]'
    );
  }

  function useComponentRules() {
    const { startingCounterRules: _dropped, ...rest } = option;
    onChange(rest);
    focusFirst('[data-start-rules-override]');
  }

  function addRule() {
    const next = addedStartRule(override, context.counters, context.tracked);
    if (!next) return;
    setOverride(next);
    focusFirst(`[data-start-rule="${next.at(-1).id}"] [data-iterative-amount]`);
  }
</script>

{#if componentId}
  <div class="manager-ingredient-start-rules" data-iterative-start-rules={source} bind:this={root}>
    <div class="manager-ingredient-start-rules-head">
      <Kicker
        >{text('FABRICATE.Admin.Manager.Recipe.StartRules.Kicker', 'Starting counters')}</Kicker
      >
      {#if overriding}
        <Chip tone="accent" icon="fas fa-pen"
          >{text('FABRICATE.Admin.Manager.Recipe.StartRules.SetHere', 'Set for this recipe')}</Chip
        >
      {:else}
        <p class="manager-ingredient-start-rules-line">
          {#if componentRules.length === 0}
            <span class="manager-ingredient-start-rules-clause"
              >{text('FABRICATE.Admin.Manager.Recipe.StartRules.NoChange', 'No change')}</span
            ><span aria-hidden="true">{SEPARATOR}</span><span class="visually-hidden">,</span>
            <span class="manager-ingredient-start-rules-source"
              >{text(
                'FABRICATE.Admin.Manager.Recipe.StartRules.NoRules',
                'the component has no counter rules'
              )}</span
            >
          {:else}
            {#each componentRules as rule, index (rule.id ?? index)}
              {#if index > 0}<span aria-hidden="true">{SEPARATOR}</span><span
                  class="visually-hidden">,</span
                >{/if}
              <span class="manager-ingredient-start-rules-clause"
                >{startRuleClause(rule, context.counters, text)}</span
              >
              {#if !context.tracked.has(rule.counterId)}
                <span class="manager-ingredient-start-rules-source" data-start-rule-untracked=""
                  >{text(
                    'FABRICATE.Admin.Manager.Recipe.StartRules.Untracked',
                    '(not tracked here)'
                  )}</span
                >
              {/if}
            {/each}
            <span class="manager-ingredient-start-rules-source"
              >{text(
                'FABRICATE.Admin.Manager.Recipe.StartRules.FromComponent',
                'from the component’s rules'
              )}</span
            >
          {/if}
        </p>
      {/if}
      <span class="manager-ingredient-start-rules-spacer"></span>
      {#if overriding}
        <Button
          size="24"
          class="manager-ingredient-start-rules-button"
          icon="fas fa-rotate-left"
          ariaLabel={named(
            'FABRICATE.Admin.Manager.Recipe.StartRules.UseComponentNamed',
            'Use {component}’s own rules'
          )}
          data-start-rules-inherit=""
          onclick={useComponentRules}
        >
          {text(
            'FABRICATE.Admin.Manager.Recipe.StartRules.UseComponent',
            'Use the component’s rules'
          )}
        </Button>
      {:else}
        <Button
          size="24"
          class="manager-ingredient-start-rules-button"
          icon="fas fa-pen"
          ariaLabel={named(
            'FABRICATE.Admin.Manager.Recipe.StartRules.OverrideNamed',
            'Override {component}’s starting counters for this recipe'
          )}
          data-start-rules-override=""
          onclick={overrideHere}
        >
          {text('FABRICATE.Admin.Manager.Recipe.StartRules.Override', 'Override for this recipe')}
        </Button>
      {/if}
      {#if canOpen}
        <Button
          size="24"
          class="manager-ingredient-start-rules-button"
          icon="fas fa-cubes"
          ariaLabel={named(
            'FABRICATE.Admin.Manager.Recipe.StartRules.OpenNamed',
            'Open {component}’s rules'
          )}
          data-start-rules-open=""
          onclick={() => context.openComponent(componentId)}
        >
          {text('FABRICATE.Admin.Manager.Recipe.StartRules.Open', 'Component rules')}
        </Button>
      {/if}
    </div>
    {#if overriding}
      {#if unreadable}
        <FaultLine
          faults={[{ code: 'iterativeInvalidStartRule' }]}
          sentence={(fault) => iterativeIssueSentence(fault, text) || undefined}
          {text}
        />
      {:else if context.counters.length === 0}
        <EmptyState
          inline
          hint={text(
            'FABRICATE.Admin.Manager.Component.StartRules.NoCounters',
            'This system has no counters yet.'
          )}
          data-start-rules-no-counters=""
        >
          <Button size="28" data-start-rules-open-counters="" onclick={context.openCounters}>
            {text('FABRICATE.Admin.Manager.Component.StartRules.OpenCounters', 'Open counters')}
          </Button>
        </EmptyState>
      {:else if override.length === 0}
        <p class="manager-ingredient-start-rules-line" data-iterative-start-rules-empty="">
          <span class="manager-ingredient-start-rules-clause"
            >{text('FABRICATE.Admin.Manager.Recipe.StartRules.NoChange', 'No change')}</span
          >
          {#if componentRules.length > 0}
            <span class="manager-ingredient-start-rules-source"
              >{text(
                'FABRICATE.Admin.Manager.Recipe.StartRules.NotUsed',
                'the component’s rules are not used here'
              )}</span
            >
          {/if}
        </p>
      {:else}
        <StartRuleRows
          rules={override}
          counters={context.counters}
          tracked={context.tracked}
          recipeValues={context.recipeValues}
          boxed
          {text}
          onChange={setOverride}
          focusFallback={() => focusFirst('[data-start-rule-add]')}
        />
      {/if}
      <div class="manager-ingredient-start-rules-actions">
        <Button
          role="dashed"
          size="28"
          icon="fas fa-plus"
          disabled={context.counters.length === 0}
          ariaLabel={named(
            'FABRICATE.Admin.Manager.Recipe.StartRules.AddNamed',
            'Add a counter rule for {component}'
          )}
          data-start-rule-add=""
          onclick={addRule}
        >
          {text('FABRICATE.Admin.Manager.Recipe.StartRules.Add', 'Counter rule')}
        </Button>
      </div>
    {/if}
  </div>
{/if}

<style>
  /* The strip lives inside the ingredient row's own card, on its own line under a hairline, indented
     to start beneath the kind select (the lead plate and its gap). Type is the prototype's: an 8px
     kicker, the clause in mono, the source smaller and subtle. */
  .manager-ingredient-start-rules {
    display: flex;
    flex: 1 0 100%;
    flex-direction: column;
    gap: var(--fab-space-chip);
    min-width: 0;
    padding: var(--fab-space-1) 0 var(--fab-space-2xs);
    border-top: 1px solid var(--fab-border);
  }

  .manager-ingredient-start-rules-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-ingredient-start-rules-spacer {
    flex: 1 1 0;
  }

  .manager-ingredient-start-rules-line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--fab-space-1);
    margin: 0;
    min-width: 0;
  }

  .manager-ingredient-start-rules-clause {
    color: var(--fab-text-secondary);
    font-family: var(--fab-font-mono);
    font-size: 0.66rem;
    font-weight: 500;
  }

  .manager-ingredient-start-rules-source {
    color: var(--fab-text-subtle);
    font-size: 0.625rem;
  }

  .manager-ingredient-start-rules > :global(.manager-start-rule-rows) {
    flex: 1 0 100%;
    margin: 0;
  }

  .manager-ingredient-start-rules-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
  }
</style>
