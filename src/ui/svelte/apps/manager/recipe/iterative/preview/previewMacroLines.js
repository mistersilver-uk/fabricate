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
