/**
 * The Preview's results model (`ui-entity-editors` § Iterative Recipe Preview): the latest
 * attempt, the step's sessions, the ended step and the Produced card, read over the named fields
 * of one dry run's `previewReads`.
 */
import {
  authoredStepGroups,
  normalizeStepIterative,
} from '../../../../../../../models/iterativeStepConfig.js';
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
import { restDuration } from '../../../../../../presenters/iterative/iterativeRest.js';
import { listText, ruleText } from '../../../../../../presenters/iterative/iterativeRuleText.js';
import {
  outcomeLabel,
  outcomeNames,
} from '../../../../../../presenters/iterative/iterativeSessions.js';

import { previewMacroLines } from './previewMacroLines.js';
import { previewLast, previewSessions } from './previewRunModel.js';
import { previewStarted } from './previewStarted.js';

const K = Object.freeze({
  startStep: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartStep',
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
  noCheck: 'FABRICATE.App.Journal.Iterative.Card.NoCheck',
});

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
  const { dryRun, finalStep, stepIndex, localize, reader, terms, system, state, labels } = ctx;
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
    macros: previewMacroLines({ group, system, reader, state, labels, localize }),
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

/** The results slice of the Preview model: `last`, `sessions`, `end` and `produced`. */
export function previewResultsModel({
  dryRun,
  system,
  stepTerms,
  step,
  multi,
  finalStep,
  state,
  labels,
  counterLabels,
  reader,
  names,
  localize,
}) {
  const { terms, stepIndex } = dryRun;
  const sessions = previewSessions({ dryRun, stepTerms, labels, terms, names, localize });
  const last = previewLast({ dryRun, labels, terms, counterLabels, localize }, { sessions });
  const ctx = {
    dryRun,
    terms,
    stepIndex,
    system,
    step,
    multi,
    finalStep,
    state,
    labels,
    reader,
    localize,
  };
  return {
    last: previewStarted(last, { dryRun, labels, system, localize }),
    sessions,
    end: endOf(ctx),
    produced: producedOf({ dryRun, multi, localize, reader }),
  };
}
