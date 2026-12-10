<!-- Svelte 5 runes mode -->
<!--
  The Costs card's Materials: what the action uses up from the character's inventory on every
  attempt, each material one `ChoiceGroup` satisfied by any one of its options, a component or a
  currency, with its marks beneath it and the dashed Material adder after the list.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `draft` | the staged action | — | read for `materials` |
  | `componentOptions` / `currencyUnits` | the choice group's catalogues | `[]` | what an option may name |
  | `currencyEnabled` | boolean | `false` | whether a currency option may be added |
  | `basis` | `worldMaterialBasisOf`'s answer | — | what the marks judge an option against, as readiness does |
  | `faults` | `{ code, reason?, field }[]` | `[]` | the action-level marks; this section draws its `materials` one |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `edit(change)` | function | no-op | runs `change(draft)`, the only way this section writes |

  Invariants:
  - Every option reaches the draft with an id: the adder writes `option1`, and an alternative the
    group emits bare is minted by `withMaterialOptionIds`.
  - Adding a material focuses its name field; removing one hands focus to the adder, which is
    gone once the action holds `ACTION_MATERIAL_LIMIT` materials.
-->
<script>
  import { tick } from 'svelte';

  import ChoiceGroup from '../../../components/ChoiceGroup.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import KindAdder from '../../../components/KindAdder.svelte';
  import {
    emptyIngredientOption,
    offeredIngredientKinds,
  } from '../../../components/pickerRowKinds.js';
  import { createPendingFocus } from '../../../util/pendingFocus.js';
  import { ACTION_MATERIAL_LIMIT } from '../../../../../systems/normalize/iterativeLibrary.js';
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';
  import { interpolate } from '../checks/checksCopy.js';

  import FaultLine from './FaultLine.svelte';
  import { materialFaults } from './iterativeFieldFaults.js';
  import { deriveIterativeId } from '../../../../model/iterativeLibraryNames.js';
  import { withMaterialOptionIds } from './iterativeLibraryModel.js';

  const MATERIAL_KINDS = Object.freeze(['component', 'currency']);

  let {
    draft,
    componentOptions = [],
    currencyUnits = [],
    currencyEnabled = false,
    basis,
    faults = [],
    text = (_key, fallback) => fallback,
    edit = () => {},
  } = $props();

  const uid = $props.id();
  let root = $state(null);
  const pendingFocus = createPendingFocus();

  const materials = $derived(arrayOrEmpty(draft.materials));
  const marks = $derived(materialFaults(materials, basis));
  const listMarks = $derived(faults.filter((fault) => fault.field === 'materials'));
  const kinds = $derived(
    offeredIngredientKinds({ currencyUnits, currencyEnabled }).filter((kind) =>
      MATERIAL_KINDS.includes(kind)
    )
  );
  const addLabel = $derived(
    text('FABRICATE.Admin.Manager.Iterative.AddMaterial', 'Add a material')
  );

  /** Writes `next` as the draft's materials, dropping the key once none is left. */
  function writeMaterials(next) {
    edit((action) => {
      if (next.length > 0) action.materials = next;
      else delete action.materials;
    });
  }

  function addMaterial(kind) {
    const id = deriveIterativeId(
      '',
      'material',
      materials.map((material) => material?.id)
    );
    pendingFocus.arm(id);
    writeMaterials([
      ...materials,
      { id, options: [{ id: 'option1', ...emptyIngredientOption(kind) }] },
    ]);
  }

  const updateMaterial = (index, next) =>
    writeMaterials(
      materials.map((material, at) => (at === index ? withMaterialOptionIds(next) : material))
    );

  async function removeMaterial(index) {
    writeMaterials(materials.filter((_, at) => at !== index));
    await tick();
    root?.querySelector('[data-recipe-add="material"]')?.focus();
  }

  $effect(() => {
    const held = materials;
    pendingFocus.settle(
      (id) => held.some((material) => material?.id === id),
      (id) =>
        root
          ?.querySelector(`[data-iterative-material="${id}"]`)
          ?.querySelector('[data-recipe-option-search], [data-recipe-add-tag]')
          ?.focus()
    );
  });
</script>

<div class="manager-iterative-materials" bind:this={root}>
  <hr class="manager-iterative-divider" />
  <div class="manager-iterative-caption" data-iterative-materials-caption>
    <div class="manager-iterative-caption-title">
      <i class="fas fa-cubes" aria-hidden="true"></i>
      <Kicker as="span">{text('FABRICATE.Admin.Manager.Iterative.Materials', 'Materials')}</Kicker>
    </div>
    <p class="manager-iterative-note">
      {text(
        'FABRICATE.Admin.Manager.Iterative.MaterialsLead',
        'Used up from the character’s inventory. If they don’t carry enough, they can’t take the action.'
      )}
    </p>
  </div>
  {#if materials.length === 0}
    <p class="manager-iterative-note" data-iterative-materials-empty>
      {text('FABRICATE.Admin.Manager.Iterative.MaterialsEmpty', 'No materials.')}
    </p>
  {:else}
    <div
      class="manager-iterative-material-list"
      role="list"
      aria-label={text('FABRICATE.Admin.Manager.Iterative.Materials', 'Materials')}
    >
      {#each materials as material, index (index)}
        {@const faultId = `${uid}-material-${index}-fault`}
        <div
          role="listitem"
          class="manager-iterative-material-item"
          data-iterative-material={material?.id}
        >
          <div
            role="group"
            class="manager-iterative-material"
            aria-label={interpolate(
              text('FABRICATE.Admin.Manager.Iterative.MaterialGroup', 'Material {n}'),
              { n: index + 1 }
            )}
            aria-describedby={marks[index].length > 0 ? faultId : undefined}
          >
            <ChoiceGroup
              group={material}
              {componentOptions}
              {currencyUnits}
              {currencyEnabled}
              kindsAllowed={MATERIAL_KINDS}
              anyOneOfHint={text(
                'FABRICATE.Admin.Manager.Iterative.MaterialAnyOneOfHint',
                'the character uses whichever one they carry'
              )}
              orHint={text(
                'FABRICATE.Admin.Manager.Iterative.MaterialOrHint',
                'Add an alternative (any one of)'
              )}
              onChange={(next) => updateMaterial(index, next)}
              onRemove={() => removeMaterial(index)}
            />
            <FaultLine faults={marks[index]} id={faultId} {text} />
          </div>
        </div>
      {/each}
    </div>
  {/if}
  <FaultLine faults={listMarks} {text} />
  {#if materials.length < ACTION_MATERIAL_LIMIT}
    <KindAdder
      {kinds}
      label={text('FABRICATE.Admin.Manager.Iterative.MaterialAdder', 'Material')}
      ariaLabel={addLabel}
      heading={addLabel}
      hook="material"
      triggerHook="material"
      menuClass="manager-recipe-or-menu"
      onAdd={addMaterial}
    />
  {/if}
</div>

<style>
  .manager-iterative-materials,
  .manager-iterative-material-list {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .manager-iterative-material-item {
    min-width: 0;
  }

  .manager-iterative-material {
    display: grid;
    gap: var(--fab-space-1);
    min-width: 0;
  }
</style>
