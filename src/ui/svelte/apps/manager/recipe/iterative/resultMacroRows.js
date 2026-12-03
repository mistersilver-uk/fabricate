/**
 * The rows of an iterative result set's "Result macros" block (issue 3020): one per component
 * result and component choice-group member, in authored order, and the set with one row's macro
 * written. Currency and knowledge results have no row, because `Result.validate` refuses a macro
 * on them.
 */
import { isChoiceGroup } from '../../../../../../utils/choiceGroupShape.js';

const isComponent = (result) => (result?.kind ?? 'component') === 'component';

/**
 * @param {object} group The result set as drafted.
 * @param {{ id: string, name: string }[]} componentOptions The system's components.
 * @returns {{ key: string, id: string, path: number[], name: string, number: number, repeat: boolean, uuid: string }[]}
 *   `path` is `[resultIndex]` or `[resultIndex, memberIndex]`; `repeat` marks a name an earlier row holds.
 */
export function macroRows(group, componentOptions = []) {
  const names = new Map((componentOptions ?? []).map((option) => [option.id, option.name]));
  const entries = (group?.results ?? []).flatMap((result, index) =>
    isChoiceGroup(result)
      ? result.alternatives.map((member, at) => [member, [index, at]])
      : [[result, [index]]]
  );
  const seen = new Set();
  return entries
    .filter(([result]) => isComponent(result))
    .map(([result, path], index) => {
      const name = names.get(result.componentId) ?? '';
      const repeat = name !== '' && seen.has(name);
      seen.add(name);
      return {
        key: result.id || path.join('.'),
        id: result.id ?? '',
        path,
        name,
        number: index + 1,
        repeat,
        uuid: typeof result.propertyMacroUuid === 'string' ? result.propertyMacroUuid : '',
      };
    });
}

/** `group` with the result at `path` linking `uuid`, or `null` to unlink; every other key is kept. */
export function withMacro(group, [index, memberIndex], uuid) {
  const link = (result) => ({ ...result, propertyMacroUuid: uuid || null });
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
