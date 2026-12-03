/**
 * The Preview's running-face reads (`ui-entity-editors` § Iterative Recipe Preview): how the
 * check is decided, the latest Iterative Attempt as a Result or a Refusal, and the step's sessions,
 * read for the GM, so every counter is named.
 */
import { activeCheckEvaluation } from '../../../../../../../systems/checkTarget.js';
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
import { iterativeRefusalCopy } from '../../../../../../presenters/iterative/iterativeRefusalCopy.js';
import {
  outcomeLabel,
  outcomeNames,
  sessionRows,
} from '../../../../../../presenters/iterative/iterativeSessions.js';
import { formatSigned } from '../../../checks/checksCopy.js';

import { bestPreviewOutcome, choosablePreviewOutcomes } from './previewCheck.js';

const K = Object.freeze({
  modeLabel: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ModeLabel',
  modeRoll: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ModeRoll',
  modeRollNoActor: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ModeRollNoActor',
  modeChoose: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ModeChoose',
  outcome: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.OutcomeLabel',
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
 * The mode and outcome controls, or `null` with no usable check: Roll or Choose, and every
 * tier choosable under `plan` and each of the `others` (the plans of the actions that roll), the
 * best one the default (`proto:5272`, whose list is worst first).
 */
export function previewCheckControls({
  plan,
  others = [],
  actor,
  actorName,
  localize,
  off = false,
}) {
  const tiers = off ? [] : choosablePreviewOutcomes(plan, others);
  if (tiers.length === 0) return null;
  const roll =
    actor && actorName ? localize(K.modeRoll, { name: actorName }) : localize(K.modeRollNoActor);
  return {
    modeLabel: localize(K.modeLabel),
    modes: [
      { value: 'roll', label: roll },
      { value: 'choose', label: localize(K.modeChoose) },
    ],
    outcomeLabel: localize(K.outcome),
    outcomes: tiers.map((tier) => ({ value: tier.id, label: tier.name })),
    defaultOutcome: bestPreviewOutcome(plan, others),
  };
}

/**
 * The step's Iterative Attempts newest first, as `JI/SessionsTable` reads them, with `names`
 * naming what each used up.
 */
export function previewSessions({ dryRun, library, labels, terms, names, localize }) {
  const rolls = new Map(arrayOrEmpty(library.actions).map((entry) => [entry?.id, entry?.check]));
  const rows = sessionRows(dryRun.state, {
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
  let detail = localize(K.resultNoCheck, { action });
  let tone = 'info';
  let check = 'none';
  if (entry.check) {
    detail = localize(entry.check.success ? K.resultSuccess : K.resultFailure, { outcome });
    tone = entry.check.success ? 'success' : 'warning';
    check = checkResult?.mode ?? 'chosen';
  }
  const landed = check === 'landed';
  if (landed) detail = localize(K.checkOff);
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
export function previewLast(ctx, { sessions }) {
  const { dryRun, localize } = ctx;
  if (dryRun.phase !== 'running') return null;
  const last = dryRun.last;
  if (last?.entry) return resultOf(last, ctx, sessions.rows[0] ?? null);
  if (last?.refusal) return refusalOf(last, ctx);
  return { state: 'idle', check: 'none', text: localize(K.idle) };
}
