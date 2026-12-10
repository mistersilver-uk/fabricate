<!-- Svelte 5 runes mode -->
<!--
  The recipe Overview's Action difficulty card: an override row per action this recipe sets, an
  adder for the other rolling actions its steps allow, and an empty state. It writes only
  `recipe.iterative.actionDifficulty`, and only while the live check is on, usable and relative.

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
    resolution with the override removed; when none remains it stays focusable but `readonly`,
    described by its visible reason.
-->
<script>
  import EmptyState from '../../../../components/EmptyState.svelte';
  import IconButton from '../../../../components/IconButton.svelte';
  import InspectorCard from '../../../../components/InspectorCard.svelte';
  import ListRow from '../../../../components/ListRow.svelte';
  import Select from '../../../../components/Select.svelte';
  import Callout from '../../../../components/Callout.svelte';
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
    dormantKept,
    dormantSentence,
    overrideDetail,
    overridableActions,
    overrideLives,
    prefillDifficulty,
    unitLabel,
  } from '../../iterative/iterativeDifficultyModel.js';
  import { iterativePatch } from './iterativeRecipePatch.js';

  let { recipe = null, iterative, disabled = false, onUpdateRecipe = () => {} } = $props();

  const ADD_SENTINEL = '';
  const uid = $props.id();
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
      const own = difficultyFaults(entry.difficulty, routed);
      return {
        entry,
        action,
        name,
        own,
        dormant: dormantKept(entry.difficulty, routed),
        faultId: `${uid}-${entry.actionId}-fault`,
        lives: overrideLives(recipe, action),
      };
    })
  );
  const addable = $derived(overridableActions(recipe, actions));
  const reasonId = `${uid}-add-reason`;
  // With nothing to add, a live row means every rolling action the steps allow is overridden.
  const adderReason = $derived.by(() => {
    if (addable.length > 0) return null;
    return rows.some((row) => row.lives)
      ? {
          state: 'covered',
          text: text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.Empty',
            'Every action uses its own difficulty in this recipe.'
          ),
        }
      : {
          state: 'none-rolls',
          text: text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.AddNone',
            'No other action the steps allow rolls the check.'
          ),
        };
  });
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
    onUpdateRecipe(iterativePatch(recipe, { actionDifficulty }));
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

  function faultsOf({ own, name, lives }) {
    return [
      ...own,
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
  <InspectorCard data-iterative-action-difficulty="">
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
        {@const rowName = fill(
          text('FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.RowLabel', '{unit} · {action}'),
          { unit: unitLabel(routed, text), action: row.name }
        )}
        {@const faults = faultsOf(row)}
        <ListRow
          name={row.name}
          icon={row.action?.icon || 'fas fa-hand-back-fist'}
          bodyBasis="fill"
          data-iterative-action-difficulty-row={row.entry.actionId}
        >
          {#snippet meta()}{row.action
              ? overrideDetail({ routed, recipe, action: row.action, text })
              : ''}{/snippet}
          <FaultLine {faults} id={row.faultId} {text} />
          {#each row.dormant as kept (kept.field)}
            <Callout text={dormantSentence(kept, text)} data-iterative-difficulty-dormant />
          {/each}
          {#snippet trailing()}
            <div class="manager-iterative-override-slot">
              <ActionDifficultyPick
                {routed}
                difficulty={row.entry.difficulty}
                resolved={resolveActionDifficulty({
                  routed,
                  recipe,
                  action: row.action ?? { id: row.entry.actionId },
                })}
                ariaLabel={rowName}
                defaultHint={text(
                  'FABRICATE.Admin.Manager.Iterative.Difficulty.DefaultHintRow',
                  'The check’s base difficulty'
                )}
                describedBy={faults.length > 0 ? row.faultId : ''}
                invalid={row.own.length > 0}
                size="inline"
                fill
                {disabled}
                {text}
                onChange={(next) => change(row.entry.actionId, next)}
              />
            </div>
            <IconButton
              icon="fas fa-xmark"
              size="26"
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
    <div class="manager-iterative-difficulty-adder">
      <Select
        value={ADD_SENTINEL}
        options={adderOptions}
        size="inline"
        showTick={false}
        {disabled}
        readonly={adderReason !== null}
        ariaDescribedBy={adderReason ? reasonId : ''}
        ariaLabel={text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.AddLabel',
          'Override an action’s difficulty in this recipe'
        )}
        triggerProps={{ 'data-iterative-action-difficulty-add': '' }}
        onChange={add}
      />
      {#if adderReason}
        <span
          class="manager-muted"
          id={reasonId}
          data-iterative-action-difficulty-add-reason={adderReason.state}>{adderReason.text}</span
        >
      {/if}
    </div>
  </InspectorCard>
{/if}

<style>
  .manager-iterative-difficulty-rows {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-difficulty-adder {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .manager-iterative-override-slot {
    flex: none;
    width: 14rem;
  }
</style>
