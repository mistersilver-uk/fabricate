/**
 * The Preview's goal model (`ui-entity-editors` § Iterative Recipe Preview): the step card's title,
 * status, step chips, goal, route strip, what it used up, counters and statuses, read over the
 * named fields of one dry run's `previewReads`.
 */
import { authoredStepGroups } from '../../../../../../../models/iterativeStepConfig.js';
import { evaluateCounterRule } from '../../../../../../../systems/iterative/counterRule.js';
import { counterBounds } from '../../../../../../../systems/iterative/stepTerms.js';
import { iterativeNumber } from '../../../../../../../systems/normalize/iterativeRecord.js';
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
import { hiddenCounterIds } from '../../../../../../presenters/iterative/iterativeCounters.js';
import { materialLabel } from '../../../../../../presenters/iterative/iterativeMaterials.js';
import {
  NEXT_STEP_ROUTE,
  NOTHING_ROUTE,
  routeLadderRows,
  routeViews,
} from '../../../../../../presenters/iterative/iterativeRoutes.js';
import {
  commaText,
  RULE_SYMBOLS,
  ruleCounterId,
  ruleText,
} from '../../../../../../presenters/iterative/iterativeRuleText.js';
import { workpieceStatusChips } from '../../../../../../presenters/iterative/workpieceStatuses.js';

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
  notYet: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GoalNotYet',
  nowWord: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GoalNow',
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
  unresolved: 'FABRICATE.Admin.Manager.Recipe.Iterative.StartUnresolved',
  now: 'FABRICATE.App.Journal.Iterative.Route.NowPill',
  nowSuccess: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NowSuccess',
  nowFailure: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NowFailure',
  quantity: 'FABRICATE.App.Journal.Quantity',
  noYield: 'FABRICATE.App.Journal.Yields.None',
  success: 'FABRICATE.Check.Evidence.Success',
  failure: 'FABRICATE.Check.Evidence.Failure',
});

/** Each rule kind's label, join, empty reading, and the glyph and tone a holding rule takes. */
const GOAL_KINDS = Object.freeze({
  success: {
    label: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.SucceedsWhen',
    join: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GoalAnd',
    none: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoSuccessRule',
    held: 'fas fa-circle-check',
    tone: 'positive',
  },
  failure: {
    label: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.FailsWhen',
    join: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GoalOr',
    none: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoFailureRule',
    held: 'fas fa-circle-xmark',
    tone: 'danger',
  },
});

const DASH = '—';
const UNHELD = 'fa-regular fa-circle';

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

/** A counter rule's counter, its value now and "needs {op} {value}", or a non-counter rule's words. */
function ruleReading(rule, kind, ctx) {
  const { labels, localize, facts } = ctx;
  const counterId = ruleCounterId(rule);
  if (!counterId) return { text: ruleText(rule, labels, localize) ?? '' };
  return {
    counter: labels.counter(counterId) ?? counterId,
    now: facts.counters.has(counterId) ? String(facts.counters.get(counterId)) : DASH,
    rule: localize(kind === 'success' ? K.needs : K.endsAt, {
      op: RULE_SYMBOLS[rule.op],
      value: iterativeNumber(rule.value),
    }),
  };
}

/** One end kind's row: its label, join and empty reading, and each rule with whether it holds now. */
function goalEnd(rules, kind, ctx) {
  const words = GOAL_KINDS[kind];
  const { localize } = ctx;
  return {
    kind,
    label: localize(words.label),
    join: localize(words.join),
    none: localize(words.none),
    rules: arrayOrEmpty(rules).map((rule) => {
      const holds = evaluateCounterRule(rule, ctx.facts);
      return {
        ...ruleReading(rule, kind, ctx),
        holds,
        icon: holds ? words.held : UNHELD,
        tone: holds ? words.tone : '',
        state: localize(holds ? K.holds : K.notYet),
      };
    }),
  };
}

function goalOf(ctx) {
  return {
    ariaLabel: ctx.localize(K.goal),
    nowWord: ctx.localize(K.nowWord),
    ends: [goalEnd(ctx.step.success, 'success', ctx), goalEnd(ctx.step.failure, 'failure', ctx)],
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
 * Marks, while the step is not ended, each row it would produce if it ended now: the success route
 * `routeViews` reached, and the failure row it selected.
 */
function markRow(row, reachedId, live, localize) {
  const reached = live && (row.fail || row.id === reachedId);
  if (!reached) return row;
  return { ...row, reached, reachedName: localize(row.fail ? K.nowFailure : K.nowSuccess) };
}

/**
 * The journal's route strip (`routeViews`) over the shown state, labelled "Produces": a set that
 * produces nothing is not a route row, and the next step's start is never the one marked Now.
 */
function producesOf(ctx) {
  const { dryRun, stepIndex, finalStep, state, labels, localize, reader } = ctx;
  const live = dryRun.phase !== 'ended';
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
  const marked = view(!live);
  // Read unmarked, so neither the route nor its title says the next step's start is Now.
  const routes = marked.reachedId === NEXT_STEP_ROUTE ? view(true) : marked;
  return {
    label: localize(K.produces),
    rows: routeLadderRows(routes, (item) => ladderYield(item, localize))
      .filter((row) => row.id !== NOTHING_ROUTE)
      .map((row) => markRow(row, routes.reachedId, live, localize)),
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

/** The Used up strip: the step's totals, or what it counts before anything is used. */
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
  const { stepTerms, step, facts, dryRun, multi, localize, labels } = ctx;
  const hidden = hiddenCounterIds({ instances: stepTerms.instances, step, gm: false });
  const rows = arrayOrEmpty(stepTerms.instances).map((instance) => {
    const { counterId } = instance;
    const { min, max } = counterBounds(counterId, stepTerms);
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

/**
 * The goal slice of the Preview model: `phase`, `stepIndex`, `stepCount`, `multiStep`, `title`,
 * `description`, `status`, `steps`, `goal`, `produces`, `used`, `counters` and `statuses`.
 */
export function previewGoalModel({
  dryRun,
  stepTerms,
  step,
  stepCount,
  multi,
  finalStep,
  state,
  facts,
  labels,
  reader,
  names,
  localize,
}) {
  const { terms, stepIndex } = dryRun;
  const ctx = {
    dryRun,
    terms,
    stepIndex,
    stepTerms,
    step,
    stepCount,
    multi,
    finalStep,
    state,
    facts,
    labels,
    reader,
    names,
    localize,
  };
  return {
    phase: dryRun.phase,
    stepIndex,
    stepCount,
    multiStep: multi,
    title: titleOf(ctx),
    description: multi ? (terms.recipe?.steps?.[stepIndex]?.description ?? '') : '',
    status: statusOf(ctx),
    steps: stepChipsOf(ctx),
    goal: goalOf(ctx),
    produces: producesOf(ctx),
    used: usedOf(ctx),
    counters: countersOf(ctx),
    statuses: workpieceStatusChips(state, terms.iterative?.statuses, localize),
  };
}
