/**
 * The reads every Preview model shares (`ui-entity-editors` § Iterative Recipe Preview): the
 * dry run's step, Step Terms, shown state and the readers each model draws its words from.
 */
import { iterativeStepsOf } from '../../../../../../../models/iterativeStepConfig.js';
import { stepOf } from '../../../../../../../systems/iterative/preflightAttempt.js';
import { buildStepTerms, stateFacts } from '../../../../../../../systems/iterative/stepTerms.js';
import { isAllOfAlternative } from '../../../../../../../utils/choiceGroupShape.js';
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
import { labelReader } from '../../../../../../presenters/iterative/iterativeLabels.js';
import { materialNames } from '../../../../../../presenters/iterative/iterativeMaterialStock.js';
import { resultIdentityReader } from '../../../../../../presenters/resultIdentity.js';
import { resultOutputRows } from '../../../../../../presenters/resultOutputRows.js';

import { dryRunReadyState } from './iterativeDryRun.js';

const K = Object.freeze({
  item: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ItemComponent',
  crafterAnyOne: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GroupCrafterAnyOne',
  crafterUpTo: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.GroupCrafterUpTo',
});

const NONE = new Set();

/** A choice group's caption in the GM's voice: the crafter chooses, unless the group is rolled. */
export function groupCaption(result, row, localize) {
  if (result?.chooser === 'rolled') return row.name;
  const count = result?.awardCountFormula || result?.awardCount;
  return localize(result?.awardStrategy === 'upTo' ? K.crafterUpTo : K.crafterAnyOne, { count });
}

/**
 * One result as the Preview reads it: a component's authored amount, a reward's, a group's
 * members; `quantity` is what a row shows beside its text (none for a component or a group).
 */
export function previewRow(result, row, localize) {
  const base = {
    kind: row.kind ?? 'component',
    name: row.name,
    img: row.img,
    glyph: row.glyph ?? '',
  };
  if (base.kind === 'group') {
    // An iterative set refuses an All-of Alternative, so the Preview reads none.
    const members = arrayOrEmpty(result.alternatives)
      .map((member, index) => [member, row.members[index]])
      .filter(([member]) => !isAllOfAlternative(member))
      .map(([member, memberRow]) => previewRow(member, memberRow, localize));
    const caption = groupCaption(result, row, localize);
    return {
      ...base,
      name: caption,
      text: caption,
      amount: row.amountText,
      quantity: null,
      members,
    };
  }
  if (base.kind !== 'component') {
    return { ...base, text: row.name, amount: row.amountText, quantity: row.amountText || null };
  }
  const amount = String(result?.quantityFormula || row.qty);
  return { ...base, text: localize(K.item, { amount, name: row.name }), amount, quantity: null };
}

/** `rows(groups)`: each authored result of `groups` as a Preview row, in authored order, read as
 *  the GM reads it, so nothing is veiled. */
export function rowReader({ system, currencyUnits, taughtName, localize }) {
  const veiled = resultIdentityReader({ isGM: true }).forRecipe();
  const context = { system, currencyUnits, taughtName, localize, veiled };
  const one = (result) => {
    const [row] = resultOutputRows([{ results: [result] }], context);
    return previewRow(result, row, localize);
  };
  const rows = (groups) =>
    arrayOrEmpty(groups).flatMap((group) =>
      arrayOrEmpty(group?.results).map((result, index) => ({
        id: `${group.id}-${index}`,
        ...one(result),
      }))
    );
  return { one, rows };
}

/**
 * What the three models read of `dryRun`: its terms, step, Step Terms and shown `state` (the dry
 * start's on the ready face), the GM's `labels`, the material `names` and the row `reader`.
 * `system`, `currencyUnits()` and `taughtName(recipeId)` feed the reader; `localize(key, data)` words it.
 */
export function previewReads({ dryRun, system, currencyUnits, taughtName, localize }) {
  const { terms, stepIndex } = dryRun;
  const stepTerms = buildStepTerms(terms.iterative, terms.recipe, stepIndex);
  const stepCount = iterativeStepsOf(terms.recipe).length;
  const state = dryRun.phase === 'ready' ? dryRunReadyState(dryRun) : dryRun.state;
  const { counters, actions, statuses, circumstances, everySession, actionAdjustments } =
    terms.iterative ?? {};
  // The Action Adjustments too, so the shared ledger can name each one an attempt applied.
  const vocabulary = {
    counters,
    actions,
    statuses,
    circumstances,
    everySession,
    actionAdjustments,
  };
  const counterLabels = Object.fromEntries(
    arrayOrEmpty(terms.iterative?.counters).map((entry) => [entry?.id, entry?.label])
  );
  const reader = rowReader({ system, currencyUnits, taughtName, localize });
  return Object.freeze({
    terms,
    stepIndex,
    stepTerms,
    step: stepOf(stepTerms),
    stepCount,
    multi: stepCount > 1,
    finalStep: stepIndex >= stepCount - 1,
    state,
    facts: stateFacts(state),
    labels: labelReader(vocabulary, NONE),
    counterLabels,
    reader,
    names: materialNames({ mapResult: reader.one, currencyUnits, localize }),
  });
}
