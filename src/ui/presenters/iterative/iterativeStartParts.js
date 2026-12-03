/**
 * The contributions a step start's consumption made (issue 3088, D-10): each read "{component}
 * {±delta}" beside the counter it moved, named from the components the step consumed, and the
 * sentence that lists the started counters split so each can be drawn as its own node.
 */
import { formatSignedStep } from '../../../utils/checkAdjustmentFormat.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';

import { commaText, listText } from './iterativeRuleText.js';

const K = Object.freeze({
  part: 'FABRICATE.App.Journal.Iterative.Meta.StartPart',
  unknown: 'FABRICATE.Labels.UnknownComponent',
});

// Stand-ins a localized template is split at, so each counter can be drawn as its own node.
const SLOT = '\u0001';
const NEXT = '\u0002';

/** Each consumed component's name by id, from a run step's `preparedConsumption`. */
export function consumedNames(runStep) {
  const summary = arrayOrEmpty(runStep?.preparedConsumption?.consumedSummary);
  return new Map(
    summary.filter((row) => row?.componentId && row?.name).map((row) => [row.componentId, row.name])
  );
}

/** "Iron bar +4, Coal −1": a started row's `contributions`, or `''` when it holds none. */
export function startPartsText(row, { names, localize }) {
  const parts = arrayOrEmpty(row?.contributions).map(({ componentId, delta }) =>
    localize(K.part, {
      component: names.get(componentId) || localize(K.unknown),
      delta: formatSignedStep(delta),
    })
  );
  return commaText(parts, localize);
}

/**
 * The sentence `key` fills with `rows` joined under `all`, as `{ before, after, rows }`: its text
 * before and after the list, and each row with the `lead` separator drawn before it.
 */
export function startedSentence(rows, { key, data = {}, localize }) {
  const [before, after = ''] = localize(key, { ...data, counters: SLOT }).split(SLOT);
  const between = (pair) => pair.slice(pair.indexOf(SLOT) + 1, pair.indexOf(NEXT));
  const joiner = between(commaText([SLOT, NEXT], localize));
  const last = between(listText([SLOT, NEXT], 'all', localize));
  const leadOf = (index) => {
    if (index === 0) return '';
    return index === rows.length - 1 ? last : joiner;
  };
  return { before, after, rows: rows.map((row, index) => ({ ...row, lead: leadOf(index) })) };
}
