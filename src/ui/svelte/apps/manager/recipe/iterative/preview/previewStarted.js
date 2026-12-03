/**
 * The running step's "Started with" line (`ui-entity-editors` § Iterative Recipe Preview): each
 * counter the step start's consumption moved, its started value and each component's contribution,
 * read on the idle Last session until the first press. Every counter is named, as the GM reads it.
 */
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
import { commaText } from '../../../../../../presenters/iterative/iterativeRuleText.js';
import { formatSigned } from '../../../checks/checksCopy.js';

const K = Object.freeze({
  label: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartedWith',
  counter: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartedCounter',
  part: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartedPart',
});

/** `{ counterId, text }` for each started row holding a contribution, in instance order. */
function startedCounters({ dryRun, labels, system, localize }) {
  const names = new Map(arrayOrEmpty(system?.components).map((entry) => [entry?.id, entry?.name]));
  return arrayOrEmpty(dryRun.state?.startedWith)
    .filter((row) => arrayOrEmpty(row?.contributions).length > 0)
    .map((row) => {
      const parts = row.contributions.map(({ componentId, delta }) =>
        localize(K.part, {
          component: names.get(componentId) || componentId,
          delta: formatSigned(delta, { plus: true }),
        })
      );
      const counter = labels.counter(row.counterId) ?? row.counterId;
      const reading = localize(K.counter, {
        counter,
        value: row.value,
        parts: commaText(parts, localize),
      });
      return { counterId: row.counterId, text: reading };
    });
}

/** `last` with `started` while it is idle and the step start contributed, else `last` itself. */
export function previewStarted(last, ctx) {
  if (last?.state !== 'idle') return last;
  const counters = startedCounters(ctx);
  if (counters.length === 0) return last;
  return { ...last, started: { label: ctx.localize(K.label), counters } };
}
