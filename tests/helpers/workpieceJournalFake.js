import { iterativeFocusTarget } from '../../src/ui/presenters/iterative/iterativeFocusTarget.js';

import {
  pressedModel as pressedModelWith,
  workpieceKeyedLocalize,
  workpieceModel as workpieceModelWith,
} from './iterativeJournalListing.js';

/** A journal whose iterative store records what the view asks of it. */
export function journalFor(
  run,
  { notice = null, pressed = null, busy = false, settled = null, picks = {} } = {}
) {
  const calls = { takeAction: [], beginStep: [], cancel: [], chooseMaterial: [], setSelection: [] };
  return {
    calls,
    busyRunKey: busy ? run.key : '',
    busyRunId: '',
    commandError: null,
    cancel: (target) => {
      calls.cancel.push(target.id);
    },
    setSelection: async (_target, selection) => {
      calls.setSelection.push(selection);
    },
    iterative: {
      pressed,
      settled,
      noticeFor: (target) => (target?.key === run.key ? notice : null),
      takeAction: async (_target, actionId) => {
        calls.takeAction.push(actionId);
      },
      beginStep: async (target) => {
        calls.beginStep.push(target.id);
      },
      isOtherWindow: (_target, row) => row.requestId === 'foreign',
      focusTarget: iterativeFocusTarget,
      materialPicks: (_target, actionId) => picks[actionId] ?? {},
      chooseMaterial: (_target, ...pick) => {
        calls.chooseMaterial.push(pick);
      },
    },
  };
}

/** The listing builders draw their copy through the keyed `game.i18n` the suite installs. */
export const workpieceModel = (state, options = {}) =>
  workpieceModelWith(state, { localize: workpieceKeyedLocalize, ...options });
export const pressedModel = (state, options) =>
  pressedModelWith(state, { localize: workpieceKeyedLocalize, ...options });
