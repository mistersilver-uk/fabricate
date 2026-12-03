/**
 * The running step's "Started with" line (`ui-entity-editors` § Iterative Recipe Preview): each
 * counter the step start's consumption moved, its started value and each component's contribution,
 * read on the idle Last session until the first press. Every counter is named, as the GM reads it.
 */
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
import { commaText } from '../../../../../../presenters/iterative/iterativeRuleText.js';
import { formatSigned } from '../../../checks/checksCopy.js';

const K = Object.freeze({
  sentence: 'FABRICATE.App.Journal.Iterative.Meta.StartedWith',
  counter: 'FABRICATE.App.Journal.Iterative.Meta.StartParts',
  part: 'FABRICATE.App.Journal.Iterative.Meta.StartPart',
});

// Stand-ins a localized template is split at, so each counter can be drawn as its own node.
const SLOT = '\u0001';
const NEXT = '\u0002';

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

/**
 * `last` with `started` while it is idle and the step start contributed, else `last` itself:
 * the sentence's text `before` and `after` its counters, and the `joiner` between two.
 */
export function previewStarted(last, ctx) {
  if (last?.state !== 'idle') return last;
  const counters = startedCounters(ctx);
  if (counters.length === 0) return last;
  const [before, after = ''] = ctx.localize(K.sentence, { counters: SLOT }).split(SLOT);
  const pair = commaText([SLOT, NEXT], ctx.localize);
  const joiner = pair.slice(pair.indexOf(SLOT) + 1, pair.indexOf(NEXT));
  return { ...last, started: { before, joiner, after, counters } };
}
