<!-- Svelte 5 runes mode -->
<!--
  DIFFICULTY — the number the roll is measured against, and where it comes from. ITS OWN CARD
  because the formula card answers "what is rolled" and this answers "what is it measured
  against"; the second question inside the first card reads as part of the formula.

  `showDcSource` IS A MODEL FACT, NOT A PREFERENCE: the static/dynamic chooser writes `dcMode`
  and `macroUuid`, which only the SIMPLE check slot carries, so a routed check gets the same card
  with `BASE DC` and `COMPARISON` alone rather than a chooser that cannot choose. The record noun
  is a PROP, hard-coding one activity's word being how a gathering screen talks about recipes.

  The target source is a fixed DC or a character value that difficulty adjusts. Every
  switch writes only its own field, so the inactive source's DC, expression and adjustments survive
  a round trip. `character` is the Preview-as actor, `{ name, rollData }`.

  A counting check measures against `Successes needed`, its `pool.required`, with no
  target source and no Comparison; `countTiers` are the recipe tiers its readiness grades, or null
  where no required count is graded, and its callouts are Validation's own rows.
-->
<script>
  import { normalizeCheckEvaluation } from '../../../../../systems/normalize/checkEvaluation.js';
  import { localize } from '../../../util/foundryBridge.js';
  import {
    MULTIPLIER_STOPS,
    formatCheckAdjustment,
    parseCheckAdjustment,
  } from './checkAdjustmentLabel.js';
  import CheckCharacterValueField from './CheckCharacterValueField.svelte';
  import { interpolate, underComparisonPhrase } from './checksCopy.js';
  import { countDifficultyCallouts } from './countDifficultyModel.js';
  import {
    SOURCE_OPTIONS,
    SYSTEM_SOURCE_OPTIONS,
    UNTIERED_SOURCE_OPTIONS,
  } from './checkDifficultySourceOptions.js';
  import Callout from '../../../components/Callout.svelte';
  import RadioCardGroup from '../../../components/RadioCardGroup.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import { localizeOptions, localizeOr } from '../../../util/localizeOr.js';

  let {
    dc = 15,
    thresholdMode = 'meet',
    dcMode = 'static',
    showDcSource = false,
    recordNoun = text('FABRICATE.Admin.Manager.Checks.RecordNoun.Crafting', 'recipe'),
    evaluation = null,
    character = null,
    countTiers = null,
    // Whether the screen offers a tier table; without one, a record overrides the number itself.
    offersTiers = true,
    // Gathering's `dcScope`, else null: it names the number; `system` admits no record override.
    scope = null,
    // A caller's own lead, which replaces the evaluation's, and its own choice drawn first.
    description = '',
    source = null,
    onChange = () => {},
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  /**
   * A sentence with `{record}` filled in, resolved BEFORE it reaches `RadioCardGroup`: that
   * primitive takes no interpolation data, so a placeholder handed to it as a KEY renders the
   * literal braces in every world that HAS the key — the fallback path looking right and the
   * localized path not.
   */
  function sentence(key, fallback) {
    return interpolate(text(key, fallback), { record: recordNoun });
  }

  // The activity's check slot holds the tiers, and each record picks one or overrides the number;
  // the descriptions name that record with the same noun the record copy does.
  const owner = (key, fallback) => interpolate(text(key, fallback), { owner: recordNoun });

  const comparison = $derived(thresholdMode === 'exceed' ? 'exceed' : 'meet');
  const resolvedDcMode = $derived(dcMode === 'dynamic' ? 'dynamic' : 'static');
  const normalized = $derived(normalizeCheckEvaluation(evaluation));
  const under = $derived(normalized.direction === 'under');
  const count = $derived(normalized.product === 'count');
  // A counting check reads no target, so a kept character-value target is inert under it.
  const attribute = $derived(!count && normalized.target.source === 'attribute');
  const countCallouts = $derived(
    count
      ? countDifficultyCallouts({ evaluation: normalized, thresholdMode, tiers: countTiers }, text)
      : []
  );
  const adjustmentKind = $derived(normalized.target.adjustmentKind);

  const cmp = $derived(underComparisonPhrase(comparison, text));

  function emitEvaluation(patch) {
    onChange({ evaluation: { ...normalized, ...patch } });
  }

  function emitTarget(patch) {
    emitEvaluation({ target: { ...normalized.target, ...patch } });
  }

  const KIND_OPTIONS = [
    {
      value: 'add',
      label: text('FABRICATE.Admin.Manager.Checks.Evaluation.KindAdd', 'Add a number'),
    },
    {
      value: 'multiply',
      label: text(
        'FABRICATE.Admin.Manager.Checks.Evaluation.KindMultiply',
        'Multiply, rounded down'
      ),
    },
  ];

  const lead = $derived.by(() => {
    if (count) {
      return text(
        'FABRICATE.Admin.Manager.Checks.Count.Difficulty.Lead',
        'How many successes the roll must reach, and where that number comes from.'
      );
    }
    if (attribute) {
      return under
        ? text(
            'FABRICATE.Admin.Manager.Checks.Evaluation.LeadAttributeUnder',
            'The character value the roll must stay {cmp}, and how difficulty adjusts it.'
          ).replaceAll('{cmp}', cmp)
        : text(
            'FABRICATE.Admin.Manager.Checks.Evaluation.LeadAttributeOver',
            'The character value the roll must reach, and how difficulty adjusts it.'
          );
    }
    if (under) {
      return text(
        'FABRICATE.Admin.Manager.Checks.Evaluation.LeadFixedUnder',
        'The number the roll must stay {cmp}, and where that number comes from.'
      ).replaceAll('{cmp}', cmp);
    }
    return text(
      'FABRICATE.Admin.Manager.Checks.Crafting.DifficultyLead',
      'The number the roll is measured against, and where that number comes from.'
    );
  });

  // The two icons are literally what the DC is: an authored number, or a script FILE that
  // returns one — the thing dropped on the card below being a Macro document.
  const DC_MODE_OPTIONS = $derived([
    {
      value: 'static',
      icon: 'fas fa-hashtag',
      labelKey: 'FABRICATE.Admin.Manager.Checks.Crafting.DcStatic',
      fallback: 'Static',
      description: staticDescription(),
    },
    {
      value: 'dynamic',
      icon: 'fas fa-file-code',
      labelKey: 'FABRICATE.Admin.Manager.Checks.Crafting.DcDynamic',
      fallback: 'Dynamic',
      description: dynamicDescription(),
    },
  ]);

  function staticDescription() {
    if (count) {
      return owner(
        'FABRICATE.Admin.Manager.Checks.Count.Difficulty.StaticDesc',
        'Successes needed, set here and per tier; each {owner} picks a tier. The intended route for counting checks.'
      );
    }
    return attribute
      ? owner(
          'FABRICATE.Admin.Manager.Checks.Evaluation.AdjustmentStaticDesc',
          'A base adjustment here, with one per tier; each {owner} picks a tier.'
        )
      : sentence(
          'FABRICATE.Admin.Manager.Checks.Crafting.DcStaticDesc',
          'A fixed DC for every {record}, with optional named difficulty tiers.'
        );
  }

  function dynamicDescription() {
    if (count) {
      return text(
        'FABRICATE.Admin.Manager.Checks.Count.Difficulty.DynamicDesc',
        'A macro returns the successes needed. Use it only when no recipe tier can express the rule.'
      );
    }
    if (!attribute) {
      return sentence(
        'FABRICATE.Admin.Manager.Checks.Crafting.DcDynamicDesc',
        'A macro computes the DC from the ingredients, the {record} and the actor.'
      );
    }
    return under
      ? text(
          'FABRICATE.Admin.Manager.Checks.Evaluation.AdjustmentDynamicUnderDesc',
          'A macro receives the computed target and returns the one to roll under.'
        )
      : text(
          'FABRICATE.Admin.Manager.Checks.Evaluation.AdjustmentDynamicOverDesc',
          'A macro receives the computed target and returns the one to reach.'
        );
  }

  // The DC-source group's `[legendKey, legend]`: the source of whatever number this card sets.
  const dcSourceLegend = $derived.by(() => {
    if (count) {
      return [
        'FABRICATE.Admin.Manager.Checks.Count.Difficulty.SourceTitle',
        'How the successes needed are set',
      ];
    }
    return attribute
      ? [
          'FABRICATE.Admin.Manager.Checks.Evaluation.AdjustmentSourceTitle',
          'How the adjustment is set',
        ]
      : ['FABRICATE.Admin.Manager.Checks.Evaluation.NumberSourceTitle', 'How the number is set'];
  });

  const dcLabel = $derived.by(() => {
    if (count) {
      return text('FABRICATE.Admin.Manager.Checks.Count.Difficulty.Required', 'Successes needed');
    }
    if (attribute) {
      return text('FABRICATE.Admin.Manager.Checks.Evaluation.BaseAdjustment', 'Base adjustment');
    }
    if (under) return text('FABRICATE.Admin.Manager.Checks.Evaluation.Target', 'Target');
    const [key, fallback] = {
      system: ['FABRICATE.Admin.Manager.Checks.Gathering.DcScope.SystemDc', 'System DC'],
      task: ['FABRICATE.Admin.Manager.Checks.Gathering.DcScope.DefaultDc', 'Default DC'],
    }[scope] ?? ['FABRICATE.Admin.Manager.Checks.Crafting.BaseDc', 'Base DC'];
    return text(key, fallback);
  });

  const COMPARISON_OVER = [
    {
      value: 'meet',
      label: text('FABRICATE.Admin.Manager.Checks.Crafting.ThresholdMeet', 'Meet or exceed'),
    },
    {
      value: 'exceed',
      label: text('FABRICATE.Admin.Manager.Checks.Crafting.ThresholdExceed', 'Strictly exceed'),
    },
  ];
  const COMPARISON_UNDER = [
    {
      value: 'meet',
      label: text('FABRICATE.Admin.Manager.Checks.Evaluation.ComparisonUnderMeet', 'At or under'),
    },
    {
      value: 'exceed',
      label: text(
        'FABRICATE.Admin.Manager.Checks.Evaluation.ComparisonUnderExceed',
        'Strictly under'
      ),
    },
  ];
  const COMPARISON_OPTIONS = $derived(under ? COMPARISON_UNDER : COMPARISON_OVER);

  const expression = $derived(normalized.target.expression);

  const formatAdjustment = (value) => formatCheckAdjustment(adjustmentKind, value);
  const parseAdjustment = (value) => parseCheckAdjustment(adjustmentKind, value);
</script>

<InspectorCard flush class="manager-checks-card" data-check-difficulty-card="">
  <div class="manager-checks-card-head">
    <div>
      <h3 class="manager-checks-card-title">
        {text('FABRICATE.Admin.Manager.Checks.Crafting.DifficultyTitle', 'Difficulty')}
      </h3>
      <p class="manager-checks-card-description">
        {description || lead}
      </p>
    </div>
  </div>
  <div class="manager-checks-card-body">
    {#if source}
      {@render source()}
      <div class="manager-checks-difficulty-rule" aria-hidden="true"></div>
    {/if}
    {#if !count}
      <RadioCardGroup
        legend={localizeOr(
          'FABRICATE.Admin.Manager.Checks.Evaluation.SourceTitle',
          'What the roll is measured against'
        )}
        legendVisible
        options={localizeOptions(
          offersTiers && !scope
            ? SOURCE_OPTIONS
            : scope === 'system'
              ? SYSTEM_SOURCE_OPTIONS
              : UNTIERED_SOURCE_OPTIONS
        ).map((option) => ({
          ...option,
          description: interpolate(option.description, { owner: recordNoun, record: recordNoun }),
        }))}
        value={normalized.target.source}
        groupName="check-target-source"
        columns={2}
        optionDataAttr="data-check-target-source-option"
        onChange={(next) => {
          if (next !== normalized.target.source) emitTarget({ source: next });
        }}
      />
    {/if}

    {#if showDcSource}
      <!-- The target source leads the card, ruled off from the choice it governs. -->
      {#if !count}<div class="manager-checks-difficulty-rule" aria-hidden="true"></div>{/if}
      <RadioCardGroup
        legend={localizeOr(...dcSourceLegend)}
        legendVisible
        options={localizeOptions(DC_MODE_OPTIONS)}
        value={resolvedDcMode}
        groupName="check-dc-mode"
        columns={2}
        optionDataAttr="data-dc-mode-option"
        onChange={(next) => {
          if (next !== resolvedDcMode) onChange({ dcMode: next });
        }}
      />
    {/if}

    {#if attribute}
      <div class="manager-checks-difficulty-fields" data-check-attribute-fields>
        <div class="manager-checks-difficulty-field is-expression">
          <span class="manager-checks-difficulty-label">
            {text('FABRICATE.Admin.Manager.Checks.Evaluation.SourceAttribute', 'Character value')}
          </span>
          <CheckCharacterValueField
            value={expression}
            {character}
            label={text(
              'FABRICATE.Admin.Manager.Checks.Evaluation.SourceAttribute',
              'Character value'
            )}
            hooks={{
              expression: 'data-check-target-expression',
              hint: 'data-check-target-expression-hint',
              resolution: 'data-check-target-resolution',
            }}
            validationTarget="checks-target-expression"
            onChange={(next) => emitTarget({ expression: next })}
          />
        </div>
        <div class="manager-checks-difficulty-field is-comparison">
          <span class="manager-checks-difficulty-label">
            {text('FABRICATE.Admin.Manager.Checks.Evaluation.KindTitle', 'Difficulty adjustment')}
          </span>
          <SegmentedControl
            fill
            density="field"
            options={KIND_OPTIONS}
            value={adjustmentKind}
            groupName="check-adjustment-kind"
            ariaLabel={text(
              'FABRICATE.Admin.Manager.Checks.Evaluation.KindTitle',
              'Difficulty adjustment'
            )}
            data-check-adjustment-kind
            optionDataAttr="data-check-adjustment-kind-option"
            onChange={(next) => emitTarget({ adjustmentKind: next })}
          />
        </div>
      </div>
    {/if}

    <!-- The two number fields under the chooser. `<div>`s rather than `<label>`s: see the NAMING
         contract in `Stepper.svelte` — both controls carry their own accessible name, and a
         wrapping label would give the stepper two. -->
    <div class="manager-checks-difficulty-fields">
      <div class="manager-checks-difficulty-field is-dc">
        <span class="manager-checks-difficulty-label">{dcLabel}</span>
        {#if count}
          <!-- 0 passes unless the roll botches; 20 is the normalizer's own ceiling. -->
          <Stepper
            fill
            min={0}
            max={20}
            value={normalized.pool.required}
            {...stepperLabels(dcLabel)}
            inputProps={{
              'data-check-count-required': '',
              'data-validation-target': 'checks-count-required',
            }}
            onChange={(required) => emitEvaluation({ pool: { ...normalized.pool, required } })}
          />
        {:else if attribute}
          <!-- Keyed by kind, so a switch re-reads the kept value through the other formatter. -->
          {#key adjustmentKind}
            <Stepper
              fill
              allowUnset
              value={normalized.target.baseAdjustment}
              placeholder="—"
              formatValue={formatAdjustment}
              parseValue={parseAdjustment}
              stops={adjustmentKind === 'multiply' ? MULTIPLIER_STOPS : []}
              {...stepperLabels(dcLabel)}
              inputProps={{ 'data-check-base-adjustment': '' }}
              onChange={(next) => emitTarget({ baseAdjustment: next })}
            />
          {/key}
        {:else}
          <!-- `fill` so the stepper takes the field's track and the shared height rather than
               sitting in it as a narrower inline island. `min={0}`: a check DC below zero is not a
               DC, and the live `−` adjunct would otherwise reach -1. -->
          <Stepper
            fill
            min={0}
            value={dc ?? 15}
            {...stepperLabels(dcLabel)}
            inputProps={{ 'data-check-dc': '' }}
            onChange={(next) => onChange({ dc: next })}
          />
        {/if}
      </div>
      <!-- Under count `thresholdMode` is the per-die test, edited only under `Success on`. -->
      {#if normalized.product !== 'count'}
        <div class="manager-checks-difficulty-field is-comparison">
          <span class="manager-checks-difficulty-label">
            {text('FABRICATE.Admin.Manager.Checks.Crafting.ThresholdComparison', 'Comparison')}
          </span>
          <!-- A SEGMENTED CONTROL rather than a `<select>`: two options is not a list to open, both
             readings are on screen at once, and the one in force is lit. -->
          <SegmentedControl
            fill
            density="field"
            options={COMPARISON_OPTIONS}
            value={comparison}
            groupName="check-threshold-mode"
            ariaLabel={text(
              'FABRICATE.Admin.Manager.Checks.Crafting.ThresholdComparison',
              'Comparison'
            )}
            data-threshold-mode
            optionDataAttr="data-threshold-mode-option"
            onChange={(next) => onChange({ thresholdMode: next })}
          />
        </div>
      {/if}
    </div>
    {#if countCallouts.length > 0}
      <div class="manager-checks-difficulty-callouts" data-check-count-callouts>
        {#each countCallouts as callout (callout.id)}
          <Callout
            tone={callout.tone}
            icon={callout.icon}
            text={callout.text}
            data-check-count-callout={callout.id || true}
          />
        {/each}
      </div>
    {/if}
  </div>
</InspectorCard>

<style>
  /* The rule between the two option-card groups, on the gap the fields below keep from a chooser. */
  .manager-checks-difficulty-rule {
    margin: var(--fab-space-3) 0;
    border-top: 1px solid var(--fab-border);
  }

  /* Each group's visible name takes the card's micro-label style. */
  .manager-checks-card-body :global(.manager-resolution-mode-legend) {
    color: var(--fab-text-subtle);
    font-size: 8.5px;
    letter-spacing: 0.08em;
  }

  /* The character value and its adjustment kind share one row: the path takes the room, the kind
     a fixed column. */
  .manager-checks-difficulty-fields[data-check-attribute-fields] {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 300px;
    align-items: start;
  }

  .manager-checks-difficulty-fields[data-check-attribute-fields]
    + .manager-checks-difficulty-fields {
    margin-top: var(--fab-space-3);
  }

  .manager-checks-difficulty-callouts {
    display: grid;
    gap: var(--fab-space-2);
    margin-top: var(--fab-space-3);
  }
</style>
