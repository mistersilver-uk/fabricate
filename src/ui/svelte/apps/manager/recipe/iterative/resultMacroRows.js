/**
 * The rows of an iterative result set's "Result macros" block: one per component
 * result and component choice-group member, in authored order, and the set with one row's macro
 * written. Currency and knowledge results have no row, because `Result.validate` refuses a macro
 * on them.
 */
import { isAllOfAlternative, isChoiceGroup } from '../../../../../../utils/choiceGroupShape.js';

const isComponent = (result) =>
  !isAllOfAlternative(result) && (result?.kind ?? 'component') === 'component';

/**
 * The results a macro can be linked on: every component result and every component member of a
 * choice group, in authored order. A choice-group wrapper, an All-of Alternative, which an
 * iterative set refuses, a currency result and a knowledge result are never returned. `macroRows` and `previewMacroLines` both walk this one set.
 * @param {object} group The result set as drafted.
 * @returns {Array<[object, number[]]>} `[result, path]` pairs, where `path` is `[index]` for a
 *   plain result and `[index, memberIndex]` for a choice-group member.
 */
export function macroSlots(group) {
  return (group?.results ?? [])
    .flatMap((result, index) =>
      isChoiceGroup(result)
        ? result.alternatives.map((member, at) => [member, [index, at]])
        : [[result, [index]]]
    )
    .filter(([result]) => isComponent(result));
}

/**
 * @param {object} group The result set as drafted.
 * @param {{ id: string, name: string }[]} componentOptions The system's components.
 * @returns {{ key, id, path, name, missingComponent, number, repeat, uuid }[]} `path` is `[result]`
 *   or `[result, member]`, `key` is unique over repeated ids, `number` is the row's place among the
 *   component rows, and `repeat` marks a label another row shares (unnamed rows share one).
 */
export function macroRows(group, componentOptions = []) {
  const names = new Map((componentOptions ?? []).map((option) => [option.id, option.name]));
  const rows = macroSlots(group).map(([result, path], index) => {
    const name = names.get(result.componentId) ?? '';
    return {
      key: `${result.id ?? ''}@${path.join('.')}`,
      id: result.id ?? '',
      path,
      name,
      missingComponent: name === '' && Boolean(result.componentId),
      number: index + 1,
      uuid: typeof result.propertyMacroUuid === 'string' ? result.propertyMacroUuid : '',
    };
  });
  const label = (row) => row.name || (row.missingComponent ? '\0missing' : '\0unnamed');
  const counts = new Map();
  for (const row of rows) counts.set(label(row), (counts.get(label(row)) ?? 0) + 1);
  return rows.map((row) => ({ ...row, repeat: counts.get(label(row)) > 1 }));
}

/**
 * `group` with the result at `path` linking `uuid`, or `null` to unlink; every other key is kept.
 * A path naming a choice group itself, rather than one of its members, leaves `group` unchanged.
 */
export function withMacro(group, [index, memberIndex], uuid) {
  const link = (result) => ({ ...result, propertyMacroUuid: uuid || null });
  const target = group.results?.[index];
  if (memberIndex === undefined && isChoiceGroup(target)) return group;
  const results = (group.results ?? []).map((result, at) => {
    if (at !== index) return result;
    if (memberIndex === undefined) return link(result);
    const alternatives = result.alternatives.map((member, i) =>
      i === memberIndex ? link(member) : member
    );
    return { ...result, alternatives };
  });
  return { ...group, results };
}
