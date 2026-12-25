<!-- Svelte 5 runes mode -->
<!--
  Per-activity modifier SELECTION editor.

  A crafting system defines ONE named modifier library, authored in ONE place, which this card
  deep-links to. THIS CARD AUTHORS NO ENTRY, ON ANY ACTIVITY: two editors for one array is how
  two screens come to disagree about which wrote last. What stays is the SELECTION — the
  COMBINATION RULE, the PICK CAP (where ABSENT means unlimited) and the DEFAULT ELIGIBLE SET —
  with `MODIFIER_POLICIES` and `policyDefersSelection` as the sources for the rule list, its
  order and which two rules defer.

  The two cards, the six-label eligibility vocabulary, where the rule-keyed description sits, the
  reflow and the single empty-library sentence are required by `ui-entity-editors/spec.md` → "Recipe
  crafting-check modifier control" → "Checks studio — combination rule and pick cap". Rendered for
  every sub-tab, INCLUDING those where the library reaches no roll, which is the defect this card
  reports rather than hides. Controlled, and it emits no library patch.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import Chip from '../../../components/Chip.svelte';
  import Button from '../../../components/Button.svelte';
  import RadioCardGroup from '../../../components/RadioCardGroup.svelte';
  import { localizeOptions, localizeOr } from '../../../util/localizeOr.js';
  import { latestRequestHold } from '../../../util/latestRequestHold.js';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Well from '../../../components/Well.svelte';
  import ModifierLibraryRow from '../ModifierLibraryRow.svelte';
  import {
    normalizeModifierPolicy,
    policyDefersSelection,
    resolveHighestModifierCount,
    resolveMaxModifierPicks,
    resolveModifierBounds,
  } from '../../../../../systems/checkModifierResolver.js';
  import { MODIFIER_POLICY_OPTION_ATTR } from './modifierPolicyAttrs.js';
  import {
    ELIGIBILITY_COPY,
    HIGHEST_COUNT_COPY,
    HIGHEST_MANY_COPY,
    INERT_COPY,
    NOT_ELIGIBLE_COPY,
    PLAYER_PICKS_CAP_COPY,
    PLAYER_PICKS_GATHERING_COPY,
    POLICY_OPTIONS,
    SUBJECT_COPY,
  } from './modifierPolicyCopy.js';

  const DEFAULT_MODIFIER_ICON = 'fa-solid fa-dice-d20';
  // The cap hint is the ONLY place "empty means unlimited" is stated, so the input describes
  // itself with it.
  const MAX_PICKS_HINT_ID = 'manager-crafting-modifier-max-picks-hint';
  const HIGHEST_COUNT_HINT_ID = 'manager-crafting-modifier-highest-count-hint';

  let {
    // Which activity's SELECTION this card edits: the `bySubject` vocabulary and the gathering
    // notices, and NOTHING about editability.
    activity = 'crafting',
    modifiers = [],
    defaultModifierIds = [],
    // `{defaultModifierPolicy, maxModifierPicks, highestModifierCount}` as stored, uncoerced: an
    // absent cap means unlimited and an absent count means 1, which the resolver answers.
    selection = {},
    // Why the catalogue reaches no roll, or '' when it does; each cause needs a different remedy,
    // so it is passed rather than derived from one boolean.
    inertCause = '',
    // Navigate to the surface that authors the library; a null default keeps this mountable.
    onEditLibrary = null,
    onChange = () => {},
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const subjectCopy = $derived(SUBJECT_COPY[activity] || SUBJECT_COPY.crafting);
  const policyHeading = text(
    'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyHeading',
    'How they combine'
  );
  // `highest` names its count once it keeps more than one.
  const highestCount = $derived(resolveHighestModifierCount(selection));
  const highestMany = (key, fallback) => localizeOr(key, fallback, { n: highestCount });
  const policyOptions = $derived(
    POLICY_OPTIONS.map((option) => {
      if (option.value === 'bySubject') {
        const label = text(subjectCopy.labelKey, subjectCopy.label);
        return { ...option, label, description: text(subjectCopy.descKey, subjectCopy.desc) };
      }
      if (option.value === 'playerPicks' && activity === 'gathering') {
        return { ...option, ...PLAYER_PICKS_GATHERING_COPY };
      }
      if (option.value !== 'highest' || highestCount < 2) return option;
      // An empty `descKey` keeps `localizeOptions` from re-reading the single-winner sentence.
      const description = highestMany(HIGHEST_MANY_COPY.descKey, HIGHEST_MANY_COPY.desc);
      return { ...option, descKey: '', description };
    })
  );

  const library = $derived(Array.isArray(modifiers) ? modifiers : []);
  // Normalized through the resolver's OWN vocabulary rather than a local mirror, which is also
  // what makes a world carrying the legacy `byRecipe` select `bySubject`.
  const selectedPolicy = $derived(
    normalizeModifierPolicy(selection?.defaultModifierPolicy) ?? 'addAll'
  );
  let heldPolicy = $state('');
  const holdPolicy = latestRequestHold((held) => (heldPolicy = held));
  // Whether the rule defers the selection, and so whether the cap means anything, asked of
  // the resolver rather than a local membership test.
  const defersSelection = $derived(policyDefersSelection(selectedPolicy));
  const eligibility = $derived(ELIGIBILITY_COPY[selectedPolicy] || ELIGIBILITY_COPY.addAll);
  // The cap means a different thing under each selecting rule, so the hint is keyed by rule.
  const maxPicksCopy = $derived(
    selectedPolicy === 'bySubject'
      ? { key: subjectCopy.capKey, fallback: subjectCopy.cap }
      : selectedPolicy === 'playerPicks'
        ? PLAYER_PICKS_CAP_COPY
        : null
  );
  // Routed through the resolver so the field shows the bound the ENGINE would apply, a stored
  // `0`, `-2` or `"three"` all reading as unlimited. `Infinity` → `null` is the unset value.
  const maxPicksLimit = $derived(resolveMaxModifierPicks(selection));
  const maxPicksValue = $derived(Number.isFinite(maxPicksLimit) ? maxPicksLimit : null);
  const maxPicksLabel = $derived(
    text('FABRICATE.Admin.Manager.Checks.Crafting.ModifierMaxPicks', 'Maximum picks')
  );
  // THE CARD'S DESCRIPTION, keyed by RULE — what marking an entry MEANS is this card's subject
  // — and additionally by ACTIVITY under `bySubject`.
  const cardLead = $derived(
    selectedPolicy === 'bySubject'
      ? text(subjectCopy.leadKey, subjectCopy.lead)
      : selectedPolicy === 'highest' && highestCount >= 2
        ? highestMany(HIGHEST_MANY_COPY.leadKey, HIGHEST_MANY_COPY.lead)
        : text(eligibility.leadKey, eligibility.lead)
  );
  // KEYED BY ACTIVITY: this mounts three times, and a duplicate DOM id silently re-points
  // every `aria-describedby` on the page.
  const ELIGIBILITY_INTRO_ID = $derived(`manager-${activity}-modifier-eligibility-intro`);
  // Gated on the catalogue being NON-EMPTY as well as on the cause: the notice reports a
  // CATALOGUE that reaches no roll, and an empty one is not that.
  const inert = $derived(library.length > 0 ? INERT_COPY[inertCause] || null : null);
  const defaultIds = $derived(Array.isArray(defaultModifierIds) ? defaultModifierIds : []);

  // The four SELECTION writes, the whole of what this card persists; none can touch the
  // library, the store's check-modifier saver accepting no library key at all.
  const selectPolicy = (policy) =>
    holdPolicy(policy, () => onChange({ defaultModifierPolicy: policy }));

  const selectMaxPicks = (next) => onChange({ maxModifierPicks: next });
  const selectHighestCount = (next) => onChange({ highestModifierCount: next });
  const highestCountLabel = text(HIGHEST_COUNT_COPY.labelKey, HIGHEST_COUNT_COPY.label);
  const highestLabels = stepperLabels(highestCountLabel);

  function toggleDefault(id, checked) {
    const next = checked
      ? [...new Set([...defaultIds, id])]
      : defaultIds.filter((defaultId) => defaultId !== id);
    onChange({ defaultModifierIds: next });
  }

  // The read-only bounds chip, signed on BOTH ends because a modifier is a signed
  // contribution, and absent entirely on an unbounded entry.
  function boundsChipLabel(modifier) {
    const { min, max } = resolveModifierBounds(modifier);
    if (min === null && max === null) return '';
    const signed = (value) => (value < 0 ? `${value}` : `+${value}`);
    if (min !== null && max !== null) return `${signed(min)} to ${signed(max)}`;
    if (max !== null) {
      return `${text('FABRICATE.Admin.Manager.Checks.Crafting.ModifierBoundsAtMost', 'At most')} ${signed(max)}`;
    }
    return `${text('FABRICATE.Admin.Manager.Checks.Crafting.ModifierBoundsAtLeast', 'At least')} ${signed(min)}`;
  }

  // Which BLOCKING bounds fault this entry has, or `''`. Both make it contribute 0 until
  // repaired, and the Validation route reports the same two. TWO CAUSES, TWO SENTENCES.
  function boundsFault(modifier) {
    const bounds = resolveModifierBounds(modifier);
    if (bounds.inverted) return 'inverted';
    return bounds.unsafe ? 'unsafe' : '';
  }

  const notEligible = $derived(NOT_ELIGIBLE_COPY[selectedPolicy] || NOT_ELIGIBLE_COPY.addAll);

  function isEligible(id) {
    return defaultIds.includes(id);
  }

  function eligibilityLabelOf(id) {
    const state = isEligible(id) ? eligibility : notEligible;
    return text(state.key, state.label);
  }
</script>

<!-- CARD ONE: the library, read-only, with the selection control on each row. -->
<InspectorCard
  flush
  class="manager-checks-card"
  data-crafting-modifier-catalogue={activity}
  data-check-modifier-activity={activity}
>
  <!-- The head carries the deep link at its top right, where every other list in this studio
           puts its "add a row" control. -->
  <div class="manager-checks-card-head">
    <div class="manager-checks-card-head-body">
      <div class="manager-checks-card-heading">
        <!-- `Named modifiers`, a DIFFERENT key from `ModifierCatalogueHeading`, which disambiguates
                             a task's check-modifier pick from its drop rows' character modifiers. -->
        <h3 class="manager-checks-card-title">
          {text('FABRICATE.Admin.Manager.Checks.Crafting.ModifierNamedHeading', 'Named modifiers')}
        </h3>
        {#if onEditLibrary}
          <Button
            class="manager-checks-card-head-link"
            data-crafting-modifier-edit-link
            onclick={() => onEditLibrary()}
          >
            {text(
              'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEditCatalogue',
              'Edit in system settings'
            )}
            <i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i>
          </Button>
        {/if}
      </div>
      <!-- The RULE'S OWN SENTENCE, above the rows that do the marking rather than under the grid
                       that sets the rule, and keeping the `aria-describedby` target id. -->
      <p
        class="manager-checks-card-description"
        id={ELIGIBILITY_INTRO_ID}
        data-crafting-modifier-defaults={selectedPolicy}
      >
        {cardLead}
      </p>
    </div>
  </div>

  <div class="manager-checks-card-body is-stack" data-crafting-modifier-rows>
    {#if activity === 'gathering'}
      <!-- One line naming what these are against a drop rule's character modifiers, the other
           concept the gathering screens use the word for. -->
      <p class="manager-muted" data-gathering-modifier-disambiguation>
        {text(
          'FABRICATE.Admin.Manager.Checks.Gathering.ModifierDisambiguation',
          'Check modifiers add to the rolled formula in Simple, Routed by check and Progressive, not to a drop rule’s chance.'
        )}
      </p>
    {/if}

    {#if inert}
      <Well tone="warning" role="note" data-crafting-modifier-inert={inertCause}>
        <p class="manager-modifier-inert">
          <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
          <span>
            <strong
              >{text(
                'FABRICATE.Admin.Manager.Checks.Crafting.ModifierInertHeading',
                'These modifiers reach no roll'
              )}</strong
            >
            {text(inert.key, inert.fallback)}
          </span>
        </p>
      </Well>
    {/if}

    {#if library.length === 0}
      <!-- ONE sentence on every activity, naming the surface that does add an entry. -->
      <p class="manager-muted" data-crafting-modifier-empty="linked">
        {text(
          'FABRICATE.Admin.Manager.Checks.Crafting.ModifierCatalogueEmptyLinked',
          'This world has no modifiers yet. They are defined once, in System settings › Modifiers.'
        )}
      </p>
    {/if}

    {#each library as modifier (modifier.id)}
      <!-- ONE ROW, ONE LINE, a DIRECT child of the rows list so the list's own rhythm separates
           entries, and READ-ONLY on EVERY activity. The eligibility pill at the end is NOT part of
           that: which entries an activity applies is what this screen owns. -->
      <!-- THE ROW IS `ModifierLibraryRow`. The Tool Studio's check-bonus picker draws the same
           world modifier library and calls the same row, which stops two screens presenting one
           concept from two copies. -->
      <ModifierLibraryRow
        as="div"
        icon={modifier.icon || DEFAULT_MODIFIER_ICON}
        label={modifier.label || modifier.id}
        expression={modifier.expression}
        rowAttributes={{ 'data-crafting-modifier-row': modifier.id }}
        iconAttributes={{ 'data-crafting-modifier-readonly-icon': true }}
        labelAttributes={{ 'data-crafting-modifier-readonly': 'label' }}
        expressionAttributes={{ 'data-crafting-modifier-readonly': 'expression' }}
      >
        {#if boundsChipLabel(modifier)}
          <Chip density="row" class="manager-modifier-bounds-chip">{boundsChipLabel(modifier)}</Chip
          >
        {/if}
        {#if modifier.isRollExpression}
          <!-- A rolling entry is APPENDED AS DICE to this check's formula, so the chip is a neutral
                         fact rather than a warning: the dice reach the roll and show on the card. -->
          <Chip density="row" class="manager-modifier-roll-chip" data-crafting-modifier-roll
            >{text('FABRICATE.Admin.Manager.Checks.Crafting.ModifierRollTag', 'Rolls dice')}</Chip
          >
        {/if}

        <!-- THE ELIGIBILITY CONTROL, and it IS the pill: a real `aria-pressed` toggle button carrying
             the row's accessible name, pointed at the rule's sentence above, last on the row, with
             nothing interactive nested inside it. The off state changes the word AND unlights the dot,
             so it is never carried by colour alone. -->
        <button
          type="button"
          class="manager-modifier-eligibility"
          class:is-on={isEligible(modifier.id)}
          aria-pressed={isEligible(modifier.id)}
          aria-label={`${modifier.label || modifier.id} — ${eligibilityLabelOf(modifier.id)}`}
          aria-describedby={cardLead ? ELIGIBILITY_INTRO_ID : undefined}
          data-crafting-modifier-eligibility={modifier.id}
          data-crafting-modifier-eligibility-input={modifier.id}
          onclick={() => toggleDefault(modifier.id, !isEligible(modifier.id))}
        >
          <span class="manager-modifier-eligibility-dot" aria-hidden="true"></span>
          {eligibilityLabelOf(modifier.id)}
        </button>
      </ModifierLibraryRow>

      {#if boundsFault(modifier)}
        <p
          class="manager-modifier-bounds-error"
          role="note"
          data-crafting-modifier-bounds-invalid={modifier.id}
          data-crafting-modifier-bounds-cause={boundsFault(modifier)}
        >
          {#if boundsFault(modifier) === 'inverted'}
            {text(
              'FABRICATE.Admin.Manager.Checks.Crafting.ModifierBoundsInverted',
              'This modifier’s minimum is above its maximum, so it contributes nothing until you fix the two values.'
            )}
          {:else}
            {text(
              'FABRICATE.Admin.Manager.Checks.Crafting.ModifierBoundsUnsafe',
              'This modifier’s bound is too large or too small to appear in a roll formula, so it contributes nothing until you fix it.'
            )}
          {/if}
        </p>
      {/if}
    {/each}

    <!-- THE NOTE THAT CLOSES THE CARD: a standing pointer to the surface that owns the entries,
             read AFTER them. -->
    <p class="manager-modifier-library-note" role="note" data-crafting-modifier-library-note>
      <i class="fas fa-circle-info" aria-hidden="true"></i>
      <span>
        {text(
          'FABRICATE.Admin.Manager.Checks.Crafting.ModifierLibraryNote',
          'These are defined once for the whole world, in system settings — this check only decides which of them apply and how.'
        )}
      </span>
    </p>
  </div>
</InspectorCard>

<!-- CARD TWO: how the marked entries reduce to the one number the roll gets, in its own
     studio card rather than under an uppercase micro-label. -->
<InspectorCard flush class="manager-checks-card" data-crafting-modifier-policy-card="">
  <div class="manager-checks-card-head">
    <div class="manager-checks-card-head-body">
      <h3 class="manager-checks-card-title">{policyHeading}</h3>
      <p class="manager-checks-card-description">
        {text(
          'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyLead',
          'Which of the named modifiers reach the check, and how they combine.'
        )}
      </p>
    </div>
  </div>

  <div class="manager-checks-card-body">
    <!-- TWO columns, so the group is a 2x2: at this much copy per card, three columns packs too
         much text into each. `--manager-radio-card-columns` is a FIXED track count, never
         `auto-fit`, so the count IS the layout — four options at 2 columns is a clean 2x2 with no
         orphan row, and it puts the two selecting rules together, which is the distinction the pick
         cap applies to. It REFLOWS to 1x4 rather than overflowing at a narrow pane, the card
         declaring itself a container in the style block below. -->
    <RadioCardGroup
      legend={policyHeading}
      options={localizeOptions(policyOptions)}
      value={heldPolicy || selectedPolicy}
      groupName={`check-modifier-policy-${activity}`}
      columns={2}
      data-crafting-modifier-policy
      optionDataAttr={MODIFIER_POLICY_OPTION_ATTR}
      onChange={selectPolicy}
    />

    {#if selectedPolicy === 'highest'}
      <!-- The count `highest` keeps, in the cap's row box; it writes only `highestModifierCount`. -->
      <div class="manager-modifier-max-picks" data-crafting-modifier-highest-count-block>
        <div class="manager-modifier-max-picks-body">
          <h4 class="manager-checks-card-subheading">{highestCountLabel}</h4>
          <p class="manager-modifier-max-picks-hint" id={HIGHEST_COUNT_HINT_ID}>
            {text(HIGHEST_COUNT_COPY.hintKey, HIGHEST_COUNT_COPY.hint)}
          </p>
        </div>
        <Field
          as="div"
          class="manager-modifier-max-picks-field"
          data-crafting-modifier-highest-count={String(highestCount)}
        >
          <Stepper
            value={highestCount}
            min={1}
            fill
            ariaLabel={highestLabels.ariaLabel}
            decrementLabel={highestLabels.decrementLabel}
            incrementLabel={highestLabels.incrementLabel}
            inputProps={{
              'data-crafting-modifier-highest-count-input': '',
              'aria-describedby': HIGHEST_COUNT_HINT_ID,
            }}
            onChange={selectHighestCount}
          />
        </Field>
      </div>
    {/if}

    {#if defersSelection && maxPicksCopy}
      <!-- Shown under the two SELECTING rules only, a cap on a selection nobody makes being a
                 control with no effect. Membership comes from the resolver, not a local list. -->
      <div class="manager-modifier-max-picks" data-crafting-modifier-max-picks-block>
        <div class="manager-modifier-max-picks-body">
          <!-- A sentence-case `<h4>`, NOT the uppercase micro-label this card wore. -->
          <h4 class="manager-checks-card-subheading">{maxPicksLabel}</h4>
          <p class="manager-modifier-max-picks-hint" id={MAX_PICKS_HINT_ID}>
            {text(maxPicksCopy.key, maxPicksCopy.fallback)}
          </p>
        </div>
        <!-- `<div>`, not `<label>`: see the NAMING contract in `Stepper.svelte`. No caption
             span either — the `<h4>` beside it IS this field's visible label — and the
             Stepper's `ariaLabel` repeats that heading verbatim, so the accessible name still
             starts with the visible one (WCAG 2.5.3 Label in Name). -->
        <Field
          as="div"
          class="manager-modifier-max-picks-field"
          data-crafting-modifier-max-picks={maxPicksValue === null
            ? 'unlimited'
            : String(maxPicksValue)}
        >
          <Stepper
            value={maxPicksValue}
            allowUnset
            min={1}
            fill
            placeholder={text(
              'FABRICATE.Admin.Manager.Checks.Crafting.ModifierMaxPicksUnlimited',
              'Unlimited'
            )}
            {...stepperLabels(maxPicksLabel)}
            inputProps={{
              'data-crafting-modifier-max-picks-input': '',
              'aria-describedby': MAX_PICKS_HINT_ID,
            }}
            onChange={selectMaxPicks}
          />
        </Field>
      </div>
    {/if}
  </div>
</InspectorCard>

<style>
  /* The card is the host the option cards' reflow queries: without it the grid answers the
       manager's own `fabricate-option-host` and reflows only when the whole manager is narrow.
       `:global()` because `InspectorCard` writes the element; each half stays at (0,2,0). */
  :global(.fabricate-card[data-crafting-modifier-catalogue]),
  :global(.fabricate-card[data-crafting-modifier-policy-card]) {
    container: fabricate-option-host / inline-size;
  }

  /* THE ROW'S CHIPS ARE `Chip` AT `density="row"`, NOT STYLED HERE. Restating the row scale's
       GEOMETRY here RENDERS correctly — this block and `Chip.svelte`'s own scoped block are both
       unlayered, where `styles/fabricate.css` imports at `layer(modules)` and could never win, so
       ordinary specificity decides it and a local four-class rule beats the primitive's own. That
       is exactly the problem, and it is what `manager-layout.test.js`'s hand-rolled-chip ratchet
       greps every non-primitive file for: rendering right was never the bar, one owner is.

       What stays here is layout CONTEXT rather than the chip's geometry. RE-ANCHORED ON THE CARD
       for the reason the rule above records: the row moved into `ModifierLibraryRow`, so its class
       carries THAT component's hash. Each half stays at the (0,3,0) the scoped form had. */
  :global(.fabricate-card[data-crafting-modifier-catalogue] .manager-modifier-bounds-chip),
  :global(.fabricate-card[data-crafting-modifier-catalogue] .manager-modifier-roll-chip) {
    flex: 0 0 auto;
  }

  .manager-modifier-bounds-error {
    margin-block: 0 var(--fab-space-2xs);
    color: var(--fab-danger-text);
    font-size: 0.68rem;
    line-height: 1.4;
  }

  /* The top-of-list notice, in a warning well: a selection that reaches no roll. */
  .manager-modifier-inert {
    display: flex;
    /* Not `stretch`, which floats the icon halfway down a three-line note. */
    align-items: flex-start;
    gap: var(--fab-space-2);
    margin-block: 0;
    color: var(--fab-warning-text);
    font-size: 0.7rem;
    line-height: 1.45;
  }

  .manager-modifier-inert > i {
    /* Share the paragraph's line box. */
    flex: 0 0 auto;
    line-height: inherit;
  }

  .manager-modifier-inert strong {
    margin-right: var(--fab-space-1);
  }

  /* The cap is a one-to-three-digit field in a full-width inspector panel, so `fill` alone
     would stretch a stepper across ~700px for two characters. `Stepper`'s header names this
     case: where the slot has no intrinsic width, cap it in the LAYOUT context rather than
     dropping `fill`, an unfilled `.fab-stepper` still being a stretched flex item. 160px is
     the width the other four such call sites use.

     `:global(...)` chained with `.fabricate-field`, because this class sits on a `<Field>` and a
     scoped rule cannot reach a class a component hands to a child. The compound is not
     decoration: it restores the (0,2,0) the scoped form had. */
  :global(.fabricate-field.manager-modifier-max-picks-field) {
    flex: 0 0 auto;
    width: 160px;
    max-width: 160px;
    margin: 0;
  }
</style>
