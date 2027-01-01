<!-- Svelte 5 runes mode -->
<!--
  The player Crafting tab's requirement surface: a header with "Pick for me", the shared
  requirement chooser over the set's slots, a Choose one band per band group, and the rail's own
  live region.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `slots` | `buildRequirementSlots` output | `[]` | The set's slots in author order. |
  | `openSlotId` | slot id | `null` | Resolved and re-validated by the store; the rail never remembers it. |
  | `readOnly` | boolean | `false` | True when the displayed step is not the step the engine would execute, or its time gate is armed. |
  | `inProgress` | boolean | `false` | True when this rail belongs to the step the engine is on; its read-only note then speaks of the run, not of another step. |
  | `announcement` | localized string | `''` | Wins over the open-chooser sentence in the live region. |
  | `panelId` | DOM id | `null` | The id the open slot's panel takes. |
  | `choices` | craftability `ingredientChoices` | `[]` | A group's `option` entry becomes its band, or its slot's alternatives; other kinds are ignored here. |
  | `nested` | boolean | `false` | Draws the region without its own card, for a rail inside a step's card. |

  Snippets:
  - `chooser(slot)` — the open slot's panel content beneath its alternatives; omitted when it has none.

  Callbacks:
  - `onOpenSlot(slotId)` — a selectable tile was pressed; the store opens or closes it.
  - `onChooseOption(groupId, { optionIndex })` — an alternative or a band's frame was pressed.
  - `onPickForMe()` — the wand was pressed.

  Invariants:
  - The wand lives here, not in the app footer: the rail renders inside step and routed bodies.
  - Auto-advance announces through this component's own live region, never the progressive stage
    list's reorder region, because a progressive recipe renders both at once.
  - A band group draws no slot tile, and a one-option All-of draws each part as a fixed slot.
  - Pinned by `tests/components/requirement-rail-mounted.test.js` and, for a band,
    `tests/components/requirement-rail-all-of-mounted.test.js`.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import { resolveCraftingArt } from '../../../util/craftingArtResolution.js';
  import { normalizeEssenceIcon } from '../../../util/essenceIcons.js';
  import { SLOT_KIND, SLOT_STATE } from '../../../util/requirementSlots.js';
  import { haveOfNeedText } from '../../../util/craftingQuantityReading.js';
  import { ALL_OF_GLYPH } from '../../../../presenters/allOfLabel.js';
  import {
    bandChoiceAnnouncement,
    choiceBandFrames,
  } from '../../../../presenters/choiceBandFrames.js';
  import Button from '../../../components/Button.svelte';
  import ChoiceBand from '../../../components/ChoiceBand.svelte';
  import RequirementChooser from '../../../components/RequirementChooser.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import KickerHeading from '../../../components/KickerHeading.svelte';

  let {
    slots = [],
    openSlotId = null,
    readOnly = false,
    inProgress = false,
    announcement = '',
    panelId = null,
    choices = [],
    onOpenSlot = null,
    onChooseOption = null,
    onPickForMe = null,
    chooser = null,
    // Inside a step's card the rail is a plain region, because a card never contains a card.
    nested = false,
  } = $props();

  const items = $derived(Array.isArray(slots) ? slots : []);
  const canPickForMe = $derived(
    !readOnly && items.some((slot) => slot.interactive && slot.state !== SLOT_STATE.MET)
  );

  const STATE_LABEL_KEYS = {
    [SLOT_STATE.MET]: 'FABRICATE.App.Crafting.Slots.TileMet',
    [SLOT_STATE.PARTIAL]: 'FABRICATE.App.Crafting.Slots.TilePartial',
    [SLOT_STATE.SHORT]: 'FABRICATE.App.Crafting.Slots.TileShort',
  };

  // A currency slot's state is binary and it has no have/need ratio to announce,
  // so it takes its own whole keys rather than the ratio sentences above.
  const CURRENCY_LABEL_KEYS = {
    [SLOT_STATE.MET]: 'FABRICATE.App.Crafting.Slots.TileCurrencyMet',
    [SLOT_STATE.SHORT]: 'FABRICATE.App.Crafting.Slots.TileCurrencyShort',
  };

  // A cost the world's configuration cannot resolve is not a shortfall, so it is named by its
  // reason through a key of its own; the joining sentence is copy a translator must reach.
  function currencyTileLabel(slot) {
    if (slot.issue) {
      return localize('FABRICATE.App.Crafting.Slots.TileCurrencyUnavailable', {
        name: slot.name,
        issue: slot.issue,
      });
    }
    const key = CURRENCY_LABEL_KEYS[slot.state] ?? CURRENCY_LABEL_KEYS[SLOT_STATE.SHORT];
    return localize(key, { name: slot.name });
  }

  // An All-of reads as one tile: the parts met out of the parts total, never a have/need ratio.
  function allOfWords(entry) {
    return { name: entry.spokenName || entry.name, met: entry.have, total: entry.need };
  }

  function allOfPip(entry) {
    return localize('FABRICATE.App.Crafting.Slots.AllOfPartsPip', {
      met: entry.have,
      total: entry.need,
    });
  }

  function tileLabel(slot) {
    if (slot.isAllOf) {
      const key =
        slot.state === SLOT_STATE.MET
          ? 'FABRICATE.App.Crafting.Slots.AllOfTileMet'
          : 'FABRICATE.App.Crafting.Slots.AllOfTileShort';
      return localize(key, allOfWords(slot));
    }
    if (slot.isCurrency) return currencyTileLabel(slot);
    const key = STATE_LABEL_KEYS[slot.state] ?? STATE_LABEL_KEYS[SLOT_STATE.SHORT];
    return localize(key, { name: slot.name, have: slot.have, need: slot.need });
  }

  // The currency reason belongs to the world's configuration, not to one requirement, so it
  // renders once for the rail. It arrives composed in English from the affordance layer.
  const currencyIssue = $derived(items.find((slot) => slot.isCurrency && slot.issue)?.issue ?? '');

  // Plurals are two whole literal keys: a concatenated suffix strands the leaf under the
  // lang-key orphan guard.
  function optionsLabel(count) {
    return count === 1
      ? localize('FABRICATE.App.Crafting.Slots.OptionsOne', { count })
      : localize('FABRICATE.App.Crafting.Slots.OptionsMany', { count });
  }

  // A choice the player has not picked from and whose default falls short is a to-do.
  function unchosen(slot) {
    return slot.kind === SLOT_KIND.CHOICE && slot.state === SLOT_STATE.PARTIAL;
  }

  // A slot with alternatives states their count whichever kind of option is chosen. A choice the
  // player has not picked from states the to-do instead: its tile differs from a short one by
  // ink alone.
  function disclosureText(slot) {
    if (slot.choiceCount > 1) {
      return unchosen(slot)
        ? localize('FABRICATE.App.Crafting.Slots.ChooseOne', { count: slot.choiceCount })
        : optionsLabel(slot.choiceCount);
    }
    if (slot.kind === SLOT_KIND.ESSENCE) {
      return slot.have > 0
        ? localize('FABRICATE.App.Crafting.Slots.EditPool')
        : localize('FABRICATE.App.Crafting.Slots.AddItems');
    }
    return localize('FABRICATE.App.Crafting.Slots.Change');
  }

  // A slot and an option share the art fields.
  function tileArt(entry) {
    if (entry.isAllOf) return resolveCraftingArt(null, ALL_OF_GLYPH);
    if (entry.isEssence) {
      return { art: '', icon: normalizeEssenceIcon(entry.icon), tint: entry.colorToken || '' };
    }
    return resolveCraftingArt(entry.img, 'fa-solid fa-cube');
  }

  const optionChoices = $derived(
    new Map(
      (Array.isArray(choices) ? choices : [])
        .filter((choice) => choice?.kind === 'option' && Array.isArray(choice.options))
        .map((choice) => [choice.groupId, choice])
    )
  );

  // A met alternative names its held-against-needed pair; a short one is named plainly, because
  // its shortfall is the visible sentence that describes it. The `wrapperProps` are the smoke harness's.
  function allOfAlternativeOf(slot, choice, option) {
    const short = option.satisfied !== true;
    const words = allOfWords(option);
    return {
      ...tileArt(option),
      id: String(option.optionIndex),
      optionIndex: option.optionIndex,
      name: option.name,
      label: short
        ? localize('FABRICATE.App.Crafting.Io.ChooseOption', { name: words.name })
        : localize('FABRICATE.App.Crafting.Slots.AllOfTileMet', words),
      reading: short ? localize('FABRICATE.App.Crafting.Slots.AllOfTileShort', words) : '',
      pip: allOfPip(option),
      short,
      selected: option.optionIndex === choice.selectedOptionIndex && !unchosen(slot),
      wrapperProps: {
        class: 'crafting-alt-option',
        'data-option-index': option.optionIndex,
        title: option.name,
      },
    };
  }

  function alternativeOf(slot, choice, option) {
    if (option.isAllOf) return allOfAlternativeOf(slot, choice, option);
    const short = option.isCurrency ? option.affordable === false : option.satisfied !== true;
    const keys = option.isCurrency ? CURRENCY_LABEL_KEYS : STATE_LABEL_KEYS;
    const words = { name: option.name, have: option.have, need: option.need };
    return {
      ...tileArt(option),
      id: String(option.optionIndex),
      optionIndex: option.optionIndex,
      name: option.name,
      label: short
        ? localize('FABRICATE.App.Crafting.Io.ChooseOption', { name: option.name })
        : localize(keys[SLOT_STATE.MET], words),
      reading: short ? localize(keys[SLOT_STATE.SHORT], words) : '',
      pip: option.isCurrency ? option.costLabel || '' : haveOfNeedText(option.have, option.need),
      short,
      selected: option.optionIndex === choice.selectedOptionIndex && !unchosen(slot),
      wrapperProps: { class: 'crafting-alt-option', 'data-option-index': option.optionIndex },
    };
  }

  function alternativesOf(slot) {
    const choice = slot.slotId ? optionChoices.get(slot.slotId) : null;
    return choice ? choice.options.map((option) => alternativeOf(slot, choice, option)) : [];
  }

  // A currency slot draws no pip: its `need` is a price and its `have` is always 0.
  function slotPip(slot) {
    if (slot.isAllOf) return allOfPip(slot);
    return slot.isCurrency ? '' : `${slot.have}/${slot.need}`;
  }

  function chooserSlot(slot) {
    return {
      ...tileArt(slot),
      key: slot.key,
      slotId: slot.slotId,
      kind: slot.kind,
      state: slot.state,
      name: slot.name,
      label: tileLabel(slot),
      description: slot.description,
      pip: slotPip(slot),
      affordance: disclosureText(slot),
      tileId: `fabricate-slot-${slot.key}`,
      alternatives: alternativesOf(slot),
    };
  }

  // A one-option All-of spends every part on every craft, so each part draws as a fixed slot.
  function partSlots(slot) {
    return slot.parts.map((part, index) => ({
      ...slot,
      key: `${slot.key}:${index}`,
      slotId: null,
      kind: SLOT_KIND.FIXED,
      isAllOf: false,
      isCurrency: part?.isCurrency === true,
      state: part?.satisfied === true ? SLOT_STATE.MET : SLOT_STATE.SHORT,
      name: String(part?.name ?? ''),
      description: String(part?.description ?? ''),
      img: part?.img ?? null,
      have: Number(part?.have) || 0,
      need: Number(part?.need) || 0,
      issue: '',
    }));
  }

  const rowSlots = $derived(
    items.flatMap((slot) => {
      if (slot.band) return [];
      return slot.isAllOf && !optionChoices.has(slot.groupId) ? partSlots(slot) : [slot];
    })
  );
  const chooserSlots = $derived(rowSlots.map(chooserSlot));

  const bands = $derived(
    items
      .filter((slot) => slot.band && optionChoices.has(slot.groupId))
      .map((slot) => optionChoices.get(slot.groupId))
  );
  // The heading claims every row is always used, so a row that is itself a choice drops it.
  const alwaysUsed = $derived(rowSlots.every((slot) => !optionChoices.has(slot.groupId)));
  let bandAnnouncement = $state('');

  function chooseFrame(choice, frameId) {
    if (readOnly) return;
    bandAnnouncement = bandChoiceAnnouncement(choice, frameId);
    onChooseOption?.(choice.groupId, { optionIndex: Number(frameId) });
  }

  // Auto-advance moves the open chooser without moving focus, so the change is spoken; naming
  // the open slot makes the text change exactly when the open chooser does.
  const openSlot = $derived(
    items.find((slot) => slot.interactive && slot.slotId === openSlotId) ?? null
  );
  const liveText = $derived.by(() => {
    if (announcement) return announcement;
    if (bandAnnouncement) return bandAnnouncement;
    if (readOnly || !openSlot) return '';
    return localize('FABRICATE.App.Crafting.Slots.NowShowing', { name: openSlot.name });
  });
</script>

{#snippet region()}
  <div class="requirement-rail-body">
    <div class="requirement-rail-header">
      <KickerHeading
        label={localize('FABRICATE.App.Crafting.Slots.Title')}
        hint={readOnly ? '' : localize('FABRICATE.App.Crafting.Slots.Hint')}
      />
      {#if canPickForMe}
        <!-- No aria-label: the visible span names the button and `title` carries the hint, so
             the accessible name contains the visible label (WCAG 2.5.3). -->
        <Button
          role="ghost"
          class="requirement-rail-wand"
          data-requirement-pick-for-me=""
          title={localize('FABRICATE.App.Crafting.Slots.PickForMeHint')}
          onclick={() => onPickForMe?.()}
        >
          <i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>
          <span>{localize('FABRICATE.App.Crafting.Slots.PickForMe')}</span>
        </Button>
      {/if}
    </div>

    {#if readOnly}
      <p class="requirement-rail-hint" data-requirement-rail-readonly>
        {localize(
          inProgress
            ? 'FABRICATE.App.Crafting.Slots.ReadOnlyInProgress'
            : 'FABRICATE.App.Crafting.Slots.ReadOnly'
        )}
      </p>
    {/if}

    <!-- Before the tiles, so assistive tech reaches the cause before the requirements it
         explains. Reason and directive are one paragraph: the reason alone names nobody who
         can fix it. -->
    {#if currencyIssue}
      <p class="requirement-rail-issue" data-requirement-rail-issue>
        {currencyIssue}
        {localize('FABRICATE.App.Crafting.Slots.CurrencySetupDirective')}
      </p>
    {/if}

    {#if bands.length > 0 && chooserSlots.length > 0 && alwaysUsed}
      <KickerHeading
        label={localize('FABRICATE.App.Crafting.Band.Fixed')}
        hint={localize('FABRICATE.App.Crafting.Band.FixedHint')}
        data-requirement-rail-region
      />
    {/if}

    <RequirementChooser
      slots={chooserSlots}
      {openSlotId}
      {readOnly}
      {panelId}
      ariaLabel={localize('FABRICATE.App.Crafting.Slots.Title')}
      alternativesLabel={localize('FABRICATE.App.Crafting.Io.AlternativesTitle')}
      panel={chooser}
      onToggle={(slotId) => {
        bandAnnouncement = '';
        onOpenSlot?.(slotId);
      }}
      onChoose={(slot, alternative) =>
        onChooseOption?.(slot.slotId, { optionIndex: alternative.optionIndex })}
      data-requirement-rail-slots
    />

    {#each bands as choice (choice.groupId)}
      {@const band = choiceBandFrames(choice, { artOf: tileArt, locked: readOnly })}
      <ChoiceBand
        frames={band.frames}
        chosenId={band.chosenId}
        locked={readOnly}
        label={band.title}
        hint={readOnly ? '' : localize('FABRICATE.App.Crafting.Band.Hint')}
        orLabel={localize('FABRICATE.App.Crafting.Band.Or')}
        onChange={(frameId) => chooseFrame(choice, frameId)}
        data-requirement-band={choice.groupId}
      />
    {/each}

    <p class="visually-hidden" role="status" aria-live="polite" data-requirement-rail-live>
      {liveText}
    </p>
  </div>
{/snippet}

{#if items.length > 0}
  {#if nested}
    <section data-recipe-section="requirement-rail">
      {@render region()}
    </section>
  {:else}
    <InspectorCard
      data-recipe-section="requirement-rail"
      ariaLabel={localize('FABRICATE.App.Crafting.Slots.Title')}
    >
      {@render region()}
    </InspectorCard>
  {/if}
{/if}

<style>
  .requirement-rail-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
  }

  .requirement-rail-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
  }

  .requirement-rail-hint {
    margin: 0;
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  /* Warning, not danger: an unfinished currency setup is not the player's fault,
     and red on this surface already means "you cannot afford this". */
  .requirement-rail-issue {
    margin: 0;
    font-size: 12px;
    color: var(--fab-warning-text);
  }
</style>
