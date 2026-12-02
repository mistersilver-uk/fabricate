<!-- Svelte 5 runes mode -->
<!--
  The recipe Overview's Action difficulty card: one override row per action whose difficulty this
  recipe sets, an adder for any other rolling action the recipe's steps allow, and an empty state.
  Every write is `onUpdateRecipe({ iterative: { ...recipe.iterative, actionDifficulty } })`, so the
  action's own pick is never touched. Drawn only while the live check is on, usable and relative.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `recipe` | the staged draft | `null` | read for `iterative.actionDifficulty`, `checkTierId` and its steps |
  | `iterative` | the iterative route model | — | reads `actions`, `routedCheck`, `iterativeCheck` |
  | `disabled` | boolean | `false` | every control off |

  Callbacks:
  - `onUpdateRecipe(patch)` — a staged draft patch.

  Invariants:
  - A row whose action no longer rolls or is no longer allowed stays, with a warning.
  - The adder offers only rolling, step-allowed actions with no override, prefilled from the
    resolution with the override removed, and is not drawn when none remains.
-->
<script>
  import EmptyState from '../../../../components/EmptyState.svelte';
  import IconButton from '../../../../components/IconButton.svelte';
  import InspectorCard from '../../../../components/InspectorCard.svelte';
  import ListRow from '../../../../components/ListRow.svelte';
  import Select from '../../../../components/Select.svelte';
  import { localizeOr as text } from '../../../../util/localizeOr.js';
  import { resolveActionDifficulty } from '../../../../../../systems/iterative/actionDifficulty.js';
  import { fill } from '../../../../../../utils/fillPlaceholders.js';
  import { arrayOrEmpty } from '../../../../../../utils/scalars.js';
  import ActionDifficultyPick from '../../iterative/ActionDifficultyPick.svelte';
  import FaultLine from '../../iterative/FaultLine.svelte';
  import {
    checkIsOn,
    difficultyAnchor,
    difficultyFaults,
    difficultySentence,
    overrideDetail,
    overridableActions,
    overrideLives,
    prefillDifficulty,
  } from '../../iterative/iterativeDifficultyModel.js';

  let { recipe = null, iterative, disabled = false, onUpdateRecipe = () => {} } = $props();

  const ADD_SENTINEL = '';
  const routed = $derived(iterative?.routedCheck ?? null);
  const shown = $derived(
    difficultyAnchor(routed) === 'relative' && checkIsOn(iterative?.iterativeCheck)
  );
  const actions = $derived(arrayOrEmpty(iterative?.actions));
  const entries = $derived(arrayOrEmpty(recipe?.iterative?.actionDifficulty));
  const rows = $derived(
    entries.map((entry) => {
      const action = actions.find((held) => held.id === entry.actionId) ?? null;
      const name = action?.label || entry.actionId;
      return { entry, action, name, lives: overrideLives(recipe, action) };
    })
  );
  const addable = $derived(overridableActions(recipe, actions));
  const adderOptions = $derived([
    {
      value: ADD_SENTINEL,
      label: text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.Add',
        '+ Override an action'
      ),
    },
    ...addable.map((action) => ({ value: action.id, label: action.label || action.id })),
  ]);

  function write(actionDifficulty) {
    onUpdateRecipe({
      iterative: { ...(recipe?.iterative ?? { counters: [] }), actionDifficulty },
    });
  }

  function add(actionId) {
    const action = addable.find((held) => held.id === actionId);
    if (!action || disabled) return;
    write([...entries, { actionId, difficulty: prefillDifficulty({ routed, recipe, action }) }]);
  }

  const change = (actionId, difficulty) =>
    write(
      entries.map((entry) =>
        entry.actionId === actionId ? { ...entry, difficulty: difficulty ?? {} } : entry
      )
    );
  const remove = (actionId) => write(entries.filter((entry) => entry.actionId !== actionId));

  function faultsOf({ entry, name, lives }) {
    return [
      ...difficultyFaults(entry.difficulty, routed),
      ...(lives
        ? []
        : [
            {
              tone: 'warning',
              message: fill(
                text(
                  'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.Inert',
                  '{action} doesn’t roll the check here, so this override does nothing.'
                ),
                { action: name }
              ),
            },
          ]),
    ];
  }
</script>

{#if shown}
  <InspectorCard class="manager-recipe-steps-card" data-iterative-action-difficulty>
    {#snippet title()}{text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.Title',
        'Action difficulty'
      )}{/snippet}
    {#snippet note()}{text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.Note',
        'Each action rolls the crafting check at its own difficulty. Override it here for this recipe only.'
      )}{/snippet}
    <div class="manager-iterative-difficulty-rows">
      {#each rows as row (row.entry.actionId)}
        <ListRow
          name={row.name}
          icon={row.action?.icon || 'fas fa-hand-back-fist'}
          detail={row.action ? overrideDetail({ routed, recipe, action: row.action, text }) : ''}
          data-iterative-action-difficulty-row={row.entry.actionId}
        >
          <FaultLine
            faults={faultsOf(row)}
            sentence={(fault) => difficultySentence(fault, text)}
            {text}
          />
          {#snippet trailing()}
            <ActionDifficultyPick
              {routed}
              difficulty={row.entry.difficulty}
              resolved={resolveActionDifficulty({
                routed,
                recipe,
                action: row.action ?? { id: row.entry.actionId },
              })}
              ariaLabel={row.name}
              size="inline"
              {disabled}
              {text}
              onChange={(next) => change(row.entry.actionId, next)}
            />
            <IconButton
              icon="fas fa-xmark"
              ariaLabel={fill(
                text(
                  'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.Stop',
                  'Stop overriding {action}'
                ),
                { action: row.name }
              )}
              {disabled}
              data-iterative-action-difficulty-stop={row.entry.actionId}
              onclick={() => remove(row.entry.actionId)}
            />
          {/snippet}
        </ListRow>
      {:else}
        <EmptyState
          note
          data-iterative-action-difficulty-empty
          title={text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.Empty',
            'Every action uses its own difficulty in this recipe.'
          )}
        />
      {/each}
    </div>
    {#if addable.length > 0}
      <Select
        value={ADD_SENTINEL}
        options={adderOptions}
        size="inline"
        showTick={false}
        {disabled}
        ariaLabel={text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.AddLabel',
          'Override an action’s difficulty in this recipe'
        )}
        triggerProps={{ 'data-iterative-action-difficulty-add': '' }}
        onChange={add}
      />
    {/if}
  </InspectorCard>
{/if}

<style>
  .manager-iterative-difficulty-rows {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }
</style>
