/**
 * The Preview's result-macro lines (issue 3020): one entry per distinct `propertyMacroUuid` on the
 * ended `group`'s component results and choice members, in first-seen order. Pure over the model's
 * context: `reader.one(result).name` names an item, `state.counters` is the dry run's final
 * `[{ counterId, value }]` hidden ones included, `labels.counter(id)` names a counter, and the
 * feature reads `system.features.propertyMacros`. Each line carries `ran(name)` and its `missing` form.
 * Answers `[]` while the feature is off or nothing links.
 */
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';

const RUNS = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.MacroRuns';
const MISSING = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.MacroMissing';

function linkedUuid(result) {
  const uuid = result?.propertyMacroUuid;
  return typeof uuid === 'string' ? uuid.trim() : '';
}

function ownersOf(group) {
  return arrayOrEmpty(group?.results).flatMap((result) => [
    result,
    ...arrayOrEmpty(result?.alternatives),
  ]);
}

function countersText(counters, labels) {
  return arrayOrEmpty(counters)
    .map(({ counterId, value }) => `${labels?.counter?.(counterId) ?? counterId} ${value}`)
    .join(', ');
}

export function previewMacroLines({ group, state, system, labels, reader, localize }) {
  if (system?.features?.propertyMacros !== true) return [];
  const byUuid = new Map();
  for (const owner of ownersOf(group)) {
    const uuid = linkedUuid(owner);
    if (!uuid) continue;
    if (!byUuid.has(uuid)) byUuid.set(uuid, []);
    byUuid.get(uuid).push(reader.one(owner).name);
  }
  const text = countersText(state?.counters, labels);
  return [...byUuid].map(([uuid, names]) => {
    const items = names.join(', ');
    return {
      uuid,
      items: names,
      counters: text,
      ran: (macro) => localize(RUNS, { macro, items, counters: text }),
      missing: localize(MISSING, { items }),
    };
  });
}
