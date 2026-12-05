<!-- Svelte 5 runes mode -->
<!--
  RECIPE DIFFICULTY TIERS — named difficulties a record can pick, each with its own DC, used by
  the simple check in static DC mode and the routed check in relative type only. Controlled.

  IT IS A LIST OF ROWS in the same shape the Outcomes screen draws its outcome tiers, rendering
  the SAME `.manager-checks-tier-*` contract as `CraftingCheckEditor`; the column-header row goes
  with the table, one text field and one number needing none once labelled.

  The row renders through `SortableList` (issue 1512), which draws the numbered badge, the rocker,
  the delete and the polite announcement; the library's section 16 carries the ruling.

  Under a character value (issue 2005) a tier names its difficulty ADJUSTMENT instead of a DC; a
  tier without one reads `—` and says so, and its kept DC is left untouched. Under a counting check
  (issue 2006) a tier names the successes it needs the same way, never reading its DC as a count.
-->
<script>
  import { normalizeCheckEvaluation } from '../../../../../systems/normalize/checkEvaluation.js';
  import { localize } from '../../../util/foundryBridge.js';
  import Button from '../../../components/Button.svelte';
  import { randomId as newId } from '../../../../../utils/randomId.js';
  import SortableList from '../../../components/SortableList.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import {
    MULTIPLIER_STOPS,
    formatCheckAdjustment,
    parseCheckAdjustment,
  } from './checkAdjustmentLabel.js';

  let {
    tiers = [],
    defaultDc = 0,
    // Whether a tier's DC anchors the OUTCOME BANDS or simply replaces the base DC. One card,
    // two true sentences; one sentence would be wrong on one of the two screens.
    anchorsBands = false,
    evaluation = null,
    // An iterative check's own copy: the card's title, lead and empty text, and
    // `usage(tier)`, the sentence naming what uses each tier.
    title = '',
    lead = '',
    emptyText = '',
    usage = null,
    onChange = () => {},
  } = $props();

  const normalized = $derived(normalizeCheckEvaluation(evaluation));
  const count = $derived(normalized.product === 'count');
  const attribute = $derived(!count && normalized.target.source === 'attribute');
  // The field a row edits and its missing sentence: successes, an adjustment, or the DC.
  const field = $derived.by(() => {
    if (count) return 'successes';
    return attribute ? 'adjustment' : 'dc';
  });
  const missing = (tier) => field !== 'dc' && tier[field] == null;
  const kind = $derived(normalized.target.adjustmentKind);
  const formatAdjustment = (value) => formatCheckAdjustment(kind, value);
  const parseAdjustment = (value) => parseCheckAdjustment(kind, value);

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const list = $derived(Array.isArray(tiers) ? tiers : []);

  // Named once: the row's micro label, the stepper's accessible name and the shared adjunct
  // strings' `{label}` slot all read it.
  const dcLabel = $derived.by(() => {
    if (count) return text('FABRICATE.Admin.Manager.Checks.Count.Tiers.Unit', 'Successes');
    if (attribute)
      return text('FABRICATE.Admin.Manager.Checks.Evaluation.Adjustment', 'Adjustment');
    return normalized.direction === 'under'
      ? text('FABRICATE.Admin.Manager.Checks.Evaluation.Target', 'Target')
      : text('FABRICATE.Admin.Manager.Checks.Crafting.TierDc', 'DC');
  });

  // Named once: the card's heading and the list's own `aria-label` are the same sentence.
  const tiersTitle = $derived(
    title || text('FABRICATE.Admin.Manager.Checks.Crafting.TiersTitle', 'Recipe difficulty tiers')
  );

  // A counting tier also starts at the check's own successes needed; a summing one adds none, so a
  // later switch to count still asks for them.
  function addTier() {
    const tier = { id: newId(), name: '', dc: Number(defaultDc) || 0 };
    onChange([...list, count ? { ...tier, successes: normalized.pool.required } : tier]);
  }

  function updateTier(id, patch) {
    onChange(list.map((tier) => (tier.id === id ? { ...tier, ...patch } : tier)));
  }

  function removeTier(id) {
    onChange(list.filter((tier) => tier.id !== id));
  }

  // Both inputs are the shared list's (issue 1512) — the drag source, the grip, the arrow keys,
  // the rocker and the announcement. This surface keeps only the array move.

  /** Move one row, clamped. A move to where it already is emits nothing. */
  function moveTier(from, to) {
    if (from < 0 || from >= list.length) return;
    const target = Math.min(Math.max(to, 0), list.length - 1);
    if (target === from) return;
    const next = [...list];
    const [moved] = next.splice(from, 1);
    next.splice(target, 0, moved);
    onChange(next);
  }

  const tiersLead = $derived.by(() => {
    if (lead) return lead;
    if (count) {
      return text(
        'FABRICATE.Admin.Manager.Checks.Count.Tiers.Lead',
        'A recipe picks one of these; it sets how many successes the roll needs.'
      );
    }
    if (attribute) {
      return text(
        'FABRICATE.Admin.Manager.Checks.Evaluation.TiersLeadAttribute',
        'A recipe picks one of these; it adjusts the character value before the roll.'
      );
    }
    return anchorsBands
      ? text(
          'FABRICATE.Admin.Manager.Checks.Crafting.TiersLeadBands',
          'A recipe picks one of these; its DC anchors the outcome bands on the Outcomes section.'
        )
      : text(
          'FABRICATE.Admin.Manager.Checks.Crafting.TiersLead',
          'A recipe picks one of these; its DC replaces the base DC above.'
        );
  });

  // Validation's control for a tier without successes is the first such tier's stepper.
  const firstMissing = $derived(count ? list.find((tier) => tier.successes == null) : undefined);

  const uid = $props.id();
  const missingId = (tier) => `${uid}-tier-adjustment-missing-${tier.id}`;

  function tierName(tier) {
    return tier.name || text('FABRICATE.Admin.Manager.Checks.Crafting.UnnamedTier', 'Unnamed tier');
  }
</script>

<!-- The title and its description STACK, which is what the wrapping element is for: the head
     is a flex row, and the routed editor's `is-inline` variant is the exception. -->
<div class="manager-checks-card-head">
  <div>
    <h3 class="manager-checks-card-title">
      {tiersTitle}
    </h3>
    <p class="manager-checks-card-description">
      {tiersLead}
    </p>
  </div>
</div>

<div class="manager-checks-card-body is-stack">
  {#if list.length === 0}
    <p class="manager-muted" data-tiers-empty>
      {emptyText ||
        (count
          ? text(
              'FABRICATE.Admin.Manager.Checks.Crafting.NoTiersCount',
              'No tiers yet. Add named tiers a recipe can select to set how many successes it needs.'
            )
          : text(
              'FABRICATE.Admin.Manager.Checks.Crafting.NoTiers',
              'No tiers yet. Add named tiers a recipe can select to override the DC.'
            ))}
    </p>
    <!-- The adder follows the empty message (issue 1512): with no tiers there is no list for it to
         be a footer of, and an empty state that says "add one" with nothing to press is a dead end. -->
    {@render addTierButton()}
  {:else}
    <SortableList
      items={list}
      itemLabel={tierName}
      ariaLabel={tiersTitle}
      numbered
      removable
      onReorder={(from, to) => moveTier(from, to)}
      onRemove={(tier) => removeTier(tier.id)}
      rowClass={(tier) => `manager-checks-tier-row${missing(tier) ? ' is-invalid' : ''}`}
      rowData={(tier) => ({ 'data-tier-row': tier.id })}
      removeData={() => ({
        'data-remove-tier': '',
        title: text('FABRICATE.Admin.Manager.Checks.Crafting.RemoveTier', 'Remove tier'),
      })}
    >
      {#snippet row(tier)}
        <input
          class="manager-checks-tier-name"
          data-tier-name
          aria-label={text('FABRICATE.Admin.Manager.Checks.Crafting.TierName', 'Name')}
          value={tier.name || ''}
          oninput={(event) => updateTier(tier.id, { name: event.currentTarget.value })}
        />
        <!-- A missing value is named before the unit and describes the stepper it belongs to. -->
        {#if missing(tier)}
          <span
            class="manager-checks-tier-missing"
            id={missingId(tier)}
            data-tier-adjustment-missing={count ? undefined : ''}
            data-tier-successes-missing={count ? '' : undefined}
          >
            {count
              ? text('FABRICATE.Admin.Manager.Checks.Count.Tiers.Missing', 'Set successes needed')
              : text(
                  'FABRICATE.Admin.Manager.Checks.Evaluation.SetAdjustment',
                  'Set an adjustment'
                )}
          </span>
        {/if}
        {#if usage}
          {@const used = usage(tier)}
          <span class="manager-checks-tier-usage" data-tier-usage title={used}>{used}</span>
        {/if}
        <!-- The number is labelled in the row rather than in a column header, so the row stays
             self-describing with no header row above it. `aria-hidden`, because the stepper already
             carries the same word as its own accessible name. -->
        <span class="manager-checks-tier-unit" aria-hidden="true">{dcLabel}</span>
        <!-- `fill`, so the stepper takes the row's pinned track and height rather than sitting in it
             as a narrower inline island. No `allowUnset`: a tier's DC has no absent state, 0 being a
             real DC, and the `data-*` hook rides `inputProps` onto the real `<input>`. `min={0}`
             because -1 is not a DC, and without the clamp one click of the `−` adjunct commits one. -->
        {#if count}
          <!-- Unset is real here: a tier without successes inherits the check's own. -->
          <div class="manager-checks-tier-stepper is-recipe">
            <Stepper
              fill
              allowUnset
              min={0}
              max={20}
              value={tier.successes ?? null}
              placeholder="—"
              {...stepperLabels(dcLabel)}
              inputProps={{
                'data-tier-successes': '',
                'aria-describedby': missing(tier) ? missingId(tier) : undefined,
                'data-validation-target':
                  tier === firstMissing ? 'checks-count-tier-successes' : undefined,
              }}
              onChange={(successes) => updateTier(tier.id, { successes })}
            />
          </div>
        {:else if attribute}
          <div class="manager-checks-tier-stepper is-recipe">
            {#key kind}
              <Stepper
                fill
                allowUnset
                value={tier.adjustment ?? null}
                placeholder="—"
                formatValue={formatAdjustment}
                parseValue={parseAdjustment}
                stops={kind === 'multiply' ? MULTIPLIER_STOPS : []}
                {...stepperLabels(dcLabel)}
                inputProps={{
                  'data-tier-adjustment': '',
                  'aria-describedby': tier.adjustment == null ? missingId(tier) : undefined,
                }}
                onChange={(adjustment) => updateTier(tier.id, { adjustment })}
              />
            {/key}
          </div>
        {:else}
          <div class="manager-checks-tier-stepper is-recipe">
            <Stepper
              fill
              min={0}
              value={tier.dc ?? 0}
              {...stepperLabels(dcLabel)}
              inputProps={{ 'data-tier-dc': '' }}
              onChange={(dc) => updateTier(tier.id, { dc })}
            />
          </div>
        {/if}
      {/snippet}
      {#snippet footer()}
        <li class="manager-checks-tier-add">{@render addTierButton()}</li>
      {/snippet}
    </SortableList>
  {/if}
</div>

{#snippet addTierButton()}
  <Button role="dashed" data-add-tier onclick={addTier}>
    <i class="fas fa-plus" aria-hidden="true"></i>
    <span>{text('FABRICATE.Admin.Manager.Checks.Crafting.AddTier', 'Add difficulty tier')}</span>
  </Button>
{/snippet}

<style>
  /* The empty line takes the card lede's type, `.manager-checks-card-description`, so one card
     draws one body size in every mode. */
  p.manager-muted[data-tiers-empty] {
    color: var(--fab-text-muted);
    font-size: 10.5px;
    font-weight: 400;
    line-height: 1.5;
  }

  /* The prototype's recipe tier stepper width, on the row's 28px rung. */
  .manager-checks-tier-stepper.is-recipe {
    width: 90px;
  }

  /* The prototype's usage sentence takes the row's slack and truncates, its `title` whole, and the
     name beside it keeps the prototype's 220px basis rather than growing over it: scoped under
     `.fabricate-manager`, one class above the stylesheet's base rule, so it wins on specificity
     rather than on load order. Its ink is `--fab-text-muted`, the design system's floor for small
     text a reader needs, where the prototype's subtle ink fails contrast. */
  :global(
    .fabricate-manager
      .manager-checks-tier-row
      input.manager-checks-tier-name:has(~ .manager-checks-tier-usage)
  ) {
    flex: 0 1 220px;
  }

  .manager-checks-tier-usage {
    flex: 1 1 0;
    min-width: 0;
    overflow: hidden;
    color: var(--fab-text-muted);
    font-size: 10px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .manager-checks-tier-missing {
    flex: 0 0 auto;
    color: var(--fab-danger-text);
    font-size: 10px;
    font-weight: 600;
  }
</style>
