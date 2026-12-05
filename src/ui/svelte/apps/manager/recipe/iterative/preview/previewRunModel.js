/**
 * The Preview's running-face reads (`ui-entity-editors` § Iterative Recipe Preview): how the
 * check is decided, the latest Iterative Attempt as a Result or a Refusal, and the step's attempts,
 * read for the GM, so every counter is named.
 */
import { activeCheckEvaluation } from '../../../../../../../systems/checkTarget.js';
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
import {
  attemptRows,
  outcomeLabel,
  outcomeNames,
} from '../../../../../../presenters/iterative/iterativeAttempts.js';
import { iterativeRefusalCopy } from '../../../../../../presenters/iterative/iterativeRefusalCopy.js';
import { formatSigned } from '../../../checks/checksCopy.js';

import { choosablePreviewOutcomes } from './previewCheck.js';

const K = Object.freeze({
  modeLabel: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ModeLabel',
  modeRoll: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ModeRoll',
  modeRollNoActor: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ModeRollNoActor',
  modeChoose: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ModeChoose',
  idle: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.LastIdle',
  resultTitle: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ResultTitle',
  resultTitleFree: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ResultTitleFree',
  resultSuccess: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ResultSuccess',
  resultFailure: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ResultFailure',
  resultNoCheck: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ResultNoCheck',
  chosen: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.OutcomeChosen',
  checkOff: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CheckOff',
  checkOffLabel: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CheckOffLabel',
  againstDc: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.AgainstDc',
  againstCount: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.AgainstCount',
  againstCountOne: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.AgainstCountOne',
  againstUnder: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.AgainstUnder',
  againstUnderPlain: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.AgainstUnderPlain',
  meetOrBeat: 'FABRICATE.Check.Evidence.MeetOrBeat',
  beat: 'FABRICATE.Check.Evidence.Beat',
  refusalTitle: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RefusalTitle',
  generic: 'FABRICATE.App.Journal.Reason.OperationFailed',
});

/**
 * The mode control, or `null` with no usable check: Roll or Choose. Choose is offered while any of
 * `[plan, ...others]` (the plans of the actions that roll) has a choosable outcome; each press then
 * chooses among its own action's outcomes.
 */
export function previewCheckControls({
  plan,
  others = [],
  actor,
  actorName,
  localize,
  off = false,
}) {
  const choosable = [plan, ...others].some((entry) => choosablePreviewOutcomes(entry).length > 0);
  if (off || !choosable) return null;
  const roll =
    actor && actorName ? localize(K.modeRoll, { name: actorName }) : localize(K.modeRollNoActor);
  return {
    modeLabel: localize(K.modeLabel),
    modes: [
      { value: 'roll', label: roll },
      { value: 'choose', label: localize(K.modeChoose) },
    ],
  };
}

/**
 * The step's Iterative Attempts newest first, as `JI/AttemptTable` reads them, with `names`
 * naming what each used up.
 */
export function previewAttempts({ dryRun, stepTerms, labels, terms, names, localize }) {
  const rolls = new Map(arrayOrEmpty(stepTerms.actions).map((entry) => [entry?.id, entry?.check]));
  const rows = attemptRows(dryRun.state, {
    labels,
    names,
    localize,
    actionRolls: (id) => rolls.get(id) === 'roll',
    outcomes: outcomeNames(terms.craftingCheck),
    evaluation: activeCheckEvaluation(terms.craftingCheck?.routed),
    privately: false,
  });
  return { rows, compacted: Number(dryRun.state?.compacted?.attempts ?? 0) };
}

/** "Against DC 14, meet or beat", "Needed 2 successes" or "Rolled under @dex 12 + 2 = 14". */
function againstText(against, localize) {
  if (against.kind === 'count') {
    const { required: count } = against;
    return localize(count === 1 ? K.againstCountOne : K.againstCount, { count });
  }
  if (against.kind === 'under') {
    const { adjustment: shift, target } = against;
    if (!shift) return localize(K.againstUnderPlain, { target });
    const sign =
      shift.kind === 'multiply'
        ? `× ${shift.value}`
        : formatSigned(shift.value, { plus: true }).replace(/^([+−])/, '$1 ');
    const data = { attr: against.attr, value: against.value, adjustment: sign, target };
    return localize(K.againstUnder, data);
  }
  const comparison = localize(against.comparison === 'exceed' ? K.beat : K.meetOrBeat);
  return localize(K.againstDc, { target: against.target, comparison });
}

/** How the press's check reads: its mode, Notice tone and detail sentence. */
function checkSummary(entry, checkResult, { action, outcome, localize }) {
  if (!entry.check) {
    return { check: 'none', tone: 'info', detail: localize(K.resultNoCheck, { action }) };
  }
  const check = checkResult?.mode ?? 'chosen';
  const tone = entry.check.success ? 'success' : 'warning';
  if (check === 'landed') return { check, tone, detail: localize(K.checkOff) };
  const key = entry.check.success ? K.resultSuccess : K.resultFailure;
  return { check, tone, detail: localize(key, { outcome }) };
}

function resultOf(last, ctx, ledger) {
  const { entry, checkResult } = last;
  const { labels, localize, terms } = ctx;
  const action = labels.action(entry.actionId) ?? entry.actionId;
  const free = entry.sessionNumber == null;
  const title = free
    ? localize(K.resultTitleFree, { action })
    : localize(K.resultTitle, { session: entry.sessionNumber, action });
  const outcome = entry.check
    ? outcomeLabel(entry.check, outcomeNames(terms.craftingCheck), localize)
    : '';
  const { check, tone, detail } = checkSummary(entry, checkResult, { action, outcome, localize });
  const landed = check === 'landed';
  return {
    state: 'result',
    check,
    tone,
    icon: entry.check ? 'fas fa-dice-d20' : 'fas fa-hand-back-fist',
    title,
    detail,
    raw: check === 'rolled' ? checkResult.raw : null,
    chosen: check === 'chosen' ? localize(K.chosen, { outcome }) : '',
    against:
      check === 'rolled' && checkResult.against ? againstText(checkResult.against, localize) : '',
    checkOff: landed ? { value: '—', label: localize(K.checkOffLabel) } : null,
    outcome: entry.check
      ? { label: outcome, tone: entry.check.success ? 'positive' : 'danger' }
      : null,
    ledger,
  };
}

/**
 * A press is refused only past preflight, by the resolver or the check, so no card fact names it:
 * the refusal reads by its reason and detail.
 */
function refusalOf(last, { counterLabels, localize }) {
  const sentence = iterativeRefusalCopy(last.refusal, {
    counters: counterLabels,
    localize,
    generic: localize(K.generic),
    audience: 'gm',
  });
  return {
    state: 'refusal',
    check: 'none',
    tone: 'danger',
    icon: 'fas fa-ban',
    title: localize(K.refusalTitle),
    detail: sentence,
  };
}

/**
 * The running step's latest press: `idle` before one, else its Result (with its check's raw
 * result or chosen outcome, and its ledger row) or its Refusal. `null` off the running face.
 */
export function previewLast(ctx, { attempts }) {
  const { dryRun, localize } = ctx;
  if (dryRun.phase !== 'running') return null;
  const last = dryRun.last;
  if (last?.entry) return resultOf(last, ctx, attempts.rows[0] ?? null);
  if (last?.refusal) return refusalOf(last, ctx);
  return { state: 'idle', check: 'none', text: localize(K.idle) };
}
