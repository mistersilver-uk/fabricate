<!-- Svelte 5 runes mode -->
<!--
  Crafting Settings' Features section: the Multi-step recipes, Salvage and Property macros switches,
  each shown while the system carries its key and each written through the store's `toggleFeature`,
  the action System Overview's tiles call, so both share one confirmation and one refusal.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `selectedSystem` | the projected system | — | its `features` and saved `resolutionMode` |
  | `recipes` | the system's projected recipes | `[]` | counted for the Multi-step sub-line |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onToggle(storeKey, next)` | function | no-op | the switch's write |

  Invariants:
  - A system carrying no feature key draws no card, rather than an empty one.
  - Under the saved mode `alchemy` the Multi-step switch reads off and is unavailable, its sub-line
    stating why; a staged mode never locks it, because the lock reads what `toggleFeature` refuses.
  - Under the saved mode `iterative` the Property macros sub-line adds the step's final counter values,
    and the switch itself is named "Result macros".
-->
<script>
  import ToggleCard from '../../../components/ToggleCard.svelte';
  import { fill } from '../../../../../utils/fillPlaceholders.js';
  import { multiStepDisableAffects } from '../../../stores/multiStepDisableConfirm.js';
  import {
    hasFeatureKey,
    isMultiStepLocked,
    systemFeatureDefinition,
  } from '../systemFeatureDefinitions.js';

  import CraftingSettingsSection from './CraftingSettingsSection.svelte';

  let {
    selectedSystem,
    recipes = [],
    text = (_key, fallback) => fallback,
    onToggle = () => {},
  } = $props();

  const mode = $derived(selectedSystem?.resolutionMode);
  const locked = $derived(isMultiStepLocked(selectedSystem));
  const isOn = (key) => selectedSystem?.features?.[key] === true;
  // The recipes turning Multi-step off would change, as its confirm lists them.
  const affected = $derived(recipes.filter(multiStepDisableAffects(mode)).length);

  /** The Multi-step sub-line for its state, mode and affected count. */
  function multiStepSub() {
    if (locked) {
      const { lockedHintKey, lockedHintFallback } = systemFeatureDefinition('multiStepRecipes');
      return text(lockedHintKey, lockedHintFallback);
    }
    if (isOn('multiStepRecipes') || affected === 0) {
      return text(
        'FABRICATE.Admin.Manager.Crafting.Settings.Features.MultiStepOn',
        'Recipes can split work into steps, each with its own inputs and results.'
      );
    }
    return fill(offSentence(mode === 'iterative', affected === 1), { count: affected });
  }

  function offSentence(iterative, one) {
    if (iterative) {
      return one
        ? text(
            'FABRICATE.Admin.Manager.Crafting.Settings.Features.MultiStepOffBlockedOne',
            '1 recipe keeps its steps but can’t be started until this is turned back on.'
          )
        : text(
            'FABRICATE.Admin.Manager.Crafting.Settings.Features.MultiStepOffBlocked',
            '{count} recipes keep their steps but can’t be started until this is turned back on.'
          );
    }
    return one
      ? text(
          'FABRICATE.Admin.Manager.Crafting.Settings.Features.MultiStepOffCombinedOne',
          '1 recipe keeps its steps but runs as one combined step until this is turned back on.'
        )
      : text(
          'FABRICATE.Admin.Manager.Crafting.Settings.Features.MultiStepOffCombined',
          '{count} recipes keep their steps but run as one combined step until this is turned back on.'
        );
  }

  /** Iterative mode names the shared property-macros switch "Result macros". */
  function featureTitle(key, definition) {
    if (key === 'propertyMacros' && mode === 'iterative') {
      return text(
        'FABRICATE.Admin.Manager.Crafting.Settings.Features.PropertyMacrosIterativeTitle',
        'Result macros'
      );
    }
    return text(definition.labelKey, definition.fallback);
  }

  const cards = $derived(
    [
      {
        key: 'multiStepRecipes',
        hook: 'data-crafting-feature-multi-step-recipes',
        sub: multiStepSub(),
      },
      {
        key: 'salvage',
        hook: 'data-crafting-feature-salvage',
        sub: text(
          'FABRICATE.Admin.Manager.Crafting.Settings.Features.Salvage',
          'Let characters break components down into other components, using the salvage resolution mode above.'
        ),
      },
      {
        key: 'propertyMacros',
        hook: 'data-crafting-feature-property-macros',
        subHook: 'data-crafting-feature-property-macros-sub',
        sub:
          mode === 'iterative'
            ? text(
                'FABRICATE.Admin.Manager.Crafting.Settings.Features.PropertyMacrosIterative',
                'Adds a Result macros section to each recipe, where each item a step makes can run a script macro, using the step’s final counter values.'
              )
            : text(
                'FABRICATE.Admin.Manager.Crafting.Settings.Features.PropertyMacros',
                'Let each recipe step run a script macro on every item it produces.'
              ),
      },
    ]
      .filter(({ key }) => hasFeatureKey(selectedSystem, key))
      .map((card) => {
        const definition = systemFeatureDefinition(card.key);
        const title = featureTitle(card.key, definition);
        const unavailable = card.key === 'multiStepRecipes' && locked;
        return { ...card, definition, title, unavailable, on: isOn(card.key) && !unavailable };
      })
  );
</script>

{#if cards.length > 0}
  <CraftingSettingsSection
    title={text('FABRICATE.Admin.Manager.Crafting.Settings.FeaturesHeading', 'Features')}
    data-crafting-features-section
  >
    {#each cards as card (card.key)}
      <ToggleCard
        icon={card.definition.icon}
        title={card.title}
        toggleLabel={card.title}
        sub={card.sub}
        subDataAttr={card.subHook ?? ''}
        on={card.on}
        unavailable={card.unavailable}
        toggleDataAttr={card.hook}
        onToggle={(next) => onToggle(card.definition.storeKey, next)}
      />
    {/each}
  </CraftingSettingsSection>
{/if}
