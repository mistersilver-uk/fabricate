<!-- Svelte 5 runes mode -->
<!--
  Crafting > Settings: the system's recipe resolution mode, recipe visibility, salvage resolution
  mode, its crafting check in an `iterative` system, and its features, in one column. Pressing a
  resolution mode stages it and draws the warning under the cards; nothing is written until the
  warning's Save. Visibility and the features apply each press at once, and salvage keeps the
  store's own confirm.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `selectedSystem` | the projected system | `null` | Its `name`, `resolutionMode`, `salvageResolutionMode`, `visibilityMode` and `features`. |
  | `settings` | `createCraftingSettingsRoute`'s model | — | The staged mode, its warning and Save, the run count, the recipes and routed check it reads, and every write. |

  Invariants:
  - A card the run refusal applies to states it while runs are active and stays pressable, so the
    block surfaces in the warning and at Save.
  - Keep, and a Save that stays on the page or whose write landed, move focus to the saved card's
    radio.
-->
<script>
  import { tick } from 'svelte';

  import {
    modeChangeRunRefusal,
    modeChangeRunsMessage,
  } from '../../../../systems/manager/resolutionModeChange.js';
  import { fill } from '../../../../utils/fillPlaceholders.js';
  import RadioCardGroup from '../../components/RadioCardGroup.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { localizeOptions, localizeOr } from '../../util/localizeOr.js';
  import CraftingSettingsCheck from './crafting-settings/CraftingSettingsCheck.svelte';
  import CraftingSettingsFeatures from './crafting-settings/CraftingSettingsFeatures.svelte';
  import ModeChangePanel from './crafting-settings/ModeChangePanel.svelte';
  import {
    alchemyVisibilityModeOptions,
    craftingVisibilityModeOptions,
  } from './craftingVisibilityModeOptions.js';
  import { resolutionModeOptions, salvageResolutionModeOptions } from './resolutionModeOptions.js';

  let { selectedSystem = null, settings } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const isAlchemy = $derived(selectedSystem?.resolutionMode === 'alchemy');
  const salvageOff = $derived(selectedSystem?.features?.salvage !== true);
  const visibilityModeOptions = $derived(
    isAlchemy ? alchemyVisibilityModeOptions : craftingVisibilityModeOptions
  );
  // Alchemy is reveal-not-gate, so its intro never says "becomes available".
  const visibilityIntro = $derived(
    isAlchemy
      ? text(
          'FABRICATE.Admin.Manager.Crafting.Settings.VisibilityIntroAlchemy',
          'Pick how a recipe is revealed in a character’s Known recipes list. Any character can still brew any recipe by matching its ingredients.'
        )
      : text(
          'FABRICATE.Admin.Manager.Crafting.Settings.VisibilityIntro',
          'Pick how a recipe becomes available to a character. Exactly one mode is active for the whole system.'
        )
  );

  const badges = $derived({
    current: {
      label: text('FABRICATE.Admin.Manager.Crafting.Settings.CurrentBadge', 'Current'),
      tone: 'positive',
    },
    selected: {
      label: text('FABRICATE.Admin.Manager.Crafting.Settings.SelectedBadge', 'Selected'),
      tone: 'accent',
    },
  });
  const modeOptions = $derived(
    localizeOptions(resolutionModeOptions).map((option) => {
      if (option.value === settings.saved) return { ...option, badge: badges.current };
      if (settings.isDirty && option.value === settings.mode) {
        return { ...option, badge: badges.selected };
      }
      return option;
    })
  );
  /** The run refusal a press of `mode` meets, as its card states it; `''` when none applies. */
  function blockedReason(mode) {
    const refusal = modeChangeRunRefusal({
      fromMode: settings.saved,
      toMode: mode,
      count: settings.runCount,
    });
    return refusal ? modeChangeRunsMessage(refusal) : '';
  }

  let resolutionSection = $state(null);
  const focusSavedRadio = () =>
    resolutionSection
      ?.querySelector(`[data-crafting-resolution-mode-option="${settings.saved}"] input`)
      ?.focus();

  async function keep() {
    settings.discard();
    await tick();
    focusSavedRadio();
  }

  async function apply() {
    const written = await settings.save({ openCounters: true });
    await tick();
    // A write that landed clears the selection, whatever Save answered.
    if (resolutionSection?.isConnected && !settings.isDirty) focusSavedRadio();
    return written;
  }

  let systemSalvageResolutionModeValue = $state('simple');
  let visibilityModeValue = $state('knowledge');
  let visibilityRequest = 0;

  $effect(() => {
    systemSalvageResolutionModeValue = selectedSystem?.salvageResolutionMode ?? 'simple';
    visibilityModeValue = selectedSystem?.visibilityMode ?? 'knowledge';
  });

  // Drawn chosen while the latest save is in flight, then whatever the saved system says.
  async function handleVisibilityModeChange(mode) {
    const request = ++visibilityRequest;
    visibilityModeValue = mode;
    try {
      await settings.setVisibilityMode(mode);
    } finally {
      if (request === visibilityRequest) {
        visibilityModeValue = selectedSystem?.visibilityMode ?? 'knowledge';
      }
    }
  }

  async function handleSalvageResolutionModeChange(nextValue) {
    const previousValue = systemSalvageResolutionModeValue;
    const nextMode = nextValue || 'progressive';
    systemSalvageResolutionModeValue = nextMode;
    const didApply = await settings.setSalvageResolutionMode(nextMode);
    if (didApply === false) {
      systemSalvageResolutionModeValue = previousValue;
    }
  }
</script>

{#snippet blockedBody(option)}
  {@const reason = blockedReason(option.value)}
  {#if reason}<span class="crafting-settings-blocked" data-crafting-mode-blocked>{reason}</span
    >{/if}
{/snippet}

{#if selectedSystem}
  <main
    class="manager-main manager-crafting-settings-main"
    data-crafting-settings
    aria-label={text(
      'FABRICATE.Admin.Manager.Crafting.CraftingTabs.SettingsPlaceholderTitle',
      'Crafting settings'
    )}
  >
    <div class="crafting-settings-content">
      <div class="crafting-settings-body">
        <section
          class="crafting-settings-section"
          data-crafting-resolution-section
          bind:this={resolutionSection}
        >
          <div class="crafting-settings-section-head">
            <i class="fas fa-diagram-project" aria-hidden="true"></i>
            <h3 class="crafting-settings-section-title">
              {text(
                'FABRICATE.Admin.Manager.Crafting.Settings.ResolutionHeading',
                'Recipe resolution mode'
              )}
            </h3>
          </div>
          <p class="crafting-settings-section-intro">
            {fill(
              text(
                'FABRICATE.Admin.Manager.Crafting.Settings.ResolutionIntro',
                "Set once for the whole system. Every recipe in {system} resolves this way; recipes and steps can't override it."
              ),
              { system: selectedSystem.name ?? '' }
            )}
          </p>
          <RadioCardGroup
            cardId="manager-crafting-resolution-mode"
            legend={localizeOr(
              'FABRICATE.Admin.SystemSettings.ResolutionMode',
              'Recipe resolution mode'
            )}
            options={modeOptions}
            value={settings.mode}
            disabled={settings.saving}
            groupName="manager-crafting-resolution-mode"
            data-crafting-resolution-mode
            optionDataAttr="data-crafting-resolution-mode-option"
            optionBody={settings.runCount > 0 ? blockedBody : null}
            onChange={settings.stage}
          />
          {#if settings.warning}
            <ModeChangePanel
              warning={settings.warning}
              saving={settings.saving}
              {text}
              onKeep={keep}
              onApply={apply}
            />
          {/if}
        </section>

        <section class="crafting-settings-section" data-crafting-visibility-section>
          <div class="crafting-settings-section-head">
            <i class="fas fa-eye" aria-hidden="true"></i>
            <h3 class="crafting-settings-section-title">
              {text(
                'FABRICATE.Admin.Manager.Crafting.Settings.VisibilityHeading',
                'Recipe visibility'
              )}
            </h3>
          </div>
          <p class="crafting-settings-section-intro">{visibilityIntro}</p>
          <RadioCardGroup
            cardId="manager-crafting-visibility-mode"
            legend={localizeOr(
              'FABRICATE.Admin.Manager.Crafting.Settings.VisibilityHeading',
              'Recipe visibility'
            )}
            options={localizeOptions(visibilityModeOptions)}
            value={visibilityModeValue}
            groupName="manager-crafting-visibility-mode"
            data-crafting-visibility-mode
            optionDataAttr="data-crafting-visibility-mode-option"
            onChange={handleVisibilityModeChange}
          />
        </section>

        <section class="crafting-settings-section is-compact" data-crafting-salvage-section>
          <div class="crafting-settings-section-head">
            <i class="fas fa-recycle" aria-hidden="true"></i>
            <h3 class="crafting-settings-section-title">
              {text(
                'FABRICATE.Admin.SystemSettings.SalvageResolutionMode',
                'Salvage resolution mode'
              )}
            </h3>
          </div>
          <p class="crafting-settings-section-intro">
            {text(
              'FABRICATE.Admin.Manager.Crafting.Settings.SalvageIntro',
              'Choose how a salvage attempt is turned into returned components.'
            )}
          </p>
          {#if salvageOff}
            <p class="crafting-settings-section-intro" data-crafting-salvage-off>
              {text(
                'FABRICATE.Admin.Manager.Crafting.Settings.SalvageOff',
                'Salvage is off for this system. Turn it on in Features to choose a mode.'
              )}
            </p>
          {/if}
          <RadioCardGroup
            cardId="manager-crafting-salvage-resolution-mode"
            legend={localizeOr(
              'FABRICATE.Admin.SystemSettings.SalvageResolutionMode',
              'Salvage resolution mode'
            )}
            hint={localizeOr(
              'FABRICATE.Admin.SystemSettings.SalvageResolutionModeHint',
              'Salvage has one ingredient, so only progressive and routed-by-check apply. Components incompatible with the new salvage mode will have salvage disabled.'
            )}
            options={localizeOptions(salvageResolutionModeOptions)}
            value={systemSalvageResolutionModeValue}
            disabled={salvageOff}
            groupName="manager-crafting-salvage-resolution-mode"
            data-crafting-salvage-resolution-mode
            optionDataAttr="data-crafting-salvage-resolution-mode-option"
            onChange={handleSalvageResolutionModeChange}
          />
        </section>

        {#if settings.saved === 'iterative'}
          <CraftingSettingsCheck
            routed={settings.routedCheck}
            {text}
            onOpenChecks={settings.openChecks}
          />
        {/if}

        <CraftingSettingsFeatures
          {selectedSystem}
          recipes={settings.recipes}
          {text}
          onToggle={settings.toggleFeature}
        />
      </div>
    </div>
  </main>
{/if}

<style>
  .crafting-settings-content {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
  }

  .crafting-settings-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-5);
    padding: var(--fab-space-5);
    min-width: 0;
  }

  /* The section frame is shared with the Crafting check and Features sections, which are their own
     components, so these rules reach into them from the page body. */
  .crafting-settings-body :global(.crafting-settings-section) {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .crafting-settings-body :global(.crafting-settings-section:not(:last-child)) {
    padding-bottom: var(--fab-space-5);
    border-bottom: 1px solid var(--fab-border);
  }

  .crafting-settings-body :global(.crafting-settings-section-head) {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .crafting-settings-body :global(.crafting-settings-section-head > i) {
    color: var(--fab-accent);
    font-size: 0.85rem;
  }

  .crafting-settings-body :global(.crafting-settings-section-title) {
    flex: 1 1 auto;
    min-width: 0;
    margin: 0;
    font-family: var(--font-body, var(--font-primary, sans-serif));
    font-size: 1rem;
    font-weight: 600;
    color: var(--fab-text);
  }

  .crafting-settings-body :global(.crafting-settings-section-intro) {
    margin: 0;
    font-size: 0.78rem;
    line-height: 1.55;
    color: var(--fab-text-muted);
  }

  .crafting-settings-section.is-compact .crafting-settings-section-title {
    font-size: 0.9rem;
  }

  .crafting-settings-blocked {
    font-size: 10.5px;
    font-weight: 500;
    line-height: 1.45;
    color: var(--fab-danger-text);
  }

  /* The shared RadioCardGroup always renders a <legend> for its accessible
     name; here the visible heading is the section <h3> above it, so the legend is
     collapsed to a screen-reader-only label to avoid a doubled title. */
  .crafting-settings-section :global(.manager-resolution-mode-legend) {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }
</style>
