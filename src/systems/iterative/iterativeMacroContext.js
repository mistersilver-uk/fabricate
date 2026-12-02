/**
 * The facts an iterative step's award hands its property macros as `context.iterative`
 * (`data-models` § Property Macro Contract): the step's final counter values, how it ended and the
 * terminal attempt's logged check.
 */
import { isPlainObject } from '../../utils/scalars.js';

import { readIterativeStepState } from './iterativeStepState.js';

/** `{ counters, terminal, check }` for a supported, ended step state, else `null`. */
export function iterativeMacroFacts(rawStepState) {
  const read = readIterativeStepState(rawStepState);
  const terminal = read?.supported ? read.state.terminal : null;
  if (!terminal) return null;
  const { counters, log } = read.state;
  const entry = log.find((logged) => logged?.attempt === terminal.attempt);
  return {
    counters: Object.fromEntries(
      counters.filter(isPlainObject).map(({ counterId, value }) => [counterId, value])
    ),
    terminal,
    check: entry?.check ?? null,
  };
}
