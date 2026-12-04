/**
 * The readiness marks of the library's own entries, one `{ code, severity, message }` list per id,
 * from `evaluateIterativeReadiness` over the system alone, so a Sessions row's mark and its
 * Validation issue cannot disagree.
 */
import { evaluateIterativeReadiness } from '../../../../../../systems/iterative/iterativeReadiness.js';

/**
 * The marks of the entries whose issues carry `entityKind` (such as an Action Adjustment or a Recipe Value),
 * keyed by entry id; empty for a system that is not iterative.
 * @returns {Map<string, {code: string, severity: string, message: string}[]>}
 */
export function libraryEntryFaults(system, entityKind) {
  const marks = new Map();
  if (!system?.iterative) return marks;
  for (const issue of evaluateIterativeReadiness(system, [])) {
    if (issue.entityKind !== entityKind) continue;
    const mark = { code: issue.code, severity: issue.severity, message: issue.message };
    marks.set(issue.entityId, [...(marks.get(issue.entityId) ?? []), mark]);
  }
  return marks;
}
