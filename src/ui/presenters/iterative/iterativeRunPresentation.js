/**
 * The Journal's projection of an iterative run (issue 3011): the workpiece a player works, built
 * from the run's accepted terms and step states, with D18's hidden counters dropped for a viewer
 * who is not a GM. A closed run is never rebuilt into routes, rules or verdicts.
 */
import { authoredStepGroups } from '../../../models/iterativeStepConfig.js';
import { activeCheckEvaluation, actorRollData } from '../../../systems/checkTarget.js';
import { buildAttemptLibrary, stateFacts } from '../../../systems/iterative/attemptLibrary.js';
import { iterativeCheckOff } from '../../../systems/iterative/checkLanding.js';
import { pendingRestOf } from '../../../systems/iterative/iterativeStepState.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';
import { durationToSeconds } from '../runJournalActions.js';

import { cardViews } from './iterativeCards.js';
import { circumstanceOf } from './iterativeCircumstance.js';
import { counterViews, recordCounterViews } from './iterativeCounters.js';
import { cardMaterialJudge } from './iterativeMaterialStock.js';
import { restFields } from './iterativeRest.js';
import { routeViews } from './iterativeRoutes.js';
import { listText, ruleCounterId, ruleText } from './iterativeRuleText.js';
import { contextOf } from './iterativeRunContext.js';
import { outcomeNames, sessionRows } from './iterativeSessions.js';
import { namedRows, progressOf, startedWithRows } from './iterativeStages.js';
import { startedSentence } from './iterativeStartParts.js';
import { readyStatus, supplyOf } from './iterativeSupply.js';
import { iterativeVerdict } from './iterativeVerdict.js';
import { workpieceStatusChips } from './workpieceStatuses.js';

const K = Object.freeze({
  stepOf: 'FABRICATE.App.Journal.Iterative.Meta.StepOf',
  sessionNext: 'FABRICATE.App.Journal.Iterative.Meta.SessionNext',
  sessionsOne: 'FABRICATE.App.Journal.Iterative.Meta.SessionsOne',
  sessionsMany: 'FABRICATE.App.Journal.Iterative.Meta.SessionsMany',
  hiddenOne: 'FABRICATE.App.Journal.Iterative.Meta.HiddenOne',
  hiddenMany: 'FABRICATE.App.Journal.Iterative.Meta.HiddenMany',
  startedWith: 'FABRICATE.App.Journal.Iterative.Meta.StartedWith',
  labelOne: 'FABRICATE.App.Journal.Iterative.StepLabel.One',
  labelMany: 'FABRICATE.App.Journal.Iterative.StepLabel.Many',
  labelSingleOne: 'FABRICATE.App.Journal.Iterative.StepLabel.SingleOne',
  labelSingleMany: 'FABRICATE.App.Journal.Iterative.StepLabel.SingleMany',
});

const RISING = new Set(['>=', '>']);

/** The closed run's keys that carry no live reading, held shut for every record. */
const CLOSED_FIELDS = Object.freeze({
  boundary: null,
  rest: null,
  restHint: '',
  supply: null,
  statuses: null,
  circumstance: null,
  materialJudge: null,
  nextSession: null,
  routes: null,
  goal: null,
});

const plural = (count, one, many) => (count === 1 ? one : many);

/** The step's first rising success rule on a counter the viewer may see: what it works toward. */
function goalOf(step, labels, localize) {
  const rule = arrayOrEmpty(step?.success).find(
    (entry) => RISING.has(entry?.op) && labels.counter(ruleCounterId(entry))
  );
  if (!rule) return null;
  return {
    counterId: rule.counterId,
    label: labels.counter(rule.counterId),
    op: rule.op,
    value: Number(rule.value),
    text: ruleText(rule, labels, localize),
  };
}

/** `{ counterId: label }` for the library counters this viewer may see, so a refusal can name one. */
function visibleCounterLabels(counters, labels) {
  const named = arrayOrEmpty(counters).map((entry) => [entry?.id, labels.counter(entry?.id)]);
  return Object.fromEntries(named.filter(([, label]) => label));
}
/** The header's step and session words, and the caption's started-with and hidden lines. */
function metaOf({ localize, stepCount, focusStepIndex, state, ended, startedWith, hiddenCount }) {
  const sessions = Number(state?.sessionCount ?? 0);
  const session =
    state && !ended
      ? localize(K.sessionNext, { session: sessions + 1 })
      : localize(plural(sessions, K.sessionsOne, K.sessionsMany), { count: sessions });
  const counters = listText(
    startedWith.map((row) => row.text),
    'all',
    localize
  );
  return {
    step: stepCount > 1 ? localize(K.stepOf, { index: focusStepIndex + 1, count: stepCount }) : '',
    session,
    startedWith: counters ? localize(K.startedWith, { counters }) : '',
    hidden:
      hiddenCount > 0
        ? localize(plural(hiddenCount, K.hiddenOne, K.hiddenMany), { count: hiddenCount })
        : '',
  };
}

/** The list row's step line: "Step 2 of 3 · 4 sessions completed", or the sessions alone. */
function stepLabelOf({ localize, stepCount, focusStepIndex }, sessions) {
  const data = { index: focusStepIndex + 1, count: stepCount, sessions };
  if (stepCount > 1) return localize(plural(sessions, K.labelOne, K.labelMany), data);
  return localize(plural(sessions, K.labelSingleOne, K.labelSingleMany), data);
}

/** At a boundary, the verdict of the step that just succeeded, beside the next step's start. */
function boundaryOf(
  { boundary, redacted, focusStepIndex: focus, labelsOf, localize },
  { state, routes, counters, progress, goal }
) {
  if (!boundary || state?.terminal?.kind !== 'success') return null;
  const tier = routes?.tiers.find((entry) => entry.id === state.terminal.resultGroupId);
  const next = progress.stages[focus + 1];
  const verdict = iterativeVerdict({
    end: 'success',
    step: progress.stages[focus]?.name ?? '',
    redacted,
    set: tier ?? null,
    counters: counters.map(({ counterId, label, value }) => ({ counterId, label, value })),
    carried: namedRows(state, labelsOf(focus + 1)),
    goal,
    next: next ? { index: focus + 1, name: next.name } : null,
    localize,
  });
  return { stepIndex: focus, nextStepIndex: focus + 1, verdict };
}

/** Whether the step's log or its folded attempts used up any material. */
const usedAny = (state) =>
  arrayOrEmpty(state?.log).some((entry) => arrayOrEmpty(entry?.used).length > 0) ||
  arrayOrEmpty(state?.compacted?.used).length > 0;

/** The cards' material reading: the judge over the run's stock, and how the viewer names one. */
function materialReading({ materialStock, system, names, actor, redacted }) {
  if (!materialStock) return null;
  const judge = cardMaterialJudge({
    stock: materialStock,
    system,
    currencyUnits: names.units(),
  });
  return { judge, names, actor: actor?.name ?? '', redacted };
}

/** The `track` fields `progressOf` reads, picked once from the context. */
const trackOf = (ctx) => ({
  run: ctx.run,
  views: ctx.views,
  recipeLike: ctx.recipeLike,
  live: ctx.live,
  redacted: ctx.redacted,
  focusStepIndex: ctx.focusStepIndex,
  focusState: ctx.state,
  checkLabel: ctx.checkLabel,
  mapResult: ctx.mapResult,
  labelsOf: ctx.labelsOf,
  namesOf: ctx.namesOf,
  localize: ctx.localize,
});

/** The live sessions: each row's check read through the actions that roll, privately when redacted. */
function sessionsOf({ state, library, labels, localize, terms, names, redacted }) {
  const off = iterativeCheckOff(library.check);
  const rolls = new Map(
    library.actions.map((action) => [action?.id, !off && action?.check === 'roll'])
  );
  return sessionRows(state, {
    labels,
    localize,
    actionRolls: (id) => rolls.get(id) === true,
    outcomes: outcomeNames(terms.craftingCheck),
    evaluation: activeCheckEvaluation(terms.craftingCheck?.routed),
    privately: redacted,
    names,
  });
}

/** The live workpiece: counters, cards, routes and sessions of the focus step. */
function livePresentation(ctx) {
  const { localize, focusStepIndex: focus, views, redacted, model, state } = ctx;
  const library = buildAttemptLibrary(ctx.terms.iterative, ctx.recipeLike, focus);
  const hiddenIds = ctx.hiddenOf(focus);
  const labels = ctx.labelsOf(focus);
  const ended = ctx.boundary || state?.terminal != null;
  const groups = redacted ? [] : authoredStepGroups(ctx.recipeLike, focus);
  const counters = state
    ? counterViews({
        state,
        library,
        step: views[focus]?.iterative ?? null,
        groups,
        laterViews: redacted ? [] : views.slice(focus + 1),
        facts: stateFacts(state),
        labels,
        localize,
        hiddenIds,
        markedIds: ctx.markedOf(focus),
      })
    : [];
  const hiddenCount = arrayOrEmpty(state?.counters).filter((row) =>
    hiddenIds.has(row?.counterId)
  ).length;
  const startedWith = startedWithRows(state, { labels, names: ctx.namesOf(focus), localize });
  const step = views[focus]?.iterative ?? null;
  const goal = redacted ? null : goalOf(step, labels, localize);
  const supply = supplyOf({
    systemId: ctx.run.craftingSystemId,
    actor: ctx.actor,
    system: ctx.system,
    toSeconds: durationToSeconds,
  });
  const materials = materialReading(ctx);
  const { rest, restHint } = restFields({
    pending: pendingRestOf(ctx.run),
    focusStepIndex: focus,
    step,
    recipeLike: ctx.recipeLike,
    redacted,
    localize,
    goal,
    ended,
  });
  const cards = cardViews({
    materials,
    rest,
    state,
    library,
    rollData: actorRollData(ctx.actor),
    actorName: ctx.actor?.name ?? '',
    labels,
    localize,
    takeAction: model.actions?.takeAction === true,
    ended,
    waiting: model.derivedStatus === 'waiting',
    availableAt: model.timeGate?.availableAt ?? null,
  });
  const nextIndex = focus + 1 < ctx.stepCount ? focus + 1 : null;
  const routes =
    redacted || !state
      ? null
      : routeViews({ groups, state, nextIndex, ended, labels, localize, mapResult: ctx.mapResult });
  const progress = progressOf(trackOf(ctx), {
    goal: goal ?? goalOf(step, labels, localize),
    state,
    ended,
  });
  return {
    ...sharedFields(ctx, { state, counters, hiddenCount, startedWith, ended }),
    boundary: boundaryOf(ctx, { state, routes, counters, progress, goal }),
    cards,
    rest,
    restHint,
    supply,
    statuses:
      ended || !state ? null : workpieceStatusChips(state, ctx.terms.iterative?.statuses, localize),
    circumstance: circumstanceOf(library, state, ended),
    materialJudge: materials?.judge ?? null,
    usedMaterials: usedAny(state),
    nextSession: state && !ended ? Number(state.sessionCount ?? 0) + 1 : null,
    counterLabels: visibleCounterLabels(ctx.terms.iterative?.counters, labels),
    routes,
    sessions: sessionsOf({ ...ctx, library, labels }),
    progress,
    goal,
    derivedStatus: readyStatus(
      { actions: model.actions, iterative: { cards, supply } },
      ctx.worldTime,
      localize
    ),
  };
}

/** The evaluation of a closed run's own accepted check, or `null` once its terms are archived. */
const archivedEvaluation = (run) =>
  run.termsSnapshot?.craftingCheck
    ? activeCheckEvaluation(run.termsSnapshot.craftingCheck.routed)
    : null;

/** A closed run's record: final counters and sessions over the archive's own labels. */
function recordPresentation(ctx) {
  const { localize, focusStepIndex: focus, state } = ctx;
  const labels = ctx.labelsOf(focus);
  const counters = recordCounterViews({
    state,
    labels,
    hiddenIds: ctx.hiddenOf(focus),
    markedIds: ctx.markedOf(focus),
  });
  const hiddenCount = ctx.unresolved ? 0 : arrayOrEmpty(state?.counters).length - counters.length;
  const startedWith = startedWithRows(state, { labels, names: ctx.namesOf(focus), localize });
  return {
    ...sharedFields(ctx, { state, counters, hiddenCount, startedWith, ended: true }),
    ...CLOSED_FIELDS,
    cards: [],
    counterLabels: {},
    usedMaterials: usedAny(state),
    sessions: sessionRows(state, {
      labels,
      localize,
      actionRolls: () => false,
      outcomes: outcomeNames(ctx.system?.craftingCheck),
      evaluation: archivedEvaluation(ctx.run),
      privately: ctx.redacted,
      names: ctx.names,
    }),
    progress: progressOf(trackOf(ctx), { goal: null, state, ended: true }),
    derivedStatus: ctx.model.derivedStatus,
  };
}

function sharedFields(
  { redacted, supported, gm, focusStepIndex, localize, stepCount },
  { state, counters, hiddenCount, startedWith, ended }
) {
  return {
    redacted,
    supported,
    viewer: gm ? 'gm' : 'player',
    focusStepIndex,
    meta: metaOf({
      localize,
      stepCount,
      focusStepIndex,
      state,
      ended,
      startedWith,
      hiddenCount,
    }),
    counters,
    hiddenCount,
    startedWith,
    startedLine: startedWith.some((row) => row.parts)
      ? startedSentence(startedWith, { key: K.startedWith, localize })
      : null,
    compactedCount: Number(state?.compacted?.attempts ?? 0),
  };
}

/**
 * `{}` for a run that is not iterative, else `{ iterative, derivedStatus, stepLabel }`, spread
 * over the run model. `iterative` holds `redacted`, `supported`, `viewer`, `focusStepIndex`,
 * `boundary`, `meta`, `counters`, `hiddenCount`, `startedWith` (with `startedLine`, its caption
 * sentence split for drawing, once a contribution moved a row), `cards`, `nextSession`,
 * `counterLabels`, `routes`, `sessions`, `compactedCount`, `progress`, `goal`, the cards'
 * `materialJudge`, whether the step `usedMaterials`, its pending `rest` (`readyAt`, `label`,
 * `description`, `duration`, `set`) with the `restHint` a worked step carries, the worked step's
 * active `statuses` chips (`null` when the terms define none, or once the step ends), its
 * `circumstance` banner view (`null` while the terms' circumstances are off), and the actor's
 * `supply` (`systemId`, `systemName`, `policy`, `entry`, `derived`), read at the journal's world
 * time. `worldTime` is the time `derivedStatus`'s supply is read at. `materialStock` and
 * `currencyUnits()` are what the cards' materials are judged against and named by.
 */
export function iterativeRunFields(args) {
  const ctx = contextOf(args);
  if (!ctx) return {};
  const { derivedStatus, ...iterative } = ctx.live
    ? livePresentation(ctx)
    : recordPresentation(ctx);
  const sessions = ctx.live
    ? Number(ctx.state?.sessionCount ?? 0)
    : iterative.progress.stages.reduce((total, stage) => total + stage.sessions, 0);
  const stepLabel = ctx.live
    ? stepLabelOf(ctx, sessions)
    : ctx.localize(plural(sessions, K.sessionsOne, K.sessionsMany), { count: sessions });
  return { iterative, derivedStatus, stepLabel };
}
