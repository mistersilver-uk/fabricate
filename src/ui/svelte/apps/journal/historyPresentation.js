/** Read-only presentation of the builder's entitled evidence, with no catalogue or runtime reads. */
import { isAllOfOption } from '../../../../utils/ingredientOptionLeaves.js';
import { ALL_OF_GLYPH, allOfName } from '../../../presenters/allOfLabel.js';
import { RESULT_KIND_GLYPHS } from '../../../presenters/resultKindGlyphs.js';
import { TOOL_ANY_ONE_OF_KEY, toolAlternativeChip } from '../../util/toolAlternativeChip.js';

import { formatCountRoll, formatGradedRoll } from './runDetailPresentation.js';

const prefix = 'FABRICATE.App.Journal.History.';
const list = (value) => (Array.isArray(value) ? value : []);
const finite = (value) => value != null && Number.isFinite(Number(value));
const named = (value) => typeof value === 'string' && value.trim() !== '';

export function materialText(item, localize) {
  const name = named(item?.name) ? item.name : localize(`${prefix}UnknownMaterial`);
  const quantity = finite(item?.quantity)
    ? localize('FABRICATE.App.Journal.Quantity', { n: item.quantity })
    : localize(`${prefix}NotRecorded`);
  return `${name} · ${quantity}`;
}

/** Recorded item rows, with an absent quantity or name stated as unrecorded rather than filled in. */
export function presentMaterials(items, localize) {
  return list(items).map((item, index) => ({
    ...item,
    id: JSON.stringify([item.actorUuid, item.itemUuid ?? item.componentId, index]),
    name: named(item.name) ? item.name : localize(`${prefix}UnknownMaterial`),
    quantityText: finite(item.quantity)
      ? localize('FABRICATE.App.Journal.Quantity', { n: item.quantity })
      : localize(`${prefix}NotRecorded`),
    label: materialText(item, localize),
  }));
}

/**
 * The settled currency spends of one stage, as label/value rows. A currency-only ingredient set
 * is authorable, so this is the third receipt field — beside materials and essence — that
 * the live and terminal readings of one record MUST render identically.
 *
 * A non-positive or unnamed amount is dropped: a record that settled nothing is not a payment.
 */
export function presentCurrencySpends(spends, localize) {
  return list(spends)
    .filter((spend) => finite(spend?.amount) && Number(spend.amount) > 0 && named(spend?.unit))
    .map((spend, index) => ({
      id: `currency-${index}`,
      label: localize(`${prefix}CurrencySpent`),
      value: `${spend.amount} ${spend.unit}`,
    }));
}

/** The amount a credit's roll states, or '' for a fixed amount. */
function rolledText(rolled, localize) {
  return named(rolled?.formula) && finite(rolled?.total)
    ? localize('FABRICATE.App.Journal.RolledAmount', {
        formula: rolled.formula,
        total: rolled.total,
      })
    : '';
}

/** What a grant says: its recipe was learned, or was already known. */
const grantLabel = (grant, localize) =>
  localize(
    `${prefix}${grant?.outcome === 'alreadyKnown' ? 'RecipeAlreadyKnown' : 'RecipeLearned'}`
  );

const grantRecipe = (grant) => (named(grant?.recipeName) ? grant.recipeName : grant?.recipeId);

/**
 * One stage's currency credits and knowledge grants as label/value rows, as its
 * currency spends are: a credit under its label with its amount, roll and reason as segments that
 * wrap between rather than within, and a grant saying whether its recipe was learned or already
 * known. `quantity` is what it banked.
 */
export function presentRewards(stage, localize) {
  const credits = list(stage?.currencyCredits).map((credit, index) => {
    const unit = named(credit.unitName) ? credit.unitName : credit.unit;
    const notes = [rolledText(credit.rolled, localize), credit.reason].filter(named);
    return {
      id: `credit-${stage?.stepId ?? ''}-${index}`,
      kind: 'currency',
      icon: RESULT_KIND_GLYPHS.currency,
      label: named(credit.label) ? credit.label : localize(`${prefix}CurrencyAwarded`),
      value: [`${credit.amount} ${unit}`, ...notes.map((note) => ` · ${note}`)],
      quantity: credit.amount,
    };
  });
  const grants = list(stage?.knowledgeGrants).map((grant, index) => ({
    id: `grant-${stage?.stepId ?? ''}-${index}`,
    kind: 'knowledge',
    icon: RESULT_KIND_GLYPHS.knowledge,
    label: grantLabel(grant, localize),
    value: grantRecipe(grant),
    quantity: grant.outcome === 'alreadyKnown' ? 0 : 1,
  }));
  return [...credits, ...grants];
}

/** A recovery receipt's currency and grant rows: a spend or a credit by its unit and amount, and a
 *  grant by what it says of its recipe, so a reconciling GM reads what a reward step paid. */
export function presentReceiptFacts(receipt, localize) {
  return [
    ...list(receipt?.currencies).map((entry) => ({
      label: entry.unit,
      value: String(entry.amount ?? ''),
    })),
    ...list(receipt?.grants).map((grant) => ({
      label: grantLabel(grant, localize),
      value: grantRecipe(grant),
    })),
  ];
}

function checkText(check, localize) {
  if (!check) return '';
  if (check.count) return formatCountRoll(check.count, localize);
  const total = finite(check.total) ? check.total : check.value;
  if (!finite(total)) return '';
  // Outside sum/over/fixed the executed target and margin, never a DC.
  const graded = formatGradedRoll(
    {
      formula: named(check.formula) ? check.formula : '',
      total: Number(total),
      value: Number(total),
      target: finite(check.target) ? Number(check.target) : NaN,
      margin: finite(check.margin) ? Number(check.margin) : NaN,
    },
    localize
  );
  if (graded) return graded;
  const suffix = finite(check.dc) ? 'WithDc' : '';
  const key = named(check.formula) ? 'RollResult' : 'RollResultValue';
  return localize(`FABRICATE.App.Journal.StepDetails.${key}${suffix}`, {
    formula: check.formula,
    total,
    value: total,
    ...(finite(check.dc) && { dc: check.dc }),
  });
}

/**
 * The recorded essence contribution of one stage: what each carrier gave, and the authored
 * amounts it was measured against. Shared with the active started stage, so
 * a stage's essence reads the same before and after its run finishes.
 */
export function presentEssenceSpend(stage, localize) {
  if (!stage?.essenceSpend) return null;
  const carriers = presentMaterials(stage.essenceSpend.carriers, localize);
  const totals = {};
  for (const carrier of carriers) {
    for (const contribution of list(carrier.contributions)) {
      if (!finite(contribution.amount)) continue;
      totals[contribution.essenceId] =
        (totals[contribution.essenceId] ?? 0) + Number(contribution.amount);
    }
  }
  const requirements = list(stage.selectedRequirementSnapshot?.ingredientGroups).flatMap(
    (group) => {
      const picked = stage.selectionPlan?.ingredientOptionOverrides?.[group.id]?.optionIndex ?? 0;
      return list(group.options)
        .filter((_option, index) => index === picked)
        .map((option) => option.match)
        .filter((match) => match?.type === 'essence');
    }
  );
  return { carriers, totals, labels: stage.essenceSpend.labels ?? {}, requirements };
}

const toolPrefix = 'FABRICATE.App.Journal.StepDetails.';

/** The held state of one stage tool as a chip, or `null` when the tool carries no state (authored only). */
function toolChip(tool, localize) {
  if (typeof tool?.available !== 'boolean') return null;
  if (tool.available) {
    return {
      tone: 'positive',
      icon: 'fas fa-screwdriver-wrench',
      label: localize(`${toolPrefix}ToolAvailable`),
    };
  }
  return tool.needsRepair === true
    ? { tone: 'warning', icon: 'fas fa-wrench', label: localize(`${toolPrefix}ToolRepair`) }
    : {
        tone: 'danger',
        icon: 'fas fa-triangle-exclamation',
        label: localize(`${toolPrefix}ToolUnavailable`),
      };
}

/**
 * A stage's required tools as the stage card's rows: each with a chip stating whether the character
 * holds it when the builder resolved that, and an any-one-of group with each alternative and
 * whether it is held, as the Crafting tab's Tools table reads.
 */
export function presentStageTools(tools, localize) {
  return list(tools).map((tool) => {
    const alternatives = list(tool?.alternatives);
    return {
      ...tool,
      icon: 'fas fa-hammer',
      chip: toolChip(tool, localize),
      ...(alternatives.length > 1 && {
        groupCaption: localize(TOOL_ANY_ONE_OF_KEY),
        alternatives: alternatives.map((option) => ({
          name: option?.name ?? '',
          img: option?.img ?? null,
          icon: 'fas fa-hammer',
          chip: toolAlternativeChip(option, localize),
        })),
      }),
    };
  });
}

/** One attempted or browsed stage. Absence is distinct from a captured empty receipt. */
export function presentStage(stage, localize) {
  const check = checkText(stage?.lastCheckResult, localize);
  const kind = stage?.resolutionSnapshot?.kind ?? (check ? 'check' : 'unknown');
  const resolution =
    check ||
    localize(
      `${prefix}${{ none: 'NoCheck', ingredients: 'ByIngredients' }[kind] ?? 'NotRecorded'}`
    );
  return {
    ...stage,
    name: stage?.presentationSnapshot?.name || stage?.stepName || localize(`${prefix}NotRecorded`),
    description: stage?.presentationSnapshot?.description || '',
    kind,
    check,
    resolution,
    route: stage?.selectedRequirementSnapshot?.name || '',
    consumed: presentMaterials(stage?.consumedIngredients, localize),
    produced: presentMaterials(stage?.createdResults, localize),
    rewards: presentRewards(stage, localize),
    tools: presentMaterials(stage?.usedTools, localize),
    essence: presentEssenceSpend(stage ?? {}, localize),
  };
}

function attempted(stage) {
  if (typeof stage?.attempted === 'boolean') return stage.attempted;
  return (
    ['succeeded', 'done', 'failed'].includes(stage?.status) ||
    Boolean(stage?.lastCheckResult) ||
    list(stage?.consumedIngredients).length > 0 ||
    list(stage?.createdResults).length > 0
  );
}

function closedKey(run, stages, results) {
  if (run?.recoveryEvidence?.required) return 'ClosedRecovery';
  if (run?.recoveryEvidence?.status === 'planned') return 'SettlementPending';
  if (run?.awardChoicePending) return 'ClosedAwardPending';
  if (run?.redacted) return 'ClosedRedacted';
  if (run?.gmReconciliation) return 'ClosedGmReconciled';
  if (run?.status === 'cancelled') return cancelledClosedKey(run, stages);
  if (run?.status === 'failed') {
    if (results.some((entry) => finite(entry.quantity) && Number(entry.quantity) > 0))
      return 'ClosedFailureAwards';
    // A gathering record names its own cause in the banner, so the note does not restate one.
    if (run?.gatheringFacts?.cause) return 'ClosedFailedRecorded';
    if (stages.some((stage) => stage.check) || run?.gatheringYield?.check)
      return 'ClosedFailedCheck';
    if (recordedEmptyAwards(run, stages, results)) return 'ClosedFailedEmpty';
    return 'ClosedMissing';
  }
  const banked = (entry) => finite(entry.quantity) && Number(entry.quantity) > 0;
  // A credit or a learned recipe is not in an inventory, so a run that rewarded one says "yours".
  if (results.some((entry) => entry.kind && banked(entry))) return 'ClosedSuccessRewards';
  if (results.some(banked)) return 'ClosedSuccess';
  return recordedEmptyAwards(run, stages, results) ? 'ClosedSuccessEmpty' : 'ClosedMissing';
}

// Plurals are TWO whole literal keys chosen by a ternary. A concatenated suffix
// credits only the prefix under the lang-key orphan guard and strands the leaf.
function cancelledClosedKey(run, stages) {
  if (run?.cleared === true) return 'ClosedCleared';
  if (run?.lifecycleContract === 'legacy') return 'ClosedLegacyCancelled';
  if (stages.length === 0) return 'ClosedCancelledBefore';
  return stages.length === 1 ? 'ClosedCancelledOne' : 'ClosedCancelledMany';
}

function recordedEmptyAwards(run, stages, results) {
  const recorded =
    run?.createdResultsRecorded === true ||
    (stages.length > 0 && stages.every((stage) => stage.createdResultsRecorded === true));
  return (
    recorded && results.every((entry) => finite(entry.quantity) && Number(entry.quantity) === 0)
  );
}

function gatheringSummary(run, localize) {
  if (run?.runType !== 'gathering' && run?.resolutionSnapshot?.kind) {
    const stage = presentStage(
      { resolutionSnapshot: run.resolutionSnapshot, lastCheckResult: run.lastCheckResult },
      localize
    );
    return { kind: stage.kind, value: stage.resolution };
  }
  const mode = run?.gatheringYield?.mode;
  if (run?.runType === 'gathering') {
    const rolled = run.gatheringYield?.rolled === true;
    if (['simple', 'straight'].includes(mode) && !rolled)
      return { kind: 'none', value: localize(`${prefix}NoRoll`) };
    if (['routed', 'progressive'].includes(mode) || rolled)
      return {
        kind: 'check',
        value: checkText(run.gatheringYield.check, localize) || localize(`${prefix}NotRecorded`),
      };
  }
  return { kind: 'unknown', value: localize(`${prefix}NotRecorded`) };
}

function historySummary(run, stages, localize) {
  if (
    stages.length > 1 ||
    run?.status === 'cancelled' ||
    run?.redacted ||
    run?.gatheringYield?.mode === 'd100'
  )
    return null;
  const stage = stages[0];
  const summary = stage
    ? { kind: stage.kind, value: stage.resolution }
    : gatheringSummary(run, localize);
  return run?.status === 'failed' && summary.kind === 'check' ? null : summary;
}

function usableHistoricalScale(run) {
  return run?.gatheringYield?.mode === 'd100' && list(run.gatheringYield.entries).length > 0;
}

function unattributedScaleResults(run, results) {
  const indexes = run?.gatheringYield?.unattributedAwardIndexes;
  return Array.isArray(indexes)
    ? results.filter((_entry, index) => indexes.includes(index))
    : results;
}

/**
 * Whether the unattributed list is the WHOLE haul rather than a subset of it.
 * The gate moved from all-or-nothing to a per-award subset, and the two need different copy:
 * a partial list under whole-haul wording reads as the total.
 */
function unattributedIsWholeHaul(unattributed, results) {
  return unattributed.length === results.length;
}

// Identity comes only from a recorded Actor Item address, never from current metadata.
// A contradictory actor qualifier, virtual tool or ambiguous address stays an occurrence.
function physicalToolKey(tool) {
  if (tool.virtual === true || !named(tool.itemUuid)) return null;
  const match = /^(Actor\.[^.]+|Scene\.[^.]+\.Token\.[^.]+\.Actor\.[^.]+)\.Item\.[^.]+$/.exec(
    tool.itemUuid
  );
  if (!match || (named(tool.actorUuid) && tool.actorUuid !== match[1])) return null;
  return tool.itemUuid;
}

function toolOccurrenceText(tool, stageIndex, localize) {
  const state = [
    ['broken', 'ToolBroken'],
    ['virtual', 'ToolVirtual'],
    ['spared', 'ToolSpared'],
    ['skippedImmune', 'ToolImmune'],
  ]
    .filter(([flag]) => tool[flag] === true)
    .map(([, key]) => localize(`${prefix}${key}`));
  return [
    localize(`${prefix}ToolOccurrence`, { stage: stageIndex + 1, quantity: tool.quantityText }),
    ...state,
  ].join(' · ');
}

function historyTools(stages, localize) {
  const cards = [];
  const byPhysicalItem = new Map();
  for (const [index, stage] of stages.entries()) {
    const stageIndex = Number.isInteger(stage.index) ? stage.index : index;
    for (const tool of stage.tools) {
      const key = physicalToolKey(tool);
      let card = key ? byPhysicalItem.get(key) : null;
      if (!card) {
        card = {
          id: `tool-${cards.length}`,
          name: tool.name,
          img: tool.img,
          quantityText: null,
          occurrences: [],
          evidence: '',
        };
        cards.push(card);
        if (key) byPhysicalItem.set(key, card);
      }
      card.occurrences.push({ ...tool, stepId: stage.stepId, stageIndex });
      const evidence = toolOccurrenceText(tool, stageIndex, localize);
      card.evidence = card.evidence ? `${card.evidence}; ${evidence}` : evidence;
    }
  }
  return cards;
}

const D100_FAILED_KEYS = { natural1: 'D100FailedNatural1', trigger: 'D100FailedTrigger' };

/** Why the d100 failure rule or a check trigger failed the attempt, from what its record names;
 * '' for no such record, which a run withheld from this viewer never has. */
function d100FailureText(failedBy, localize) {
  if (!failedBy) return '';
  const key = D100_FAILED_KEYS[failedBy.rule] ?? 'D100FailedBelow';
  return localize(`${prefix}${key}`, { face: failedBy.face, below: failedBy.below });
}

/** Choose the terminal composition from typed receipts, never from translated mode labels. */
export function presentHistory(run, localize) {
  const stages = run?.redacted
    ? []
    : list(run?.steps)
        .filter(attempted)
        .map((stage) => presentStage(stage, localize));
  const results = presentMaterials(run?.createdResults, localize);
  // A gathering run's credits ride on the run itself, as it has no stages.
  const credited = presentRewards(
    { stepId: 'run', currencyCredits: run?.currencyCredits },
    localize
  );
  const rewards = [...stages.flatMap((stage) => stage.rewards), ...credited];
  const multi = stages.length > 1;
  const mode = run?.gatheringYield?.mode;
  const gathering = run?.runType === 'gathering';
  const cancelled = run?.status === 'cancelled';
  const failed = run?.status === 'failed';
  const stage = stages[0];
  // A failed d100 run awards no drop row, so all it brought back is its task's Failure set.
  const failureSet = mode === 'd100' && failed ? results : [];
  const unattributed = failureSet.length > 0 ? [] : unattributedScaleResults(run, results);
  return {
    stages,
    consumed: presentMaterials(run?.consumedIngredients, localize),
    tools: historyTools(stages, localize),
    results,
    multi,
    gathering,
    mode,
    usableScale: usableHistoricalScale(run),
    failureSetResults: failureSet,
    unattributedResults: unattributed,
    unattributedWholeHaul: unattributedIsWholeHaul(unattributed, results),
    settling: run?.recoveryEvidence?.status === 'planned',
    gatheringCheck: checkText(run?.gatheringYield?.check, localize),
    gatheringOutcome: run?.gatheringYield?.check?.outcome || localize(`${prefix}NotRecorded`),
    summary: historySummary(run, stages, localize),
    failed,
    cancelled,
    verdictCheck: failed && !multi && mode !== 'routed' ? (stage?.check ?? '') : '',
    failureDetail:
      run?.failureReason === 'checkFailed'
        ? localize(`${prefix}CheckFailed`)
        : run?.failureReason ||
          d100FailureText(run?.gatheringYield?.failedBy, localize) ||
          stages.find((entry) => entry.status === 'failed')?.detail?.failureText ||
          localize(`${prefix}FailureReason`),
    rewards,
    closed: localize(`${prefix}${closedKey(run, stages, [...results, ...rewards])}`, {
      count: stages.length,
    }),
  };
}

/** A recorded option's name; an All-of Alternative's parts are joined through the shared label. */
export function historicalOptionName(option, index) {
  if (isAllOfOption(option)) {
    return allOfName(option.allOf.map((part, partIndex) => historicalOptionName(part, partIndex)));
  }
  return String(option?.name ?? option?.match?.value ?? option?.componentId ?? `#${index + 1}`);
}

/** A recorded option as the Journal reads it; an All-of Alternative carries the shared glyph and
 * needs its part count, and has no quantity of its own. */
function historicalOption(option, index, group) {
  const allOf = isAllOfOption(option);
  return {
    index,
    id: option?.id ?? null,
    kind: allOf ? 'allOf' : (option?.match?.type ?? 'component'),
    name: historicalOptionName(option, index),
    img: option?.img ?? null,
    icon: allOf ? ALL_OF_GLYPH : (option?.icon ?? null),
    colorToken: option?.colorToken ?? null,
    need: allOf
      ? option.allOf.length
      : Math.max(1, Number(option?.quantity ?? group?.quantity) || 1),
    available: true,
    candidates: [],
  };
}

/** A recorded requirement group with its overridden option, or its first; an All-of choice has no
 * held-item pick. */
export function historicalRequirement(group, groupIndex, { overrides, localize }) {
  const options = Array.isArray(group?.options) ? group.options : [];
  const override = overrides?.[group?.id];
  const selectedOptionIndex = Number(override?.optionIndex ?? 0);
  const option = options[selectedOptionIndex] ?? options[0] ?? null;
  return {
    groupId: String(group?.id ?? `requirement-${groupIndex}`),
    name: String(
      group?.name ?? localize('FABRICATE.App.Journal.Stage.Requirement', { n: groupIndex + 1 })
    ),
    selectedOptionIndex,
    selectedItemId: isAllOfOption(option) ? null : (override?.heldItemId ?? null),
    option: option ? historicalOption(option, selectedOptionIndex, group) : null,
  };
}
