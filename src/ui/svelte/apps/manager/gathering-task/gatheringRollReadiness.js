/**
 * A gathering task's Validation rows for a Rolled amount left without a roll (#3886). The store's
 * one sentence blocks Save; these rows say where, in its words: the first drop rule holding one,
 * under Drops on that rule, then each result set holding one, on its own tab on that set, so a d100
 * Failure set's blank is never reported as a drop rule. `roll` keeps a Failure set's row on its
 * set while nothing can fail, since the start gate never reads a blank the editor alone keeps.
 */
import { holdsBlankRoll, rollMissingText } from '../../../../../utils/blankRoll.js';

const list = (value) => (Array.isArray(value) ? value : []);

/** The rows, each blocking; `ruleTarget` is the readiness's address of one drop rule. */
export function gatheringRollRows(task, text, ruleTarget) {
  const message = rollMissingText(text);
  const rule = list(task?.dropRows).find(holdsBlankRoll);
  const row = (id, extra) => ({
    id,
    group: 'results',
    status: 'block',
    message,
    roll: true,
    ...extra,
  });
  return [
    ...(rule ? [row('dropRoll', { copy: 'results', rowTarget: ruleTarget(rule.id) })] : []),
    ...list(task?.resultGroups)
      .filter(holdsBlankRoll)
      .map((set) => row(`rollSet-${set.id}`, { copy: 'resultSet', setId: set.id })),
  ];
}

/** A result set's row is titled as any mode's incomplete result set, a d100 one included. */
export const rollCopy = (text) => ({
  resultSet: [
    text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ResultSetsPass',
      'Every result set is complete'
    ),
    text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ResultSetFail',
      'The result sets are incomplete'
    ),
  ],
});
