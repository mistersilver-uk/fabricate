/**
 * The verdict notice of a resting step, built beside the journal's notice composer so the
 * composer keeps its small import closure.
 */
import { worldTimeLabel } from '../../svelte/util/worldTimeLabel.js';

import { leadingNotice, verdictNotice } from './iterativeNotice.js';
import { timeLeftText } from './iterativeSupply.js';
import { iterativeRestVerdict } from './iterativeVerdict.js';

/**
 * The run's resting-step verdict, read at world time `now`, or `null` when no step rests. The
 * ready moment is the calendar's label of `readyAt`, the time left rounds as the pool chip does.
 */
export function iterativeRestNotice(run, localize, { now, services } = {}) {
  const rest = run?.iterative?.rest;
  if (!rest) return null;
  const stages = run.iterative.progress?.stages ?? [];
  return verdictNotice(
    iterativeRestVerdict({
      rest,
      goal: run.iterative.goal,
      step: stages[run.iterative.focusStepIndex]?.name ?? '',
      due: Number.isFinite(now) && now >= rest.readyAt,
      when: worldTimeLabel(services?.getWorldTimeComponents?.(rest.readyAt) ?? null, { localize }),
      left: timeLeftText(rest.readyAt - (now || 0), localize),
      localize,
    })
  );
}

/** The journal's own workpiece notice or the resting verdict, whichever ranks higher, or `null`. */
export function leadingIterativeNotice(journal, run, localize, timing) {
  return leadingNotice([
    journal?.iterative?.noticeFor?.(run) ?? null,
    iterativeRestNotice(run, localize, timing),
  ]);
}
