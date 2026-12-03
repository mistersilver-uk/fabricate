/**
 * The Preview's result-macro lines (issue 3020): one entry per distinct `propertyMacroUuid` on the
 * ended `group`'s component results and choice members (the set `macroSlots` names, never a choice
 * wrapper or a reward), in first-seen order. Pure over the model's context: `reader.one(result).name`
 * names an item, `state.counters` is the dry run's final `[{ counterId, value }]` hidden ones
 * included (a counter with no label is left out), and the feature reads
 * `system.features.propertyMacros`. Each line carries `ran(name)` and its `missing` form.
 * Answers `[]` while the feature is off or nothing links.
 */
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
import { commaText, listText } from '../../../../../../presenters/iterative/iterativeRuleText.js';
import { macroSlots } from '../resultMacroRows.js';

const K = Object.freeze({
  runs: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.MacroRuns',
  runsBare: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.MacroRunsBare',
  counter: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.MacroCounter',
  missing: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.MacroMissing',
});

function countersText({ state, labels, localize }) {
  const rows = arrayOrEmpty(state?.counters).flatMap(({ counterId, value }) => {
    const counter = labels?.counter?.(counterId);
    return counter ? [localize(K.counter, { counter, value })] : [];
  });
  return commaText(rows, localize);
}

/**
 * @param {object} ctx The Preview model's context for the ended step.
 * @param {object} ctx.group The ended step's result set.
 * @param {object} ctx.system The crafting system, read for `features.propertyMacros`.
 * @param {{ one: Function }} ctx.reader Names an item through `one(result).name`.
 * @param {object} [ctx.state] The dry run's final state, read for `counters`.
 * @param {object} [ctx.labels] Labels a counter id through `counter(id)`.
 * @param {Function} ctx.localize Localizes a key with its values.
 * @returns {Array<{ uuid: string, items: string[], counters: string, ran: (macroName: string) => string, missing: string }>}
 *   One entry per distinct linked uuid in first-seen order, or `[]` while the feature is off or
 *   nothing links. `items` holds the de-duplicated item names. `counters` is the labelled counter
 *   list, empty when none has a label. `ran` builds the note once the macro's name is known, and
 *   `missing` is the warning for a macro that no longer resolves. No macro is run.
 */
export function previewMacroLines(ctx) {
  const { group, system, reader, localize } = ctx;
  if (system?.features?.propertyMacros !== true) return [];
  const byUuid = new Map();
  for (const [owner] of macroSlots(group)) {
    const uuid = typeof owner.propertyMacroUuid === 'string' ? owner.propertyMacroUuid.trim() : '';
    if (!uuid) continue;
    if (!byUuid.has(uuid)) byUuid.set(uuid, new Set());
    byUuid.get(uuid).add(reader.one(owner).name);
  }
  const counters = countersText(ctx);
  return [...byUuid].map(([uuid, names]) => {
    const items = listText([...names], 'all', localize);
    return {
      uuid,
      items: [...names],
      counters,
      ran: (macro) =>
        counters
          ? localize(K.runs, { macro, items, counters })
          : localize(K.runsBare, { macro, items }),
      missing: localize(K.missing, { items }),
    };
  });
}
