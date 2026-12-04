/**
 * The run controls of an iterative run (issue 3011, D-6): no primary and no pause, because the
 * step is worked card by card; "Start step N" at a boundary; and a cancel whose prompt says, by
 * the refund setting and the step count, what stopping returns, and with refunds on that the
 * materials the step already used up stay spent.
 */
import { restDue } from '../../../../presenters/iterative/iterativeRest.js';

const K = Object.freeze({
  begin: 'FABRICATE.App.Journal.Iterative.Begin.Label',
  beginBusy: 'FABRICATE.App.Journal.Iterative.Begin.Busy',
  aria: 'FABRICATE.App.Journal.Iterative.Cancel.Aria',
  confirm: 'FABRICATE.App.Journal.Iterative.Cancel.Confirm',
  keep: 'FABRICATE.App.Journal.Iterative.Cancel.Keep',
  stopStep: 'FABRICATE.App.Journal.Iterative.Cancel.StopStep',
  stopPiece: 'FABRICATE.App.Journal.Iterative.Cancel.StopPiece',
  stopStepRefund: 'FABRICATE.App.Journal.Iterative.Cancel.StopStepRefund',
  stopPieceRefund: 'FABRICATE.App.Journal.Iterative.Cancel.StopPieceRefund',
  materialsStaySpent: 'FABRICATE.App.Journal.Iterative.Cancel.MaterialsStaySpent',
});

/** What stopping returns: the current step on a multi-step run, else the piece, by the refund setting. */
function stopLine(run, refund, localize) {
  const index = (run.iterative.boundary?.nextStepIndex ?? run.iterative.focusStepIndex ?? 0) + 1;
  if ((run.steps?.length ?? 0) > 1) {
    return localize(refund ? K.stopStepRefund : K.stopStep, { index });
  }
  return localize(refund ? K.stopPieceRefund : K.stopPiece);
}

/** The cancel prompt: refunds on unless the run says off, and materials never refunded (D12). */
function cancelPrompt(run, localize) {
  const refund = run.refundOnCancel !== false;
  const line = stopLine(run, refund, localize);
  if (!refund || run.iterative.usedMaterials !== true) return line;
  return `${line} ${localize(K.materialsStaySpent)}`;
}

/** Whether the step's rest is pending and not yet due at `now`. */
const restingNow = (run, now) => Boolean(run.iterative.rest) && !restDue(run.iterative.rest, now);

/**
 * `{ run, begin, cancel }` for `RunActionBar`. `busy` is whether this run holds the journal's busy
 * key, `canCancel` and `reason` the panel's own reading of the run's actions. While the step's rest
 * is pending and not yet due at world time `now` there is no cancel (`null`): the rest ends by
 * itself, and once due cancel returns so a settle waiting on the GM's client never holds a player.
 */
export function workpieceBar({ run, busy, canCancel, reason, localize, now }) {
  const actions = run.actions ?? {};
  const index = (run.iterative.boundary?.nextStepIndex ?? run.stepIndex ?? 0) + 1;
  const aria = localize(K.aria);
  return {
    run: { ...run, busy },
    begin:
      actions.atStageStart === true
        ? {
            enabled: actions.beginStep === true,
            label: localize(K.begin, { index }),
            busyLabel: localize(K.beginBusy, { index }),
            icon: 'fas fa-forward-step',
            prompt: '',
            reason,
          }
        : null,
    cancel: restingNow(run, now)
      ? null
      : {
          disabled: !canCancel,
          ariaLabel: aria,
          title: canCancel ? aria : reason,
          prompt: cancelPrompt(run, localize),
          confirmLabel: localize(K.confirm),
          keepLabel: localize(K.keep),
        },
  };
}
