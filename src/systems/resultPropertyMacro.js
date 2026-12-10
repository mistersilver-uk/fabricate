/**
 * A result's own property macro (`data-models` § Property Macro Contract): it runs only past the
 * run-record link gate (`resultMacroRuns`) and only as a script Macro, and its returned paths are
 * applied to the item data. Every Foundry edge is injected.
 */

/**
 * The macro's path map, or `null`. `isAllowed` is the run-record link gate (`resultMacroRuns`),
 * asked before the uuid resolves; a non-script or unresolvable macro is logged and skipped, as is
 * one whose `buildContext` answers `null`, and only a body throw calls `notifyError`.
 */
export async function runResultPropertyMacro({
  macroUuid,
  isAllowed,
  buildContext,
  resolveMacro,
  execute,
  warn,
  notifyError,
}) {
  if (!macroUuid || !isAllowed(macroUuid)) return null;
  let macro;
  try {
    macro = await resolveMacro(macroUuid);
  } catch {
    macro = null;
  }
  if (macro?.type !== 'script' || typeof macro.command !== 'string') {
    warn(
      `Fabricate | Result property macro could not be resolved to a script macro and was skipped (${macroUuid})`
    );
    return null;
  }
  const context = buildContext();
  if (!context) return null;
  try {
    const updates = await execute(macroUuid, context);
    if (updates == null) return null;
    if (typeof updates !== 'object' || Array.isArray(updates)) {
      warn(`Fabricate | Property macro ${macroUuid} did not return an object`);
      return null;
    }
    return updates;
  } catch (error) {
    console.error(`Fabricate | Property macro failed (${macroUuid})`, error);
    notifyError(`Property macro failed: ${error.message || macroUuid}`);
    return null;
  }
}

/** Applies each returned path to `itemData`; answers whether one applied, for the stacking veto. */
export function applyResultMacro(itemData, updates, { setProperty }) {
  const entries = updates && typeof updates === 'object' ? Object.entries(updates) : [];
  for (const [path, value] of entries) setProperty(itemData, path, value);
  return entries.length > 0;
}
