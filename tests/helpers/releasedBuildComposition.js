/**
 * Composes as the released build did before each system stored one gathering mode, for worlds that
 * still await the upgrade: every composed task in its own authored mode, with no check stamp. Once
 * the world is upgraded the stamp stands. A run started this way matures under this build once
 * the returned function restores it, upgraded or not.
 */
import { authoredTaskMode } from '../../src/systems/gatheringTaskModes.js';

/** Wrap `holder.composeEnvironment` in place, returning its restore; `readConfig()` returns the
 * raw gathering config. */
export function composeAsReleasedBuild(holder, readConfig) {
  const own = Object.hasOwn(holder, 'composeEnvironment');
  const original = holder.composeEnvironment;
  const compose = original.bind(holder);
  holder.composeEnvironment = (environment, system) => {
    const composed = compose(environment, system);
    const systemId = String(system?.id ?? environment?.craftingSystemId);
    const library = readConfig()?.systems?.[systemId]?.tasks ?? [];
    for (const task of composed?.tasks ?? []) {
      if (task.resolutionMode !== null) continue;
      task.resolutionMode = authoredTaskMode(library.find((entry) => entry?.id === task.id));
      delete task.checkEnabled;
    }
    return composed;
  };
  return () => {
    if (own) holder.composeEnvironment = original;
    else delete holder.composeEnvironment;
  };
}
