<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of InspectorCard, Chip, EmptyState, Button, Kicker and StatBox for the component editor's Starting counters card rather than offered as a vocabulary member -->
<!--
  The component editor's Starting counters card: in an iterative system, this component's Starting
  Counter Rules and where the system's recipes name it. The rules are library data, so each edit is
  written at once through the iterative route rather than staged in the component draft.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `iterative` | the `iterativeRouteModel` instance \| `null` | `null` | the library, the recipes and `setComponentRules` |
  | `component` | the edited component | `null` | its `id` keys the rules |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Invariants:
  - Nothing is drawn outside an iterative system or for a library newer than this build.
  - Adding a rule moves focus to its amount.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import Chip from '../../../components/Chip.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import StatBox from '../../../components/StatBox.svelte';
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';
  import FaultLine from '../iterative/FaultLine.svelte';
  import StartRuleRows from './StartRuleRows.svelte';
  import { addedStartRule, labelled, startRuleUses } from './startRuleEdits.js';

  let { iterative = null, component = null, text = (_key, fallback) => fallback } = $props();

  const shown = $derived(
    Boolean(iterative && component?.id) &&
      iterative.system?.resolutionMode === 'iterative' &&
      !iterative.unsupported
  );
  const held = $derived(
    arrayOrEmpty(iterative?.library?.componentRules).find(
      (entry) => entry?.componentId === component?.id
    )?.rules
  );
  const unreadable = $derived(held != null && !Array.isArray(held));
  const rules = $derived(Array.isArray(held) ? held : []);
  const counters = $derived(labelled(iterative?.counters));
  const recipeValues = $derived(labelled(iterative?.recipeValues));
  const uses = $derived(shown ? startRuleUses(iterative.recipes, component.id) : null);
  const tiles = $derived([
    {
      id: 'recipes',
      value: uses?.recipes,
      label: text('FABRICATE.Admin.Manager.Component.StartRules.UsesRecipes', 'Recipes'),
    },
    {
      id: 'options',
      value: uses?.options,
      label: text('FABRICATE.Admin.Manager.Component.StartRules.UsesIngredients', 'Ingredients'),
    },
    {
      id: 'component',
      value: uses?.componentRules,
      label: text('FABRICATE.Admin.Manager.Component.StartRules.UsesOwn', 'Use these rules'),
    },
    {
      id: 'override',
      value: uses?.overrides,
      label: text('FABRICATE.Admin.Manager.Component.StartRules.UsesOverride', 'Set their own'),
    },
  ]);

  let body = $state(null);

  const write = (next) => iterative.setComponentRules(component.id, next);

  async function add() {
    const next = addedStartRule(rules, counters);
    if (!next || !(await write(next))) return;
    await tick();
    const id = next.at(-1).id;
    body?.querySelector(`[data-start-rule="${id}"] [data-iterative-amount]`)?.focus();
  }
</script>

{#if shown}
  <InspectorCard data-component-edit-section="starting-counters">
    {#snippet title()}{text(
        'FABRICATE.Admin.Manager.Component.StartRules.Title',
        'Starting counters'
      )}{/snippet}
    {#snippet trailing()}
      <Chip tone="info" icon="fas fa-arrows-rotate"
        >{text('FABRICATE.Admin.Manager.Component.StartRules.Iterative', 'Iterative')}</Chip
      >
    {/snippet}
    {#snippet note()}{text(
        'FABRICATE.Admin.Manager.Component.StartRules.Note',
        'How this component changes a recipe step’s starting counters. A recipe can override this. Changes save at once.'
      )}{/snippet}
    <div class="manager-start-rules" bind:this={body}>
      {#if unreadable}
        <FaultLine faults={[{ code: 'iterativeInvalidStartRule' }]} {text} />
      {/if}
      {#if rules.length === 0}
        <EmptyState
          inline
          hint={text(
            'FABRICATE.Admin.Manager.Component.StartRules.Empty',
            'No counter rules. Steps that take this component start at their own values.'
          )}
          data-start-rules-empty=""
        />
      {:else}
        <StartRuleRows {rules} {counters} {recipeValues} {text} onChange={write} />
      {/if}
      <Button
        role="dashed"
        fullWidth
        icon="fas fa-plus"
        disabled={counters.length === 0}
        data-start-rule-add=""
        onclick={add}
      >
        {text('FABRICATE.Admin.Manager.Component.StartRules.Add', 'Counter rule')}
      </Button>

      <Kicker
        >{text('FABRICATE.Admin.Manager.Component.StartRules.Uses', 'Where it is used')}</Kicker
      >
      {#if uses.recipes > 0}
        <div class="manager-start-rule-uses" data-start-rule-uses="">
          {#each tiles as tile (tile.id)}
            <StatBox value={String(tile.value)} label={tile.label} data-start-rule-use={tile.id} />
          {/each}
        </div>
      {:else}
        <p class="manager-muted" data-start-rule-uses-none="">
          {text(
            'FABRICATE.Admin.Manager.Component.StartRules.UsesNone',
            'No recipe in this system uses it yet.'
          )}
        </p>
      {/if}
      <p class="manager-muted manager-start-rules-footer">
        {text(
          'FABRICATE.Admin.Manager.Component.StartRules.Footer',
          'An amount is a number, dice, or character data such as @abilities.str.mod. Dice roll once, when the step starts.'
        )}
      </p>
    </div>
  </InspectorCard>
{/if}

<style>
  .manager-start-rules {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .manager-start-rule-uses {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--fab-space-2);
  }

  .manager-start-rules-footer {
    margin: 0;
    font-size: 0.68rem;
  }
</style>
