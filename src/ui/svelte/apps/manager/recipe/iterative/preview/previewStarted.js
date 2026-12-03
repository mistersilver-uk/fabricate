/**
 * The running step's "Started with" line (`ui-entity-editors` § Iterative Recipe Preview): each
 * counter the step start's consumption moved, its started value and each component's contribution,
 * read on the idle Last session until the first press. Every counter is named, as the GM reads it,
 * through the journal's own parts and sentence, so the two read alike.
 */
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
import {
  startedSentence,
  startPartsText,
} from '../../../../../../presenters/iterative/iterativeStartParts.js';

const K = Object.freeze({
  sentence: 'FABRICATE.App.Journal.Iterative.Meta.StartedWith',
  counter: 'FABRICATE.App.Journal.Iterative.Meta.StartParts',
});

/** `{ counterId, text, parts }` for each started row holding a contribution, in instance order. */
function startedCounters({ dryRun, labels, system, localize }) {
  const names = new Map(arrayOrEmpty(system?.components).map((entry) => [entry?.id, entry?.name]));
  return arrayOrEmpty(dryRun.state?.startedWith)
    .filter((row) => arrayOrEmpty(row?.contributions).length > 0)
    .map((row) => {
      const parts = startPartsText(row, { names, localize });
      const counter = labels.counter(row.counterId) ?? row.counterId;
      const reading = localize(K.counter, { counter, value: row.value, parts });
      return { counterId: row.counterId, text: reading, parts: true };
    });
}

/** `last` with `started`, the split sentence, while it is idle and the start contributed. */
export function previewStarted(last, ctx) {
  if (last?.state !== 'idle') return last;
  const rows = startedCounters(ctx);
  if (rows.length === 0) return last;
  return { ...last, started: startedSentence(rows, { key: K.sentence, localize: ctx.localize }) };
}
