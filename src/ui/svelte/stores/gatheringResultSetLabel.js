/**
 * How a gathering task's result-set errors name a set, shared by the errors and the Validation rows
 * that land on the set they name.
 */

/** A result group as its errors name it: its name, else "Result set N", as the editor shows it. */
export const groupLabelOf = (group, index) =>
  String(group?.name || '').trim() || `Result set ${index + 1}`;

/** The id of the Failure set a result-set error names, or null. */
export function failureSetOfError(message, resultGroups) {
  const sets = (Array.isArray(resultGroups) ? resultGroups : []).filter(
    (group) => group?.role === 'failure'
  );
  const named = sets.find((set, index) =>
    String(message).includes(`group "${groupLabelOf(set, index)}"`)
  );
  return named?.id ?? null;
}
