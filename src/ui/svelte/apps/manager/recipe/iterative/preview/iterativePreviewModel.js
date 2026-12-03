/**
 * The recipe editor Preview's view model (`ui-entity-editors` § Iterative Recipe Preview): the
 * step card's title, status, step chips, goal, route strip, what it used up, counters, statuses,
 * Start, cards and end, and the Produced card, read from one dry run. It draws no die: before a
 * step starts, its counters come from a dry step start with `refusingRollDie`.
 */
import {
  authoredStepGroups,
  iterativeStepsOf,
  normalizeStepIterative,
} from '../../../../../../../models/iterativeStepConfig.js';
import {
  buildAttemptLibrary,
  effectiveBounds,
  stateFacts,
} from '../../../../../../../systems/iterative/attemptLibrary.js';
import { iterativeCheckOff } from '../../../../../../../systems/iterative/checkLanding.js';
import {
  evaluateCounterRule,
  iterativeNumber,
} from '../../../../../../../systems/iterative/counterRule.js';
import {
  evaluateIterativeReadiness,
  iterativeStartBlockers,
} from '../../../../../../../systems/iterative/iterativeReadiness.js';
import { prepareIterativeStepStart } from '../../../../../../../systems/iterative/iterativeStepStart.js';
import { stepOf } from '../../../../../../../systems/iterative/preflightAttempt.js';
import { localizeWith } from '../../../../../../../utils/localizeWithFallback.js';
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
import { hiddenCounterIds } from '../../../../../../presenters/iterative/iterativeCounters.js';
import { labelReader } from '../../../../../../presenters/iterative/iterativeLabels.js';
import { materialLabel } from '../../../../../../presenters/iterative/iterativeMaterials.js';
import { materialNames } from '../../../../../../presenters/iterative/iterativeMaterialStock.js';
import { iterativeRefusalCopy } from '../../../../../../presenters/iterative/iterativeRefusalCopy.js';
import { restDuration } from '../../../../../../presenters/iterative/iterativeRest.js';
import {
  NEXT_STEP_TIER,
  NOTHING_TIER,
  routeLadderTiers,
  routeViews,
} from '../../../../../../presenters/iterative/iterativeRoutes.js';
import {
  commaText,
  listText,
  RULE_SYMBOLS,
  ruleCounterId,
  ruleText,
} from '../../../../../../presenters/iterative/iterativeRuleText.js';
import {
  outcomeLabel,
  outcomeNames,
} from '../../../../../../presenters/iterative/iterativeSessions.js';
import { workpieceStatusChips } from '../../../../../../presenters/iterative/workpieceStatuses.js';
import { resultOutputRows } from '../../../../../../presenters/resultOutputRows.js';
import { iterativeIssueSentence } from '../../../iterative/iterativeIssueCopy.js';
import { iterativeIssueTab } from '../iterativeRecipeReadiness.js';

import { dryRunCircumstances, dryRunStartBlockers } from './iterativeDryRun.js';
import { previewCards, rollingPlans } from './previewCardModel.js';
import { refusingRollDie } from './previewDice.js';
import { previewMacroLines } from './previewMacroLines.js';
import { previewCheckControls, previewLast, previewSessions } from './previewRunModel.js';
import { previewRequirements } from './previewSetupModel.js';
import { previewStarted } from './previewStarted.js';

const K = Object.freeze({
  stepTitle: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StepTitle',
  stepChip: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StepChip',
  ready: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StatusReady',
  session: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StatusSession',
  succeeded: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StatusSucceeded',
  failed: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StatusFailed',
  goal: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Goal',
  needs: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GoalNeeds',
  endsAt: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GoalEndsAt',
  holds: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GoalHolds',
  produces: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Produces',
  used: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.UsedUp',
  usedNone: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.UsedNone',
  producesEmpty: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ProducesEmpty',
  bounds: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Bounds',
  noMin: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoMin',
  noMax: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoMax',
  shown: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Shown',
  hidden: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Hidden',
  countersStep: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CountersEmptyStep',
  countersRecipe: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CountersEmptyRecipe',
  startCrafting: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartCrafting',
  startStep: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartStep',
  startReady: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartReady',
  blockedRecipe: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartBlockedRecipe',
  blockedStep: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartBlockedStep',
  startRefused: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefused',
  startRefusedRecipe: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefusedRecipe',
  startAmount: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefusedAmount',
  startAmountNoActor: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefusedAmountNoActor',
  unmet: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartBlockedRequirements',
  unmetNoActor: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartBlockedRequirementsNoActor',
  unmetHint: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartBlockedRequirementsHint',
  noActionsStep: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoActionsStep',
  noActionsRecipe: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoActionsRecipe',
  stepSucceeded: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StepSucceeded',
  stepFailed: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StepFailed',
  craftingSucceeded: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CraftingSucceeded',
  craftingFailed: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CraftingFailed',
  endSuccess: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EndSuccess',
  endFailure: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EndFailure',
  enderSession: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EnderSession',
  enderAction: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EnderAction',
  producesSet: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ProducesSet',
  nothingNext: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ProducesNothingNext',
  producesNothing: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ProducesNothing',
  complete: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.FinishComplete',
  failedSingle: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.FinishFailedSingle',
  failedNext: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.FinishFailedNext',
  failedLast: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.FinishFailedLast',
  restThen: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestThen',
  restResting: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestResting',
  produced: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Produced',
  producedSoFar: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ProducedSoFar',
  producedEmpty: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ProducedEmpty',
  producedStep: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ProducedStep',
  item: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ItemComponent',
  crafterAnyOne: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GroupCrafterAnyOne',
  crafterUpTo: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GroupCrafterUpTo',
  unresolved: 'FABRICATE.Admin.Manager.Recipe.Iterative.StartUnresolved',
  noCheck: 'FABRICATE.App.Journal.Iterative.Card.NoCheck',
  now: 'FABRICATE.App.Journal.Iterative.Route.NowPill',
  quantity: 'FABRICATE.App.Journal.Quantity',
  noYield: 'FABRICATE.App.Journal.Yields.None',
  success: 'FABRICATE.Check.Evidence.Success',
  failure: 'FABRICATE.Check.Evidence.Failure',
  generic: 'FABRICATE.App.Journal.Reason.OperationFailed',
  circumstance: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Circumstance',
});

/** Each rule kind's label, join, empty reading and the glyph a holding rule takes. */
const GOAL_KINDS = Object.freeze({
  success: {
    label: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.SucceedsWhen',
    join: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GoalAnd',
    none: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoSuccessRule',
    held: 'fas fa-circle-check',
  },
  failure: {
    label: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.FailsWhen',
    join: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GoalOr',
    none: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoFailureRule',
    held: 'fas fa-circle-xmark',
  },
});

/** The recipe editor tab labels a blocked Start names. */
const TAB_KEYS = Object.freeze({
  overview: 'FABRICATE.Admin.Manager.Recipe.Tabs.Overview',
  results: 'FABRICATE.Admin.Manager.Recipe.Tabs.Results',
});

const DASH = '—';
const UNHELD = 'fa-regular fa-circle';
const NONE = new Set();

/** A choice group's caption in the GM's voice: the crafter chooses, unless the group is rolled. */
function groupCaption(result, row, localize) {
  if (result?.chooser === 'rolled') return row.name;
  const count = result?.awardCountFormula || result?.awardCount;
  return localize(result?.awardStrategy === 'upTo' ? K.crafterUpTo : K.crafterAnyOne, { count });
}

/**
 * One result as the Preview reads it: a component's authored amount, a reward's, a group's
 * members; `quantity` is what a row shows beside its text (none for a component or a group).
 */
function previewRow(result, row, localize) {
  const base = {
    kind: row.kind ?? 'component',
    name: row.name,
    img: row.img,
    glyph: row.glyph ?? '',
  };
  if (base.kind === 'group') {
    const members = arrayOrEmpty(result.alternatives).map((member, index) =>
      previewRow(member, row.members[index], localize)
    );
    const caption = groupCaption(result, row, localize);
    return {
      ...base,
      name: caption,
      text: caption,
      amount: row.amountText,
      quantity: null,
      members,
    };
  }
  if (base.kind !== 'component') {
    return { ...base, text: row.name, amount: row.amountText, quantity: row.amountText || null };
  }
  const amount = String(result?.quantityFormula || row.qty);
  return { ...base, text: localize(K.item, { amount, name: row.name }), amount, quantity: null };
}

/** `rows(groups)`: each authored result of `groups` as a Preview row, in authored order. */
function rowReader({ system, currencyUnits, taughtName, localize }) {
  const context = { system, currencyUnits, taughtName, localize };
  const one = (result) => {
    const [row] = resultOutputRows([{ results: [result] }], context);
    return previewRow(result, row, localize);
  };
  const rows = (groups) =>
    arrayOrEmpty(groups).flatMap((group) =>
      arrayOrEmpty(group?.results).map((result, index) => ({
        id: `${group.id}-${index}`,
        ...one(result),
      }))
    );
  return { one, rows };
}

/** `terms` with only the plain-start Counter Instances, which a dry start can resolve. */
function plainStartTerms(terms) {
  const iterative = terms.recipe?.iterative ?? {};
  const counters = arrayOrEmpty(iterative.counters).filter((entry) => !entry?.startFormula);
  return { ...terms, recipe: { ...terms.recipe, iterative: { ...iterative, counters } } };
}

/**
 * What a step's goal, rules and table read before it starts: a dry step start, over the plain
 * starts alone on the first step and the carried counters and statuses after it, with its starting
 * circumstance; empty when it refuses.
 */
function readyState({ terms, steps, stepIndex, actor }) {
  const termsSnapshot = stepIndex === 0 ? plainStartTerms(terms) : terms;
  const run = { termsSnapshot, steps };
  const start = { run, stepIndex, actor, rollDie: refusingRollDie, consumed: [] };
  const prepared = prepareIterativeStepStart(start);
  return {
    counters: arrayOrEmpty(prepared?.state?.counters),
    statuses: arrayOrEmpty(prepared?.state?.statuses),
    circumstanceId: prepared?.state?.circumstanceId ?? null,
    sessionCount: 0,
    log: [],
  };
}

function contextOf(input) {
  const { dryRun, localize } = input;
  const prerequisites = input.prerequisites ?? null;
  const planFor = input.planFor ?? (() => input.plan);
  const { terms, stepIndex } = dryRun;
  const library = buildAttemptLibrary(terms.iterative, terms.recipe, stepIndex);
  const stepCount = iterativeStepsOf(terms.recipe).length;
  const state = dryRun.phase === 'ready' ? readyState(dryRun) : dryRun.state;
  const { counters, actions, statuses, circumstances, everySession, actionAdjustments } =
    terms.iterative ?? {};
  // The Modifiers too, so the shared ledger can name each one an attempt applied.
  const vocabulary = {
    counters,
    actions,
    statuses,
    circumstances,
    everySession,
    actionAdjustments,
  };
  const labels = labelReader(vocabulary, NONE);
  const counterLabels = Object.fromEntries(
    arrayOrEmpty(terms.iterative?.counters).map((entry) => [entry?.id, entry?.label])
  );
  const reader = rowReader(input);
  return {
    ...input,
    prerequisites,
    planFor,
    terms,
    stepIndex,
    library,
    step: stepOf(library),
    stepCount,
    multi: stepCount > 1,
    finalStep: stepIndex >= stepCount - 1,
    state,
    facts: stateFacts(state),
    labels,
    counterLabels,
    reader,
    names: materialNames({ mapResult: reader.one, currencyUnits: input.currencyUnits, localize }),
    localize,
  };
}

function titleOf({ terms, stepIndex, stepCount, multi, localize }) {
  if (!multi) return terms.recipe?.name ?? '';
  const name = terms.recipe?.steps?.[stepIndex]?.name ?? '';
  return localize(K.stepTitle, { index: stepIndex + 1, count: stepCount, name });
}

function statusOf({ dryRun, localize }) {
  if (dryRun.phase === 'ready') return { label: localize(K.ready), tone: 'accent' };
  if (dryRun.phase === 'running') {
    const session = Number(dryRun.state?.sessionCount ?? 0) + 1;
    return { label: localize(K.session, { session }), tone: 'info' };
  }
  return dryRun.ended?.kind === 'success'
    ? { label: localize(K.succeeded), tone: 'positive' }
    : { label: localize(K.failed), tone: 'danger' };
}

function currentTone({ phase, ended }) {
  if (phase === 'running') return 'info';
  if (phase === 'ended') return ended?.kind === 'success' ? 'positive' : 'danger';
  return 'neutral';
}

/** One chip per step of a multi-step recipe: past steps succeeded, the current one in its state. */
function stepChipsOf({ dryRun, terms, multi, localize }) {
  if (!multi) return [];
  return arrayOrEmpty(terms.recipe?.steps).map((step, index) => {
    const current = index === dryRun.stepIndex;
    let tone = 'neutral';
    if (index < dryRun.stepIndex) tone = 'positive';
    else if (current) tone = currentTone(dryRun);
    const label = localize(K.stepChip, { index: index + 1, name: step?.name ?? '' });
    return { index, label, tone, current };
  });
}

/** "{counter} {now} · needs {op} {value}", or a non-counter rule's own words. */
function ruleReading(rule, kind, ctx) {
  const { labels, localize, facts } = ctx;
  const counterId = ruleCounterId(rule);
  if (!counterId) return ruleText(rule, labels, localize) ?? '';
  const now = facts.counters.has(counterId) ? facts.counters.get(counterId) : DASH;
  return localize(kind === 'success' ? K.needs : K.endsAt, {
    counter: labels.counter(counterId) ?? counterId,
    now,
    op: RULE_SYMBOLS[rule.op],
    value: iterativeNumber(rule.value),
  });
}

function ruleFacts(rules, kind, ctx) {
  const words = GOAL_KINDS[kind];
  const { localize } = ctx;
  const list = arrayOrEmpty(rules);
  if (list.length === 0) {
    return [
      { kind, icon: '', label: localize(words.label), value: localize(words.none), holds: false },
    ];
  }
  return list.map((rule, index) => {
    const holds = evaluateCounterRule(rule, ctx.facts);
    const reading = ruleReading(rule, kind, ctx);
    const fact = holds ? localize(K.holds, { fact: reading }) : reading;
    return {
      kind,
      icon: holds ? words.held : UNHELD,
      label: index === 0 ? localize(words.label) : '',
      value: index === 0 ? fact : localize(words.join, { fact }),
      holds,
    };
  });
}

function goalOf(ctx) {
  return {
    ariaLabel: ctx.localize(K.goal),
    facts: [
      ...ruleFacts(ctx.step.success, 'success', ctx),
      ...ruleFacts(ctx.step.failure, 'failure', ctx),
    ],
  };
}

/** A route yield on the strip: a component's name and quantity, a reward's amount, a group's members. */
function ladderYield(item, localize) {
  const component = item.kind === 'component';
  return {
    id: item.id,
    name: component ? item.name : item.text,
    art: item.img ?? '',
    quantity: component ? localize(K.quantity, { n: item.amount }) : item.quantity,
    ...(item.members && { detail: item.members.map((member) => member.text).join(' · ') }),
  };
}

/**
 * C7's route strip over the shown state, labelled "Produces": a set that produces nothing is not a
 * tier, and the next step's start is never the one marked Now, as `proto:2631` draws them.
 */
function producesOf(ctx) {
  const { dryRun, stepIndex, finalStep, state, labels, localize, reader } = ctx;
  const view = (ended) =>
    routeViews({
      groups: authoredStepGroups(ctx.terms.recipe, stepIndex),
      state,
      nextIndex: finalStep ? null : stepIndex + 1,
      ended,
      labels,
      localize,
      mapResult: reader.one,
    });
  const marked = view(dryRun.phase === 'ended');
  // Read unmarked, so neither the tier nor its title says the next step's start is Now.
  const routes = marked.reachedId === NEXT_STEP_TIER ? view(true) : marked;
  return {
    label: localize(K.produces),
    tiers: routeLadderTiers(routes, (item) => ladderYield(item, localize)).filter(
      (tier) => tier.id !== NOTHING_TIER
    ),
    reachedId: routes.reachedId,
    reachedLabel: localize(K.now),
    emptyTierText: localize(K.noYield),
    successLabel: localize(K.success),
    failureLabel: localize(K.failure),
    empty: localize(K.producesEmpty),
  };
}

const usedKey = ({ type, unit, componentId }) =>
  type === 'currency' ? `currency:${unit}` : `component:${componentId}`;

/** The step's used-up totals per component or unit, in first-touch order: folded, then logged. */
function usedTotals(state) {
  const folded = arrayOrEmpty(state?.compacted?.used).map(({ match, total }) => ({
    match,
    quantity: total,
  }));
  const logged = arrayOrEmpty(state?.log).flatMap((entry) => arrayOrEmpty(entry?.used));
  const totals = new Map();
  for (const { match, quantity } of [...folded, ...logged]) {
    const key = usedKey(match ?? {});
    totals.set(key, { match, quantity: (totals.get(key)?.quantity ?? 0) + Number(quantity) });
  }
  return [...totals.values()];
}

/** The Used up strip: the step's totals, or what it counts before anything is used (`proto:2631`). */
function usedOf({ state, names, localize }) {
  const totals = usedTotals(state);
  const labels = totals.map((row) => materialLabel(row, names, localize));
  const value = totals.length > 0 ? commaText(labels, localize) : localize(K.usedNone);
  return {
    ariaLabel: localize(K.used),
    none: totals.length === 0,
    facts: [{ icon: 'fas fa-cubes', label: localize(K.used), value }],
  };
}

function boundText(value, emptyKey, localize) {
  return value === null ? localize(emptyKey) : String(value);
}

/** One row per Counter Instance: its value (unresolved before a formula start), bounds and audience. */
function countersOf(ctx) {
  const { library, step, facts, dryRun, multi, localize, labels } = ctx;
  const hidden = hiddenCounterIds({ instances: library.instances, step, gm: false });
  const rows = arrayOrEmpty(library.instances).map((instance) => {
    const { counterId } = instance;
    const { min, max } = effectiveBounds(counterId, library);
    const resolved = facts.counters.has(counterId);
    let value = DASH;
    if (resolved) value = String(facts.counters.get(counterId));
    else if (dryRun.phase === 'ready') value = localize(K.unresolved);
    return {
      counterId,
      label: labels.counter(counterId) ?? counterId,
      value,
      resolved,
      bounds: localize(K.bounds, {
        min: boundText(min, K.noMin, localize),
        max: boundText(max, K.noMax, localize),
      }),
      target: Number.isFinite(instance.target) ? String(instance.target) : DASH,
      players: localize(hidden.has(counterId) ? K.hidden : K.shown),
    };
  });
  return { rows, empty: localize(multi ? K.countersStep : K.countersRecipe) };
}

/** The note a blocked Start reads: the issue, and the tab whose controls fix it. */
function blockedNote(blocker, localize) {
  const say = (key, fallback) => localizeWith(localize, key, undefined, fallback);
  const issue = iterativeIssueSentence(blocker, say) || blocker.message || blocker.code;
  const tab = localize(TAB_KEYS[iterativeIssueTab(blocker.code)]);
  return blocker.stepIndex == null
    ? localize(K.blockedRecipe, { issue, tab })
    : localize(K.blockedStep, { index: blocker.stepIndex + 1, issue, tab });
}

/** The Start refusals the Preview words itself, by reason; any other reads by its code. */
const START_REASONS = Object.freeze({
  'roll-unavailable': 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefusedDice',
  'iterative-not-ready': 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefusedNotReady',
});

/** "{name} doesn’t meet this recipe’s requirements.", or its No actor form. */
const unmetSentence = ({ dryRun, actorName, localize }) =>
  dryRun.actor && actorName ? localize(K.unmet, { name: actorName }) : localize(K.unmetNoActor);

/** The sentence a refused Start reads: its counter for an unreadable start value, else its reason. */
function startRefusalSentence(refusal, ctx) {
  const { dryRun, counterLabels, localize } = ctx;
  if (refusal.reason === 'recipe-prerequisite-unmet') return unmetSentence(ctx);
  const counter = counterLabels[refusal.detail?.entryId];
  if (refusal.reason === 'expression-invalid' && counter) {
    return localize(dryRun.actor ? K.startAmount : K.startAmountNoActor, { counter });
  }
  if (START_REASONS[refusal.reason]) return localize(START_REASONS[refusal.reason]);
  return iterativeRefusalCopy(
    { success: false, reason: refusal.reason },
    { localize, generic: localize(K.generic), audience: 'gm' }
  );
}

/** A refused Start's notice, as long as the ready face holds the refusal. */
function startRefusal(ctx) {
  const { dryRun, multi, localize } = ctx;
  const refusal = dryRun.phase === 'ready' ? dryRun.last?.refusal : null;
  if (!refusal) return null;
  const title = localize(multi ? K.startRefused : K.startRefusedRecipe);
  return { title, text: startRefusalSentence(refusal, ctx) };
}

/**
 * The blocked note, readiness first, then step 1's unmet requirements; `null` when Start is ready.
 * Readiness judges prerequisite ids against the live union, which the projection cannot show.
 */
function startBlock(ctx) {
  const { draft, system, dryRun, prerequisites, localize } = ctx;
  const references = Array.isArray(prerequisites) ? { characterPrerequisites: prerequisites } : {};
  const issues = evaluateIterativeReadiness(system, [draft], references);
  const blocker = iterativeStartBlockers(issues, draft, system)[0] ?? null;
  if (blocker) return blockedNote(blocker, localize);
  if (dryRunStartBlockers(dryRun, prerequisites).length === 0) return null;
  return `${unmetSentence(ctx)} ${localize(K.unmetHint)}`;
}

function startOf(ctx) {
  const { multi, stepIndex, localize } = ctx;
  const blocked = startBlock(ctx);
  return {
    label: multi ? localize(K.startStep, { index: stepIndex + 1 }) : localize(K.startCrafting),
    disabled: blocked !== null,
    noteState: blocked ? 'blocked' : 'ready',
    note: blocked ?? localize(K.startReady),
    refusal: startRefusal(ctx),
  };
}

function endTitle({ dryRun, multi, stepIndex, localize }) {
  const success = dryRun.ended.kind === 'success';
  if (!multi) return localize(success ? K.craftingSucceeded : K.craftingFailed);
  return localize(success ? K.stepSucceeded : K.stepFailed, { index: stepIndex + 1 });
}

/** "Success rule met: {rules}. {ender}: {outcome}.", read off the attempt that ended the step. */
function endDetail(ctx) {
  const { dryRun, labels, localize, terms } = ctx;
  const success = dryRun.ended.kind === 'success';
  const words = arrayOrEmpty(dryRun.ended.rules)
    .map((rule) => ruleText(rule, labels, localize))
    .filter(Boolean);
  const rules = success ? listText(words, 'all', localize) : (words[0] ?? '');
  const entry = arrayOrEmpty(dryRun.state?.log).at(-1) ?? null;
  const ender = localize(entry?.sessionNumber == null ? K.enderAction : K.enderSession);
  const outcome = entry?.check
    ? outcomeLabel(entry.check, outcomeNames(terms.craftingCheck), localize)
    : localize(K.noCheck);
  return localize(success ? K.endSuccess : K.endFailure, { rules, ender, outcome });
}

/**
 * "Then it rests {duration} ({label}) before the result is ready." after a success on a step that
 * rests, its name as authored and "Resting" when it has none; else `''`. The dry run never waits.
 */
function restSentence({ dryRun, step, localize }) {
  const rest = normalizeStepIterative(step)?.rest;
  if (dryRun.ended.kind !== 'success' || !rest) return '';
  const label = rest.label || localize(K.restResting);
  return localize(K.restThen, { duration: restDuration(rest.time, localize), label });
}

function finishLine({ dryRun, multi, finalStep, stepIndex, localize }) {
  if (dryRun.ended.kind === 'success') return finalStep ? localize(K.complete) : '';
  if (!multi) return localize(K.failedSingle);
  return finalStep
    ? localize(K.failedLast, { index: stepIndex + 1 })
    : localize(K.failedNext, { index: stepIndex + 1, next: stepIndex + 2 });
}

/**
 * The ended step: its title, the rule and attempt that ended it with any rest that follows, what it
 * produces, then Next or the finish.
 */
function endOf(ctx) {
  const { dryRun, finalStep, stepIndex, localize, reader, terms } = ctx;
  if (dryRun.phase !== 'ended' || !dryRun.ended) return null;
  const success = dryRun.ended.kind === 'success';
  const group = authoredStepGroups(terms.recipe, stepIndex).find(
    (entry) => entry?.id === dryRun.ended.resultGroupId
  );
  let produce = localize(K.producesNothing);
  if (group) produce = localize(K.producesSet, { set: group.name ?? '' });
  else if (success && !finalStep) produce = localize(K.nothingNext, { index: stepIndex + 2 });
  const next = success && !finalStep;
  const rest = restSentence(ctx);
  return {
    kind: dryRun.ended.kind,
    title: endTitle(ctx),
    detail: rest ? `${endDetail(ctx)} ${rest}` : endDetail(ctx),
    ...(rest && { rest }),
    produce,
    items: group ? reader.rows([group]) : [],
    next: next ? { label: localize(K.startStep, { index: stepIndex + 2 }) } : null,
    finish: finishLine(ctx),
    macros: previewMacroLines({ ...ctx, group }),
  };
}

/** Every ended step's selected group, as authored, each row naming its step on a multi-step recipe. */
function producedOf({ dryRun, multi, localize, reader }) {
  const items = arrayOrEmpty(dryRun.produced).flatMap(({ stepIndex, group }) =>
    reader.rows([group]).map((row) => ({
      ...row,
      id: `${stepIndex}-${row.id}`,
      sub: multi ? localize(K.producedStep, { index: stepIndex + 1 }) : '',
    }))
  );
  return {
    title: localize(multi ? K.producedSoFar : K.produced),
    items,
    empty: localize(K.producedEmpty),
  };
}

/**
 * The running step's circumstance picker: the one in force and each the step allows, its
 * description the hint; `null` off the running face, while off, or with none allowed.
 */
function circumstancePicker({ dryRun, localize }) {
  const options = dryRunCircumstances(dryRun).map((entry) => ({
    value: entry.id,
    label: entry.label,
    hint: entry.description ?? '',
  }));
  if (options.length === 0) return null;
  return { label: localize(K.circumstance), value: dryRun.state.circumstanceId, options };
}

/**
 * The Preview's model of `dryRun` over the staged `draft` and saved `system`. `plan` is the
 * dry run's `previewCheckPlan` and `planFor(action)` the one for an action's own difficulty (default: `plan`) and `actorName` the character's; `localize(key, data)`,
 * `currencyUnits()` and `taughtName(recipeId)` read words, currency units and a taught recipe's name.
 * `prerequisites` is the live Character Prerequisite union the requirements are judged against;
 * without it no requirement is read.
 */
export function iterativePreviewModel(input) {
  const ctx = contextOf(input);
  const { dryRun, multi, localize } = ctx;
  const running = dryRun.phase === 'running';
  const actions = previewCards({
    ...ctx,
    actor: dryRun.actor,
    state: running ? dryRun.state : null,
  });
  const sessions = previewSessions(ctx);
  const actorName = input.actorName ?? '';
  return {
    phase: dryRun.phase,
    stepIndex: ctx.stepIndex,
    stepCount: ctx.stepCount,
    multiStep: multi,
    title: titleOf(ctx),
    description: multi ? (ctx.terms.recipe?.steps?.[ctx.stepIndex]?.description ?? '') : '',
    status: statusOf(ctx),
    steps: stepChipsOf(ctx),
    goal: goalOf(ctx),
    produces: producesOf(ctx),
    used: usedOf(ctx),
    counters: countersOf(ctx),
    statuses: workpieceStatusChips(ctx.state, ctx.terms.iterative?.statuses, localize),
    start: startOf(ctx),
    cards: actions.cards,
    noActions: actions.allowed === 0 ? localize(multi ? K.noActionsStep : K.noActionsRecipe) : '',
    fxKey: actions.fxKey,
    checks: previewCheckControls({
      plan: ctx.plan,
      others: rollingPlans(ctx),
      actor: dryRun.actor,
      actorName,
      localize,
      off: iterativeCheckOff(ctx.terms.iterative?.check),
    }),
    last: previewStarted(previewLast(ctx, { sessions }), ctx),
    requirements: previewRequirements(ctx),
    sessions,
    circumstance: circumstancePicker(ctx),
    end: endOf(ctx),
    produced: producedOf(ctx),
  };
}
