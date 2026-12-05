/**
 * One card per Crafting Action the described step allows, judged by the pure `preflightAttempt`
 * against the drawn state: whether it can be taken, the one note that says why or what it does,
 * the costs it will pay and the effects whose Counter Rules already hold. The authority still
 * decides; a card only states what the drawn state predicts.
 */
import {
  adjustAmount,
  effectAdjustmentKind,
} from '../../../systems/iterative/actionAdjustments.js';
import { materialsOf } from '../../../systems/iterative/attemptMaterials.js';
import { iterativeCheckOff } from '../../../systems/iterative/checkLanding.js';
import { evaluateCounterRule } from '../../../systems/iterative/counterRule.js';
import { evaluateIterativeExpression } from '../../../systems/iterative/expression.js';
import { preflightAttempt, stepOf } from '../../../systems/iterative/preflightAttempt.js';
import {
  combineHolds,
  namesCheckFact,
  rootsFor,
  stateFacts,
} from '../../../systems/iterative/stepTerms.js';
import { iterativeNumber } from '../../../systems/normalize/iterativeRecord.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';

import { materialNeeds, namedMaterials } from './iterativeMaterials.js';
import { materialVerdict } from './iterativeMaterialStock.js';
import { listText, ruleCounterId, ruleText } from './iterativeRuleText.js';

const K = Object.freeze({
  ended: 'FABRICATE.App.Journal.Iterative.Card.Ended',
  needs: 'FABRICATE.App.Journal.Iterative.Card.Needs',
  needsHidden: 'FABRICATE.App.Journal.Iterative.Card.NeedsHidden',
  setup: 'FABRICATE.App.Journal.Iterative.Card.Setup',
  materials: 'FABRICATE.App.Journal.Iterative.Card.Materials',
  materialsHidden: 'FABRICATE.App.Journal.Iterative.Card.MaterialsHidden',
  short: 'FABRICATE.App.Journal.Iterative.Card.Short',
  shortHidden: 'FABRICATE.App.Journal.Iterative.Card.ShortHidden',
  rolls: 'FABRICATE.App.Journal.Iterative.Card.Rolls',
  checkName: 'FABRICATE.App.Journal.Iterative.Card.CheckName',
  noCheck: 'FABRICATE.App.Journal.Iterative.Card.NoCheck',
  working: 'FABRICATE.App.Journal.Iterative.Card.Working',
  workingFree: 'FABRICATE.App.Journal.Iterative.Card.WorkingFree',
  add: 'FABRICATE.App.Journal.Iterative.Chip.Add',
  subtract: 'FABRICATE.App.Journal.Iterative.Chip.Subtract',
  set: 'FABRICATE.App.Journal.Iterative.Chip.Set',
});

const HAZARD_KEYS = Object.freeze({
  '<': 'FABRICATE.App.Journal.Iterative.Card.HazardBelow',
  '<=': 'FABRICATE.App.Journal.Iterative.Card.HazardAtMost',
  '>': 'FABRICATE.App.Journal.Iterative.Card.HazardAbove',
  '>=': 'FABRICATE.App.Journal.Iterative.Card.HazardAtLeast',
  '=': 'FABRICATE.App.Journal.Iterative.Card.HazardExactly',
});

/** Preflight refusals that only the GM can mend: the action's setup cannot be read here. */
const SETUP_REASONS = new Set([
  'invalid-entry',
  'unknown-counter',
  'expression-invalid',
  'version-unsupported',
]);

/** "{counter} −{amount}", "{counter} +{amount}" or "{counter} = {amount}". */
export function deltaText(op, counter, amount, localize) {
  const key = { add: K.add, subtract: K.subtract, set: K.set }[op];
  return key ? localize(key, { counter, amount }) : '';
}

/** The actions the step terms hold that the step allows, in their order. */
export function allowedActions(stepTerms) {
  const { mode, actionIds } = stepOf(stepTerms).actions;
  const actions = arrayOrEmpty(stepTerms?.actions);
  return mode === 'only' ? actions.filter((action) => actionIds.includes(action?.id)) : actions;
}

/**
 * The action as preflight prices it with its availability rules and prerequisites met and every cost
 * allowed to drain.
 */
const pricingView = (action) => ({
  ...action,
  prerequisiteIds: [],
  availability: { ...action.availability, rules: [] },
  costs: arrayOrEmpty(action.costs).map((entry) => ({ ...entry, needsEnough: false })),
});

/** Each cost the attempt pays, priced by preflight, the hidden ones only counted. */
function costChips({ action, context, setupFault }) {
  const { state, stepTerms, rollData, prerequisiteRollData, labels, localize } = context;
  if (setupFault) return { chips: [], hiddenCost: false };
  const priced = preflightAttempt({
    state: { ...state, terminal: null },
    action: pricingView(action),
    stepTerms,
    rollData,
    prerequisiteRollData,
  });
  const costs = priced.ok ? priced.costs : [];
  const facts = stateFacts(state);
  const authored = new Map(arrayOrEmpty(action.costs).map((entry) => [entry.id, entry]));
  const shown = costs.filter((cost) => labels.counter(cost.counterId));
  return {
    hiddenCost: shown.length < costs.length,
    chips: shown.map(({ costId, counterId, amount }) => ({
      costId,
      counterId,
      label: deltaText('subtract', labels.counter(counterId), amount, localize),
      short: authored.get(costId)?.needsEnough !== false && amount > facts.counters.get(counterId),
    })),
  };
}

/** Whether `entry` is a hazard now: Counter Rules that hold, no check fact, an unlocked target. */
function isHazard(entry, { facts, locked }) {
  const rules = arrayOrEmpty(entry?.when?.rules);
  if (rules.length === 0 || namesCheckFact(entry.when)) return false;
  if (locked.has(entry?.target?.counterId)) return false;
  return combineHolds(
    entry.when.combine,
    rules.map((rule) => evaluateCounterRule(rule, facts))
  );
}

/**
 * A hazard's amount as the attempt applies it: a die-free amount an Action Adjustment changes reads
 * its adjusted value, as a cost chip does; any other reads as authored.
 */
function hazardAmount(entry, action, { state, stepTerms, rollData }) {
  const kind = effectAdjustmentKind(entry.op);
  if (!kind) return entry.amount;
  const before = stateFacts(state);
  const roots = rootsFor(stepTerms, before);
  const outcome = evaluateIterativeExpression(entry.amount, { profile: 'effect', roots, rollData });
  if (!outcome.ok) return entry.amount;
  const ctx = { action, stepTerms, before, roots, rollData, check: null };
  const adjusted = adjustAmount(ctx, { kind, counterId: entry.target.counterId }, outcome.value);
  return adjusted.ok && adjusted.adjustmentIds.length > 0 ? adjusted.value : entry.amount;
}

/** The effects that apply whatever the check gives, none naming a counter this viewer may not see. */
function hazardsOf(action, context) {
  const { state, stepTerms, labels, localize } = context;
  const facts = stateFacts(state);
  const locked = new Set(arrayOrEmpty(stepOf(stepTerms).lockedCounterIds));
  const visible = (entry) =>
    labels.counter(entry?.target?.counterId) &&
    entry.when.rules.every((rule) => !ruleCounterId(rule) || labels.counter(rule.counterId));
  return arrayOrEmpty(action.effects)
    .filter((entry) => isHazard(entry, { facts, locked }) && visible(entry))
    .map((entry) => ({
      effectId: entry.id,
      counterId: entry.target.counterId,
      label: deltaText(
        entry.op,
        labels.counter(entry.target.counterId),
        hazardAmount(entry, action, context),
        localize
      ),
      rule: entry.when.rules.find(
        (rule) => ruleCounterId(rule) && evaluateCounterRule(rule, facts)
      ),
    }));
}

/** "Heat 45 is at or above 30: also Integrity −1", from the first hazard's first holding counter rule. */
function hazardNote(hazards, { state, labels, localize }) {
  const lead = hazards.find((hazard) => hazard.rule);
  if (!lead) return null;
  const { rule } = lead;
  return localize(HAZARD_KEYS[rule.op], {
    counter: labels.counter(rule.counterId),
    value: stateFacts(state).counters.get(rule.counterId),
    threshold: iterativeNumber(rule.value),
    effects: listText(
      hazards.map((hazard) => hazard.label),
      'all',
      localize
    ),
  });
}

/** The unmet availability rules as "{a} and {b}", or `''` when none is unmet or one reads a hidden counter. */
function unmetAvailabilityRules(action, { state, labels, localize }) {
  const facts = stateFacts(state);
  const { combine, rules } = action.availability;
  const unmet = arrayOrEmpty(rules).filter((rule) => !evaluateCounterRule(rule, facts));
  const words = unmet.map((rule) => ruleText(rule, labels, localize));
  if (words.length === 0 || words.some((word) => !word)) return '';
  return listText(words, combine, localize);
}

/**
 * The Character Prerequisites a `prerequisite-unmet` refusal names, as "{a} and {b}" from the run's
 * definitions, or `''` when it names one they do not resolve.
 */
function unmetPrerequisites(preflight, { stepTerms, localize }) {
  if (preflight.reason !== 'prerequisite-unmet') return '';
  const names = new Map(
    arrayOrEmpty(stepTerms?.prerequisites).map((entry) => [String(entry?.id), entry?.name])
  );
  const words = arrayOrEmpty(preflight.detail?.prerequisiteIds).map((id) => names.get(String(id)));
  if (words.length === 0 || words.some((word) => typeof word !== 'string' || !word)) return '';
  return listText(words, 'all', localize);
}

/** "Needs {a} and {b}", or the generic line when an unmet availability rule reads a hidden counter. */
function needsNote(action, context) {
  const needs = unmetAvailabilityRules(action, context);
  if (!needs) return context.localize(K.needsHidden);
  return context.localize(K.needs, { needs });
}

function shortNote(detail, { labels, localize }) {
  const counter = labels.counter(detail?.counterId);
  if (!counter) return localize(K.shortHidden);
  return localize(K.short, { amount: detail.amount, counter, value: detail.value });
}

/**
 * What the card reads of its materials: the named ones it draws (none for a redacted run) and the
 * authority's refusal with nothing picked, or `null` while every material is covered or no stock
 * is read (the recipe Preview).
 */
function materialsOfCard(action, { materials: read, localize }) {
  if (!read || materialsOf(action).length === 0) return { named: [], refusal: null };
  const verdict = materialVerdict(action, read.judge);
  const named = namedMaterials(action, read.names, localize);
  return { named: read.redacted ? [] : named, all: named, refusal: verdict.ok ? null : verdict };
}

/** "Needs Coal ×1 or Charcoal ×2; Akra carries 0 Coal and 1 Charcoal", or the redacted line. */
function materialsNote(materials, context) {
  const { localize, materials: read } = context;
  const { detail } = materials.refusal;
  const material = materials.all.find((entry) => entry.id === detail.materialId);
  const held = new Map(arrayOrEmpty(detail.held).map((entry) => [entry.optionId, entry.held]));
  const needs =
    !read.redacted && material
      ? materialNeeds(material, {
          heldOf: (optionId) => held.get(optionId),
          actor: read.actor,
          key: K.materials,
          localize,
        })
      : null;
  return needs ?? localize(K.materialsHidden, { actor: read.actor });
}

/** Whether the action rolls: it asks for a check and the step terms' is on. */
const rollsCheck = (action, stepTerms) =>
  action.check === 'roll' && !iterativeCheckOff(stepTerms?.check);

/** The card's note code, its words and their ink, the first of the card's rules that applies. */
function noteOf({ action, preflight, hazards, materials, context }) {
  const { localize } = context;
  if (context.rest) return { note: 'resting', text: null, tone: 'muted' };
  if (context.ended) return { note: 'ended', text: localize(K.ended), tone: 'muted' };
  if (context.waiting) return { note: 'waiting', text: null, tone: 'muted' };
  if (preflight.reason === 'step-ended') {
    return { note: 'ended', text: localize(K.ended), tone: 'muted' };
  }
  if (preflight.reason === 'prerequisite-unmet') {
    const needs = unmetPrerequisites(preflight, context);
    const words = needs ? localize(K.needs, { needs }) : localize(K.needsHidden);
    return { note: 'prerequisite', text: words, tone: 'muted' };
  }
  if (preflight.reason === 'action-unavailable') {
    return { note: 'needs', text: needsNote(action, context), tone: 'muted' };
  }
  if (preflight.reason === 'cost-unaffordable') {
    return { note: 'cost', text: shortNote(preflight.detail, context), tone: 'danger' };
  }
  if (!preflight.ok) return { note: 'setup', text: localize(K.setup), tone: 'muted' };
  if (materials.refusal?.reason === 'material-short') {
    return { note: 'materials', text: materialsNote(materials, context), tone: 'danger' };
  }
  if (materials.refusal) return { note: 'setup', text: localize(K.setup), tone: 'muted' };
  const hazard = hazardNote(hazards, context);
  if (hazard) return { note: 'hazard', text: hazard, tone: 'danger' };
  if (!rollsCheck(action, context.stepTerms)) {
    return { note: 'none', text: localize(K.noCheck), tone: 'muted' };
  }
  const check = context.checkName || localize(K.checkName);
  return { note: 'rolls', text: localize(K.rolls, { check }), tone: 'muted' };
}

/** The note a pressed card reads while its Iterative Attempt saves. */
function busyNote(action, { state, localize }) {
  if (action.usesSession === false) return localize(K.workingFree);
  return localize(K.working, { session: Number(state?.sessionCount ?? 0) + 1 });
}

/**
 * What a refusal of this card names: its unmet availability rules and prerequisites, and its visible cost
 * entries.
 */
function refusalFacts(action, preflight, context) {
  const { labels } = context;
  const costEntries = {};
  for (const entry of arrayOrEmpty(action.costs)) {
    if (labels.counter(entry?.counterId)) costEntries[entry.id] = entry.counterId;
  }
  return {
    availability: unmetAvailabilityRules(action, context),
    prerequisites: unmetPrerequisites(preflight, context),
    costEntries,
    effectIds: arrayOrEmpty(action.effects).map((entry) => entry?.id),
  };
}

function cardOf(action, context, options) {
  const preflight = preflightAttempt({
    state: context.state,
    action,
    stepTerms: context.stepTerms,
    rollData: context.rollData,
    prerequisiteRollData: context.prerequisiteRollData,
  });
  const setupFault = !preflight.ok && SETUP_REASONS.has(preflight.reason);
  const { chips, hiddenCost } = costChips({ action, context, setupFault });
  const hazards = setupFault ? [] : hazardsOf(action, context);
  const materials = setupFault ? { named: [], refusal: null } : materialsOfCard(action, context);
  const note = noteOf({ action, preflight, hazards, materials, context });
  const refusal = preflight.ok ? materials.refusal : preflight;
  return {
    actionId: action.id,
    name: action.label ?? action.id,
    icon: action.icon ?? '',
    description: action.description ?? '',
    check: rollsCheck(action, context.stepTerms),
    enabled: context.takeAction && !refusal,
    reason: refusal?.reason ?? null,
    note: note.note,
    noteText: note.text,
    noteTone: note.tone,
    busyNote: busyNote(action, context),
    ...(options.setupDetail === true &&
      note.note === 'setup' && { setupDetail: refusal?.detail ?? {} }),
    free: action.usesSession === false,
    ...(note.note === 'waiting' && { availableAt: context.availableAt }),
    ...(note.note === 'resting' && {
      availableAt: context.rest.readyAt,
      restLabel: context.rest.label,
    }),
    costs: chips,
    hazards: hazards.map(({ rule, ...chip }) => chip),
    materials: materials.named,
    actorName: context.materials?.actor ?? context.actorName ?? '',
    noCost:
      !setupFault &&
      chips.length === 0 &&
      hazards.length === 0 &&
      !hiddenCost &&
      materialsOf(action).length === 0,
    ...refusalFacts(action, preflight, context),
  };
}

/**
 * The cards of the described step. `context` holds its `state`, `stepTerms`, `rollData` (and
 * `prerequisiteRollData`, the live roll data, when `rollData` is a copy), the
 * viewer's `labels`, `takeAction`, and whether the step has `ended`, is `waiting` until
 * `availableAt` or is resting (`rest`: `{ readyAt, label }`). `materials`, when given, judges the
 * action's materials: its `judge`, the viewer's `names`, the crafting `actor`'s name and whether
 * the run is `redacted`; `actorName`, else the materials' `actor`, names the character, and
 * `checkName`, the routed check's Check Name, names what a rolling card rolls.
 * `{ setupDetail: true }` gives a `setup` card the refusal's `setupDetail`, which only the
 * Preview reads.
 */
export function cardViews(context, options = {}) {
  if (!context.state) return [];
  return allowedActions(context.stepTerms).map((action) => cardOf(action, context, options));
}
