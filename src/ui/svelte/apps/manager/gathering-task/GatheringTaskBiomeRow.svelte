<!--
  One biome of the gathering task's Biomes card, naming the biome, with an "Unknown" chip for an id
  the vocabulary no longer holds, and its Remove. Where the system's mode rolls no check it is the
  dense list row the card has always drawn. Where it does (`view.rolls`) it is a well that also
  takes the biome's Roll, a dice expression that may read character values, and where the check
  reads a task's DC (`view.shifts`) a signed DC shift from −30 to 30 with the DC it reaches. With a
  DC shift, and at the 1120px rung without one, its inputs take their own line under the name, so
  a long Roll is read whole; the Roll's title is its value.

  Props: `text`, `row` (`{ id, label, icon, known }`), `term` (`{ formula, dcShift }`), `view`
  (from `biomeTermsView`), `onTerm(patch)` and `onRemove()`.
-->
<script>
  import Chip from '../../../components/Chip.svelte';
  import IconButton from '../../../components/IconButton.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import Medallion from '../../../components/Medallion.svelte';
  import RollDataExpressionInput from '../../../components/RollDataExpressionInput.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import Well from '../../../components/Well.svelte';
  import { BIOME_DC_SHIFT_LIMIT, biomeRollTarget } from './gatheringTaskBiomeTerms.js';

  let { text, row, term, view, onTerm = () => {}, onRemove = () => {} } = $props();

  const uid = $props.id();
  const rollId = `${uid}-roll`;
  const shiftId = `${uid}-shift`;
  const named = (key, fallback) => text(key, fallback).replace('{name}', row.label);
  const shift = $derived(Number.isFinite(term?.dcShift) ? term.dcShift : null);
  const reached = $derived(view.baseDc === null ? null : view.baseDc + (shift ?? 0));
  const shiftLabels = $derived(
    stepperLabels(
      named('FABRICATE.Admin.Manager.Environment.Tasks.BiomeDcShiftFor', 'DC shift for {name}')
    )
  );
  const reachedText = $derived(
    text('FABRICATE.Admin.Manager.Environment.Tasks.BiomeReachedDc', '→ DC {dc}').replace(
      '{dc}',
      String(reached)
    )
  );
</script>

{#snippet unknown()}
  {#if !row.known}
    <Chip tone="warning" density="row" data-gathering-task-biome-unknown
      >{text('FABRICATE.Admin.Manager.Environment.Tasks.UnknownCondition', 'Unknown')}</Chip
    >
  {/if}
{/snippet}

{#snippet remove()}
  <IconButton
    icon="fas fa-xmark"
    size="28"
    ariaLabel={named(
      'FABRICATE.Admin.Manager.Environment.Tasks.RemoveAvailabilityCondition',
      'Remove {name}'
    )}
    data-gathering-task-biome-remove={row.id}
    onclick={onRemove}
  />
{/snippet}

{#if view.rolls}
  <Well class="manager-task-biome-well" data-gathering-task-biome={row.id}>
    <div class="manager-task-biome-grid" class:is-stacked={view.shifts}>
      <span class="manager-task-biome-name">
        <Medallion icon={row.icon} size={30} alt="" />
        <span class="manager-task-biome-label" title={row.label}>{row.label}</span>
        {@render unknown()}
      </span>
      <span class="manager-task-biome-terms">
        <span class="manager-task-biome-term is-roll">
          <Kicker for={rollId}
            >{text('FABRICATE.Admin.Manager.Environment.Tasks.BiomeRoll', 'Roll')}</Kicker
          >
          <RollDataExpressionInput
            id={rollId}
            class="manager-task-biome-roll"
            value={term?.formula ?? ''}
            title={term?.formula ?? ''}
            placeholder={text(
              'FABRICATE.Admin.Manager.Environment.Tasks.BiomeRollPlaceholder',
              '1d4 or 1d4 + @abilities.con.mod'
            )}
            ariaLabel={named(
              'FABRICATE.Admin.Manager.Environment.Tasks.BiomeRollFor',
              'Roll for {name}'
            )}
            data-gathering-task-biome-roll={row.id}
            data-validation-target={biomeRollTarget(row.id)}
            onChange={(formula) => onTerm({ formula })}
          />
        </span>
        {#if view.shifts}
          <span class="manager-task-biome-term">
            <Kicker for={shiftId}
              >{text('FABRICATE.Admin.Manager.Environment.Tasks.BiomeDcShift', 'DC')}</Kicker
            >
            <Stepper
              value={shift}
              min={-BIOME_DC_SHIFT_LIMIT}
              max={BIOME_DC_SHIFT_LIMIT}
              format="signed"
              allowUnset
              placeholder="0"
              ariaLabel={shiftLabels.ariaLabel}
              decrementLabel={shiftLabels.decrementLabel}
              incrementLabel={shiftLabels.incrementLabel}
              inputProps={{ id: shiftId, 'data-gathering-task-biome-shift': row.id }}
              onChange={(dcShift) => onTerm({ dcShift })}
            />
            <span class="manager-muted manager-task-biome-dc" data-gathering-task-biome-dc={reached}
              >{reachedText}</span
            >
          </span>
        {/if}
      </span>
      <span class="manager-task-biome-remove">{@render remove()}</span>
    </div>
  </Well>
{:else}
  <ListRow
    name={row.label}
    icon={row.icon}
    markSize={30}
    bodyBasis="fill"
    data-gathering-task-biome={row.id}
  >
    {#snippet badges()}{@render unknown()}{/snippet}
    {#snippet trailing()}{@render remove()}{/snippet}
  </ListRow>
{/if}

<style>
  .manager-task-biome-grid {
    display: grid;
    /* The name keeps a third of the row, and the Roll fills what the DC leaves of the rest. */
    grid-template-columns: minmax(10rem, 1fr) minmax(0, 2fr) auto;
    align-items: center;
    gap: var(--fab-space-2) var(--fab-space-3);
    min-width: 0;
  }

  .manager-task-biome-name {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-task-biome-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }

  .manager-task-biome-terms {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2) var(--fab-space-3);
    min-width: 0;
  }

  .manager-task-biome-term {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-task-biome-term.is-roll {
    flex: 1 1 8rem;
  }

  .manager-task-biome-term :global(.manager-task-biome-roll) {
    flex: 1 1 auto;
    width: auto;
    min-width: 0;
  }

  .manager-task-biome-dc {
    white-space: nowrap;
    font-family: var(--fab-font-mono);
    font-size: 11px;
  }

  /* With a DC shift beside the Roll the inputs always take their own line under the name, so a
     long Roll reads whole, and the Roll fills it. */
  .manager-task-biome-grid.is-stacked {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .manager-task-biome-grid.is-stacked .manager-task-biome-terms {
    grid-column: 1 / -1;
    grid-row: 2;
  }

  .manager-task-biome-grid.is-stacked .manager-task-biome-term.is-roll {
    flex: 1 1 12rem;
  }

  /* At the 1120 rung and below, so at a 1000px manager, every row stacks the same way. */
  @container fabricate-manager (max-width: 1120px) {
    .manager-task-biome-grid {
      grid-template-columns: minmax(0, 1fr) auto;
    }

    .manager-task-biome-terms {
      grid-column: 1 / -1;
      grid-row: 2;
    }

    .manager-task-biome-term.is-roll {
      flex: 1 1 12rem;
    }
  }
</style>
