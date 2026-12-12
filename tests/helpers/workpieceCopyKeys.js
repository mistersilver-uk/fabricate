/**
 * Keyed expectations for the Journal's iterative copy: `IT(key, data)` is the token the keyed
 * `game.i18n` renders for an `App.Journal.Iterative` key, and `workpieceNames()` reads the lab's
 * own counter, action and step names, so a slot value is never retyped.
 */
import { workpieceContent } from './iterativeJournalListing.js';
import { localized } from './localizedCopy.js';

/** The token for `FABRICATE.App.Journal.Iterative.<key>` filled with `data`. */
export const IT = (key, data) => localized(`FABRICATE.App.Journal.Iterative.${key}`, data);

let names = null;

/**
 * `{ counter, action, component, outcome, set, status, step }`: the `workpiece` lab's names by id
 * (its statuses from the `statuses` state), and its longsword's steps.
 */
export function workpieceNames() {
  if (names) return names;
  const { content, system } = workpieceContent();
  const label = (rows) => Object.fromEntries(rows.map((row) => [row.id, row.label]));
  const byName = (rows) => Object.fromEntries(rows.map((row) => [row.id, row.name]));
  const sword = content.recipes.find((recipe) => recipe.id === 'iw-r-longsword');
  names = Object.freeze({
    counter: label(system.iterative.counters),
    action: label(system.iterative.actions),
    component: byName(system.components),
    outcome: byName(system.craftingCheck.routed.fixedOutcomes),
    set: byName(sword.steps.flatMap((step) => step.resultGroups)),
    status: label(workpieceContent('statuses').system.iterative.statuses),
    step: sword.steps.map((step) => step.name),
  });
  return names;
}
