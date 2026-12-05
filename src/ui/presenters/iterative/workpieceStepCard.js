/**
 * What the Workpiece view's step card says about one step (issue 3011): whether it is the live step
 * or a frozen past or future one, its tag and sub-line, and a frozen card's facts and inputs and
 * outputs. Pure: `localize` is injected, and every string is already filtered by
 * `hiddenCounterIds`.
 * `formats` is `{ duration(seconds, { localize }), stageEvidence(runStep, localize),
 * quantity(quantity, localize) }`, the Svelte-side formatters this module does not import.
 */
import { arrayOrEmpty } from '../../../utils/scalars.js';

import { plural, restFactText } from './iterativeRest.js';

const K = Object.freeze({
  working: 'FABRICATE.App.Journal.Iterative.Step.TagWorking',
  succeeded: 'FABRICATE.App.Journal.Iterative.Step.TagSucceeded',
  done: 'FABRICATE.App.Journal.Iterative.Step.TagDone',
  failed: 'FABRICATE.App.Journal.Iterative.Step.TagFailed',
  notReached: 'FABRICATE.App.Journal.Iterative.Step.TagNotReached',
  inProgressOne: 'FABRICATE.App.Journal.Iterative.Step.InProgressOne',
  inProgressMany: 'FABRICATE.App.Journal.Iterative.Step.InProgressMany',
  succeededOne: 'FABRICATE.App.Journal.Iterative.Step.SucceededOne',
  succeededMany: 'FABRICATE.App.Journal.Iterative.Step.SucceededMany',
  failedOne: 'FABRICATE.App.Journal.Iterative.Step.FailedOne',
  failedMany: 'FABRICATE.App.Journal.Iterative.Step.FailedMany',
  succeededSet: 'FABRICATE.App.Journal.Iterative.Step.SucceededSet',
  carried: 'FABRICATE.App.Journal.Iterative.Step.Carried',
  startsAfter: 'FABRICATE.App.Journal.Iterative.Step.StartsAfter',
  doneWhen: 'FABRICATE.App.Journal.Iterative.Step.DoneWhen',
  failsWhen: 'FABRICATE.App.Journal.Iterative.Step.FailsWhen',
  ended: 'FABRICATE.App.Journal.Iterative.Step.Ended',
  endedCarried: 'FABRICATE.App.Journal.Iterative.Step.EndedCarried',
  startsWith: 'FABRICATE.App.Journal.Iterative.Step.StartsWith',
  thenRests: 'FABRICATE.App.Journal.Iterative.Step.ThenRests',
  restingOne: 'FABRICATE.App.Journal.Iterative.Step.RestingOne',
  restingMany: 'FABRICATE.App.Journal.Iterative.Step.RestingMany',
  restOver: 'FABRICATE.App.Journal.Status.restOver',
  willProduceOne: 'FABRICATE.App.Journal.Iterative.Step.WillProduceOne',
  requiresTime: 'FABRICATE.App.Journal.StepDetails.RequiresTime',
  check: 'FABRICATE.App.Journal.StepDetails.Check',
  requiredTools: 'FABRICATE.App.Journal.StepDetails.RequiredTools',
  toolsUsed: 'FABRICATE.App.Journal.History.ToolsUsed',
  consumed: 'FABRICATE.App.Journal.History.Consumed',
  willConsume: 'FABRICATE.App.Journal.History.WillConsume',
  produced: 'FABRICATE.App.Journal.History.Produced',
  willProduce: 'FABRICATE.App.Journal.History.WillProduce',
  pastNote: 'FABRICATE.App.Journal.History.PastNote',
  futureNote: 'FABRICATE.App.Journal.History.FutureNote',
  notRecorded: 'FABRICATE.App.Journal.History.NotRecorded',
});

/** `live`, `past` or `future`: the focus step is the live one, whatever its state. */
export function stepView(focusStepIndex, index) {
  if (index === focusStepIndex) return 'live';
  return index < focusStepIndex ? 'past' : 'future';
}

/**
 * The tag and sub-line of step `index`, read from its projected progress stage. A live step
 * resting (`rest`: `{ label, due, when }`) is tagged by the rest's name as authored.
 */
export function stepHeading(stage, view, localize, rest = null) {
  const n = Number(stage?.sessions ?? 0);
  if (view === 'future') {
    return {
      tag: { label: localize(K.notReached), tone: 'neutral' },
      sub: localize(K.startsAfter, { index: stage?.index ?? 0 }),
    };
  }
  if (view === 'past') {
    return {
      tag: { label: localize(K.done), tone: 'positive' },
      sub: stage?.set
        ? localize(K.succeededSet, { set: stage.set })
        : localize(K.carried, { index: (stage?.index ?? 0) + 2 }),
    };
  }
  if (rest) {
    const label = rest.label;
    return {
      tag: { label, tone: 'info' },
      sub: rest.due
        ? localize(K.restOver, { label })
        : localize(plural(n, K.restingOne, K.restingMany), { n, label, when: rest.when }),
    };
  }
  if (stage?.status === 'succeeded') {
    return {
      tag: { label: localize(K.succeeded), tone: 'positive' },
      sub: localize(plural(n, K.succeededOne, K.succeededMany), { n }),
    };
  }
  if (stage?.status === 'failed') {
    return {
      tag: { label: localize(K.failed), tone: 'danger' },
      sub: localize(plural(n, K.failedOne, K.failedMany), { n }),
    };
  }
  return {
    tag: { label: localize(K.working), tone: 'accent' },
    sub: localize(plural(n, K.inProgressOne, K.inProgressMany), { n }),
  };
}

/** A past step's Ended fact: its set's sub-line, else the step it carried into. */
const endedText = (stage, heading, localize) =>
  stage?.set ? heading.sub : localize(K.endedCarried, { index: (stage?.index ?? 0) + 2 });

/** A frozen card's facts: its time, check and rules, then how it ended or what it starts with. */
export function frozenFacts({ stage, runStep, view, heading, localize, formats }) {
  const seconds = Number(runStep?.detail?.requiredSeconds);
  const rows = [
    [
      'time',
      'fas fa-clock',
      K.requiresTime,
      seconds > 0 ? formats.duration(seconds, { localize }) : '',
    ],
    ['check', '', K.check, stage?.checkName || stage?.check || ''],
    ['done', '', K.doneWhen, stage?.doneWhen ?? ''],
    ['fails', '', K.failsWhen, stage?.failsWhen ?? ''],
    ['rest', '', K.thenRests, stage?.rest ? restFactText(stage.rest, localize) : ''],
    view === 'past'
      ? ['ended', '', K.ended, endedText(stage, heading, localize)]
      : ['starts', '', K.startsWith, stage?.startsWith || stage?.carriedWith || ''],
  ];
  return rows
    .map(([id, icon, label, value]) => ({ id, icon, label: localize(label), value }))
    .filter((fact) => fact.value);
}

/** The future step's inputs: every option of every group of every route it may take. */
const futureInputs = (runStep, localize, formats) =>
  arrayOrEmpty(runStep?.inputPreview?.routes).flatMap((route) =>
    arrayOrEmpty(route.groups).flatMap((group) =>
      arrayOrEmpty(group.options).map((option) => ({
        ...option,
        quantityText: formats.quantity(option.need, localize),
      }))
    )
  );

/** What a future step's success routes would give, each with its quantity. */
const futureYields = (stage, localize, formats) =>
  arrayOrEmpty(stage?.produces?.items).map((item) => ({
    ...item,
    quantityText: formats.quantity(item.quantity, localize),
  }));

/** A frozen card's io groups, the empty ones left out; a future step's yields are its routes'. */
export function frozenIo({ stage, runStep, view, localize, formats }) {
  const past = view === 'past';
  const evidence = past ? formats.stageEvidence(runStep, localize) : null;
  const oneOf = (stage?.produces?.groups ?? 0) > 1;
  const groups = [
    {
      kind: 'consumed',
      label: localize(past ? K.consumed : K.willConsume),
      items: past ? evidence.consumed : futureInputs(runStep, localize, formats),
    },
    {
      kind: 'produced',
      label: localize(past ? K.produced : oneOf ? K.willProduceOne : K.willProduce),
      items: past ? evidence.produced : futureYields(stage, localize, formats),
    },
    {
      kind: 'tools',
      label: localize(past ? K.toolsUsed : K.requiredTools),
      items: (past ? evidence.tools : arrayOrEmpty(runStep?.detail?.tools)).map((tool) => ({
        icon: 'fas fa-hammer',
        ...tool,
      })),
    },
  ];
  return groups
    .filter((group) => group.items.length > 0)
    .map((group) => ({ ...group, emptyText: localize(K.notRecorded) }));
}

/** A route yield as the Workpiece view's ladder draws it: its name, art and recorded quantity. */
export const journalYield = (item, localize, formats) => ({
  id: item.id,
  name: item.name ?? '',
  art: item.img ?? '',
  quantity: formats.quantity(item.quantity, localize),
});

/** The shipped past or future note under a frozen card. */
export const frozenNote = (view, localize) => localize(view === 'past' ? K.pastNote : K.futureNote);
