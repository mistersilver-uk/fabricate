<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of InspectorCard, Chip, Notice, EmptyState, Button, Kicker and StatBox for the component editor's Starting counters card rather than offered as a vocabulary member -->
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
  - Adding a rule moves focus to its amount, and removing the last one moves it to Add.
  - A rule list kept as something other than a list offers only Clear; with no counters in the
    library the card says so and opens Counters.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import Chip from '../../../components/Chip.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import Notice from '../../../components/Notice.svelte';
  import StatBox from '../../../components/StatBox.svelte';
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';
  import { labelled } from '../iterative/counterRuleSources.js';
  import StartRuleRows from './StartRuleRows.svelte';
  import { addedStartRule, startRuleUses } from './startRuleEdits.js';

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
      label:
        uses?.recipes === 1
          ? text('FABRICATE.Admin.Manager.Component.StartRules.UsesRecipesOne', 'recipe uses it')
          : text('FABRICATE.Admin.Manager.Component.StartRules.UsesRecipes', 'recipes use it'),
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

  const focusAdd = () => body?.querySelector('[data-start-rule-add]')?.focus();

  async function clear() {
    if (!(await write([]))) return;
    await tick();
    focusAdd();
  }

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
        <div data-start-rules-unreadable="">
          <Notice
            tone="danger"
            title={text(
              'FABRICATE.Admin.Manager.Component.StartRules.Unreadable',
              'These counter rules can’t be read.'
            )}
            detail={text(
              'FABRICATE.Admin.Manager.Component.StartRules.UnreadableDetail',
              'They were saved as something other than a list. Clear them, then add rules again.'
            )}
            action={{
              label: text('FABRICATE.Admin.Manager.Component.StartRules.Clear', 'Clear rules'),
              onClick: clear,
            }}
          />
        </div>
      {:else}
        {#if counters.length === 0}
          <EmptyState
            inline
            hint={text(
              'FABRICATE.Admin.Manager.Component.StartRules.NoCounters',
              'This system has no counters yet.'
            )}
            data-start-rules-no-counters=""
          >
            <Button size="28" data-start-rules-open-counters="" onclick={iterative.openCounters}>
              {text('FABRICATE.Admin.Manager.Component.StartRules.OpenCounters', 'Open counters')}
            </Button>
          </EmptyState>
        {:else if rules.length === 0}
          <EmptyState
            inline
            hint={text(
              'FABRICATE.Admin.Manager.Component.StartRules.Empty',
              'No counter rules. Steps that take this component start at their own values.'
            )}
            data-start-rules-empty=""
          />
        {/if}
        {#if rules.length > 0}
          <StartRuleRows
            {rules}
            {counters}
            {recipeValues}
            {text}
            onChange={write}
            focusFallback={focusAdd}
          />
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
      {/if}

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
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 7rem), 1fr));
    gap: var(--fab-space-2);
  }

  .manager-start-rules-footer {
    margin: 0;
  }
</style>
