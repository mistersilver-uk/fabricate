/**
 * WHAT A TRIGGER SAYS ABOUT ITSELF: the summary heading each collapsed trigger card, plus the
 * sentence under it naming every effect it has, gathering's world effects included. A card
 * headed by the label of its first `<select>` made a list of three triggers read `When`, `When`,
 * `When`; a trigger whose only effect is gathering's must never read as one that changes nothing.
 *
 * COMPOSED FROM FRAGMENTS, NOT WRITTEN PER SHAPE — a sentence per combination of five condition
 * types, five aggregates, five operators and a dozen effects is hundreds of strings — and PURE, so
 * `tests/check-trigger-summary.test.js` pins every shape without mounting. IT DESCRIBES AND
 * NEVER DECIDES: every value it states is read off the same `condition` the controls bind to. */

const NAMESPACE = 'FABRICATE.Admin.Manager.Checks.Breakage.';

/** Comparison words, keyed by the operator the condition stores. */
const OPERATOR_WORDS = Object.freeze({
  '==': ['OpExactly', 'exactly'],
  '<=': ['OpAtMost', 'at most'],
  '>=': ['OpAtLeast', 'at least'],
  '<': ['OpUnder', 'under'],
  '>': ['OpOver', 'over'],
});

/** Aggregate words, keyed by the aggregate a `diceGroup` condition stores. */
const AGGREGATE_WORDS = Object.freeze({
  total: ['SummaryGroupTotal', 'Group total', 'group total'],
  anyDie: ['SummaryAnyDie', 'Any die', 'any die'],
  allDice: ['SummaryAllDice', 'All dice', 'all dice'],
  lowestDie: ['SummaryLowestDie', 'Lowest die', 'lowest die'],
  highestDie: ['SummaryHighestDie', 'Highest die', 'highest die'],
});

/** The key mid-sentence copy takes: casing is the translator's, never `toLowerCase()`. */
const IN_SENTENCE = 'InSentence';

/** A `[suffix, fallback, inSentenceFallback?]` entry as a fragment, standalone or mid-sentence. */
function copy(entry, inSentence = false) {
  return inSentence
    ? { key: `${NAMESPACE}${entry[0]}${IN_SENTENCE}`, fallback: entry[2] }
    : { key: `${NAMESPACE}${entry[0]}`, fallback: entry[1] };
}

/** The join between the tier names an outcome-tier condition lists, resolved by the caller. */
export const TIER_LIST_JOIN = Object.freeze(copy(['SummaryTierListJoin', ', ']));

/** The same join mid-sentence, where a comma would read as the sentence's own clause join. */
export const TIER_LIST_JOIN_IN_SENTENCE = Object.freeze(
  copy(['SummaryTierListJoin', ', ', ' or '], true)
);

/**
 * The comparison word for an operator, defaulting to `exactly` rather than the raw symbol: a
 * summary reading "Roll total is >= 15" is the control restated, not a sentence.
 * @param {string} operator The stored operator. @returns {{key: string, fallback: string}} */
export function operatorWord(operator) {
  if (operator === '!=')
    return { key: 'FABRICATE.Admin.Manager.Checks.Breakage.OpNot', fallback: 'not' };
  return copy(OPERATOR_WORDS[operator] ?? OPERATOR_WORDS['==']);
}

/** The aggregate word for a dice-group condition.
 *  @param {string} aggregate The stored aggregate.
 *  @param {boolean} [inSentence] Whether the word sits mid-sentence.
 *  @returns {{key: string, fallback: string}} */
export function aggregateWord(aggregate, inSentence = false) {
  return copy(AGGREGATE_WORDS[aggregate] ?? AGGREGATE_WORDS.total, inSentence);
}

/** A tier step's clause, one tier named in the singular. */
const STEP_SENTENCES = Object.freeze({
  up: ['SummaryStepUp', 'the result steps up {steps} tiers'],
  upOne: ['SummaryStepUpOne', 'the result steps up one tier'],
  down: ['SummaryStepDown', 'the result steps down {steps} tiers'],
  downOne: ['SummaryStepDownOne', 'the result steps down one tier'],
});

/** Gathering's two trigger facts, each with its own standalone and mid-sentence copy. */
const FACT_SENTENCES = Object.freeze({
  margin: [
    {
      key: 'FABRICATE.Admin.Manager.Checks.Breakage.SummaryMargin',
      fallback: 'Margin is {comparison} {value}',
    },
    {
      key: 'FABRICATE.Admin.Manager.Checks.Breakage.SummaryMarginInSentence',
      fallback: 'the margin is {comparison} {value}',
    },
  ],
  appliedModifier: [
    {
      key: 'FABRICATE.Admin.Manager.Checks.Breakage.SummaryAppliedModifier',
      fallback: 'Applied modifier is {comparison} {value}',
    },
    {
      key: 'FABRICATE.Admin.Manager.Checks.Breakage.SummaryAppliedModifierInSentence',
      fallback: 'the applied modifier is {comparison} {value}',
    },
  ],
});

/** A `margin` or `appliedModifier` condition's sentence. */
function factSentence(type, inSentence, comparison, value) {
  return { ...FACT_SENTENCES[type][inSentence ? 1 : 0], data: { comparison, value } };
}

/**
 * The card TITLE: what this trigger watches, as a sentence fragment.
 * @param {object} condition The trigger's condition.
 * @param {object} [context]
 * @param {Array<{groupId: number, label: string}>} [context.diceGroups] Groups parsed from the
 *   roll formula, so a `diceGroup` condition names the die rather than an index a GM never sees.
 * @param {Record<string, string>} [context.tierNames] Outcome tier names by id.
 * @param {boolean} [context.counting] Whether the check counts successes, so its total is the net.
 * @param {string} [context.tierJoin] `TIER_LIST_JOIN` translated, joining the tiers listed.
 * @param {boolean} [context.inSentence] Whether the fragment sits mid-sentence, keyed accordingly.
 * @returns {{key: string, fallback: string, data: object}}
 */
export function summariseCondition(condition = {}, context = {}) {
  const { diceGroups = [], tierNames = {}, counting = false, inSentence = false } = context;
  const tierJoin = context.tierJoin ?? TIER_LIST_JOIN.fallback;
  const type = condition?.type ?? 'rollTotal';
  const comparison = operatorWord(condition?.operator);
  const value = String(condition?.value ?? 0);
  const phrase = (entry) => copy(entry, inSentence);

  if (type === 'diceGroup') {
    const group = diceGroups.find((entry) => entry.groupId === condition.groupId);
    return {
      ...phrase([
        'SummaryDiceGroup',
        '{aggregate} of {die} is {comparison} {value}',
        '{aggregate} of {die} is {comparison} {value}',
      ]),
      data: {
        aggregate: aggregateWord(condition?.aggregate, inSentence),
        die: group?.label ?? String(condition?.groupId ?? 0),
        comparison,
        value,
      },
    };
  }
  if (type === 'margin' || type === 'appliedModifier')
    return factSentence(type, inSentence, comparison, value);
  if (type === 'd100Face') {
    return {
      ...phrase([
        'SummaryD100Face',
        'd100 result is {comparison} {value}',
        'the d100 result is {comparison} {value}',
      ]),
      data: { comparison, value },
    };
  }
  if (type === 'progressiveValue') {
    return {
      ...phrase([
        'SummaryProgressiveValue',
        'Rolled value is {comparison} {value}',
        'the rolled value is {comparison} {value}',
      ]),
      data: { comparison, value },
    };
  }
  if (type === 'outcomeTier') {
    const ids = Array.isArray(condition?.tierIds) ? condition.tierIds : [];
    const named = ids.map((id) => tierNames[id]).filter(Boolean);
    // A trigger whose tier list is empty matches NOTHING, and saying so is the whole value of
    // a summary; readiness raises `danglingTierStepTarget` for the same state.
    return named.length === 0
      ? {
          ...phrase(['SummaryOutcomeTierNone', 'No outcome tier chosen', 'no outcome tier chosen']),
          data: {},
        }
      : {
          ...phrase([
            'SummaryOutcomeTier',
            'Outcome tier is {tiers}',
            'the outcome tier is {tiers}',
          ]),
          data: { tiers: named.join(tierJoin) },
        };
  }
  if (counting) {
    return inSentence
      ? {
          key: 'FABRICATE.Admin.Manager.Checks.Count.Triggers.SummaryNetSuccessesInSentence',
          fallback: 'net successes is {comparison} {value}',
          data: { comparison, value },
        }
      : {
          key: 'FABRICATE.Admin.Manager.Checks.Count.Triggers.SummaryNetSuccesses',
          fallback: 'Net successes is {comparison} {value}',
          data: { comparison, value },
        };
  }
  return {
    ...phrase([
      'SummaryRollTotal',
      'Roll total is {comparison} {value}',
      'the roll total is {comparison} {value}',
    ]),
    data: { comparison, value },
  };
}

/**
 * The sentence under the title: what happens when the condition matches. Its effects are
 * INDEPENDENT and a trigger may carry any combination, so the clauses are collected and joined
 * rather than selected — one that steps a tier AND breaks tools must say both.
 * @param {object} trigger The whole trigger.
 * @param {object} [context]
 * @param {Record<string, string>} [context.tierNames] Outcome tier names by id.
 * @param {boolean} [context.progressive] Whether this check awards rather than passes.
 * @param {boolean} [context.showBreakTools] Whether tool breakage is authored on this check.
 * @returns {{key: string, fallback: string, data?: object}[]} One clause per effect in force, in
 *   reading order; a single `nothing changes` clause when none is.
 */
export function summariseEffect(trigger = {}, context = {}) {
  const { tierNames = {}, progressive = false, showBreakTools = false } = context;
  const clauses = [];

  if (trigger?.outcome === 'success') {
    clauses.push(
      copy(
        progressive
          ? ['SummaryAwardAll', 'every result is awarded']
          : ['SummaryForceSuccess', 'the check is an automatic success']
      )
    );
  } else if (trigger?.outcome === 'failure') {
    clauses.push(
      copy(
        progressive
          ? ['SummaryAwardNone', 'no result is awarded']
          : ['SummaryForceFailure', 'the check is an automatic failure']
      )
    );
  }

  const step = trigger?.tierStep ?? {};
  const steps = Math.max(1, Number(step.steps) || 1);
  if (step.mode === 'up' || step.mode === 'down') {
    clauses.push({
      ...copy(STEP_SENTENCES[`${step.mode === 'up' ? 'up' : 'down'}${steps === 1 ? 'One' : ''}`]),
      data: { steps: String(steps) },
    });
  } else if (step.mode === 'target') {
    clauses.push({
      ...copy(['SummaryStepTarget', 'the result becomes {tier}']),
      data: {
        tier: tierNames[step.tierId] ?? copy(['SummaryStepTargetUnset', 'a tier that is not set']),
      },
    });
  }

  // `showBreakTools` is the AUTHORITY gate, not the flag: under `toolSpecific` a check never
  // breaks tools whatever a persisted `breakTools` says.
  if (showBreakTools && trigger?.breakTools === true) {
    clauses.push(copy(['SummaryBreakTools', 'the required tools break']));
  }
  clauses.push(...gatheringClauses(trigger, context));

  return clauses.length === 0
    ? [{ ...copy(['SummaryNoEffect', 'nothing changes']), data: {} }]
    : clauses;
}

/** Whole points a gathering effect states, as text, or null for none. */
function wholeAmount(value) {
  const amount = Number(value);
  return Number.isInteger(amount) && amount !== 0 ? amount : null;
}

/**
 * GATHERING'S EFFECTS, EACH NAMED: a d100 shift, a forced event, a stamina change and a node unit.
 * A trigger carrying only these is not one that changes nothing. Event names come from
 * `context.eventNames`; a missing one says so rather than showing an id.
 */
function gatheringClauses(trigger, { eventNames = {} } = {}) {
  const clauses = [];
  const shift = wholeAmount(trigger?.dropChanceShift);
  if (shift !== null) {
    clauses.push({
      ...copy(
        shift > 0
          ? ['SummaryShiftUp', 'every drop chance above 0% rises by {points} points']
          : ['SummaryShiftDown', 'every drop chance above 0% falls by {points} points']
      ),
      data: { points: String(Math.abs(shift)) },
    });
  }
  if (trigger?.forceEventId) {
    const missing = copy(['SummaryEventMissing', 'an event that is not in the library']);
    clauses.push({
      ...copy([
        'SummaryForceEvent',
        '“{event}” happens whatever its chance, wherever it can happen',
      ]),
      data: { event: eventNames[trigger.forceEventId] ?? missing },
    });
  }
  const stamina = trigger?.stamina;
  if (stamina?.mode === 'refundAll')
    clauses.push(copy(['SummaryRefundAll', "the attempt's stamina is refunded"]));
  const change = stamina?.mode === 'change' ? wholeAmount(stamina.amount) : null;
  if (change !== null) {
    clauses.push({
      ...copy(
        change < 0
          ? ['SummaryReturns', '{amount} stamina is refunded, up to what the attempt spent']
          : ['SummarySpendsMore', 'the attempt spends up to {amount} more stamina']
      ),
      data: { amount: String(Math.abs(change)) },
    });
  }
  if (trigger?.depletesNode === true)
    clauses.push(copy(['SummaryUsesNode', 'the attempt uses up a unit of the node']));
  return clauses;
}

/** The head chip for a trigger whose only effects are gathering's, by the same order. */
function gatheringHeadline(trigger) {
  const shift = wholeAmount(trigger?.dropChanceShift);
  const chip = (entry, glyph, tone, data = {}) => ({ glyph, tone, chip: { ...copy(entry), data } });
  if (shift !== null) {
    return shift > 0
      ? chip(['ChipShiftUp', 'Shift +{points}'], 'fas fa-arrow-up-right-dots', 'success', {
          points: String(shift),
        })
      : chip(['ChipShiftDown', 'Shift −{points}'], 'fas fa-arrow-down-wide-short', 'warning', {
          points: String(-shift),
        });
  }
  if (trigger?.forceEventId)
    return chip(['ChipForcesEvent', 'Forces event'], 'fas fa-bolt-lightning', 'warning');
  if (trigger?.depletesNode === true)
    return chip(['ChipUsesNode', 'Uses node'], 'fas fa-mountain', 'warning');
  const stamina = trigger?.stamina;
  const change = stamina?.mode === 'change' ? wholeAmount(stamina.amount) : null;
  if (stamina?.mode === 'refundAll' || (change !== null && change < 0))
    return chip(['ChipRefunds', 'Refunds'], 'fas fa-bolt', 'success');
  if (change !== null) return chip(['ChipCostsMore', 'Costs more'], 'fas fa-bolt', 'warning');
  return null;
}

/** A fragment as `RuleSentence` reads it, `{ key, params }`, its nested fragments converted too. */
function sentenceFragment(fragment) {
  const params = Object.entries(fragment.data ?? {}).map(([name, entry]) => [
    name,
    entry && typeof entry === 'object' ? sentenceFragment(entry) : entry,
  ]);
  return { key: fragment.key, params: Object.fromEntries(params) };
}

/**
 * The whole trigger as one `RuleSentence` sentence: "When {condition}, {clauses}." over the
 * mid-sentence condition and every effect clause in force.
 * @param {object} trigger The whole trigger.
 * @param {object} [context] `summariseCondition`'s context and `summariseEffect`'s, merged.
 * @returns {{frameKey: string, clauseKeys: string[], joinKey: string, params: object}}
 */
export function summariseRule(trigger = {}, context = {}) {
  const frameKey = `${NAMESPACE}SummarySentence`;
  const condition = summariseCondition(trigger?.condition ?? {}, { ...context, inSentence: true });
  const clauses = summariseEffect(trigger, context).map(sentenceFragment);
  return {
    frameKey,
    clauseKeys: clauses.map((clause) => clause.key),
    joinKey: `${NAMESPACE}SummaryJoin`,
    params: {
      [frameKey]: { condition: sentenceFragment(condition) },
      ...Object.fromEntries(clauses.map((clause) => [clause.key, clause.params])),
    },
  };
}

/**
 * WHAT THE COLLAPSED HEAD SHOWS: a glyph tile and a short result chip beside the condition
 * sentence, each effect shape taking the glyph and family its own vocabulary uses. ONE effect
 * wins the head — a tier step is the most specific statement about the result, a forced outcome
 * next, a bare tool break last — and the combination is still in `summariseEffect`'s prose.
 * @param {object} trigger The whole trigger.
 * @param {object} [context]
 * @param {Record<string, string>} [context.tierNames] Outcome tier names by id.
 * @param {boolean} [context.progressive] Whether this check awards rather than passes.
 * @param {boolean} [context.showBreakTools] Whether tool breakage is authored on this check.
 * @returns {{glyph: string, tone: string, chip: (object|null)}} `chip` is null when nothing is
 *   in force, such a trigger stating that in its own prose line. */
export function summariseHeadline(trigger = {}, context = {}) {
  const { tierNames = {}, progressive = false, showBreakTools = false } = context;
  const step = trigger?.tierStep ?? {};
  const steps = String(Math.max(1, Number(step.steps) || 1));

  if (step.mode === 'up' || step.mode === 'down') {
    const up = step.mode === 'up';
    return {
      glyph: up ? 'fas fa-arrow-up' : 'fas fa-arrow-down',
      tone: up ? 'info' : 'warning',
      chip: {
        ...copy(up ? ['ChipStepUp', 'Step up {steps}'] : ['ChipStepDown', 'Step down {steps}']),
        data: { steps },
      },
    };
  }
  if (step.mode === 'target') {
    return {
      glyph: 'fas fa-bullseye',
      tone: 'info',
      chip: {
        ...copy(['ChipStepTarget', 'Becomes {tier}']),
        // A nested fragment rather than a bare fallback string, so the caller's `phrase()`
        // translates the unset reading instead of pinning it to English.
        data: {
          tier:
            tierNames[step.tierId] ?? copy(['SummaryStepTargetUnset', 'a tier that is not set']),
        },
      },
    };
  }
  if (trigger?.outcome === 'success' || trigger?.outcome === 'failure') {
    const success = trigger.outcome === 'success';
    return {
      glyph: success ? 'fas fa-circle-check' : 'fas fa-circle-xmark',
      tone: success ? 'success' : 'danger',
      chip: {
        ...copy(
          success
            ? progressive
              ? ['ChipAwardAll', 'Award all']
              : ['ChipForceSuccess', 'Automatic success']
            : progressive
              ? ['ChipAwardNone', 'Award none']
              : ['ChipForceFailure', 'Automatic failure']
        ),
        data: {},
      },
    };
  }
  // The same authority gate `summariseEffect` applies.
  if (showBreakTools && trigger?.breakTools === true) {
    return {
      glyph: 'fas fa-hammer',
      tone: 'warning',
      chip: { ...copy(['ChipBreakTools', 'Tools break']), data: {} },
    };
  }
  return gatheringHeadline(trigger) ?? { glyph: 'fas fa-bolt', tone: 'neutral', chip: null };
}

/**
 * One activity's progressive check triggers as the complication options both studios name a
 * trigger by: `{ id, activity, label, clause }`, `clause` being the mid-sentence form a trigger
 * sentence joins to its other clauses. Tiers are named from the block's active outcome list.
 *
 * @param {string} activity The activity whose id space the triggers belong to.
 * @param {object} block The activity's progressive check block.
 * @param {object} options
 * @param {Array<{groupId: number, label: string}>} [options.diceGroups] Groups of its roll formula.
 * @param {(fragment: {key: string, fallback: string, data?: object}) => string} options.phrase
 *   The caller's resolver from a fragment to its translated words.
 * @returns {Array<{id: string, activity: string, label: string, clause: string}>}
 */
export function checkTriggerOptions(activity, block, { diceGroups = [], phrase }) {
  const triggers = Array.isArray(block?.checkBreakage?.triggers)
    ? block.checkBreakage.triggers
    : [];
  const outcomes = block?.[block?.type === 'fixed' ? 'fixedOutcomes' : 'relativeOutcomes'];
  const tierNames = Object.fromEntries(
    (Array.isArray(outcomes) ? outcomes : []).map((outcome) => [outcome?.id, outcome?.name])
  );
  const words = (condition, inSentence) => {
    const tierJoin = phrase(inSentence ? TIER_LIST_JOIN_IN_SENTENCE : TIER_LIST_JOIN);
    return phrase(
      summariseCondition(condition ?? {}, { diceGroups, tierNames, tierJoin, inSentence })
    );
  };
  return triggers
    .filter((trigger) => trigger?.id)
    .map(({ id, condition }) => ({
      id,
      activity,
      label: words(condition, false),
      clause: words(condition, true),
    }));
}
