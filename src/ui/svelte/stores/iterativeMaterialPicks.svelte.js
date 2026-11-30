/**
 * The player's material picks on the Workpiece view's cards (issue 3070, D-6), keyed
 * `runId:actionId:materialId` and never persisted. A run's picks are dropped when its focus step
 * changes or it leaves the active list, and every pick when another run is selected.
 */
import { arrayOrEmpty } from '../../../utils/scalars.js';

const keyOf = (runId, actionId, materialId) => `${runId}:${actionId}:${materialId}`;

class IterativeMaterialPicks {
  picks = $state.raw({});
  #steps = new Map();
  #selected = null;

  /** `{ materialId: optionId }` the player picked on one card. */
  of = (runId, actionId) => {
    const prefix = keyOf(runId, actionId, '');
    return Object.fromEntries(
      Object.entries(this.picks)
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, optionId]) => [key.slice(prefix.length), optionId])
    );
  };

  /** A pick is made on the selected run, so its `key` seeds a selection not yet named. */
  choose = (runId, actionId, materialId, optionId, key = null) => {
    this.#selected ??= key;
    this.picks = { ...this.picks, [keyOf(runId, actionId, materialId)]: optionId };
  };

  #drop(keep) {
    const kept = Object.entries(this.picks).filter(([key]) => keep(key.split(':', 1)[0]));
    if (kept.length !== Object.keys(this.picks).length) this.picks = Object.fromEntries(kept);
  }

  /**
   * Reads a fresh listing's active runs: a run that left, or moved to another step, forgets, and a
   * seed naming a run that left goes with it, so the default's first pick seeds anew.
   */
  reconcile = (activeRuns, runKeyOf = null) => {
    const steps = new Map(
      arrayOrEmpty(activeRuns)
        .filter((run) => run?.iterative)
        .map((run) => [run.id, run.iterative.focusStepIndex ?? 0])
    );
    const known = this.#steps;
    this.#drop(
      (runId) => steps.has(runId) && (!known.has(runId) || known.get(runId) === steps.get(runId))
    );
    this.#steps = steps;
    if (runKeyOf && arrayOrEmpty(activeRuns).every((run) => runKeyOf(run) !== this.#selected)) {
      this.#selected = null;
    }
  };

  /** A change of selected run forgets every pick. */
  select = (key) => {
    if (key !== this.#selected) this.#drop(() => false);
    this.#selected = key;
  };
}

export function createIterativeMaterialPicks() {
  return new IterativeMaterialPicks();
}
